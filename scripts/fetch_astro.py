#!/usr/bin/env python3
"""Günlük burç yorumlarını derler -> astro.json.

Kaynak: Burç Bugün (https://burcbugun.com) — robots.txt Allow: / ve
yayımladıkları JSON (api/horoscopes/today) ile RSS (rss.xml).
Yalnızca o günkü burç metni alınır; ansiklopedi / uyum sayfaları çekilmez.
Bir burç veya gün eksikse önceki astro.json metni (kendi tarihiyle) korunur;
metin uydurulmaz.
"""
import json, os, re, html, sys, urllib.request, urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'astro.json')
UA = 'Mozilla/5.0 (compatible; ElitvizyonHaberBot/1.0; +https://elitvizyon.net)'
JSON_URL = 'https://burcbugun.com/api/horoscopes/today'
RSS_URL = 'https://burcbugun.com/rss.xml'
ROBOTS_URL = 'https://burcbugun.com/robots.txt'
SOURCE = 'Burç Bugün'
SOURCE_URL = 'https://burcbugun.com'
TEXT_MAX = 4000
TZ = timezone(timedelta(hours=3))  # Europe/Istanbul (yaz/kış farkı yok, TRT UTC+3)

# API signId -> sitemizdeki kalıcı adres (#/burc/<id>)
SIGNS = [
    ('aries',       'koc',     'Koç',     '♈', '21 Mart – 19 Nisan'),
    ('taurus',      'boga',    'Boğa',    '♉', '20 Nisan – 20 Mayıs'),
    ('gemini',      'ikizler', 'İkizler', '♊', '21 Mayıs – 20 Haziran'),
    ('cancer',      'yengec',  'Yengeç',  '♋', '21 Haziran – 22 Temmuz'),
    ('leo',         'aslan',   'Aslan',   '♌', '23 Temmuz – 22 Ağustos'),
    ('virgo',       'basak',   'Başak',   '♍', '23 Ağustos – 22 Eylül'),
    ('libra',       'terazi',  'Terazi',  '♎', '23 Eylül – 22 Ekim'),
    ('scorpio',     'akrep',   'Akrep',   '♏', '23 Ekim – 21 Kasım'),
    ('sagittarius', 'yay',     'Yay',     '♐', '22 Kasım – 21 Aralık'),
    ('capricorn',   'oglak',   'Oğlak',   '♑', '22 Aralık – 19 Ocak'),
    ('aquarius',    'kova',    'Kova',    '♒', '20 Ocak – 18 Şubat'),
    ('pisces',      'balik',   'Balık',   '♓', '19 Şubat – 20 Mart'),
]
BY_API = {row[0]: row for row in SIGNS}
BY_NAME = {row[2].lower(): row for row in SIGNS}
BY_SLUG = {row[1]: row for row in SIGNS}


def today_iso():
    return datetime.now(TZ).date().isoformat()


def label_tr(iso):
    try:
        d = datetime.strptime(iso, '%Y-%m-%d')
    except ValueError:
        return iso or ''
    months = ('Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
              'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık')
    return f'{d.day} {months[d.month - 1]} {d.year}'


def get(url, timeout=20, accept='application/json, application/rss+xml, application/xml, text/plain, */*'):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': accept})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def robots_allows(url):
    """User-agent: * kurallarına bak. Okunamazsa (öne çıkan Allow: / ile) devam et."""
    try:
        raw = get(ROBOTS_URL, 10, 'text/plain, */*').decode('utf-8', 'replace')
    except Exception as e:
        print('robots.txt okunamadı, devam:', e)
        return True
    path = urllib.request.urlparse(url).path or '/'
    ua, applies, allowed = '', False, True
    for line in raw.splitlines():
        s = line.strip()
        if not s or s.startswith('#'):
            continue
        if ':' not in s:
            continue
        k, v = s.split(':', 1)
        k, v = k.strip().lower(), v.strip()
        if k == 'user-agent':
            ua = v
            applies = (v == '*')
        elif applies and k == 'disallow':
            if v and path.startswith(v):
                allowed = False
        elif applies and k == 'allow':
            if v and path.startswith(v):
                allowed = True
    return allowed


def clean_body(text):
    if not text:
        return ''
    t = re.sub(r'(?i)<br\s*/?>', '\n', text)
    t = re.sub(r'(?i)</p>\s*<p[^>]*>', '\n\n', t)
    t = re.sub(r'<[^>]+>', ' ', t)
    t = html.unescape(t)
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r' *\n *', '\n', t)
    t = re.sub(r'\n{3,}', '\n\n', t).strip()
    if len(t) > TEXT_MAX:
        t = t[:TEXT_MAX].rsplit(' ', 1)[0].rstrip(' ,;:-–') + '…'
    return t


def load_prev():
    if not os.path.exists(OUT):
        return {}
    try:
        prev = json.load(open(OUT, encoding='utf-8'))
    except Exception as e:
        print('önceki astro.json okunamadı:', e)
        return {}
    out = {}
    for s in prev.get('signs') or []:
        if s and s.get('id') and s.get('text'):
            out[s['id']] = s
    return out


def entry(slug, name, symbol, dates, date, text, url):
    return {
        'id': slug,
        'name': name,
        'symbol': symbol,
        'dates': dates,
        'date': date,
        'dateLabel': label_tr(date) if date else '',
        'text': text,
        'url': url or (SOURCE_URL + '/' + slug + '/bugun'),
        'source': SOURCE,
    }


def from_json():
    raw = get(JSON_URL, 20)
    data = json.loads(raw.decode('utf-8'))
    date = data.get('date') if isinstance(data.get('date'), str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', data['date']) else today_iso()
    found = {}
    for h in data.get('horoscopes') or []:
        if not isinstance(h, dict):
            continue
        meta = BY_API.get((h.get('signId') or '').lower())
        if not meta:
            nm = (h.get('name') or '').strip().lower()
            meta = BY_NAME.get(nm)
        if not meta:
            continue
        _api, slug, name, symbol, dates = meta
        text = clean_body(h.get('generalStatus') or h.get('shortDescription') or '')
        advice = clean_body(h.get('advice') or '')
        if advice and advice not in text:
            text = (text + '\n\nGünün önerisi: ' + advice).strip()
        if not text:
            continue
        href = h.get('url') if isinstance(h.get('url'), str) and h['url'].startswith('https://') else ''
        found[slug] = entry(slug, name, symbol, dates, date, text, href)
    return date, found


def from_rss():
    raw = get(RSS_URL, 20, 'application/rss+xml, application/xml, text/xml, */*')
    root = ET.fromstring(raw)
    found, date = {}, today_iso()
    for it in root.iter():
        tag = it.tag.split('}')[-1]
        if tag != 'item':
            continue
        fields = {}
        for ch in list(it):
            fields[ch.tag.split('}')[-1].lower()] = (ch.text or '').strip()
        title = fields.get('title') or ''
        slug = None
        for nm, meta in BY_NAME.items():
            if title.lower().startswith(nm):
                slug = meta[1]
                name, symbol, dates = meta[2], meta[3], meta[4]
                break
        if not slug:
            continue
        text = clean_body(fields.get('description') or '')
        if not text:
            continue
        pub = fields.get('pubdate')
        item_date = date
        if pub:
            try:
                item_date = parsedate_to_datetime(pub).astimezone(TZ).date().isoformat()
            except Exception:
                pass
        m = re.search(r'(\d{4}-\d{2}-\d{2})', fields.get('link') or '')
        if m:
            item_date = m.group(1)
        href = fields.get('link') if (fields.get('link') or '').startswith('https://') else ''
        found[slug] = entry(slug, name, symbol, dates, item_date, text, href)
        date = item_date
    return date, found


def main():
    for u in (JSON_URL, RSS_URL):
        if not robots_allows(u):
            print('robots.txt bu adresi yasaklıyor, çıkılıyor:', u)
            sys.exit(0)

    fresh, date = {}, today_iso()
    try:
        date, fresh = from_json()
        print('JSON:', len(fresh), 'burç,', date)
    except Exception as e:
        print('JSON alınamadı:', e)

    if len(fresh) < 12:
        try:
            rdate, rss = from_rss()
            print('RSS:', len(rss), 'burç,', rdate)
            for k, v in rss.items():
                if k not in fresh:
                    fresh[k] = v
            if not fresh:
                date = rdate
        except Exception as e:
            print('RSS alınamadı:', e)

    prev = load_prev()
    if not any(s.get('text') for s in fresh.values()):
        if prev:
            print('Yeni yorum yok, önceki astro.json korunuyor.')
            sys.exit(0)
        print('Uyarı: yorum alınamadı ve önceki dosya yok.', file=sys.stderr)
        sys.exit(1)

    signs = []
    kept = 0
    for _api, slug, name, symbol, dates in SIGNS:
        if slug in fresh:
            signs.append(fresh[slug])
        elif slug in prev:
            signs.append(prev[slug])
            kept += 1
            print('eksik, önceki yorum tutuldu:', slug, prev[slug].get('date'))
        else:
            print('yorum yok (uydurulmadı):', slug)
            signs.append({
                'id': slug, 'name': name, 'symbol': symbol, 'dates': dates,
                'date': '', 'dateLabel': '', 'text': '', 'url': SOURCE_URL + '/' + slug + '/bugun',
                'source': SOURCE,
            })

    payload = {
        'updated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'date': date,
        'dateLabel': label_tr(date),
        'source': SOURCE,
        'sourceUrl': SOURCE_URL,
        'signs': signs,
    }
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write('\n')
    os.replace(tmp, OUT)
    have = sum(1 for s in signs if s.get('text'))
    print(f'yazıldı {OUT}: {have}/12 burç, tarih {date}, önceki korunan {kept}')


if __name__ == '__main__':
    main()
    # astro.json güncellendikten sonra /astroloji/ SEO sayfalarını aynı çalıştırmada yenile
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from fetch_news import generate_astroloji_pages
        generate_astroloji_pages(ROOT)
    except Exception as ex:
        print('Astroloji sayfaları yenilenemedi:', ex)
