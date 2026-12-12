#!/usr/bin/env python3
"""Türkiye'nin önemli şehirleri için hava durumu -> weather.json.

Kaynak: Open-Meteo (https://open-meteo.com), ücretsiz, anahtar gerektirmez.
Tek toplu istek (virgülle ayrılmış koordinatlar). Verisi eksik/bozuk şehir
listeden çıkarılır; değer uydurulmaz. İstek tamamen başarısızsa önceki
weather.json korunur."""
import json, os, sys, math, urllib.request, urllib.parse
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'weather.json')
UA = 'Mozilla/5.0 (compatible; ElitvizyonHaberBot/1.0; +https://elitvizyonmedya.github.io)'

CITIES = [
    ('İstanbul', 41.0082, 28.9784),
    ('Ankara', 39.9334, 32.8597),
    ('İzmir', 38.4237, 27.1428),
    ('Bursa', 40.1885, 29.0610),
    ('Antalya', 36.8969, 30.7133),
    ('Adana', 37.0000, 35.3213),
    ('Konya', 37.8746, 32.4932),
    ('Gaziantep', 37.0662, 37.3833),
    ('Kayseri', 38.7312, 35.4787),
    ('Mersin', 36.8121, 34.6415),
    ('Diyarbakır', 37.9144, 40.2306),
    ('Samsun', 41.2867, 36.3300),
    ('Trabzon', 41.0027, 39.7168),
    ('Eskişehir', 39.7767, 30.5206),
    ('Erzurum', 39.9055, 41.2658),
    ('Van', 38.5012, 43.3730),
    ('Şanlıurfa', 37.1674, 38.7955),
    ('Denizli', 37.7765, 29.0864),
    ('Muğla', 37.2153, 28.3636),
]

# WMO hava kodu -> (Türkçe açıklama, gündüz emoji, gece emoji)
WMO = {
    0:  ('Açık', '☀️', '🌙'),
    1:  ('Az bulutlu', '🌤️', '🌙'),
    2:  ('Parçalı bulutlu', '⛅', '☁️'),
    3:  ('Kapalı', '☁️', '☁️'),
    45: ('Sisli', '🌫️', '🌫️'),
    48: ('Kırağılı sis', '🌫️', '🌫️'),
    51: ('Hafif çisenti', '🌦️', '🌦️'),
    53: ('Çisenti', '🌦️', '🌦️'),
    55: ('Yoğun çisenti', '🌧️', '🌧️'),
    56: ('Dondurucu çisenti', '🌧️', '🌧️'),
    57: ('Dondurucu çisenti', '🌧️', '🌧️'),
    61: ('Hafif yağmur', '🌦️', '🌦️'),
    63: ('Yağmur', '🌧️', '🌧️'),
    65: ('Kuvvetli yağmur', '🌧️', '🌧️'),
    66: ('Dondurucu yağmur', '🌧️', '🌧️'),
    67: ('Dondurucu yağmur', '🌧️', '🌧️'),
    71: ('Hafif kar', '🌨️', '🌨️'),
    73: ('Kar', '🌨️', '🌨️'),
    75: ('Yoğun kar', '❄️', '❄️'),
    77: ('Kar taneleri', '🌨️', '🌨️'),
    80: ('Hafif sağanak', '🌦️', '🌦️'),
    81: ('Sağanak', '🌧️', '🌧️'),
    82: ('Kuvvetli sağanak', '⛈️', '⛈️'),
    85: ('Kar sağanağı', '🌨️', '🌨️'),
    86: ('Yoğun kar sağanağı', '❄️', '❄️'),
    95: ('Gök gürültülü fırtına', '⛈️', '⛈️'),
    96: ('Dolu ile fırtına', '⛈️', '⛈️'),
    99: ('Şiddetli dolu fırtınası', '⛈️', '⛈️'),
}


def num(v):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    if not math.isfinite(v) or v < -60 or v > 60:
        return None
    return round(float(v), 1)


def fetch():
    q = urllib.parse.urlencode({
        'latitude': ','.join(str(c[1]) for c in CITIES),
        'longitude': ','.join(str(c[2]) for c in CITIES),
        'current': 'temperature_2m,weather_code,is_day',
        'daily': 'temperature_2m_max,temperature_2m_min',
        'timezone': 'Europe/Istanbul',
        'forecast_days': 1,
    })
    req = urllib.request.Request('https://api.open-meteo.com/v1/forecast?' + q,
                                 headers={'User-Agent': UA, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))


def first(d, key):
    v = (d or {}).get(key)
    return v[0] if isinstance(v, list) and v else None


def main():
    try:
        data = fetch()
    except Exception as e:
        print('Open-Meteo alınamadı:', e)
        if os.path.exists(OUT):
            print('önceki weather.json korunuyor.')
            return 0
        return 1
    if isinstance(data, dict):
        data = [data]
    if not isinstance(data, list):
        print('beklenmeyen yanıt')
        return 0 if os.path.exists(OUT) else 1

    items, obs = [], []
    for i, (name, lat, lon) in enumerate(CITIES):
        loc = data[i] if i < len(data) and isinstance(data[i], dict) else None
        if not loc:
            print('veri yok, atlandı:', name); continue
        cur = loc.get('current') or {}
        t = num(cur.get('temperature_2m'))
        code = cur.get('weather_code')
        if t is None or not isinstance(code, int) or code not in WMO:
            print('eksik/geçersiz değer, atlandı:', name, t, code); continue
        desc, day_ic, night_ic = WMO[code]
        is_day = cur.get('is_day') != 0
        it = {'city': name, 'temp': t, 'code': code, 'desc': desc,
              'icon': day_ic if is_day else night_ic, 'isDay': is_day}
        mn, mx = num(first(loc.get('daily'), 'temperature_2m_min')), num(first(loc.get('daily'), 'temperature_2m_max'))
        if mn is not None: it['min'] = mn
        if mx is not None: it['max'] = mx
        if isinstance(cur.get('time'), str):
            it['time'] = cur['time']
            obs.append(cur['time'])
        items.append(it)

    if not items:
        print('hiç şehir verisi yok')
        if os.path.exists(OUT):
            print('önceki weather.json korunuyor.'); return 0
        return 1

    payload = {
        'updated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'observed': max(obs) if obs else None,   # yerel saat (Europe/Istanbul), ör. 2026-12-12T20:45
        'source': 'Open-Meteo',
        'sourceUrl': 'https://open-meteo.com/',
        'items': items,
    }
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write('\n')
    os.replace(tmp, OUT)
    print(f'weather.json yazıldı: {len(items)}/{len(CITIES)} şehir, gözlem {payload["observed"]}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
