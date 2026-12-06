#!/usr/bin/env python3
"""RSS kaynaklarından haber başlıklarını derler -> news.json. Yalnızca standart kütüphane.
Kaynak listesi uygulamanın config.json dosyasından okunur (olmazsa config.snapshot.json).
Kaynak sitelerin haber gövdesi çekilmez; yalnızca RSS'teki başlık, özet, content:encoded
(varsa), görsel, tarih ve özgün bağlantı saklanır. id, bağlantının kalıcı özetidir."""
import json, re, html, sys, os, hashlib, urllib.request, concurrent.futures as cf
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_URL = 'https://raw.githubusercontent.com/Elitvizyonmedya/elitvizyon-uygulama/main/config.json'
UA = 'Mozilla/5.0 (compatible; ElitvizyonHaberBot/1.0; +https://elitvizyonmedya.github.io)'
PER_CAT = 30
MAX_AGE_DAYS = 4
BODY_MAX = 8000
TEXT_TAGS = ('title', 'link', 'description', 'pubDate', 'abstract', 'encoded', 'text')

def get(url, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/rss+xml, application/xml, text/xml, */*'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def load_config():
    try:
        return json.loads(get(CONFIG_URL, 15)), 'canlı'
    except Exception as e:
        print('config.json okunamadı, snapshot kullanılıyor:', e)
        with open(os.path.join(ROOT, 'config.snapshot.json'), encoding='utf-8') as f:
            return json.load(f), 'snapshot'

def local(tag): return tag.split('}')[-1]

def clean(text, limit=None):
    if not text: return ''
    t = re.sub(r'<[^>]+>', ' ', text)
    t = html.unescape(t)
    t = re.sub(r'\s+', ' ', t).strip()
    if limit and len(t) > limit:
        t = t[:limit].rsplit(' ', 1)[0].rstrip(' ,;:-–') + '…'
    return t

def clean_body(text):
    if not text: return ''
    t = re.sub(r'(?i)<br\s*/?>', '\n', text)
    t = re.sub(r'(?i)</p>\s*<p[^>]*>', '\n\n', t)
    t = re.sub(r'(?i)</h[1-6]>', '\n\n', t)
    t = re.sub(r'(?i)</li>', '\n', t)
    t = re.sub(r'<[^>]+>', ' ', t)
    t = html.unescape(t)
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r' *\n *', '\n', t)
    t = re.sub(r'\n{3,}', '\n\n', t).strip()
    t = re.sub(r'\s*©\s*.+$', '', t).strip()  # RSS sonundaki telif satırını çıkar
    if len(t) > BODY_MAX:
        t = t[:BODY_MAX].rsplit(' ', 1)[0].rstrip(' ,;:-–') + '…'
    return t

def make_id(url):
    key = url.replace('http://', 'https://', 1).split('?')[0].rstrip('/').lower()
    return hashlib.sha1(key.encode('utf-8')).hexdigest()[:16]

IMG_RE = re.compile(r'<img[^>]+src=["\']([^"\']+)["\']', re.I)

def find_image(it):
    cands = []
    for ch in it.iter():
        n = local(ch.tag)
        if n in ('enclosure', 'thumbnail', 'content') and ch.get('url'):
            typ = (ch.get('type') or ch.get('medium') or '').lower()
            u = ch.get('url')
            if typ.startswith('image') or re.search(r'\.(jpe?g|png|webp)(\?|$)', u, re.I):
                cands.append(u)
        elif n == 'image' and ch.text and ch.text.strip().startswith('http'):
            cands.append(ch.text.strip())
        elif n in ('encoded', 'description', 'content', 'text') and ch.text:
            m = IMG_RE.search(ch.text)
            if m: cands.append(m.group(1))
    for u in cands:
        u = html.unescape(u.strip())
        if u.startswith('//'): u = 'https:' + u
        if u.startswith('http://'): u = 'https://' + u[7:]
        if u.startswith('https://') and 'placeholder' not in u.lower() and 'logo' not in u.lower():
            return u
    return ''

def parse_date(s):
    if not s: return None
    try:
        d = parsedate_to_datetime(s.strip())
        if d.tzinfo is None: d = d.replace(tzinfo=timezone.utc)
        return d.astimezone(timezone.utc)
    except Exception:
        try:
            d = datetime.fromisoformat(s.strip().replace('Z', '+00:00'))
            if d.tzinfo is None: d = d.replace(tzinfo=timezone.utc)
            return d.astimezone(timezone.utc)
        except Exception:
            return None

def elem_text(el):
    if el is None: return ''
    if el.text and el.text.strip(): return el.text
    parts = [t for t in el.itertext() if t and t.strip()]
    return ''.join(parts) if parts else ''

def fetch_feed(src):
    name, url = src['ad'], src['url']
    out = []
    try:
        root = ET.fromstring(get(url))
    except Exception as e:
        print(f'  ! {name} {url}: {e}'); return []
    for it in root.iter('item'):
        f = {}
        for ch in it:
            n = local(ch.tag)
            ns = ch.tag[1:].split('}')[0] if ch.tag.startswith('{') else ''
            if 'search.yahoo.com/mrss' in ns: continue
            if n in TEXT_TAGS and n not in f:
                f[n] = elem_text(ch).strip()
        title = clean(f.get('title'))
        link = f.get('link', '')
        if not title or not link.startswith('http'): continue
        bodies = [clean_body(f.get(k)) for k in ('encoded', 'description', 'abstract', 'text')]
        bodies = [b for b in bodies if b]
        body = max(bodies, key=len) if bodies else ''
        if body.lower() == title.lower(): body = ''
        summ = clean(body, 180)
        if summ.lower().rstrip('….') == title.lower().rstrip('….'): summ = ''
        d = parse_date(f.get('pubDate'))
        now = datetime.now(timezone.utc)
        if d and d > now + timedelta(minutes=10):  # bazı kaynaklar yerel saati UTC diye yazıyor
            d = d - timedelta(hours=3) if d - timedelta(hours=3) <= now + timedelta(minutes=10) else now
        link = link.replace('http://', 'https://', 1)
        out.append({
            'id': make_id(link),
            'title': title,
            'summary': summ,
            'body': body,
            'image': find_image(it),
            'source': name,
            'url': link,
            'date': d.isoformat(timespec='seconds') if d else ''
        })
    print(f'  {name}: {len(out)} haber, {sum(1 for o in out if o["image"])} görselli, gövde medyan {sorted(len(o["body"]) for o in out)[len(out)//2] if out else 0} kr — {url}')
    return out

def merge(srcs, results, tag):
    now = datetime.now(timezone.utc)
    lists = []
    for s in srcs:
        items = results.get(s['url'], [])
        fresh = []
        for i in items:
            if i['date']:
                age = (now - datetime.fromisoformat(i['date'])).days
                if age > MAX_AGE_DAYS: continue
            fresh.append(i)
        lists.append(fresh or items[:10])
    seen, out = set(), []
    idx = 0
    while len(out) < PER_CAT and any(idx < len(l) for l in lists):
        for l in lists:
            if idx < len(l):
                i = dict(l[idx]); key = i['url'].split('?')[0]
                tkey = re.sub(r'\W+', '', i['title'].lower())[:60]
                if key in seen or tkey in seen: continue
                seen.add(key); seen.add(tkey)
                i['tag'] = tag
                out.append(i)
        idx += 1
    return out[:PER_CAT]

def main():
    cfg, cfg_src = load_config()
    print('config kaynağı:', cfg_src)
    cats = [('anasayfa', 'GÜNDEM', cfg['haberKaynaklari']['anasayfa'])]
    for k in cfg['haberKategorileri']:
        if k['id'] == 'anasayfa': continue
        cats.append((k['id'], k['etiket'].replace('KADIN/YAŞAM', 'KADIN / YAŞAM').upper(), k['kaynaklar']))
    cats.append(('ekonomiSlayt', 'EKONOMİ', cfg['haberKaynaklari'].get('ekonomiSlayt', [])))
    urls = {}
    for _, _, srcs in cats:
        for s in srcs: urls[s['url']] = s
    with cf.ThreadPoolExecutor(8) as ex:
        res = dict(zip(urls.keys(), ex.map(fetch_feed, urls.values())))

    path = os.path.join(ROOT, 'news.json')
    try:
        with open(path, encoding='utf-8') as f: old = json.load(f)
    except Exception: old = {}
    out = {'updated': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'categories': {}}
    for cid, tag, srcs in cats:
        items = merge(srcs, res, tag)
        if not items:
            items = old.get('categories', {}).get(cid, [])
            print(f'UYARI: {cid} için taze haber yok, eski içerik korundu ({len(items)})')
        out['categories'][cid] = items
    total = sum(len(v) for v in out['categories'].values())
    if total < 20:
        print('Çok az haber alındı, news.json değiştirilmedi.'); sys.exit(1)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    lens = [len(i.get('body') or '') for c in out['categories'].values() for i in c]
    short = sum(1 for n in lens if n < 80)
    print('news.json yazıldı:', {k: len(v) for k, v in out['categories'].items()})
    print(f'  gövde: min {min(lens) if lens else 0}, medyan {sorted(lens)[len(lens)//2] if lens else 0}, max {max(lens) if lens else 0}; kısa (<80 kr) {short}/{len(lens)}')

if __name__ == '__main__':
    main()
