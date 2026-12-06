#!/usr/bin/env python3
"""Piyasa verisi -> market.json. Anahtarsız kaynaklar: Yahoo Finance chart uç noktası (USD/TRY, EUR/TRY, BIST 100, ons altın)
ve Frankfurter (döviz yedeği). Veri alınamayan kalem yazılmaz; sitede gizlenir."""
import json, os, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = 'Mozilla/5.0 (compatible; ElitvizyonHaberBot/1.0)'
OZ = 31.1034768

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)

def yahoo(sym):
    try:
        for host in ('query1', 'query2'):
            try:
                d = get(f'https://{host}.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=5d')
                break
            except Exception:
                d = None
        res = d['chart']['result'][0]; m = res['meta']
        price, ts = m.get('regularMarketPrice'), int(m.get('regularMarketTime') or 0)
        # önceki kapanış: son günlük çubuk bugünse bir öncekinin kapanışı, değilse son çubuğun kapanışı
        off = m.get('gmtoffset') or 0
        stamps = res.get('timestamp') or []
        closes = (res.get('indicators', {}).get('quote') or [{}])[0].get('close') or []
        bars = [(t, c) for t, c in zip(stamps, closes) if c]
        prev = None
        if bars and ts:
            day = lambda t: (t + off) // 86400
            prev = bars[-2][1] if day(bars[-1][0]) == day(ts) and len(bars) > 1 else (bars[-1][1] if day(bars[-1][0]) != day(ts) else None)
        if price and prev: return float(price), float(prev), ts
        if price: return float(price), None, ts
    except Exception as e:
        print('  ! yahoo', sym, e)
    return None

def frankfurter(cur):
    try:
        d = get(f'https://api.frankfurter.dev/v1/latest?base={cur}&symbols=TRY')
        return float(d['rates']['TRY']), d.get('date')
    except Exception as e:
        print('  ! frankfurter', cur, e)
        return None

def item(key, label, price, prev, ts, dec=2, unit=''):
    it = {'key': key, 'label': label, 'value': round(price, dec), 'unit': unit}
    if prev: it['change'] = round((price - prev) / prev * 100, 2)
    if ts: it['time'] = datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec='seconds')
    return it

def main():
    items = []
    usd = yahoo('USDTRY=X'); eur = yahoo('EURTRY=X'); xu = yahoo('XU100.IS'); gold = yahoo('GC=F')
    for key, label, y, cur in (('usd', 'DOLAR', usd, 'USD'), ('eur', 'EURO', eur, 'EUR')):
        if y: items.append(item(key, label, y[0], y[1], y[2], 4 if y[0] < 10 else 2, '₺'))
        else:
            f = frankfurter(cur)
            if f: items.append({'key': key, 'label': label, 'value': round(f[0], 2), 'unit': '₺', 'date': f[1]})
    if gold and usd:
        g = gold[0] / OZ * usd[0]
        gp = gold[1] / OZ * usd[1] if gold[1] and usd[1] else None
        items.append(item('gold', 'GRAM ALTIN', g, gp, max(gold[2], usd[2]), 2, '₺'))
    if xu: items.append(item('bist', 'BIST 100', xu[0], xu[1], xu[2], 2, ''))
    if not items:
        print('Piyasa verisi alınamadı, market.json değiştirilmedi.'); return
    out = {'updated': datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'source': 'Yahoo Finance, Frankfurter (ECB)', 'note': 'Gram altın, ons altın vadeli fiyatı ve USD/TRY kurundan hesaplanır; gecikmeli/göstergedir.',
           'items': items}
    with open(os.path.join(ROOT, 'market.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('market.json yazıldı:', [(i['key'], i['value'], i.get('change')) for i in items])

if __name__ == '__main__':
    main()
