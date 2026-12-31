#!/usr/bin/env python3
"""biyografiler.json'daki biyografilerden sayfaları üretir (Röportajlar bölümü düzeninde).

Kullanım (site kökünde):  python3 scripts/build_biyografi.py
- /biyografi/<slug>/index.html : her kişi için biyografi sayfası
- /biyografi/index.html        : kategori filtreli liste sayfası
- index.html                   : RÖPORTAJLAR bandının hemen altına BİYOGRAFİLER bandı (işaretler arasında)
- index.html                   : yan menüye Biyografiler bağlantısı (Röportajlar'dan sonra)
Tekrar çalıştırılabilir.
"""
import html, json, os, re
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
TPL = os.path.join(ROOT, 'roportaj', 'melisa', 'index.html')
HOME_START, HOME_END = '<!-- ANA-SAYFA-BIYOGRAFILER:BASLA -->', '<!-- ANA-SAYFA-BIYOGRAFILER:BITIR -->'
KATS = [('sanatcilar', 'Sanatçılar'), ('siyasetciler', 'Siyasetçiler'), ('usta-isimler', 'Usta İsimler')]
KAT_TEKIL = {'sanatcilar': 'Sanatçı', 'siyasetciler': 'Siyasetçi', 'usta-isimler': 'Usta İsim'}
ORDER = ['sezen-aksu', 'melike-sahin', 'mabel-matiz', 'cem-adrian', 'numan-kurtulmus', 'devlet-bahceli', 'ozgur-ozel', 'kayahan', 'baris-manco', 'tarik-akan']

CSS = '''
.by-kat{display:inline-block;background:var(--red);color:#fff;font-family:var(--cond);font-weight:800;font-size:1.05rem;letter-spacing:.06em;padding:2px 12px 1px;margin:0 0 10px}
.by-top{display:grid;gap:18px;margin:0 0 22px}
@media (min-width:760px){.by-top{grid-template-columns:minmax(0,340px) minmax(0,1fr);align-items:start}}
.by-fig{margin:0}
.by-fig img{display:block;width:100%;max-width:420px;height:auto;border-radius:8px;box-shadow:0 6px 22px rgba(0,0,0,.14);margin:0 auto}
.by-fig figcaption,.by-credit{font-size:.78rem;line-height:1.45;color:var(--mut);margin-top:6px;text-align:center}
.by-fig figcaption a{color:var(--mut);text-decoration:underline}
.by-box{border:1px solid var(--line);border-top:4px solid var(--red);border-radius:6px;background:#fff;padding:12px 14px}
.by-box h2{font-family:var(--cond);font-weight:800;font-size:1.35rem;margin:0 0 8px;color:var(--ink);letter-spacing:.03em}
.by-box dl{margin:0;display:grid;grid-template-columns:minmax(90px,34%) minmax(0,1fr);gap:6px 10px;font-size:.95rem;line-height:1.45}
.by-box dt{font-weight:700;color:var(--red)}
.by-box dd{margin:0;color:#222}
.by-giris{font-size:1.14rem;line-height:1.75;color:#222;font-weight:500}
.by-body h2{color:var(--red);padding-left:14px;border-left:4px solid var(--red)}
.by-rel{margin:26px 0 6px;padding:12px 14px;border:1px solid var(--line);border-left:4px solid var(--red);border-radius:6px;background:#fff}
.by-rel h2{font-family:var(--cond);font-weight:800;font-size:1.3rem;margin:0 0 6px;color:var(--ink)}
.by-rel ul{margin:0;padding-left:18px}
.by-rel li{margin:4px 0}
.by-rel a{color:var(--red);font-weight:600}
.by-nav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.by-nav button{border:2px solid var(--red);background:#fff;color:var(--red);border-radius:999px;padding:6px 16px;font-weight:700;font-size:.92rem;cursor:pointer}
.by-nav button[aria-pressed="true"]{background:var(--red);color:#fff}
.by-grid{display:grid;gap:14px;grid-template-columns:1fr 1fr}
@media (min-width:760px){.by-grid{grid-template-columns:repeat(3,1fr)}}
@media (min-width:1040px){.by-grid{grid-template-columns:repeat(5,1fr)}}
.by-card{display:flex;flex-direction:column;background:#fff;border:1px solid var(--line);border-radius:8px;overflow:hidden;color:inherit}
.by-card:hover{border-color:var(--red)}
.by-card img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover;object-position:top center;background:#f4efe2}
.by-card .tx{padding:8px 10px 10px}
.by-card .kt{display:block;color:var(--red);font-weight:700;font-size:.78rem;letter-spacing:.04em;text-transform:uppercase}
.by-card b{display:block;font-family:var(--cond);font-weight:800;font-size:1.3rem;line-height:1.1;color:var(--ink);margin-top:2px}
.by-card .un{display:block;color:var(--mut);font-size:.82rem;margin-top:3px}
.by-lead{color:#444;margin:0 0 16px}
'''


def load(root=None):
    with open(os.path.join(root or ROOT, 'biyografiler.json'), encoding='utf-8') as f:
        data = json.load(f)
    for x in data:
        if not SLUG_RE.match(x.get('slug', '')):
            raise SystemExit('geçersiz slug: %r' % x.get('slug'))
    data.sort(key=lambda x: ORDER.index(x['slug']) if x['slug'] in ORDER else 99)
    return data


def write(p, s):
    s = add_adsense(p, s)
    old = open(p, encoding='utf-8').read() if os.path.isfile(p) else None
    if old != s:
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w', encoding='utf-8') as f:
            f.write(s)
        print('yazıldı:', os.path.relpath(p, ROOT))


def kat_adi(k):
    return dict(KATS).get(k, k)


def alt_of(x):
    return 'Elitvizyon Biyografiler görseli: ' + x['ad'] if x.get('kart') else x['ad']


def credit_html(x):
    f = x.get('fotoBilgi')
    if not f:
        return ''
    lic = f['lisans']
    lic_html = f'<a href="{E(f["lisansUrl"], quote=True)}" target="_blank" rel="noopener noreferrer license">{E(lic)}</a>' if f.get('lisansUrl') else E(lic)
    return (f'<figcaption>Fotoğraf: <a href="{E(f["sayfa"], quote=True)}" target="_blank" rel="noopener noreferrer">{E(f["yazar"])}</a>, '
            f'Wikimedia Commons, {lic_html}{", kırpılmıştır" if f.get('kirpildi', True) else ''}</figcaption>')


def person_ld(x, url):
    p = {"@type": "Person", "name": x['ad'], "url": url, "description": x['ozet']}
    if x.get('tamAd') and x['tamAd'] != x['ad']:
        p["alternateName" if x['kategori'] != 'siyasetciler' else "name"] = x['tamAd'] if x['kategori'] == 'siyasetciler' else x['tamAd']
        if x['kategori'] == 'siyasetciler':
            p["name"] = x['ad']
    p["image"] = SITE + f"/biyografi/{x['slug']}/foto.webp"
    for k, v in x['bilgi']:
        if k == 'Doğum':
            p["birthDate"] = x.get('dogumISO') or v
            yer = v.split(', ', 1)
            if len(yer) == 2:
                p["birthPlace"] = {"@type": "Place", "name": yer[1]}
        elif k == 'Ölüm':
            p["deathDate"] = x.get('olumISO') or v
        elif k == 'Meslek':
            p["jobTitle"] = v
    if x.get('parti'):
        p["memberOf"] = {"@type": "Organization", "name": x['parti']}
    return p


def page_shell(tpl, title, desc, url, img, img_alt, og_type, lds, main, vid):
    head_end = tpl.find('</head>')
    head, body = tpl[:head_end], tpl[head_end:]

    def meta(h, attr, key, val):
        pat = re.compile(r'(<meta ' + attr + r'="' + re.escape(key) + r'" content=")[^"]*(")')
        if not pat.search(h):
            raise SystemExit('şablonda yok: ' + key)
        return pat.sub(lambda m: m.group(1) + E(val, quote=True) + m.group(2), h)

    head = re.sub(r'<title>.*?</title>', f'<title>{E(title)} | Elit Vizyon Medya</title>', head, count=1, flags=re.S)
    head = meta(head, 'name', 'description', desc)
    head = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">', head, count=1)
    head = meta(head, 'property', 'og:type', og_type)
    head = meta(head, 'property', 'og:title', title)
    head = meta(head, 'property', 'og:description', desc)
    head = meta(head, 'property', 'og:url', url)
    head = meta(head, 'property', 'og:image', img)
    head = meta(head, 'property', 'og:image:width', '640')
    head = meta(head, 'property', 'og:image:height', '800')
    head = meta(head, 'property', 'og:image:alt', img_alt)
    head = meta(head, 'property', 'article:section', 'Biyografi')
    head = re.sub(r'\s*<meta property="article:published_time"[^>]*>', '', head)
    head = meta(head, 'name', 'twitter:title', title)
    head = meta(head, 'name', 'twitter:description', desc)
    head = meta(head, 'name', 'twitter:image', img)
    head = head.replace('</style>', CSS + '</style>', 1)
    it = iter([json.dumps(d, ensure_ascii=False, separators=(',', ':')) for d in lds])
    head = re.sub(r'(<script type="application/ld\+json">).*?(</script>)', lambda m: m.group(1) + next(it) + m.group(2), head, flags=re.S)
    body = re.sub(r'<main>.*?</main>', lambda _: main, body, count=1, flags=re.S)
    body = body.replace('var id="roportaj-melisa";', f'var id="{vid}";')
    body = body.replace('path:"/roportaj/melisa/"', f'path:"{url[len(SITE):]}"')
    return head + body


def share_bar(tpl, title, url):
    m = re.search(r'<div class="share" id="shareBar".*?</button></div>', tpl, re.S)
    s = m.group(0)
    s = re.sub(r'data-url="[^"]*"', f'data-url="{url}"', s, count=1)
    s = re.sub(r'aria-label="Röportajı paylaş"', 'aria-label="Biyografiyi paylaş"', s, count=1)
    t, u = quote(title, safe=''), quote(url, safe='')
    s = re.sub(r'href="https://wa\.me/\?text=[^"]*"', f'href="https://wa.me/?text={t}%20{u}"', s, count=1)
    s = re.sub(r'href="https://twitter\.com/intent/tweet\?[^"]*"', f'href="https://twitter.com/intent/tweet?text={t}&amp;url={u}"', s, count=1)
    s = re.sub(r'href="https://www\.facebook\.com/sharer/sharer\.php\?u=[^"]*"', f'href="https://www.facebook.com/sharer/sharer.php?u={u}"', s, count=1)
    return s


def render_person(x, tpl):
    url = f"{SITE}/biyografi/{x['slug']}/"
    title = f"{x['ad']} Kimdir? Hayatı ve Biyografisi"
    desc = x['ozet']
    img = SITE + f"/biyografi/{x['slug']}/foto.webp"
    kat = kat_adi(x['kategori'])
    secs = []
    for b in x['bolumler']:
        secs.append(f'<h2>{E(b["baslik"])}</h2>')
        secs += [f'<p>{E(p)}</p>' for p in b['paragraflar']]
    rows = ''.join(f'<dt>{E(k)}</dt><dd>{E(v)}</dd>' for k, v in x['bilgi'])
    rel = ''
    if x.get('ilgili'):
        rel = ('\n    <div class="by-rel"><h2>İlgili içerikler</h2><ul>' +
               ''.join(f'<li><a href="{E(r["href"], quote=True)}">{E(r["baslik"])}</a></li>' for r in x['ilgili']) + '</ul></div>')
    others = [o for o in x.get('_others', [])]
    more = ''
    if others:
        more = ('\n    <div class="by-rel"><h2>Diğer biyografiler</h2><ul>' +
                ''.join(f'<li><a href="/biyografi/{o["slug"]}/">{E(o["ad"])}</a> · {E(o["unvan"])}</li>' for o in others) + '</ul></div>')
    main = f'''<main>
  <article class="wrap art ky by-sayfa">
    <a class="art-back" href="/biyografi/">‹ Tüm Biyografiler</a>
    <p class="by-kat">BİYOGRAFİ · {E(kat.upper().replace('I', 'I'))}</p>
    <h1>{E(x['ad'])}</h1>
    <p class="rp-role">{E(x['unvan'])}</p>
    {share_bar(tpl, title, url)}
    <div class="by-top">
      <figure class="by-fig"><img src="/biyografi/{x['slug']}/foto.webp" alt="{E(alt_of(x), quote=True)}" width="640" height="800" decoding="async">{credit_html(x)}</figure>
      <aside class="by-box" aria-label="Künye"><h2>KÜNYE</h2><dl>{rows}</dl></aside>
    </div>
    <div class="ky-body art-body by-body">
<p class="by-giris">{E(x['giris'])}</p>
{chr(10).join(secs)}
    </div>{rel}{more}
    <div class="ky-cta"><a class="ky-btn" href="/biyografi/">Tüm Biyografiler</a><a class="ky-btn alt" href="/">Ana Sayfa</a></div>
  </article>
</main>'''
    prof = {"@context": "https://schema.org", "@type": "ProfilePage", "name": title, "description": desc, "url": url,
            "inLanguage": "tr-TR", "mainEntity": person_ld(x, url),
            "publisher": {"@type": "NewsMediaOrganization", "name": "Elit Vizyon Medya", "url": SITE + '/'}}
    crumb = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Ana Sayfa", "item": SITE + '/'},
        {"@type": "ListItem", "position": 2, "name": "Biyografiler", "item": SITE + '/biyografi/'},
        {"@type": "ListItem", "position": 3, "name": x['ad'], "item": url}]}
    out = page_shell(tpl, title, desc, url, img, alt_of(x), 'profile', [prof, crumb], main, 'biyografi-' + x['slug'])
    write(os.path.join(ROOT, 'biyografi', x['slug'], 'index.html'), out)


def render_list(items, tpl):
    url = SITE + '/biyografi/'
    title = 'Biyografiler: Sanatçılar, Siyasetçiler ve Usta İsimler'
    desc = 'Sanatçılar, siyasetçiler ve aramızdan ayrılan usta isimler için Elitvizyon\'un kendi kalemiyle hazırladığı biyografiler: hayat hikâyeleri, dönüm noktaları ve künye bilgileri.'
    btns = '<button type="button" data-kat="hepsi" aria-pressed="true">Hepsi</button>' + ''.join(
        f'<button type="button" data-kat="{k}" aria-pressed="false">{E(a)}</button>' for k, a in KATS)
    cards = ''.join(
        f'<a class="by-card" data-kat="{x["kategori"]}" href="/biyografi/{x["slug"]}/"><img src="/biyografi/{x["slug"]}/foto.webp" alt="{E(alt_of(x), quote=True)}" width="640" height="800" loading="lazy" decoding="async">'
        f'<span class="tx"><span class="kt">{E(kat_adi(x["kategori"]))}</span><b>{E(x["ad"])}</b><span class="un">{E(x["unvan"])}</span></span></a>' for x in items)
    js = '''<script>(function(){var nav=document.getElementById('byFiltre');if(!nav)return;var cards=[].slice.call(document.querySelectorAll('#byGrid .by-card'));
function uygula(k){[].forEach.call(nav.querySelectorAll('button'),function(b){b.setAttribute('aria-pressed',b.getAttribute('data-kat')===k?'true':'false');});cards.forEach(function(c){c.hidden=(k!=='hepsi'&&c.getAttribute('data-kat')!==k);});}
nav.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var k=b.getAttribute('data-kat');uygula(k);try{history.replaceState(null,'',k==='hepsi'?location.pathname:'#'+k);}catch(_){}});
var h=(location.hash||'').slice(1);if(nav.querySelector('button[data-kat="'+h+'"]'))uygula(h);})();</script>'''
    main = f'''<main>
  <section class="wrap art ky">
    <p class="by-kat">BİYOGRAFİLER</p>
    <h1>Biyografiler</h1>
    <p class="by-lead">{E(desc)}</p>
    <div class="by-nav" id="byFiltre" role="group" aria-label="Kategori seçin">{btns}</div>
    <div class="by-grid" id="byGrid">{cards}</div>
  </section>
</main>
{js}'''
    coll = {"@context": "https://schema.org", "@type": "CollectionPage", "name": title, "description": desc, "url": url, "inLanguage": "tr-TR",
            "mainEntity": {"@type": "ItemList", "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": x['ad'], "url": f"{SITE}/biyografi/{x['slug']}/"} for i, x in enumerate(items)]}}
    crumb = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Ana Sayfa", "item": SITE + '/'},
        {"@type": "ListItem", "position": 2, "name": "Biyografiler", "item": url}]}
    img = SITE + '/biyografi/sezen-aksu/foto.webp'
    out = page_shell(tpl, title, desc, url, img, 'Elitvizyon Biyografiler', 'website', [coll, crumb], main, 'biyografi')
    write(os.path.join(ROOT, 'biyografi', 'index.html'), out)


def home_card(x):
    return (f'<a class="yz-card" href="/biyografi/{x["slug"]}/"><span class="yz-ph"><img src="/biyografi/{x["slug"]}/kare.webp" alt="{E(alt_of(x), quote=True)}" width="320" height="320" loading="lazy" decoding="async"></span>'
            f'<span class="yz-name">{E(x["ad"])}</span><span class="yz-role">{E(x["unvan"])}</span><b class="yz-title">{E(kat_adi(x["kategori"]))} · Biyografi</b></a>')


def render_home(items=None, root=None):
    """Ana sayfada RÖPORTAJLAR bandının hemen altına BİYOGRAFİLER bandı ve yan menüye bağlantı."""
    root = root or ROOT
    if items is None:
        if not os.path.isfile(os.path.join(root, 'biyografiler.json')):
            return
        items = load(root)
    p = os.path.join(root, 'index.html')
    doc = open(p, encoding='utf-8').read()
    sec = ('\n  <section class="wrap yz" id="biyografilerBant" aria-label="Biyografiler">\n'
           '    <div class="yz-hd"><span class="yz-bar" aria-hidden="true"></span><h2 class="yz-h"><a href="/biyografi/">BİYOGRAFİLER</a></h2><span class="yz-line" aria-hidden="true"></span><a class="yz-all" href="/biyografi/">Tüm Biyografiler ›</a></div>\n'
           '    <div class="yz-track" id="biyografiHome">' + ''.join(home_card(x) for x in items) + '</div>\n'
           '  </section>\n')
    new = doc
    if HOME_START in new:
        a = new.find(HOME_START); b = new.find(HOME_END, a) + len(HOME_END)
        new = new[:a] + HOME_START + sec + HOME_END + new[b:]
    else:
        m = re.search(r'<!-- ANA-SAYFA-ROPORTAJLAR:BITIR -->', new)
        if not m:
            m = re.search(r'<section class="wrap yz" id="koseYazilari"[^>]*>.*?</section>', new, re.S)
        if not m:
            print('Röportajlar bandı bulunamadı, biyografi bandı eklenmedi.')
        else:
            new = new[:m.end()] + '\n' + HOME_START + sec + HOME_END + new[m.end():]
    menu_old = '<a href="/roportaj/">Röportajlar</a><a href="#/elitx">ElitX</a>'
    if '<a href="/biyografi/">Biyografiler</a>' not in new and menu_old in new:
        new = new.replace(menu_old, '<a href="/roportaj/">Röportajlar</a><a href="/biyografi/">Biyografiler</a><a href="#/elitx">ElitX</a>', 1)
    if new != doc:
        with open(p, 'w', encoding='utf-8') as f:
            f.write(new)
        print('yazıldı: index.html (Biyografiler bandı/menü)')


def main():
    items = load()
    tpl = open(TPL, encoding='utf-8').read()
    for i, x in enumerate(items):
        x['_others'] = [o for o in items if o['slug'] != x['slug']][:4]
        render_person(x, tpl)
    render_list(items, tpl)
    render_home(items)


if __name__ == '__main__':
    main()
