#!/usr/bin/env python3
"""roportajlar.json'daki yeni röportajlardan sayfaları üretir (köşe yazıları düzeninde).

Kullanım (site kökünde):  python3 scripts/build_roportaj.py
- /roportaj/<slug>/index.html  : her kayıt için röportaj sayfası
- /roportaj/index.html         : mevcut liste sayfasının üstüne "YENİ RÖPORTAJLAR" bölümü (işaretler arasında; dergi röportajları korunur)
- index.html                   : Yazarlar bandının (#koseYazilari) hemen altına RÖPORTAJLAR bandı
Mevcut dergi röportajlarına (/roportaj/<kisi>/) dokunmaz. Tekrar çalıştırılabilir.
"""
import html, json, os, re, sys
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys as _ads_sys
_ads_dir = os.path.dirname(os.path.abspath(__file__))
if _ads_dir not in _ads_sys.path:
    _ads_sys.path.append(_ads_dir)
from adsense import add_adsense, apply_site as apply_adsense
SITE = 'https://elitvizyon.net'
E = html.escape
SLUG_RE = re.compile(r'^[a-z0-9-]+$')
MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
TPL = os.path.join(ROOT, 'kose-yazilari', 'cedkan-b', 'gunumuzde-yapay-zekanin-artilari-ve-eksileri', 'index.html')
LIST_START, LIST_END = '<!-- YENI-ROPORTAJLAR:BASLA -->', '<!-- YENI-ROPORTAJLAR:BITIR -->'
HOME_START, HOME_END = '<!-- ANA-SAYFA-ROPORTAJLAR:BASLA -->', '<!-- ANA-SAYFA-ROPORTAJLAR:BITIR -->'


def tr_date(t):
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', str(t or ''))
    return f'{int(m.group(3))} {MONTHS[int(m.group(2)) - 1]} {m.group(1)}' if m else str(t or '')


def load(root=None):
    with open(os.path.join(root or ROOT, 'roportajlar.json'), encoding='utf-8') as f:
        data = json.load(f)
    out = []
    for x in data:
        if not SLUG_RE.match(x.get('slug', '')):
            raise SystemExit('geçersiz slug: %r' % x.get('slug'))
        out.append(x)
    out.sort(key=lambda x: x.get('tarih', ''), reverse=True)
    return out


def dims(rel):
    try:
        from PIL import Image
        return Image.open(os.path.join(ROOT, rel)).size
    except Exception:
        return None


def wh(rel):
    d = dims(rel)
    return f' width="{d[0]}" height="{d[1]}"' if d else ''


def url_of(x):
    return f"{SITE}/roportaj/{x['slug']}/"


def share_bar(tpl_share, title, url):
    s = tpl_share
    s = re.sub(r'data-url="[^"]*"', f'data-url="{url}"', s, count=1)
    t, u = quote(title, safe=''), quote(url, safe='')
    s = re.sub(r'href="https://wa\.me/\?text=[^"]*"', f'href="https://wa.me/?text={t}%20{u}"', s, count=1)
    s = re.sub(r'href="https://twitter\.com/intent/tweet\?[^"]*"', f'href="https://twitter.com/intent/tweet?text={t}&amp;url={u}"', s, count=1)
    s = re.sub(r'href="https://www\.facebook\.com/sharer/sharer\.php\?u=[^"]*"', f'href="https://www.facebook.com/sharer/sharer.php?u={u}"', s, count=1)
    return s


def render_article(x, tpl):
    url = url_of(x)
    path = f"/roportaj/{x['slug']}/"
    title, konuk, unvan = x['baslik'], x['konuk'], x.get('unvan', '')
    desc = x.get('ozet') or x.get('giris') or title
    kapak, foto = x['kapak'], x.get('foto') or x['kapak']
    alt = x.get('fotoAlt') or konuk
    kd, fd = dims(kapak), dims(foto)
    date = x.get('tarih', '')

    head_end = tpl.find('</head>')
    head = tpl[:head_end]
    body = tpl[head_end:]

    def meta(h, attr, key, val):
        pat = re.compile(r'(<meta ' + attr + r'="' + re.escape(key) + r'" content=")[^"]*(")')
        if not pat.search(h):
            raise SystemExit('şablonda yok: ' + key)
        return pat.sub(lambda m: m.group(1) + E(val, quote=True) + m.group(2), h)

    head = re.sub(r'<title>.*?</title>', f'<title>{E(title)} | Elit Vizyon Medya</title>', head, count=1, flags=re.S)
    head = meta(head, 'name', 'description', desc)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">', head, count=1)
    head = meta(head, 'property', 'og:title', title)
    head = meta(head, 'property', 'og:description', desc)
    head = meta(head, 'property', 'og:url', url)
    head = meta(head, 'property', 'og:image', SITE + '/' + kapak)
    if kd:
        head = meta(head, 'property', 'og:image:width', str(kd[0]))
        head = meta(head, 'property', 'og:image:height', str(kd[1]))
    head = meta(head, 'property', 'og:image:alt', alt)
    head = meta(head, 'property', 'article:published_time', date)
    head = meta(head, 'property', 'article:author', 'Elitvizyon')
    head = meta(head, 'property', 'article:section', 'Röportaj')
    head = meta(head, 'name', 'twitter:title', title)
    head = meta(head, 'name', 'twitter:description', desc)
    head = meta(head, 'name', 'twitter:image', SITE + '/' + kapak)

    art = {"@context": "https://schema.org", "@type": "Article", "headline": title, "description": desc,
           "image": [{"@type": "ImageObject", "url": SITE + '/' + kapak, **({"width": kd[0], "height": kd[1]} if kd else {})}],
           "author": {"@type": "Organization", "name": "Elitvizyon", "url": SITE + '/'},
           "contributor": {"@type": "Person", "name": konuk, **({"jobTitle": unvan} if unvan else {})},
           "publisher": {"@type": "NewsMediaOrganization", "name": "Elit Vizyon Medya", "url": SITE + '/',
                         "logo": {"@type": "ImageObject", "url": SITE + '/img/icon-512.png'}},
           "datePublished": date, "dateModified": x.get('guncelleme', date),
           "mainEntityOfPage": {"@type": "WebPage", "@id": url}, "url": url, "inLanguage": "tr-TR", "articleSection": "Röportaj"}
    crumb = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Ana Sayfa", "item": SITE + '/'},
        {"@type": "ListItem", "position": 2, "name": "Röportajlar", "item": SITE + '/roportaj/'},
        {"@type": "ListItem", "position": 3, "name": title, "item": url}]}
    lds = [json.dumps(art, ensure_ascii=False, separators=(',', ':')), json.dumps(crumb, ensure_ascii=False, separators=(',', ':'))]
    it = iter(lds)
    head = re.sub(r'(<script type="application/ld\+json">).*?(<\/script>)', lambda m: m.group(1) + next(it) + m.group(2), head, flags=re.S)
    extra_css = ('\n.rp-giris{font-size:1.12rem;line-height:1.75;color:#333;margin:0 0 1.1em}\n'
                 '.rp-qa h2{font-family:var(--cond);font-weight:800;font-size:1.5rem;line-height:1.2;margin:1.3em 0 .45em;color:var(--red);padding-left:14px;border-left:4px solid var(--red)}\n'
                 '.rp-qa h2 .qn{margin-right:.35em}\n'
                 '.rp-qa p{margin:0 0 1.05em}\n'
                 '.rp-note{margin:1.6em 0 .4em;padding:10px 14px;border-left:3px solid var(--red);background:#fbf3f3;font-style:italic;color:#333}\n'
                 '.rp-disc{margin:.4em 0 0;font-size:.86rem;line-height:1.5;color:var(--mut)}\n')
    head = head.replace('</style>', extra_css + '</style>', 1)

    m = re.search(r'<div class="share" id="shareBar".*?</button></div>', tpl, re.S)
    share = share_bar(m.group(0), title, url)

    qa = []
    for i, q in enumerate(x['sorular'], 1):
        qa.append(f'<h2><span class="qn">{i}.</span>{E(q["soru"])}</h2>')
        cevap = q['cevap'] if isinstance(q['cevap'], list) else [q['cevap']]
        for p in cevap:
            qa.append(f'<p>{E(p)}</p>')
    notes = ''
    if x.get('not'):
        notes += f'\n    <p class="rp-note">{E(x["not"])}</p>'
    if x.get('uyari'):
        notes += f'\n    <p class="rp-disc">{E(x["uyari"])}</p>'
    byline = E(konuk) + (f', {E(unvan)}' if unvan else '')
    main = f'''<main>
  <article class="wrap art ky rp-yeni">
    <a class="art-back" href="/roportaj/">‹ Tüm Röportajlar</a>
    <p class="ky-kicker">RÖPORTAJ</p>
    <h1>{E(title)}</h1>
    <div class="ky-author"><img src="/{foto}" alt="{E(alt, quote=True)}"{f' width="{fd[0]}" height="{fd[1]}"' if fd else ''} decoding="async"><div><div class="nm">{byline}</div><div class="kr">Röportaj: Elitvizyon</div><time datetime="{E(date)}">{E(tr_date(date))}</time></div></div>
    {share}
    <figure class="ky-fig"><img src="/{kapak}" alt="{E(alt, quote=True)}"{wh(kapak)} decoding="async"></figure>
    <div class="ky-body art-body rp-qa">
<p class="rp-giris">{E(x.get('giris', ''))}</p>
{chr(10).join(qa)}
    </div>{notes}
    <div class="ky-cta"><a class="ky-btn" href="/roportaj/">Tüm Röportajlar</a><a class="ky-btn alt" href="/">Ana Sayfa</a></div>
  </article>
</main>'''
    body = re.sub(r'<main>.*?</main>', lambda _: main, body, count=1, flags=re.S)
    body = body.replace('var id="kose-gunumuzde-yapay-zekanin-artilari-ve-eksileri";', f'var id="roportaj-{x["slug"]}";')
    body = body.replace('path:"/kose-yazilari/cedkan-b/gunumuzde-yapay-zekanin-artilari-ve-eksileri/"', f'path:"{path}"')
    out = os.path.join(ROOT, 'roportaj', x['slug'])
    os.makedirs(out, exist_ok=True)
    write(os.path.join(out, 'index.html'), head + body)
    return path


def write(p, s):
    s = add_adsense(p, s)
    old = open(p, encoding='utf-8').read() if os.path.isfile(p) else None
    if old != s:
        with open(p, 'w', encoding='utf-8') as f:
            f.write(s)
        print('yazıldı:', os.path.relpath(p, ROOT))


def set_marked(doc, start, end, content, anchor_re, before=True):
    blk = start + content + end
    if start in doc:
        a = doc.find(start); b = doc.find(end, a) + len(end)
        return doc[:a] + blk + doc[b:]
    m = re.search(anchor_re, doc, re.S)
    if not m:
        raise SystemExit('yer bulunamadı: ' + anchor_re)
    pos = m.start() if before else m.end()
    return doc[:pos] + blk + '\n' + doc[pos:] if before else doc[:pos] + '\n' + blk + doc[pos:]


def render_list(items):
    p = os.path.join(ROOT, 'roportaj', 'index.html')
    doc = open(p, encoding='utf-8').read()
    cards = []
    for x in items:
        kapak = x['kapak']
        cards.append(f'<a class="rp-card" href="/roportaj/{x["slug"]}/"><span class="rp-ph"><img src="/{kapak}" alt="{E(x.get("fotoAlt") or x["konuk"], quote=True)}"{wh(kapak)} loading="lazy" decoding="async"></span>'
                     f'<span class="rp-tx"><span class="rp-rl">{E(x["konuk"])}{" · " + E(x["unvan"]) if x.get("unvan") else ""}</span><h3>{E(x["baslik"])}</h3>'
                     f'<p>{E(x.get("ozet") or "")}</p><span class="rp-go">Röportajı oku →</span></span></a>')
    content = ('\n    <h2 class="rp-name" style="font-size:clamp(1.6rem,4vw,2.2rem);margin:6px 0 14px">Yeni Röportajlar</h2>\n'
               '    <div class="rp-grid three" id="yeniRoportajlar">' + ''.join(cards) + '</div>\n'
               '    <h2 class="rp-name" style="font-size:clamp(1.6rem,4vw,2.2rem);margin:34px 0 14px">Dergi Röportajları</h2>\n    ')
    new = set_marked(doc, LIST_START, LIST_END, content, r'<div class="rp-grid three">')
    write(p, new)


def home_card(x, root=None):
    root = root or ROOT
    foto = x.get('foto') or ''
    if foto and os.path.isfile(os.path.join(root, foto)):
        ph = f'<img src="/{foto}" alt="{E(x.get("fotoAlt") or x["konuk"], quote=True)}" width="96" height="96" loading="lazy" decoding="async">'
    else:
        ph = '<span class="yz-ini" aria-hidden="true">' + E(x['konuk'][:1]) + '</span>'
    s = f'<a class="yz-card" href="/roportaj/{x["slug"]}/"><span class="yz-ph">' + ph + '</span>'
    s += '<span class="yz-name">' + E(x['konuk']) + '</span>'
    if x.get('unvan'):
        s += '<span class="yz-role">' + E(x['unvan']) + '</span>'
    s += '<b class="yz-title">' + E(x['baslik']) + '</b></a>'
    return s


def render_home(items, root=None):
    """Ana sayfada Yazarlar bandının hemen altına RÖPORTAJLAR bandı (aynı görünüm)."""
    root = root or ROOT
    p = os.path.join(root, 'index.html')
    doc = open(p, encoding='utf-8').read()
    if not items:
        return
    sec = ('\n  <section class="wrap yz" id="roportajlarBant" aria-label="Röportajlar">\n'
           '    <div class="yz-hd"><span class="yz-bar" aria-hidden="true"></span><h2 class="yz-h"><a href="/roportaj/">RÖPORTAJLAR</a></h2><span class="yz-line" aria-hidden="true"></span><a class="yz-all" href="/roportaj/">Tüm Röportajlar ›</a></div>\n'
           '    <div class="yz-track" id="roportajHome">' + ''.join(home_card(x, root) for x in items) + '</div>\n'
           '  </section>\n')
    if HOME_START in doc:
        a = doc.find(HOME_START); b = doc.find(HOME_END, a) + len(HOME_END)
        new = doc[:a] + HOME_START + sec + HOME_END + doc[b:]
    else:
        m = re.search(r'<section class="wrap yz" id="koseYazilari"[^>]*>.*?</section>', doc, re.S)
        if not m:
            print('Yazarlar bandı bulunamadı, röportaj bandı eklenmedi.'); return
        new = doc[:m.end()] + '\n' + HOME_START + sec + HOME_END + doc[m.end():]
    if new != doc:
        with open(p, 'w', encoding='utf-8') as f:
            f.write(new)
        print('yazıldı: index.html (Röportajlar bandı)')


def main():
    items = load()
    tpl = open(TPL, encoding='utf-8').read()
    for x in items:
        render_article(x, tpl)
    render_list(items)
    render_home(items)


if __name__ == '__main__':
    main()
