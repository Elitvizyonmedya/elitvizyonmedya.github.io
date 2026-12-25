/* Elitvizyon 2027 maaş hesaplama. Oranların hepsi aşağıdaki tek ayar nesnesindedir. */
var MAAS_2027_AYARLARI = {
  yil: 2027,
  brutAsgariUcret: 42965.88,      // 2027 brüt asgari ücret (açıklanan tutar)
  sgkIsciOrani: 0.14,             // SGK işçi payı %14
  issizlikIsciOrani: 0.01,        // İşsizlik sigortası işçi payı %1
  sgkIsverenOrani: 0.2175,        // SGK işveren payı %21,75 (prim indirimi yok)
  issizlikIsverenOrani: 0.02,     // İşsizlik sigortası işveren payı %2
  damgaVergisiOrani: 0.00759,     // Ücretlerde damga vergisi binde 7,59
  sgkTavanKati: 9,                // SGK prim tavanı = asgari ücretin 9 katı
  sgkTavanAylik: 386694.00,       // 9 x 42.966,00
  ilkDilimOrani: 0.15,            // Gelir vergisinde ilk dilim oranı %15
  // 2027 ücret gelir vergisi dilimleri: null = henüz resmen yayımlanmadı.
  // Yayımlandığında örnek biçim: [{ ust: 240000, oran: 0.15 }, { ust: 500000, oran: 0.20 }, { ust: 1900000, oran: 0.27 }, { ust: 5300000, oran: 0.35 }, { ust: null, oran: 0.40 }]
  vergiDilimleri: null,
  // Dilimler yayımlanana kadar Ocak hesabının ilk dilimde kaldığından emin olmak için kullanılan sınır.
  // 2026'nın ilk dilim sınırı (190.000 TL). 2027 dilimi DEĞİLDİR; Ocak matrahı bunu aşarsa sonuç gösterilmez.
  ocakGuvenliMatrahSiniri: 190000,
  yenidenDegerlemeOrani: 0.2783   // 2027 için %27,83 (hesapta kullanılmaz, bilgi)
};

(function (root) {
  var A = MAAS_2027_AYARLARI;
  var AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  function yuvarla(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }

  // Türkçe sayı biçimi: "42.965,88", "42965,88", "42965.88", "42 965,88", "50.000"
  function sayiCoz(metin) {
    if (metin === null || metin === undefined) return null;
    var s = String(metin).replace(/TL|₺|\s|\u00a0/gi, '');
    if (!s) return null;
    if (!/^[0-9.,]+$/.test(s)) return null;
    if (s.indexOf(',') !== -1) {
      if ((s.match(/,/g) || []).length > 1) return null;
      var p = s.split(',');
      if (!/^(\d{1,3}(\.\d{3})*|\d*)$/.test(p[0]) || !/^\d{0,2}$/.test(p[1])) return null;
      s = p[0].replace(/\./g, '') + '.' + (p[1] || '0');
    } else if (s.indexOf('.') !== -1) {
      if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');           // 50.000 = elli bin
      else if (!/^\d*\.\d{1,2}$/.test(s) || (s.match(/\./g) || []).length > 1) return null; // 42965.88
    }
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function bicim(n) {
    return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';
  }

  function primMatrahi(brut) { return Math.min(brut, A.sgkTavanAylik); }

  // Kümülatif matrah üzerinden toplam gelir vergisi (dilimler biliniyorsa)
  function vergiToplam(kumulatif, dilimler) {
    var vergi = 0, alt = 0;
    for (var i = 0; i < dilimler.length; i++) {
      var ust = dilimler[i].ust === null || dilimler[i].ust === undefined ? Infinity : dilimler[i].ust;
      if (kumulatif > alt) vergi += (Math.min(kumulatif, ust) - alt) * dilimler[i].oran;
      alt = ust;
    }
    return vergi;
  }

  function dilimlerBiliniyor() { return Array.isArray(A.vergiDilimleri) && A.vergiDilimleri.length > 0; }

  // Brütten, seçilen ay için bordro. Maaşın yıl boyunca aynı kaldığı varsayılır.
  function bruttenHesapla(brut, ay) {
    ay = ay || 1;
    if (!(brut > 0) || !isFinite(brut)) return { hata: 'Lütfen sıfırdan büyük bir tutar girin.' };
    if (brut > 100000000) return { hata: 'Girilen tutar çok büyük. Lütfen kontrol edin.' };
    var pm = primMatrahi(brut);
    var sgk = yuvarla(pm * A.sgkIsciOrani);
    var issizlik = yuvarla(pm * A.issizlikIsciOrani);
    var matrah = brut - sgk - issizlik;
    var bilinen = dilimlerBiliniyor();
    if (!bilinen && ay !== 1) return { hata: 'ay-bekliyor' };
    if (!bilinen && matrah > A.ocakGuvenliMatrahSiniri) return { hata: 'yuksek-bekliyor' };

    var gvHam, istisnaHam;
    var asgSgk = yuvarla(A.brutAsgariUcret * A.sgkIsciOrani);
    var asgIss = yuvarla(A.brutAsgariUcret * A.issizlikIsciOrani);
    var asgMatrah = A.brutAsgariUcret - asgSgk - asgIss;
    if (bilinen) {
      var onc = matrah * (ay - 1), simdi = matrah * ay;
      gvHam = vergiToplam(simdi, A.vergiDilimleri) - vergiToplam(onc, A.vergiDilimleri);
      istisnaHam = vergiToplam(asgMatrah * ay, A.vergiDilimleri) - vergiToplam(asgMatrah * (ay - 1), A.vergiDilimleri);
    } else {
      gvHam = matrah * A.ilkDilimOrani;
      istisnaHam = asgMatrah * A.ilkDilimOrani;
    }
    var gv = yuvarla(gvHam);
    var istisna = Math.min(gv, yuvarla(istisnaHam));
    var gvOdenen = yuvarla(gv - istisna);

    var dvHam = brut * A.damgaVergisiOrani;
    var dvIstisnaHam = Math.min(brut, A.brutAsgariUcret) * A.damgaVergisiOrani;
    var dv = yuvarla(dvHam);
    var dvIstisna = Math.min(dv, yuvarla(dvIstisnaHam));
    var dvOdenen = yuvarla(dv - dvIstisna);

    var net = yuvarla(brut - sgk - issizlik - gvOdenen - dvOdenen);
    var isverenSgk = yuvarla(pm * A.sgkIsverenOrani);
    var isverenIss = yuvarla(pm * A.issizlikIsverenOrani);
    return {
      ay: ay, ayAdi: AYLAR[ay - 1],
      brut: yuvarla(brut), sgk: sgk, issizlik: issizlik, matrah: yuvarla(matrah),
      gelirVergisi: gv, gelirVergisiIstisnasi: istisna, gelirVergisiOdenen: gvOdenen,
      damgaVergisi: dv, damgaVergisiIstisnasi: dvIstisna, damgaVergisiOdenen: dvOdenen,
      istisnaToplam: yuvarla(istisna + dvIstisna),
      net: net,
      isverenSgk: isverenSgk, isverenIssizlik: isverenIss,
      isverenMaliyeti: yuvarla(brut + isverenSgk + isverenIss),
      tavanUygulandi: brut > A.sgkTavanAylik
    };
  }

  // Netten brüte: brütü sayısal olarak (ikiye bölerek) bulur.
  function nettenBrutBul(net, ay) {
    ay = ay || 1;
    if (!(net > 0) || !isFinite(net)) return { hata: 'Lütfen sıfırdan büyük bir tutar girin.' };
    var alt = net, ust = net * 3 + 10000;
    for (var i = 0; i < 200; i++) {
      var orta = (alt + ust) / 2;
      var r = bruttenHesapla(orta, ay);
      if (r.hata) { if (r.hata === 'ay-bekliyor') return r; ust = orta; continue; }
      if (r.net < net) alt = orta; else ust = orta;
      if (ust - alt < 0.000001) break;
    }
    // Kuruş düzeyinde en yakın brütü seç
    var aday = Math.round(ust * 100) / 100, enIyi = null, enFark = Infinity;
    for (var k = -3; k <= 3; k++) {
      var b = yuvarla(aday + k / 100);
      var rr = bruttenHesapla(b, ay);
      if (rr.hata) continue;
      var f = Math.abs(rr.net - net);
      if (f < enFark - 1e-9) { enFark = f; enIyi = rr; }
    }
    if (!enIyi || enFark > 0.05) {
      // İstenen net, hesaplanabilen en yüksek netin üstündeyse yüksek tutar uyarısı verilir
      var enYuksek = bruttenHesapla(A.ocakGuvenliMatrahSiniri / (1 - A.sgkIsciOrani - A.issizlikIsciOrani) - 1, ay);
      if (!dilimlerBiliniyor() && !enYuksek.hata && net > enYuksek.net) return { hata: 'yuksek-bekliyor' };
      if (!enIyi) return { hata: 'Lütfen sıfırdan büyük bir tutar girin.' };
    }
    return enIyi;
  }

  var api = { ayar: A, aylar: AYLAR, sayiCoz: sayiCoz, bicim: bicim, bruttenHesapla: bruttenHesapla, nettenBrutBul: nettenBrutBul, dilimlerBiliniyor: dilimlerBiliniyor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MaasHesap = api;
})(typeof window !== 'undefined' ? window : globalThis);
