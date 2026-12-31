# -*- coding: utf-8 -*-
"""WEB-129: Haber görseli konu sınıflandırıcı.

Başlık (ağırlık 3) + özet (ağırlık 1) üzerinden konu puanlanır; en yüksek puanlı konu seçilir.
Hiçbir konu eşleşmezse haberin bölümüne uygun NÖTR görsel kullanılır (spor->futbol, ekonomi->ekonomi,
teknoloji->teknoloji, magazin->magazin, dünya->dünya, gündem->İstanbul şehir manzarası).
Meclis / Türk bayrağı / toplantı salonu görselleri yalnızca siyaset-devlet konularında kullanılır.
"""
import re

VARIANTS = {
    'futbol': ['spor-2', 'futbol-2', 'futbol-3'],
    'basketbol': ['basketbol', 'basketbol-1', 'basketbol-2', 'basketbol-3'],
    'voleybol': ['voleybol-1'],
    'tenis': ['tenis-1', 'tenis-2'],
    'atletizm': ['atletizm-1'],
    'kaza': ['kaza', 'ambulans-1', 'ambulans-2'],
    'trafik': ['trafik', 'trafik-2', 'otoyol-1', 'tramvay-1'],
    'kar': ['kar', 'kar-2', 'kar-3', 'kar-4'],
    'sel': ['sel-1', 'sel-2', 'hava'],
    'firtina': ['firtina'],
    'hava': ['hava'],
    'yangin': ['yangin', 'yangin-2'],
    'deprem': ['deprem'],
    'enkaz': ['enkaz', 'savas-1'],
    'saglik': ['saglik', 'saglik-2', 'hastane-1', 'hastane-2'],
    'egitim': ['egitim', 'egitim-2', 'okul-1', 'okul-2', 'universite-1'],
    'borsa': ['borsa', 'bilgisayar-1'],
    'altin': ['altin'],
    'ekonomi': ['ekonomi-2', 'borsa'],
    'market': ['market-1'],
    'konut': ['konut', 'insaat-1'],
    'enerji': ['enerji-hat-1', 'enerji-hat-2', 'enerji-hat-3', 'enerji-hat-4'],
    'yenilenebilir': ['gunes-1', 'gunes-2'],
    'akaryakit': ['enerji-hat-2', 'enerji-hat-4'],
    'tarim': ['tarim'],
    'cicek': ['cicek-1', 'cicek-2', 'cicek-3'],
    'fabrika': ['fabrika-1'],
    'liman': ['liman-1', 'liman-2', 'deniz'],
    'deniz': ['deniz'],
    'ucak': ['dunya-3', 'ucak-1', 'havalimani-1'],
    'teknoloji': ['teknoloji', 'teknoloji-2', 'teknoloji-3', 'laptop-1'],
    'telefon': ['telefon-1', 'teknoloji-2'],
    'siber': ['teknoloji-3', 'bilgisayar-1'],
    'uzay': ['teknoloji-3'],
    'yargi': ['yargi', 'yargi-2', 'mahkeme-1', 'mahkeme-2'],
    'polis': ['polis'],
    'savunma': ['savunma-jet-1', 'savunma-jet-2', 'savunma-jet-3', 'savunma-drone-1', 'savunma-drone-2'],
    'savas': ['savas-1', 'savas-2'],
    'siyaset': ['meclis', 'siyaset', 'gundem-3', 'toren-1'],
    'diplomasi': ['dunya-2', 'dunya-3'],
    'dunya': ['dunya-2', 'dunya-3'],
    'belediye': ['belediye', 'belediye-ofis'],
    'magazin': ['magazin', 'magazin-2'],
    'dizi': ['dizi', 'magazin-3'],
    'konser': ['konser-1', 'konser-2', 'magazin-3'],
    'kedi': ['kedi-1', 'kedi-2'],
    'kopek': ['kopek-1'],
    'din': ['cami-1', 'cami-2'],
    'kitap': ['kutuphane-1'],
    'cocuk': ['park-1'],
    'deniz_tatil': ['plaj-1', 'plaj-2'],
    'kahve': ['kahve-1', 'gundem-4'],
    'gundem': ['gundem'],
}

# (konu, puan, [anahtarlar]) — anahtar sözcük başından eşleşir, Türkçe ekler kabul edilir.
RULES = [
    ('futbol', 3, ['futbol', 'futbolcu', 'galatasaray', 'fenerbahçe', 'beşiktaş', 'trabzonspor', 'başakşehir',
                   'süper lig', 'teknik direktör', 'derbi', 'gol', 'golcü', 'stadyum', 'penaltı', 'hakem',
                   'kadro', 'forvet', 'kaleci', 'defans', 'orta saha', 'şampiyonlar ligi',
                   'stoper', 'bonservis', 'ofsayt', 'uefa', 'fifa', 'milli takım', 'tff', 'krampon', 'sahalara', 'trendyol süper',
                   'premier lig', 'la liga', 'serie a', 'real madrid', 'barcelona', 'forma giy',
                   'spor toto', 'puan durumu', 'lig', 'türkiye kupası', 'dünya kupası', 'kupa finali', 'kupa töreni', 'spor kulübü', 'futbol federasyonu', 'sahadan', 'futbol takımı', 'teknik heyet', 'forvet', 'gol attı']),
    ('futbol', 2, ['spor', 'sporcu', 'antrenör', 'menajer', 'taraftar', 'sezon', 'transfer dönemi']),
    ('basketbol', 6, ['basketbol', 'basketbolcu', 'potada', 'euroleague', 'nba', 'potanın', 'basketbol süper ligi', 'anadolu efes', 'fenerbahçe beko', 'beşiktaş fuzul', 'fuzul', 'smaç', 'ribaund']),
    ('voleybol', 4, ['voleybol', 'voleybolcu', 'filenin', 'sultanlar ligi']),
    ('tenis', 4, ['tenis', 'tenisçi', 'wimbledon', 'grand slam']),
    ('atletizm', 4, ['atletizm', 'maraton', 'koşu yarışı', 'yarı maraton', 'satranç', 'güreş', 'halter', 'yüzme', 'tekvando', 'judo', 'boks']),
    ('atletizm', 6, ['okçu', 'okçul']),
    ('kaza', 4, ['kaza', 'kazası', 'çarpış', 'devrildi', 'şarampol', 'zincirleme', 'facia', 'ambulans', 'düşerek', 'boğuldu', 'zehirlen', 'can kaybı', 'ölü', 'yaralı']),
    ('trafik', 3, ['trafik', 'otoyol', 'ulaşım', 'toplu taşıma', 'metro', 'tramvay', 'otobüs', 'raylı sistem', 'otomobil', 'otomotiv', 'araç', 'araçlar',
                   'köprü geçiş', 'hız sınırı', 'ehliyet', 'plaka', 'taksi', 'dolmuş', 'iett', 'marmaray', 'hgs', 'ogs']),
    ('otomobil_placeholder', 0, []),
    ('kar', 6, ['kar yağ', 'kar yağış', 'yoğun kar', 'tipi', 'buzlanma', 'kış şart', 'kar kalınlığı', 'çığ', 'kar nedeniyle', 'kar esaret', 'beyaza büründü', 'kar tatili']),
    ('sel', 4, ['sel', 'sel felaketi', 'su baskın', 'taşkın', 'sağanak', 'kuvvetli yağış', 'aşırı yağış', 'yağmur']),
    ('firtina', 4, ['fırtına', 'hortum', 'lodos', 'fırtına']),
    ('hava', 3, ['hava durumu', 'meteoroloji', 'sıcaklık', 'soğuk hava', 'sıcak hava', 'dolu yağ', 'sis', 'buz']),
    ('yangin', 4, ['yangın', 'itfaiye', 'alev', 'kül oldu', 'yangını']),
    ('deprem', 5, ['deprem', 'sarsıntı', 'artçı', 'fay hatt', 'afad', 'richter', 'büyüklüğünde']),
    ('enkaz', 4, ['enkaz', 'bina çök', 'çöken bina', 'göçük', 'bina çöktü', 'bina çökme', 'bina çöküntü', 'istinat duvarı', 'duvar çök']),
    ('saglik', 3, ['sağlık', 'hastane', 'hasta', 'doktor', 'ameliyat', 'virüs', 'salgın', 'hastalık', 'hemşire',
                   'tedavi', 'aşı', 'kanser', 'grip', 'sağlık bakanlığı', 'eczane', 'ilaç', 'obezite', 'diyabet', 'kalp']),
    ('egitim', 3, ['eğitim', 'okul', 'öğrenci', 'sınav', 'üniversite', 'öğretmen', 'lgs', 'yks', 'meb', 'ders',
                   'karne', 'tatil edildi', 'eğitime ara', 'okullar', 'öğretim', 'akademik', 'yurt']),
    ('borsa', 4, ['borsa', 'bist', 'hisse sened', 'yatırım fon']),
    ('altin', 6, ['altın', 'gram altın', 'çeyrek altın', 'gümüş']),
    ('ekonomi', 3, ['ekonomi', 'dolar', 'euro', 'avro', 'enflasyon', 'faiz', 'merkez bankası', 'asgari ücret',
                    'emekli', 'maaş', 'zam', 'vergi', 'bütçe', 'ihracat', 'ithalat', 'piyasa', 'kredi',
                    'piyango', 'istihdam', 'işsizlik', 'fiyat', 'ticaret', 'dış ticaret', 'cari açık',
                    'esnaf', 'banka', 'bankacılık', 'sgk', 'prim', 'memur', 'tüik', 'büyüme', 'gelir',
                    'harç', 'maliye', 'hazine', 'yatırım', 'döviz', 'lira', 'tl', 'ücret', 'promosyon', 'kira artış']),
    ('market', 3, ['market', 'marketlerde', 'süpermarket', 'fahiş fiyat', 'market fiyat', 'gıda fiyat']),
    ('konut', 3, ['konut', 'kira', 'emlak', 'toki', 'ev sahibi', 'kiracı', 'gayrimenkul', 'daire']),
    ('insaat', 3, ['inşaat', 'şantiye', 'kentsel dönüşüm', 'müteahhit']),
    ('enerji', 3, ['enerji', 'doğalgaz', 'doğal gaz', 'elektrik', 'nükleer', 'akkuyu', 'epdk', 'santral',
                   'baraj', 'hidroelektrik', 'enerjide']),
    ('yenilenebilir', 4, ['güneş enerjisi', 'rüzgar enerjisi', 'rüzgâr enerjisi', 'ges', 'res ', 'yenilenebilir']),
    ('akaryakit', 4, ['akaryakıt', 'benzin', 'motorin', 'mazot', 'lpg', 'otogaz', 'petrol', 'rafineri']),
    ('tarim', 3, ['tarım', 'çiftçi', 'buğday', 'hasat', 'fındık', 'rekolte', 'tarla', 'hayvancılık', 'gübre', 'ziraat', 'üretici', 'sera']),
    ('cicek', 9, ['süs bitki', 'çiçek', 'çiçekçi', 'lale', 'orkide', 'fidan dik', 'fidanla', 'fidanlar', 'ağaçlandırma']),
    ('fabrika', 3, ['fabrika', 'sanayi', 'üretim tesisi', 'organize sanayi', 'imalat']),
    ('liman', 3, ['liman', 'konteyner', 'ihracat liman', 'tersane']),
    ('deniz', 3, ['gemi', 'tanker', 'boğaz', 'deniz', 'vapur', 'feribot', 'tekne', 'balıkçı', 'sahil güvenlik']),
    ('ucak', 3, ['uçak', 'havaliman', 'uçuş', 'havayolu', 'thy', 'pilot', 'hava yolu', 'uçuşlar']),
    ('teknoloji', 3, ['teknoloji', 'yapay zeka', 'yapay zekâ', 'yazılım', 'bilgisayar', 'laptop', 'robot',
                      'uygulama', 'google', 'microsoft', 'openai', 'çip', 'dijital', 'internet', 'sosyal medya',
                      'oyun', 'işlemci', 'teknosa', 'e-ticaret', 'meta', 'apple', 'tesla', 'elektrikli otomobil']),
    ('telefon', 4, ['telefon', 'iphone', 'samsung galaxy', 'akıllı telefon', 'android', 'cep telefon']),
    ('siber', 4, ['siber', 'hacker', 'hackerl', 'casus yazılım', 'veri sızıntı', 'fidye yazılım', 'siber saldırı']),
    ('uzay', 4, ['uzay', 'nasa', 'spacex', 'uydu', 'roket', 'astronot', 'türksat']),
    ('yargi', 3, ['mahkeme', 'dava', 'dava', 'yargı', 'savcı', 'savcılık', 'adliye', 'beraat', 'tahliye',
                  'hakim', 'hâkim', 'tutukl', 'ceza', 'hapis', 'adli kontrol', 'iddianame', 'duruşma',
                  'soruşturma', 'hüküm', 'yargıtay', 'istinaf', 'avukat', 'hukuk', 'kanun']),
    ('polis', 3, ['polis', 'jandarma', 'uyuşturucu', 'kaçakçı', 'çete', 'cinayet', 'gözaltı', 'suç örgüt',
                  'operasyon', 'şüpheli', 'hırsız', 'dolandırıc', 'silah', 'saldırı', 'öldür', 'gasp', 'suikast',
                  'kavga', 'darp', 'kaçak', 'gözaltına', 'yakalandı', 'asayiş', 'terör örgüt', 'pkk']),
    ('savunma', 4, ['s-400', 's400', 'f-35', 'f-16', 'kaan', 'bayraktar', 'iha', 'siha', 'tb2',
                    'savunma sanayi', 'savunma sanayii', 'savunma bakan', 'milli savunma', 'msb', 'tsk', 'ssb',
                    'türk ordusu', 'ordu birlik', 'füze', 'füzesi', 'füzeler', 'akıncı tiha', 'bayraktar akıncı', 'mke', 'savaş uçağı', 'denizaltı', 'fırkateyn',
                    'silahlı drone', 'askeri drone', 'eurofighter', 'hava kuvvet', 'genelkurmay',
                    'silahlı kuvvet', 'aselsan', 'roketsan', 'tusas', 'tusaş', 'havelsan', 'askeri', 'askerler',
                    'tank', 'hava savunma', 'milgem', 'savunma devi', 'savunma programı', 'savunma projeleri', 'savunma ürünleri', 'savunma ihracatı', 'askerî']),
    ('savas', 3, ['savaş', 'çatışma', 'ateşkes', 'esir takası', 'bombardıman', 'hava saldırısı', 'saldırılar',
                  'işgal', 'cephede', 'cephesinde', 'ön cephe', 'roket saldırı', 'füze saldırı']),
    ('siyaset', 3, ['cumhurbaşkan', 'erdoğan', 'milletvekil', 'meclis', 'tbmm', 'bakan', 'bakanlık', 'kabine',
                    'muhalefet', 'chp', 'ak parti', 'mhp', 'dem parti', 'iyi parti', 'parti', 'seçim',
                    'siyaset', 'yasa teklifi', 'genel başkan', 'özgür özel', 'bahçeli',                     'cumhurbaşkanlığı', 'içişleri', 'dışişleri bakan', 'vali', 'kayyum', 'cumhurbaşkanı yardımcısı']),
    ('diplomasi', 3, ['diplomasi', 'zirve', 'nato', 'birleşmiş milletler', 'avrupa birliği', 'büyükelçi',
                      'ikili görüşme', 'resmi ziyaret', 'liderler', 'gazze', 'filistin', 'israil', 'lübnan']),
    ('belediye', 3, ['belediye', 'büyükşehir', 'belediye başkan']),
    ('magazin', 3, ['magazin', 'ünlü', 'ünlüler', 'şarkıcı', 'oyuncu', 'oyunculuk', 'sanatçı', 'dizi',
                    'sinema', 'film', 'fragman', 'konser', 'albüm', 'tiyatro', 'ödül', 'kırmızı halı',
                    'sosyal medya hesab', 'fenomen', 'evlendi', 'boşan', 'sevgili', 'nişan', 'düğün',
                    'survivor', 'yarışma', 'jüri',  'kanal d', 'show tv', 'star tv',
                    'atv', 'trt 1', 'now tv', 'bölüm', 'reyting', 'sunucu', 'model', 'güzellik']),
    ('kedi', 4, ['kedi', 'kediyi', 'kediler']),
    ('kopek', 4, ['köpek', 'sokak köpek', 'köpeği']),
    ('din', 3, ['cami', 'diyanet', 'imam', 'cuma namaz', 'ramazan', 'bayram namaz', 'hac', 'umre', 'ezan', 'müftü', 'kuran', "kur'an"]),
    ('kitap', 3, ['kitap', 'roman', 'edebiyat', 'yazar', 'kütüphane', 'şiir']),
    ('cocuk', 2, ['çocuk park', 'oyun park', 'kreş']),
    ('deniz_tatil', 3, ['plaj', 'sahil', 'tatilci', 'deniz sezonu', 'turizm sezonu', 'yaz tatili']),
]
RULES = [r for r in RULES if r[2]]

CAT_NEUTRAL = {
    'spor': 'futbol', 'teknoloji': 'teknoloji', 'magazin': 'magazin', 'ekonomi': 'ekonomi',
    'dünya': 'dunya', 'gündem': 'gundem', 'son dakika': 'gundem',
}

# Bölüm kısıtı: bölüm belliyse yalnızca bu konular seçilebilir (None = hepsi)
SPORT_TOPICS = {'futbol', 'basketbol', 'voleybol', 'tenis', 'atletizm'}

PINNED = {
    '69838547b74c9b02': 'belediye-ofis',
}

SUFFIXES = set('''
a e ı i u ü ya ye
ı i u ü yı yi yu yü sı si su sü
ın in un ün nın nin nun nün
ım im um üm
da de ta te nda nde
dan den tan ten ndan nden
la le yla yle
lar ler ları leri lara lere larda lerde lardan lerden ların lerin
daki deki taki teki ndaki ndeki
sinde sında sindeki sındaki
larla lerle
lı li lu lü
lık lik luk lük lığı liği luğu lüğü
ca ce ça çe
cı ci cu cü çı çi çu çü
dır dir dur dür tır tir tur tür
ken
sa se
m n
ında inde unda ünde
mız miz muz müz nız niz nuz nüz
dı di du dü tı ti tu tü
ları leri yor iyor uyor üyor ıyor
yorlar iyorlar
arak erek
dığı diği duğu düğü tığı tiği tuğu tüğü
'''.split())
SOFT = {'k': 'ğ', 'p': 'b', 't': 'd', 'ç': 'c'}


def lower(s):
    return str(s or '').replace('İ', 'i').replace('I', 'ı').lower().replace('\u0307', '')


def tokens(text):
    t = lower(text).replace('’', "'").replace('`', "'")
    return re.findall(r"[0-9a-zçğıöşü]+", t.replace("'", ''))


def word_ok(word, key):
    if word == key:
        return True
    if key == 'altın' and (word.startswith('altında') or word.startswith('altına')):
        return False
    if word.startswith(key) and word[len(key):] in SUFFIXES:
        return True
    if key and key[-1] in SOFT:
        soft = key[:-1] + SOFT[key[-1]]
        if word.startswith(soft) and word[len(soft):] and word[len(soft):] in SUFFIXES:
            return True
    # uzun ve ayırt edici köklerde her türlü ek kabul (ör. "futbolcuların")
    if len(key) >= 5 and word.startswith(key) and len(word) - len(key) <= 8:
        return True
    if len(key) >= 5 and key[-1] in SOFT:
        soft = key[:-1] + SOFT[key[-1]]
        if word.startswith(soft) and len(word) - len(soft) <= 8:
            return True
    return False


def phrase_in(toks, key):
    parts = tokens(key)
    if not parts:
        return False
    n = len(parts)
    for i in range(0, len(toks) - n + 1):
        if all(toks[i + j] == parts[j] for j in range(n - 1)) and word_ok(toks[i + n - 1], parts[-1]):
            return True
    return False


def cat_key(category):
    c = lower(category).strip()
    c = {'gundem': 'gündem', 'dunya': 'dünya'}.get(c, c)
    return c if c in CAT_NEUTRAL else 'gündem'


def scores(title, summary=''):
    tt = tokens(title)
    st = tokens(summary)
    out = {}
    for topic, w, keys in RULES:
        s = 0
        for k in keys:
            if phrase_in(tt, k):
                s += 4 * w
            elif phrase_in(st, k):
                s += w
        if s:
            out[topic] = out.get(topic, 0) + s
    return out


GENERIC = {'ekonomi', 'siyaset', 'dunya', 'diplomasi', 'polis'}
TECH_TOPICS = {'teknoloji', 'telefon', 'siber', 'uzay'}
MAG_TOPICS = {'magazin', 'dizi', 'konser'}
ECO_TOPICS = {'ekonomi', 'borsa', 'altin', 'market', 'konut', 'insaat', 'enerji', 'yenilenebilir',
              'akaryakit', 'tarim', 'cicek', 'fabrika', 'liman'}


def _best(sc, order_bonus=None):
    """En yüksek puan; eşitlikte daha özel konu, sonra kural sırası."""
    order = [t for t, _, _ in RULES]
    def keyf(t):
        return (sc[t], 0 if t in GENERIC else 1, -order.index(t) if t in order else -99)
    return max(sc, key=keyf)



# Spor bağlamı her zaman önceliklidir. "transfer", "kupa", "hücum", "savunma" tek başına spor sayılmaz.
SPORT_STRONG = ["galatasaray", "fenerbahçe", "fenerbahce", "trabzonspor", "beşiktaş jk", "başakşehir fk", "istanbul başakşehir", "sarı lacivert", "sarı-lacivert", "sarı kırmızılı", "konyaspor", "gençlerbirliği", "cimbom", "real madrid", "barcelona", "manchester united", "manchester city", "liverpool", "bayern", "juventus", "paris saint", "psg", "inter milan", "anadolu efes", "futbol", "futbolcu", "stoper", "forvet", "teknik direktör", "teknik sorumlu", "teknik heyet", "kaleci", "defans", "orta saha", "orta sahacı", "penaltı", "penaltılar", "ofsayt", "bonservis", "basketbol", "basketbolcu", "voleybol", "voleybolcu", "tenisçi", "tenis", "süper lig", "şampiyonlar ligi", "avrupa ligi", "konferans ligi", "premier lig", "la liga", "serie a", "bundesliga", "uefa", "fifa", "tff", "milli takım", "milli futbolcu", "derbi", "stadyum", "krampon", "maç", "sporcu", "antrenör", "euroleague", "nba", "filenin sultanları", "atletizm", "spor kulübü", "futbol kulübü", "forma giy", "transfer dönemi", "gol attı", "golcü", "türkiye kupası", "dünya kupası", "kupa finali", "kupa töreni", "şampiyonluk kupası"]
SPORT_WEAK = ["transfer", "transferi", "forma", "forması", "formasıyla", "oyuncu", "takım", "kupa", "lig", "ligde", "lige", "ligin", "ligler", "gol", "goller", "golü", "golüyle", "hücum", "savunma", "sezon", "kadrosu", "kadro", "taraftar", "hakem", "turnuva", "kaptan", "sakatlık", "kulüp", "kulübü", "sözleşme", "ilk 11", "yıldız"]
SPORT_CLUB_RE = re.compile(r"^[a-zçğıöşü]{2,}spor(lu|lular|un|a|da|dan|u|la|lar|luların)?$")
MILITARY_TOPICS = ('savunma', 'savas')


def sport_tokens_hit(toks):
    strong = [k for k in SPORT_STRONG if phrase_in(toks, k)]
    for w in toks:
        if SPORT_CLUB_RE.match(w) and w not in ('etnospor', 'dataspor', 'transport'):
            strong.append(w)
        # Beşiktaş hem kulüp hem ilçe: yalnızca kulüp çekimleri doğrudan spor sayılır
        elif w in ('beşiktaş', 'besiktas', 'beşiktaşın', 'beşiktaştan', 'beşiktaşa', 'beşiktaşı', 'beşiktaşlı', 'beşiktaşlılar', 'beşiktaşla', 'beşiktaşın'):
            strong.append(w)
    return strong


def sports_context(title, summary='', category=''):
    if cat_key(category) == 'spor':
        return True
    tt, st = tokens(title), tokens(summary)
    if sport_tokens_hit(tt):
        return True
    title_txt = ' '.join(tt)
    # Beşiktaş'ta / Başakşehir'de geçen spor haberi
    if any(w.startswith('beşiktaş') or w.startswith('başakşehir') for w in tt):
        weak = [k for k in SPORT_WEAK if phrase_in(tt, k)]
        if len(weak) >= 2 or sport_tokens_hit(st):
            return True
    # Özet tek başına: birden fazla açık spor sinyali varsa spor haberi kabul et.
    # Tek bir dolaylı spor sözcüğü yalnızca askeri görsel seçimini engeller.
    sh = set(sport_tokens_hit(st))
    if len(sh) >= 2:
        return True
    tw = set(k for k in SPORT_WEAK if phrase_in(tt, k))
    # Oyuncuyla sözleşme, forma, takımdan transfer gibi birleşik sinyaller
    if tw & {'forma', 'forması', 'formasıyla', 'takım', 'gol', 'goller', 'kupa', 'lig', 'ligde', 'lige', 'ligin', 'transfer', 'transferi', 'oyuncu'}:
        sw = set(k for k in SPORT_WEAK if phrase_in(st, k))
        combined = tw | sw
        player = {'forma', 'forması', 'formasıyla', 'takım', 'gol', 'goller', 'lig', 'ligde', 'lige', 'ligin'}
        if (combined & player) and len(combined) >= 3 and len(tw) >= 2:
            return True
    return False


def sport_pick(sc):
    sp = {k: v for k, v in sc.items() if k in SPORT_TOPICS}
    specific = {k: v for k, v in sp.items() if k != 'futbol'}
    if specific and max(specific.values()) >= 8:
        return _best(specific)
    if sp:
        return _best(sp)
    return 'futbol'

def classify(title, summary='', category=''):
    cat = cat_key(category)
    sc = scores(title, summary)
    if sports_context(title, summary, category):
        # Spor bölümünde yayımlanan, spor sinyali taşımayan ünlü haberleri magazin görselinde kalır.
        if cat == 'spor' and sc.get('magazin', 0) > max([v for k, v in sc.items() if k in SPORT_TOPICS] or [0]):
            tt = tokens(title)
            if not sport_tokens_hit(tt) and not any(phrase_in(tt, k) for k in ('gol', 'lig', 'transfer')):
                return 'magazin'
        # Magazin bölümündeki kişisel yaşam haberleri magazin görselinde kalabilir; askeri görsel almaz.
        if cat == 'magazin':
            return _classify_base(title, summary, category)
        result = sport_pick(sc)
        return result
    result = _classify_base(title, summary, category)
    if result in MILITARY_TOPICS and sport_tokens_hit(tokens(summary)):
        return sport_pick(sc)
    return result


def _classify_base(title, summary='', category=''):
    cat = cat_key(category)
    sc = scores(title, summary)
    if cat == 'magazin':
        m = {k: v for k, v in sc.items() if k in MAG_TOPICS}
        if m:
            return _best(m)
        return 'magazin'
    if cat == 'teknoloji':
        t = {k: v for k, v in sc.items() if k in TECH_TOPICS}
        if t:
            return _best(t)
        return 'teknoloji'
    if cat == 'ekonomi' and sc:
        e = {k: v for k, v in sc.items() if k in ECO_TOPICS}
        if e and max(e.values()) * 2 >= max(sc.values()):
            return _best(e)
    tt = tokens(title)
    if 'kedi' in sc and any(word_ok(w, 'kedi') for w in tt):
        return 'kedi'
    if 'kopek' in sc and any(word_ok(w, 'köpek') for w in tt):
        return 'kopek'
    if sc:
        best = _best(sc)
        if best == 'siyaset' and not any(phrase_in(tt, k) for t_, w_, ks in RULES if t_ == 'siyaset' for k in ks):
            rest = {k: v for k, v in sc.items() if k != 'siyaset'}
            if rest:
                return _best(rest)
            return CAT_NEUTRAL.get(cat, 'gundem')
        return best
    return CAT_NEUTRAL.get(cat, 'gundem')


def fnv1a(s):
    h = 2166136261
    for b in str(s or '').encode('utf-8'):
        h ^= b
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def image_name(key, title, summary='', category='', avoid=None):
    if key in PINNED:
        return PINNED[key]
    topic = classify(title, summary, category)
    v = VARIANTS.get(topic) or VARIANTS['gundem']
    idx = fnv1a(key or title) % len(v)
    name = v[idx]
    if avoid and len(v) > 1 and name in avoid:
        for j in range(1, len(v)):
            alt = v[(idx + j) % len(v)]
            if alt not in avoid:
                return alt
    return name
