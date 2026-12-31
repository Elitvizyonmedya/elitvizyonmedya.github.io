# -*- coding: utf-8 -*-
"""WEB-129: Haberdeki tanınmış kişi için Wikimedia Commons'tan özgür lisanslı fotoğraf.
Yalnızca kamu malı / CC0 / CC BY / CC BY-SA. Ajans fotoğrafı kullanılmaz, yüz değiştirilmez."""
import json, os, re, io, time, urllib.request, urllib.parse, html

UA = 'ElitvizyonBot/1.0 (https://elitvizyon.net; info@elitvizyonmedya.com)'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KISI_DIR = os.path.join(ROOT, 'img', 'kisi')
MAP_PATH = os.path.join(KISI_DIR, 'map.json')
OK_LIC = ('public domain', 'cc0', 'pd', 'cc by 4.0', 'cc by 3.0', 'cc by 2.0', 'cc by-sa 4.0', 'cc by-sa 3.0', 'cc by-sa 2.0', 'cc by-sa 2.5', 'cc by 2.5')

def _get(url, timeout=6):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    return urllib.request.urlopen(req, timeout=timeout).read()

def _api(base, params):
    params = dict(params, format='json')
    u = base + '?' + urllib.parse.urlencode(params)
    for a in range(3):
        try:
            return json.loads(_get(u).decode('utf-8'))
        except Exception:
            time.sleep(1.5)
    return {}

def load_map():
    try:
        return json.load(open(MAP_PATH, encoding='utf-8'))
    except Exception:
        return {'names': {}, 'people': {}}

def save_map(m):
    os.makedirs(KISI_DIR, exist_ok=True)
    tmp = MAP_PATH + '.tmp'
    json.dump(m, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    os.replace(tmp, MAP_PATH)

def norm(s):
    s = str(s or '').replace('İ', 'i').replace('I', 'ı').lower().replace('\u0307', '')
    s = s.replace('’', "'").replace('`', "'")
    s = s.split("'")[0]
    return re.sub(r'\s+', ' ', s).strip()

CAP = r"[A-ZÇĞİÖŞÜ][a-zçğıöşüâîû\.]*"
NAME_RE = re.compile(CAP + r"(?:\s+" + CAP + r"){0,3}")
STOP = set('''Türkiye Türkiyede Türkiyenin İstanbul Ankarada Ankara İzmir Cumhurbaşkanı Bakan Bakanı Bakanlığı Başkanı Başkanlığı Son Dakika Yeni Yıl Yılında Yılın Galata Köprüsü Galatasaray Fenerbahçe Beşiktaş Trabzonspor Süper Lig Milli Takım Avrupa Birliği Birleşmiş Milletler ABD Amerika Birleşik Devletleri Rusya Ukrayna İsrail İran Çin Japonya Yunanistan Suriye Irak Almanya Fransa İngiltere İtalya İspanya Gazze Filistin Lübnan Küba Kuzey Kore Güney Kore Dünya Gündem Ekonomi Spor Teknoloji Magazin Son Resmi Gazete TBMM Meclis AK Ak Parti CHP MHP İçişleri Dışişleri Milli Savunma Sağlık Bakanlığı Adalet MSB TSK NATO AB BM Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi Pazar Anadolu Efes Türk Türk Dil Kurumu Kızılay AFAD Kandilli Boğaziçi Valiliği Emniyet Jandarma Belediye Büyükşehir Oscar Altın Koç Holding Borsa İstanbul Merkez Bankası Hürmüz Boğazı Karadeniz Akdeniz Ege Marmara Van Ağrı Kars Ordu Samsun Trabzon Antalya Bursa Konya Adana Mersin Gaziantep Diyarbakır Şanlıurfa Hatay Muğla Aydın Balıkesir Eskişehir Kocaeli Sakarya Tekirdağ Edirne Çanakkale Erzurum Erzincan Malatya Elazığ Sivas Tokat Çorum Kastamonu Bolu Düzce Zonguldak Rize Artvin Giresun Sinop Çankırı Kırıkkale Kırşehir Nevşehir Niğde Aksaray Karaman Kütahya Uşak Afyonkarahisar Isparta Burdur Denizli Manisa Yalova Bilecik Kırklareli Bartın Karabük Ardahan Iğdır Kars Bayburt Gümüşhane Tunceli Bingöl Muş Bitlis Siirt Şırnak Hakkari Batman Mardin Kilis Osmaniye Kahramanmaraş Adıyaman Yozgat Amasya Çekmeköy Pendik Beyoğlu Arnavutköy Beylikdüzü Esenyurt Kadıköy Üsküdar Şişli Beşiktaş Sarıyer Bakırköy Bahçelievler Başakşehir Esenler Güngören Bayrampaşa Zeytinburnu Fatih Eyüpsultan Beykoz Kartal Maltepe Ataşehir Ümraniye Sancaktepe Sultanbeyli Tuzla Şile Çatalca Silivri Büyükçekmece Avcılar Eminönü Taksim Galata Kremlin Beyaz Saray Pentagon Nobel Grammy O Ses Türkiye Survivor Google Microsoft Apple Samsung OpenAI Meta SpaceX Tesla Amazon Netflix WhatsApp Instagram Youtube Twitter ChatGPT Gemini Claude X Snapchat Turkcell Türk Telekom Vodafone THY Türk Hava Yolları TÜBİTAK TÜRKSAT ASELSAN Baykar Bayraktar TUSAŞ Roketsan'''.split())

ROLE_WORDS = {'bakan', 'bakanı', 'yardımcısı', 'cumhurbaşkanı', 'başkan', 'başkanı', 'lideri', 'genel', 'milletvekili', 'vali', 'vali̇si', 'valisi', 'ceo', 'ceo’su', 'oyuncu', 'futbolcu', 'teknik', 'direktör', 'direktörü', 'başbakan', 'başbakanı', 'prof', 'dr', 'sayın'}


def candidates(title):
    t = str(title or '').replace('’', "'").replace('`', "'").replace('-', ' ')
    out = []
    for m in NAME_RE.finditer(t):
        words = m.group(0).split()
        # kesme işaretinden sonrasını at (Erdoğan'dan -> Erdoğan)
        cleaned = []
        for w in words:
            w2 = w.split("'")[0]
            cleaned.append(w2)
            if "'" in w:
                break
        # baştaki/sondaki stop kelimeleri at
        while cleaned and (cleaned[0] in STOP or len(cleaned[0]) < 2):
            cleaned.pop(0)
        while cleaned and (cleaned[-1] in STOP or len(cleaned[-1]) < 2):
            cleaned.pop()
        if len(cleaned) >= 2 and not any(w in STOP for w in cleaned):
            name = ' '.join(cleaned)
            if name not in out:
                out.append(name)
        elif len(cleaned) == 1 and len(cleaned[0]) >= 4 and cleaned[0] not in STOP:
            # tek isim: sadece bilinen kişiler haritasında varsa kullanılır
            if cleaned[0] not in out:
                out.append(cleaned[0])
    # uzun aday önce; ek büyük harfli kelimeler yapışmışsa 2+ kelimelik alt parçalar da denenir
    exp = []
    for name in out:
        if name not in exp:
            exp.append(name)
    for name in out:
        ws = name.split()
        if len(ws) >= 3:
            for L in range(len(ws) - 1, 1, -1):
                for st in range(0, len(ws) - L + 1):
                    sub = ' '.join(ws[st:st + L])
                    if sub not in exp:
                        exp.append(sub)
    return exp

def _strip(s):
    s = re.sub(r'<[^>]+>', '', str(s or ''))
    return html.unescape(s).strip()

def lookup(name, m):
    """İsim -> kişi kaydı (veya None). Sonuç haritaya yazılır."""
    key = norm(name)
    if key in m['names']:
        pid = m['names'][key]
        return m['people'].get(pid) if pid else None
    # tek kelimelik isimler için yalnızca daha önce kaydedilmiş kişiler
    if ' ' not in key:
        return None
    res = None
    for lang in ('tr', 'en'):
        d = _api(f'https://{lang}.wikipedia.org/w/api.php', {'action': 'query', 'titles': name, 'prop': 'pageimages|pageprops', 'piprop': 'name', 'redirects': 1})
        pages = (d.get('query') or {}).get('pages') or {}
        for p in pages.values():
            if 'missing' in p or 'pageimage' not in p:
                continue
            qid = (p.get('pageprops') or {}).get('wikibase_item')
            if not qid:
                continue
            wd = _api('https://www.wikidata.org/w/api.php', {'action': 'wbgetentities', 'ids': qid, 'props': 'claims'})
            claims = ((wd.get('entities') or {}).get(qid) or {}).get('claims') or {}
            inst = [c['mainsnak'].get('datavalue', {}).get('value', {}).get('id') for c in claims.get('P31', [])]
            if 'Q5' not in inst:
                continue
            fname = p['pageimage']
            cm = _api('https://commons.wikimedia.org/w/api.php', {'action': 'query', 'titles': 'File:' + fname, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|size', 'iiurlwidth': 1000})
            for cp in ((cm.get('query') or {}).get('pages') or {}).values():
                ii = (cp.get('imageinfo') or [{}])[0]
                md = ii.get('extmetadata') or {}
                lic = _strip(md.get('LicenseShortName', {}).get('value', ''))
                if not any(lic.lower() == k or lic.lower().startswith(k + ' ') for k in OK_LIC):
                    continue
                artist = _strip(md.get('Artist', {}).get('value', ''))[:80]
                res = {'qid': qid, 'name': p.get('title') or name, 'file': fname, 'license': lic,
                       'artist': artist, 'url': (ii.get('thumburl') or ii.get('url') or '').split('?')[0],
                       'page': 'https://commons.wikimedia.org/wiki/File:' + urllib.parse.quote(fname.replace(' ', '_'))}
            if res:
                break
        if res:
            break
    if not res:
        m['names'][key] = None
        return None
    pid = res['qid']
    if pid not in m['people']:
        slug = re.sub(r'[^a-z0-9]+', '-', _translit(norm(res['name'])).replace('ı', 'i').replace('ş', 's').replace('ğ', 'g').replace('ç', 'c').replace('ö', 'o').replace('ü', 'u')).strip('-')
        res['slug'] = slug
        ok = make_image(res)
        if not ok:
            m['names'][key] = None
            return None
        m['people'][pid] = res
    m['names'][key] = pid
    m['names'][norm(res['name'])] = pid
    return m['people'][pid]

def make_image(res):
    """Portreyi 1200x675 kapak yapar: bulanık arka plan + ortada tam portre (yüz değiştirilmez, kırpılmaz)."""
    from PIL import Image, ImageFilter, ImageEnhance
    try:
        data = _get(res['url'], 60)
        im = Image.open(io.BytesIO(data)).convert('RGB')
    except Exception as e:
        print('kisi indirilemedi', res.get('name'), e)
        return False
    W, H = 1200, 675
    bg = im.copy()
    bw, bh = bg.size
    if bw / bh > W / H:
        nw = int(bh * W / H); bg = bg.crop(((bw - nw) // 2, 0, (bw - nw) // 2 + nw, bh))
    else:
        nh = int(bw * H / W); bg = bg.crop((0, (bh - nh) // 2, bw, (bh - nh) // 2 + nh))
    bg = bg.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(28))
    bg = ImageEnhance.Brightness(bg).enhance(0.75)
    fg = im.copy()
    fg.thumbnail((int(H * 1.25), H), Image.LANCZOS)
    bg.paste(fg, ((W - fg.size[0]) // 2, (H - fg.size[1]) // 2))
    os.makedirs(KISI_DIR, exist_ok=True)
    bg.save(os.path.join(KISI_DIR, res['slug'] + '.webp'), 'WEBP', quality=80, method=6)
    return True

def _translit(x):
    import unicodedata
    x = x.replace('ı', 'i').replace('ş', 's').replace('ğ', 'g').replace('ç', 'c').replace('ö', 'o').replace('ü', 'u')
    return ''.join(c for c in unicodedata.normalize('NFKD', x) if not unicodedata.combining(c))


def credit(res):
    lic = res.get('license') or ''
    if lic.lower().startswith('cc by'):
        a = res.get('artist') or 'Wikimedia Commons'
        return f"Fotoğraf: {a} / Wikimedia Commons, {lic}"
    return ''

def person_for(title, m=None, allow_fetch=True):
    own = m is None
    if own:
        m = load_map()
    found = None
    for c in candidates(title):
        key = norm(c)
        if not m['names'].get(key) and ' ' in key:
            # "Yardımcısı Yılmaz", "Bakan Bolat" gibi unvan + soyadı: soyadı bilinen tekil takma adsa kullan
            ws = key.split()
            if len(ws) == 2 and ws[0] in ROLE_WORDS and ws[1] in m['names'] and ' ' not in ws[1]:
                key = ws[1]
        if key in m['names']:
            pid = m['names'][key]
            if pid and pid in m['people']:
                found = m['people'][pid]; break
            continue
        if not allow_fetch or ' ' not in key:
            continue
        r = lookup(c, m)
        if r:
            found = r; break
    if own:
        save_map(m)
    return found
