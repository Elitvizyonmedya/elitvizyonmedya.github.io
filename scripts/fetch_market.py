#!/usr/bin/env python3
"""Piyasa verisi -> market.json. Anahtarsız kaynaklar: Yahoo Finance chart uç noktası
(USD/TRY, EUR/TRY, GBP/TRY, BIST 100/30, hisse .IS, ons altın, Brent, Bitcoin)
ve Frankfurter (döviz yedeği). Veri alınamayan kalem yazılmaz; sitede gizlenir.

items: ana sayfadaki PİYASALAR kutusu (Dolar, Euro, Gram Altın, BIST 100) — geriye dönük.
ticker: üst şeritteki tüm kalemler."""
import json, os, urllib.request, concurrent.futures as cf
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = 'Mozilla/5.0 (compatible; ElitvizyonHaberBot/1.0)'
OZ = 31.1034768

STOCKS = [
    ('THYAO.IS', 'THYAO'),
    ('ASELS.IS', 'ASELS'),
    ('GARAN.IS', 'GARAN'),
    ('AKBNK.IS', 'AKBNK'),
    ('KCHOL.IS', 'KCHOL'),
    ('SISE.IS', 'SISE'),
    ('EREGL.IS', 'EREGL'),
    ('BIMAS.IS', 'BIMAS'),
    ('TUPRS.IS', 'TUPRS'),
    ('YKBNK.IS', 'YKBNK'),
    ('SAHOL.IS', 'SAHOL'),
    ('FROTO.IS', 'FROTO'),
    ('PGSUS.IS', 'PGSUS'),
]

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)

def yahoo(sym):
    try:
        d = None
        for host in ('query1', 'query2'):
            try:
                d = get(f'https://{host}.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=5d')
                break
            except Exception:
                d = None
        if not d:
            print('  ! yahoo', sym, 'yanıt yok'); return None
        res = d['chart']['result'][0]; m = res['meta']
        price, ts = m.get('regularMarketPrice'), int(m.get('regularMarketTime') or 0)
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
    if price is None or not isinstance(price, (int, float)) or not (price == price) or price <= 0:
        return None
    it = {'key': key, 'label': label, 'value': round(price, dec), 'unit': unit}
    if prev and prev > 0:
        it['change'] = round((price - prev) / prev * 100, 2)
    if ts:
        it['time'] = datetime.fromtimestamp(ts, timezone.utc).isoformat(timespec='seconds')
    return it

def main():
    needed = ['USDTRY=X', 'EURTRY=X', 'GBPTRY=X', 'GC=F', 'BZ=F', 'BTC-USD', 'XU100.IS', 'XU030.IS']
    needed += [s for s, _ in STOCKS]
    with cf.ThreadPoolExecutor(8) as ex:
        raw = dict(zip(needed, ex.map(yahoo, needed)))

    usd, eur, gbp = raw['USDTRY=X'], raw['EURTRY=X'], raw['GBPTRY=X']
    gold, brent, btc = raw['GC=F'], raw['BZ=F'], raw['BTC-USD']
    xu100, xu030 = raw['XU100.IS'], raw['XU030.IS']

    ticker, items = [], []

    def add(it, also_box=False):
        if not it: return
        ticker.append(it)
        if also_box: items.append(it)

    for key, label, y, cur in (('usd', 'DOLAR', usd, 'USD'), ('eur', 'EURO', eur, 'EUR'), ('gbp', 'STERLIN', gbp, 'GBP')):
        if y:
            add(item(key, label, y[0], y[1], y[2], 2, '₺'), also_box=(key in ('usd', 'eur')))
        else:
            f = frankfurter(cur)
            if f:
                it = {'key': key, 'label': label, 'value': round(f[0], 2), 'unit': '₺', 'date': f[1]}
                add(it, also_box=(key in ('usd', 'eur')))

    if gold and usd:
        g = gold[0] / OZ * usd[0]
        gp = gold[1] / OZ * usd[1] if gold[1] and usd[1] else None
        add(item('gold', 'GRAM ALTIN', g, gp, max(gold[2], usd[2]), 2, '₺'), also_box=True)
    if gold:
        add(item('xau', 'ONS ALTIN', gold[0], gold[1], gold[2], 2, '$'))
    if brent:
        add(item('brent', 'BRENT', brent[0], brent[1], brent[2], 2, '$'))
    if btc and usd:
        p, prev = btc[0] * usd[0], (btc[1] * usd[1] if btc[1] and usd[1] else None)
        add(item('btc', 'BITCOIN', p, prev, max(btc[2], usd[2]), 0, '₺'))
    elif btc:
        add(item('btc', 'BITCOIN', btc[0], btc[1], btc[2], 0, '$'))
    if xu100:
        add(item('bist', 'BIST 100', xu100[0], xu100[1], xu100[2], 2, ''), also_box=True)
    if xu030:
        add(item('bist30', 'BIST 30', xu030[0], xu030[1], xu030[2], 2, ''))

    for sym, label in STOCKS:
        y = raw.get(sym)
        if y:
            add(item(sym.replace('.IS', '').lower(), label, y[0], y[1], y[2], 2, '₺'))

    if not items and not ticker:
        print('Piyasa verisi alınamadı, market.json değiştirilmedi.'); return

    out = {
        'updated': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'source': 'Yahoo Finance, Frankfurter (ECB)',
        'note': 'Gram altın ve Bitcoin (₺), ilgili USD fiyatı ile USD/TRY kurundan hesaplanır; ons altın vadeli (COMEX), Brent vadeli sözleşmedir. Veriler gecikmeli/göstergedir; yatırım tavsiyesi değildir.',
        'delay': '15–20 dk gecikmeli',
        'items': items,
        'ticker': ticker
    }
    with open(os.path.join(ROOT, 'market.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('kutular:', [(i['key'], i['value'], i.get('change')) for i in items])
    print('şerit :', [(i['label'], i['value'], i.get('change'), i.get('unit')) for i in ticker])
    print('market.json yazıldı:', len(ticker), 'kalem')

if __name__ == '__main__':
    main()
