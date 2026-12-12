# Elit Vizyon Medya – Web Sitesi

Statik (HTML/CSS/JS) site. Yayın: https://elitvizyonmedya.github.io

- Program afişleri, reklamlar, telefon, WhatsApp, e-posta ve Instagram bağlantısı çalışma anında
  uygulama deposundaki `config.json` dosyasından okunur
  (https://github.com/Elitvizyonmedya/elitvizyon-uygulama). Okunamazsa sayfadaki statik içerik görünür.
- Yeni afiş görseli eklerseniz uygulama deposundaki `images/` adresinden otomatik yüklenir.
- Özel alan adı: Settings → Pages → Custom domain (bkz. `CNAME` notu).

## Haber portalı (v2)
- `scripts/fetch_news.py`: uygulamadaki `config.json` içindeki RSS kaynaklarını okur → `news.json` (kalıcı `id`, başlık, kısa özet, RSS gövdesi, görsel, kaynak adı, özgün bağlantı). Kaynak sitelerin haber metni çekilmez; kaynak adı yalnızca haber sayfasının altında görünür. Tıklanınca `#/h/<id>` ile sitede açılır.
- `scripts/fetch_market.py`: Dolar, Euro, Gram Altın, BIST 100 → `market.json` (Yahoo Finance + Frankfurter; veri yoksa kalem gizlenir).
- `scripts/fetch_astro.py`: 12 burcun günlük yorumu → `astro.json` (Burç Bugün JSON/RSS; metin uydurulmaz, eksikte önceki tarihli yorum tutulur). Kaynak adı yalnızca burç sayfasının altında görünür; tıklanınca `#/burc/<id>` ile sitede açılır.
- `scripts/fetch_weather.py`: 19 büyük şehir için anlık sıcaklık, hava durumu ve günün en düşük/en yüksek değeri → `weather.json` (Open-Meteo, tek toplu istek; eksik şehir gösterilmez). Anasayfada haber bloklarının altında kayan bant.
- `.github/workflows/haberler.yml`: yaklaşık 20 dakikada bir çalışır, değişiklik varsa `news.json`/`market.json`/`astro.json`/`weather.json` dosyalarını commit eder.
- Elle çalıştırma: GitHub → Actions → "Haberleri ve piyasayı güncelle" → Run workflow.
