# -*- coding: utf-8 -*-
"""WEB-130: Haberin kendi kaynak fotoğrafı için logo / filigran / bant kontrolü (Gemini vision).

Sonuç yalnızca Gemini açıkça "logo yok" derse kabul edilir. Hata, kota veya belirsiz yanıt = ret (güvenli taraf).
Sonuçlar görselin sha1 özetiyle önbelleğe alınır (aynı görsel tekrar sorulmaz).
"""
import base64, hashlib, io, json, os, re, urllib.request, urllib.error

MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']
STRICT_VERSION = 2
PROMPT = 'Bu görseli çok sıkı bir yayın kontrolünden geçir. Görselin tamamını, köşelerini, arka planını ve küçük ayrıntılarını incele. 1) Herhangi bir görünür yazı var mı? Okunabilen veya okunamayan harf, rakam, tabela, afiş, pankart, forma yazısı, giysi yazısı, araç yazısı, plaka, ekran yazısı, belge, tarih/saat, altyazı, alt bant, kayan yazı, haber bandı ve küçük uzaktaki tabelalar dahil. 2) Herhangi bir logo, marka adı, marka işareti, amblem, filigran, TV kanalı veya haber ajansı işareti, mikrofon bayrağı/mikrofon logosu (mikrofona takılı sünger veya kart), forma veya kıyafetteki küçük üretici logosu, ekrana eklenmiş grafik, bölünmüş ekran veya kolaj var mı? Hiçbir istisna yoktur. Emin değilsen uncertain alanını true yap. Yalnızca hiçbir yazı, logo, marka veya grafik kesinlikle yoksa hepsi false olsun. Yalnızca şu JSON nesnesini döndür: {"has_any_text": true veya false, "has_logo": true veya false, "uncertain": true veya false, "reason": "kısa"}'
BAD_URL = re.compile(r'logo|placeholder|default|no[-_]?image|noimage|blank|avatar|sprite|banner|reklam', re.I)
_EXHAUSTED = set()
import time
MAX_HTTP_CALLS = int(os.environ.get('LOGO_MAX_HTTP_CALLS', '8'))
MAX_SECONDS = 60
_RUN = {'calls': 0, 'start': None, 'stopped': False}


def budget_available():
    if _RUN['stopped'] or _RUN['calls'] >= MAX_HTTP_CALLS:
        return False
    return _RUN['start'] is None or time.time() - _RUN['start'] < MAX_SECONDS


def sha1(data):
    return hashlib.sha1(data).hexdigest()


def load_cache(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


def save_cache(path, cache):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(cache, f, ensure_ascii=False, indent=0, sort_keys=True)
    os.replace(tmp, path)


def prepare(data, min_w=400, min_h=220):
    """Görseli doğrular, EXIF'siz 1200x675 webp üretir. Uygun değilse (None, neden)."""
    from PIL import Image, ImageOps
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
    except Exception:
        return None, 'acilamadi'
    w, h = im.size
    if w < min_w or h < min_h:
        return None, f'kucuk {w}x{h}'
    im = ImageOps.exif_transpose(im).convert('RGB')
    # 16:9 kapak: ortadan kırp
    tw, th = 1200, 675
    r = max(tw / im.size[0], th / im.size[1])
    im2 = im.resize((max(tw, round(im.size[0] * r)), max(th, round(im.size[1] * r))), Image.LANCZOS)
    l = (im2.size[0] - tw) // 2
    t = (im2.size[1] - th) // 2
    im2 = im2.crop((l, t, l + tw, t + th))
    out = io.BytesIO()
    im2.save(out, 'WEBP', quality=80, method=6)  # exif aktarılmaz
    return out.getvalue(), 'ok'


def _ask(data, model, key, timeout=20):
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert('RGB')
    im.thumbnail((1200, 1200))
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=85)
    body = {'contents': [{'parts': [{'text': PROMPT}, {'inline_data': {'mime_type': 'image/jpeg', 'data': base64.b64encode(b.getvalue()).decode()}}]}],
            'generationConfig': {'temperature': 0, 'responseMimeType': 'application/json'}}
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
                                 data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    d = json.load(urllib.request.urlopen(req, timeout=timeout))
    txt = d['candidates'][0]['content']['parts'][0]['text']
    return json.loads(txt)


def check(data, cache, key=None, url=''):
    """(kabul: bool, neden: str). cache dict yerinde güncellenir."""
    if url and BAD_URL.search(url):
        return False, 'url deseni'
    h = sha1(data)
    c = cache.get(h) or {}
    if c.get('strict') == STRICT_VERSION or (c and c.get('ok') is False):
        return bool(c.get('ok')), c.get('reason', 'onbellek')
    key = key or os.environ.get('GEMINI_API_KEY', '').strip()
    if not key:
        return False, 'anahtar yok'
    last = 'kontrol edilemedi'
    for m in MODELS:
        if m in _EXHAUSTED:
            continue
        if not budget_available():
            return False, 'çalışma sınırı'
        if _RUN['start'] is None:
            _RUN['start'] = time.time()
        _RUN['calls'] += 1
        try:
            res = _ask(data, m, key)
            if not isinstance(res, dict):
                last = 'belirsiz yanit'
                continue
            fields = [res.get('has_any_text'), res.get('has_logo'), res.get('uncertain')]
            reason = str(res.get('reason', ''))[:120]
            if all(v is False for v in fields):
                cache[h] = {'ok': True, 'strict': STRICT_VERSION, 'reason': reason, 'model': m}
                return True, reason
            if any(v is True for v in fields):
                cache[h] = {'ok': False, 'strict': STRICT_VERSION, 'reason': reason or 'yazi/logo/belirsiz', 'model': m}
                return False, cache[h]['reason']
            # Eksik ya da belirsiz yanıt: bu görseli reddet.
            cache[h] = {'ok': False, 'strict': STRICT_VERSION, 'reason': 'belirsiz yanit', 'model': m}
            return False, 'belirsiz yanit'
        except urllib.error.HTTPError as e:
            last = f'HTTP {e.code}'
            if e.code in (403, 404):
                _EXHAUSTED.add(m)
            if e.code in (429, 402):
                _RUN['stopped'] = True
                return False, last
            continue
        except Exception as e:
            last = type(e).__name__
            continue
    return False, last  # önbelleğe yazılmaz; sonraki çalışmada yeniden denenir


def strict_result(data, cache):
    c = cache.get(sha1(data)) or {}
    if c.get('strict') == STRICT_VERSION:
        return bool(c.get('ok'))
    return None
