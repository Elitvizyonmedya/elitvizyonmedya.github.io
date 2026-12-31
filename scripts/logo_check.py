# -*- coding: utf-8 -*-
"""WEB-130: Haberin kendi kaynak fotoğrafı için logo / filigran / bant kontrolü (Gemini vision).

Sonuç yalnızca Gemini açıkça "logo yok" derse kabul edilir. Hata, kota veya belirsiz yanıt = ret (güvenli taraf).
Sonuçlar görselin sha1 özetiyle önbelleğe alınır (aynı görsel tekrar sorulmaz).
"""
import base64, hashlib, io, json, os, re, urllib.request, urllib.error

MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']
PROMPT = (
    "Bu bir haber fotoğrafı adayı. Şunlardan HERHANGİ biri görselin üzerinde görünüyor mu dikkatle bak: "
    "TV kanalı logosu (ör. köşedeki kanal logosu), haber ajansı logosu, filigran (watermark), "
    "ekran yazısı, kayan yazı, alt bant, haber bandı, son dakika bandı, tarih/saat damgası, "
    "büyük marka logosu veya amblemi, site adı yazısı. Uzaktaki küçük tabela önemsizdir; "
    "forma/kıyafet üzerindeki küçük üretici logosu önemsizdir. "
    "Emin değilsen logo var kabul et. Sadece JSON döndür: {\"logo\": true veya false, \"reason\": \"kısa\"}"
)
BAD_URL = re.compile(r'logo|placeholder|default|no[-_]?image|noimage|blank|avatar|sprite|banner|reklam', re.I)
_EXHAUSTED = set()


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


def _ask(data, model, key, timeout=40):
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert('RGB')
    im.thumbnail((768, 768))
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
    if h in cache:
        c = cache[h]
        return bool(c.get('ok')), c.get('reason', 'onbellek')
    key = key or os.environ.get('GEMINI_API_KEY', '').strip()
    if not key:
        return False, 'anahtar yok'
    last = 'kontrol edilemedi'
    for m in MODELS:
        if m in _EXHAUSTED:
            continue
        try:
            res = _ask(data, m, key)
            logo = res.get('logo')
            if logo is False:
                cache[h] = {'ok': True, 'reason': str(res.get('reason', ''))[:120], 'model': m}
                return True, cache[h]['reason']
            if logo is True:
                cache[h] = {'ok': False, 'reason': str(res.get('reason', ''))[:120], 'model': m}
                return False, cache[h]['reason']
            last = 'belirsiz yanit'
        except urllib.error.HTTPError as e:
            last = f'HTTP {e.code}'
            if e.code in (403, 404):
                _EXHAUSTED.add(m)
            if e.code == 429:
                import time
                time.sleep(3)
            continue
        except Exception as e:
            last = type(e).__name__
            continue
    return False, last  # önbelleğe yazılmaz; sonraki çalışmada yeniden denenir
