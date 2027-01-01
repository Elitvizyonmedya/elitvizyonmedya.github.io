(function () {
  'use strict';

  /* Açılış tanıtımı: yalnızca sayfa yüklenince bir kez (hash değişiminde tekrarlanmaz). */
  (function splash() {
    var el = document.getElementById('splash');
    if (!el) { document.documentElement.classList.remove('splash-on'); return; }
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var done = false;
    function finish() {
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('aria-modal');
      document.documentElement.classList.remove('splash-on');
    }
    function hide() {
      if (done) return;
      done = true;
      el.classList.add('is-out');
      var t = setTimeout(finish, reduce ? 250 : 480);
      el.addEventListener('transitionend', function onEnd(e) {
        if (e.propertyName === 'opacity' || e.propertyName === 'visibility') {
          el.removeEventListener('transitionend', onEnd);
          clearTimeout(t);
          finish();
        }
      });
    }
    el.addEventListener('click', hide);
    document.addEventListener('keydown', function onKey(e) {
      if (el.hidden) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hide(); }
    });
    setTimeout(hide, reduce ? 500 : 2000);
  })();

  var CONFIG_URL = 'https://raw.githubusercontent.com/Elitvizyonmedya/elitvizyon-uygulama/main/config.json';
  var REPO_IMG = 'https://raw.githubusercontent.com/Elitvizyonmedya/elitvizyon-uygulama/main/images/';
  var LOCAL_IMGS = ['slayt1-onder-akgun','slayt2-eylul-yildirim','slayt3-saniye-sen','slayt4-ercan-kezer','reklam1-thy','reklam2-beko','reklam3-turkcell','reklam4-elitx'];
  var FEYMAN_CHANNEL_ID = 'UC-y0kUnL0BfYlkbnYjadvDw';
  var YT = 'https://www.youtube.com/@FeymanTV';
  var CAT_TITLES = { gundem: 'GÜNDEM', ekonomi: 'EKONOMİ', spor: 'SPOR', teknoloji: 'TEKNOLOJİ', magazin: 'MAGAZİN', dunya: 'DÜNYA' };

  var $ = function (id) { return document.getElementById(id); };
  var qs = function (s, r) { return (r || document).querySelector(s); };
  var qsa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function https(u) { return typeof u === 'string' && /^https:\/\//i.test(u) ? u : ''; }
  function localImg(u) {
    if (typeof u !== 'string') return '';
    if (u.indexOf(REPO_IMG) === 0) {
      var m = u.slice(REPO_IMG.length).match(/^([\w-]+)\.webp$/);
      if (m && LOCAL_IMGS.indexOf(m[1]) > -1) return 'img/' + m[1] + '.webp';
    }
    return https(u);
  }
  function ago(iso) {
    if (!iso) return '';
    var t = Date.parse(iso); if (isNaN(t)) return '';
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return 'şimdi';
    if (m < 60) return m + ' dk önce';
    if (m < 1440) return Math.floor(m / 60) + ' sa önce';
    if (m < 2880) return 'dün';
    return new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });
  }
  function clock(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  }
  function longDate(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  }
  function hrefArt(i) { return i && i.id ? '/haber/' + encodeURIComponent(i.id) + '/' : '/'; }
  function tagCat(tag) {
    if (!tag) return '';
    for (var k in CAT_TITLES) if (CAT_TITLES[k] === tag) return k;
    return '';
  }

  /* görsel yüklenemezse marka görseli */
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && !t.dataset.fb) { t.dataset.fb = 1; t.classList.add('ph-fallback'); t.src = 'img/logo-256.webp'; }
  }, true);

  /* ---------- veri ---------- */
  var NEWS = null, MARKET = null, ASTRO = null, WEATHER = null, INDEX = {};
  var POSTERS = [
    { baslik: 'Önder Akgün', altBaslik: '', gorsel: 'img/slayt1-onder-akgun.webp', link: YT },
    { baslik: 'Eylül Yıldırım', altBaslik: '', gorsel: 'img/slayt2-eylul-yildirim.webp', link: YT },
    { baslik: 'Saniye Şen', altBaslik: '', gorsel: 'img/slayt3-saniye-sen.webp', link: YT },
    { baslik: 'Ercan Kezer', altBaslik: 'Bir Dünya İş / Feyman TV', gorsel: 'img/slayt4-ercan-kezer.webp', link: YT }
  ];
  var used = {};
  function cat(id) { return (NEWS && NEWS.categories && NEWS.categories[id]) || []; }
  function key(i) { return (i.id || (i.url || '').split('?')[0]); }
  function indexNews() {
    INDEX = {};
    if (!NEWS || !NEWS.categories) return;
    Object.keys(NEWS.categories).forEach(function (c) {
      NEWS.categories[c].forEach(function (i) { if (i.id && !INDEX[i.id]) INDEX[i.id] = i; });
    });
  }
  function pick(list, n, needImg) {
    var out = [];
    for (var k = 0; k < list.length && out.length < n; k++) {
      var i = list[k];
      if (used[key(i)]) continue;
      if (needImg && !i.image) continue;
      used[key(i)] = 1; out.push(i);
    }
    return out;
  }

  /* ---------- haber videosu rozeti (haber-videolari.json) ---------- */
  var VIDEOS = {};
  function setVideos(m) {
    VIDEOS = {};
    if (!m || typeof m !== 'object') return;
    Object.keys(m).forEach(function (k) {
      if (!m[k]) return;
      k = String(k).trim().replace(/^\/+|\/+$/g, '');
      if (k.indexOf('haber/') === 0) k = k.slice(6);
      VIDEOS[k] = 1;
    });
  }
  function hasVideo(i) {
    if (!i) return false;
    if (i.id && VIDEOS[i.id]) return true;
    var h = String(i.href || '');
    var m = h.match(/\/(haber|son-dakika)\/([^/?#]+)/);
    if (m) return !!(m[1] === 'haber' ? VIDEOS[m[2]] : VIDEOS['son-dakika/' + m[2]]);
    return false;
  }
  var VBADGE = '<span class="ev-vbadge">Video</span>';
  function vBadge(i) { return hasVideo(i) ? VBADGE : ''; }

  function card(i, big) {
    return '<a class="card-n" href="' + hrefArt(i) + '">' +
      '<span class="im"><img src="' + esc(i.image || 'img/logo-256.webp') + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="640" height="400"' + (i.image ? '' : ' class="ph-fallback"') + '>' + vBadge(i) + '</span>' +
      '<span class="tx"><h3>' + esc(i.title) + '</h3>' +
      '<span class="tag">#' + esc(i.tag) + '</span>' +
      (big && i.summary ? '<p class="sum">' + esc(i.summary) + '</p>' : '') +
      (i.date ? '<span class="meta">' + esc(ago(i.date)) + '</span>' : '') +
      '</span></a>';
  }

  /* ---------- menü / arama ---------- */
  var drawer = $('drawer'), scrim = $('scrim'), burger = $('burger');
  function setDrawer(o) {
    drawer.classList.toggle('open', o); scrim.hidden = !o;
    drawer.setAttribute('aria-hidden', !o); burger.setAttribute('aria-expanded', o);
  }
  burger.addEventListener('click', function () { setDrawer(true); });
  $('drawerX').addEventListener('click', function () { setDrawer(false); });
  scrim.addEventListener('click', function () { setDrawer(false); });
  drawer.addEventListener('click', function (e) { if (e.target.tagName === 'A') setDrawer(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setDrawer(false); closeSearch(); } });

  var searchBox = $('search'), sBtn = $('searchBtn'), q = $('q');
  function closeSearch() { searchBox.hidden = true; sBtn.setAttribute('aria-expanded', 'false'); }
  sBtn.addEventListener('click', function () {
    var o = searchBox.hidden; searchBox.hidden = !o; sBtn.setAttribute('aria-expanded', o);
    if (o) q.focus();
  });
  $('qres').addEventListener('click', function (e) { if (e.target.closest('a')) closeSearch(); });
  q.addEventListener('input', function () {
    var v = q.value.trim().toLocaleLowerCase('tr'), box = $('qres');
    if (v.length < 2 || !NEWS) { box.innerHTML = v.length < 2 ? '' : '<p class="empty">Haber verisi yüklenemedi.</p>'; return; }
    var seen = {}, res = [];
    Object.keys(NEWS.categories).forEach(function (c) {
      NEWS.categories[c].forEach(function (i) {
        if (seen[key(i)]) return;
        if ((i.title + ' ' + (i.summary || '')).toLocaleLowerCase('tr').indexOf(v) > -1) { seen[key(i)] = 1; res.push(i); }
      });
    });
    box.innerHTML = res.slice(0, 15).map(function (i) {
      return '<a class="qr" href="' + hrefArt(i) + '">' + (hasVideo(i) ? '<span class="ev-vb-wrap">' : '') + '<img src="' + esc(i.image || 'img/logo-256.webp') + '" alt="" loading="lazy" referrerpolicy="no-referrer">' + (hasVideo(i) ? VBADGE + '</span>' : '') + '<span><b>' + esc(i.title) + '</b><small>' + esc(ago(i.date)) + '</small></span></a>';
    }).join('') || '<p class="empty">Sonuç bulunamadı.</p>';
  });

  var SIGNS = [
    {id:'koc',name:'Koç',symbol:'♈',dates:'21 Mart – 19 Nisan'},
    {id:'boga',name:'Boğa',symbol:'♉',dates:'20 Nisan – 20 Mayıs'},
    {id:'ikizler',name:'İkizler',symbol:'♊',dates:'21 Mayıs – 20 Haziran'},
    {id:'yengec',name:'Yengeç',symbol:'♋',dates:'21 Haziran – 22 Temmuz'},
    {id:'aslan',name:'Aslan',symbol:'♌',dates:'23 Temmuz – 22 Ağustos'},
    {id:'basak',name:'Başak',symbol:'♍',dates:'23 Ağustos – 22 Eylül'},
    {id:'terazi',name:'Terazi',symbol:'♎',dates:'23 Eylül – 22 Ekim'},
    {id:'akrep',name:'Akrep',symbol:'♏',dates:'23 Ekim – 21 Kasım'},
    {id:'yay',name:'Yay',symbol:'♐',dates:'22 Kasım – 21 Aralık'},
    {id:'oglak',name:'Oğlak',symbol:'♑',dates:'22 Aralık – 19 Ocak'},
    {id:'kova',name:'Kova',symbol:'♒',dates:'20 Ocak – 18 Şubat'},
    {id:'balik',name:'Balık',symbol:'♓',dates:'19 Şubat – 20 Mart'}
  ];
  function todayISO() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
  }
  function dayLabel(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T12:00:00+03:00');
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
  }
  function astroById(id) {
    var list = ASTRO && Array.isArray(ASTRO.signs) ? ASTRO.signs : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }
  function astroCard(s) {
    return '<a class="astro-card" href="/astroloji/' + s.id + '/"><span class="astro-sym" aria-hidden="true">' + s.symbol + '</span><b>' + esc(s.name) + '</b><small>' + esc(s.dates) + '</small></a>';
  }
  function renderAstro() {
    var html = SIGNS.map(astroCard).join('');
    if ($('astroGrid')) $('astroGrid').innerHTML = html;
    if ($('astroPageGrid')) $('astroPageGrid').innerHTML = html;
    var sub = 'Günlük Burç Yorumları';
    var d = ASTRO && ASTRO.date;
    if (d) sub += ' · ' + (ASTRO.dateLabel || dayLabel(d));
    ['astroSub', 'astroPageSub'].forEach(function (id) { if ($(id)) $(id).textContent = sub; });
  }

  /* ---------- yönlendirme (#/ ana, #/k/kategori, #/h/id, #/astroloji, #/burc/…, #bölüm) ---------- */
  var vHome = $('view-home'), vCat = $('view-cat'), vArt = $('view-haber');
  var vAstro = $('view-astro'), vBurc = $('view-burc');
  var vKose = $('view-kose'), vYazi = $('view-yazi'), vPage = $('view-page');
  var vDergi = $('view-dergi'), vOku = $('view-oku');
  var vElitx = $('view-elitx');
  var vUyelik = $('view-uyelik');
  var vIstatistik = $('view-istatistik');
  var YAZI = [], SITE = 'https://elitvizyon.net/';
  var META_DESC = (document.querySelector('meta[name="description"]') || {}).content || '';
  window.EVApp = {
    hideViews: function () { hideViews(); },
    setActive: function (id) { setActive(id); },
    showDergi: function () { hideViews(); if (vDergi) vDergi.hidden = false; setActive('dergi'); window.scrollTo(0, 0); },
    showOku: function () { hideViews(); if (vOku) vOku.hidden = false; setActive('dergi'); window.scrollTo(0, 0); },
    setMeta: function (d) { setMeta(d); }
  };

  function setActive(id) { qsa('#catNav a').forEach(function (a) { a.classList.toggle('on', a.dataset.cat === id); }); }
  function hideViews() {
    vHome.hidden = true; vCat.hidden = true; vArt.hidden = true;
    if (vAstro) vAstro.hidden = true;
    if (vBurc) vBurc.hidden = true;
    if (vKose) vKose.hidden = true;
    if (vYazi) vYazi.hidden = true;
    if (vPage) vPage.hidden = true;
    if (vDergi) vDergi.hidden = true;
    if (vOku) vOku.hidden = true;
    if (vElitx) vElitx.hidden = true;
    if (vUyelik) vUyelik.hidden = true;
    if (vIstatistik) vIstatistik.hidden = true;
    if (window.EVDergi) window.EVDergi.close();
    setMeta(null); setLd(null);
  }
  function setMeta(desc) {
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute('content', desc || META_DESC);
  }
  function setLd(obj) {
    var s = $('ldYazi');
    if (!obj) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'ldYazi'; document.head.appendChild(s); }
    s.textContent = JSON.stringify(obj).replace(/</g, '\\u003c');
  }
  function imgSrc(u) {
    if (typeof u !== 'string' || !u) return '';
    if (/^https:\/\//i.test(u)) return u;
    if (/^[\w./-]+$/.test(u) && u.indexOf('..') < 0) return u;
    return '';
  }
  function slugify(s) {
    var map = { 'ç':'c','ğ':'g','ı':'i','ö':'o','ş':'s','ü':'u','Ç':'c','Ğ':'g','İ':'i','I':'i','Ö':'o','Ş':'s','Ü':'u' };
    return String(s || '').replace(/[çğıöşüÇĞİIÖŞÜ]/g, function (c) { return map[c]; }).toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function yaziSlug(y) { return slugify(y.slug || y.baslik); }
  function yaziDate(t) {
    if (!t) return '';
    var d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(t + 'T12:00:00+03:00') : new Date(t);
    if (isNaN(d)) return String(t);
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });
  }
  function inlineMd(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }
  function yaziHtml(ic) {
    var blocks = Array.isArray(ic) ? ic.map(function (x) { return x && typeof x === 'object' && (x.tur === 'gorsel' || x.tur === 'tablo') ? x : String(x == null ? '' : x); }) : String(ic || '').split(/\n\s*\n/);
    return blocks.map(function (b) {
      if (b && typeof b === 'object' && b.tur === 'tablo') {
        var rows = Array.isArray(b.satirlar) ? b.satirlar : [];
        return '<div class="ky-table-wrap" style="width:100%;overflow-x:auto;margin:0 0 1.4em"><table style="width:100%;border-collapse:collapse;font-size:.95rem;line-height:1.4">' +
          rows.map(function (row, i) {
            var tag = i === 0 ? 'th' : 'td';
            var style = 'border:1px solid #ddd;padding:9px 10px;text-align:left;vertical-align:top;';
            if (i === 0) style += 'background:#f5eeee;color:#222;font-weight:700';
            else if (i % 2 === 0) style += 'background:#fafafa';
            return '<tr>' + row.map(function (c) { return '<' + tag + (i === 0 ? ' scope="col"' : '') + ' style="' + style + '">' + esc(c) + '</' + tag + '>'; }).join('') + '</tr>';
          }).join('') + '</table></div>';
      }
      if (b && typeof b === 'object') {
        var imageSrc = imgSrc(b.src);
        if (!imageSrc) return '';
        var iw = parseInt(b.width, 10), ih = parseInt(b.height, 10), mw = parseInt(b.maxWidth, 10);
        if (!(mw > 0)) mw = 640;
        return '<figure style="margin:0 0 1.05em;text-align:center"><img src="' + esc(imageSrc) + '" alt="' + esc(String(b.alt || '')) + '"' +
          (iw > 0 ? ' width="' + iw + '"' : '') + (ih > 0 ? ' height="' + ih + '"' : '') +
          ' loading="lazy" decoding="async" style="width:auto;max-width:min(100%,' + mw + 'px);max-height:none;height:auto;border-radius:8px;box-shadow:0 6px 22px rgba(0,0,0,.14)"></figure>';
      }
      b = b.trim(); if (!b) return '';
      if (/^&?/.test(b) && /^###\s+/.test(b)) return '<h3>' + inlineMd(b.replace(/^###\s+/, '')) + '</h3>';
      if (b === '---') return '<hr style="border:0;border-top:1px solid #ddd;margin:1.6em 0">';
      if (b.split('\n').every(function (line) { return /^\* /.test(line); })) return '<ul style="list-style:disc;padding-left:1.5em;margin:0 0 1.05em">' + b.split('\n').map(function (line) { return '<li style="margin:0 0 .35em">' + inlineMd(line.slice(2)) + '</li>'; }).join('') + '</ul>';
      if (/^##\s+/.test(b)) return '<h2>' + inlineMd(b.replace(/^##\s+/, '')) + '</h2>';
      if (/^#\s+/.test(b)) return '<h2>' + inlineMd(b.replace(/^#\s+/, '')) + '</h2>';
      if (/^&gt;\s?/.test(esc(b))) return '<blockquote>' + inlineMd(b.replace(/^>\s?/, '')).replace(/\n/g, '<br>') + '</blockquote>';
      return '<p>' + inlineMd(b).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function plainText(ic) {
    var s = Array.isArray(ic) ? ic.filter(function (x) { return !(x && typeof x === 'object' && x.tur === 'gorsel'); }).map(function (x) { return x && typeof x === 'object' && x.tur === 'tablo' ? (x.satirlar || []).map(function (r) { return r.join(' '); }).join(' ') : x; }).join(' ') : String(ic || '');
    return s.replace(/[#*>]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
  }
  function koseCard(y) {
    var img = imgSrc(y.kapak);
    var meta = [y.yazar, y.kurum, yaziDate(y.tarih)].filter(Boolean).map(esc).join(' · ');
    return '<a class="kose-card" href="#/yazi/' + encodeURIComponent(yaziSlug(y)) + '">' +
      (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="kose-noimg" aria-hidden="true">✍</span>') +
      '<span class="kose-tx"><b>' + esc(y.baslik || '') + '</b>' +
      (y.ozet ? '<span class="kose-oz">' + esc(y.ozet) + '</span>' : '') +
      (meta ? '<small>' + meta + '</small>' : '') + '</span></a>';
  }
  function yazarInitials(name) {
    var skip = { av: 1, dr: 1, prof: 1, 'doç': 1, uzm: 1, 'öğr': 1, 'gör': 1 };
    var w = String(name || '').replace(/\./g, ' ').split(/\s+/).filter(function (x) { return x && !skip[x.toLocaleLowerCase('tr-TR')]; });
    return w.slice(0, 2).map(function (x) { return x.charAt(0).toLocaleUpperCase('tr-TR'); }).join('') || '✍';
  }
  // Ana sayfa Yazarlar bandı kartı: scripts/fetch_news.py _home_kose_card() ile aynı işaretleme
  function yazarCard(y) {
    var a = String(y.yazarSlug || '').trim(), sl = yaziSlug(y);
    var href = /^[a-z0-9-]+$/.test(a) && /^[a-z0-9-]+$/.test(sl) ? '/kose-yazilari/' + a + '/' + sl + '/' : '#/yazi/' + encodeURIComponent(sl);
    var ph = /^[a-z0-9-]+$/.test(a)
      ? '<img src="/kose-yazilari/' + a + '/foto.webp" alt="" width="96" height="96" loading="lazy" decoding="async" data-ini="' + esc(yazarInitials(y.yazar)) + '">'
      : '<span class="yz-ini" aria-hidden="true">' + esc(yazarInitials(y.yazar)) + '</span>';
    return '<a class="yz-card" href="' + esc(href) + '"><span class="yz-ph">' + ph + '</span>' +
      '<span class="yz-name">' + esc(y.yazar || '') + '</span>' +
      (y.kurum ? '<span class="yz-role">' + esc(y.kurum) + '</span>' : '') +
      '<b class="yz-title">' + esc(y.baslik || '') + '</b></a>';
  }
  function yazarFotoFallback(img) {
    if (!img || img.tagName !== 'IMG' || !img.parentNode || !img.parentNode.classList.contains('yz-ph')) return;
    var sp = document.createElement('span'); sp.className = 'yz-ini'; sp.setAttribute('aria-hidden', 'true');
    sp.textContent = img.getAttribute('data-ini') || '✍';
    img.parentNode.replaceChild(sp, img);
  }
  function yazarNav() {
    var sec = $('koseYazilari'), t = $('koseHome');
    if (!sec || !t) return;
    var nav = qs('.yz-nav', sec), btns = qsa('.yz-arr', sec);
    function upd() {
      var max = t.scrollWidth - t.clientWidth;
      if (nav) nav.hidden = max <= 2;
      btns.forEach(function (b) {
        var d = Number(b.getAttribute('data-dir'));
        b.disabled = d < 0 ? t.scrollLeft <= 2 : t.scrollLeft >= max - 2;
      });
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var c = t.querySelector('.yz-card');
        var step = c ? (c.getBoundingClientRect().width + (parseFloat(getComputedStyle(t).columnGap) || 0)) : t.clientWidth;
        var n = Math.max(1, Math.floor((t.clientWidth + 2) / step));
        var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
        t.scrollBy({ left: Number(b.getAttribute('data-dir')) * step * n, behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    t.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    if (window.ResizeObserver) new ResizeObserver(upd).observe(t);
    t.addEventListener('error', function (e) { yazarFotoFallback(e.target); }, true);
    qsa('img', t).forEach(function (im) { if (im.complete && !im.naturalWidth) yazarFotoFallback(im); });
    upd();
    sec._yzUpd = upd;
  }
  function setYazilar(data) {
    var list = Array.isArray(data) ? data : (data && Array.isArray(data.yazilar) ? data.yazilar : []);
    YAZI = list.filter(function (y) { return y && typeof y === 'object' && (y.baslik || y.slug); });
    YAZI.sort(function (a, b) { return String(b.tarih || '').localeCompare(String(a.tarih || '')); });
    var home = $('koseYazilari');
    if (home) {
      // yazilar.json yüklenemezse sayfadaki hazır kartlar görünür kalsın
      home.hidden = !YAZI.length && !qs('#koseHome .yz-card');
      if (YAZI.length) {
        // Her yazardan yalnızca en yeni yazı; YAZI en yeniden eskiye sıralı olduğu için ilk görülen en yenisidir
        var seenA = {}, homeY = [];
        YAZI.forEach(function (y) {
          var k = String(y.yazarSlug || y.yazar || yaziSlug(y)).trim().toLocaleLowerCase('tr-TR');
          if (seenA[k]) return;
          seenA[k] = 1; homeY.push(y);
        });
        $('koseHome').innerHTML = homeY.map(yazarCard).join('');
        if (home._yzUpd) home._yzUpd();
      }
    }
    var columnBlock = $('homeKoseYazilariList');
    if (columnBlock && YAZI.length) {
      var columnCards = YAZI.filter(function (y) {
        return /^[a-z0-9-]+$/.test(String(y.yazarSlug || '')) && /^[a-z0-9-]+$/.test(String(y.slug || ''));
      }).slice(0, 3).map(function (y) {
        var src = imgSrc(y.kapak);
        if (src && !/^https:/i.test(src)) src = '/' + src.replace(/^\/+/, '');
        var meta = [y.yazar, yaziDate(y.tarih)].filter(Boolean).join(' · ');
        return '<a class="card-n" href="/kose-yazilari/' + esc(y.yazarSlug) + '/' + esc(y.slug) + '/"><span class="im">' +
          (src ? '<img src="' + esc(src) + '" alt="" width="640" height="400" loading="lazy" decoding="async">' : '') +
          '</span><span class="tx"><h3>' + esc(y.baslik || '') + '</h3><span class="tag">' + esc(meta) + '</span>' +
          '<p class="sum">' + esc(y.ozet || '') + '</p></span></a>';
      });
      if (columnCards.length) columnBlock.innerHTML = columnCards.join('');
    }
  }
  yazarNav();
  function showKose() {
    hideViews(); vKose.hidden = false; setActive('kose');
    $('koseList').innerHTML = YAZI.map(koseCard).join('');
    $('koseEmpty').hidden = YAZI.length > 0;
    $('koseList').hidden = !YAZI.length;
    document.title = 'Köşe Yazıları | Elit Vizyon Medya';
    setMeta('Elit Vizyon Medya köşe yazıları: yazarlarımızın özgün yazıları.');
    window.scrollTo(0, 0);
    var a = qs('#catNav a.on'); if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function showYazi(slug) {
    hideViews(); vYazi.hidden = false; setActive('kose');
    var y = null;
    for (var i = 0; i < YAZI.length; i++) if (yaziSlug(YAZI[i]) === slug) { y = YAZI[i]; break; }
    var img = $('yaziImg');
    if (!y) {
      $('yaziTitle').textContent = 'Yazı bulunamadı';
      $('yaziMeta').textContent = '';
      img.hidden = true; img.removeAttribute('src');
      $('yaziBody').innerHTML = '<p class="empty">Bu yazı bulunamadı. <a href="#/kose-yazilari">Köşe yazılarına dön</a></p>';
      document.title = 'Yazı bulunamadı | Elit Vizyon Medya';
      window.scrollTo(0, 0);
      return;
    }
    $('yaziTitle').textContent = y.baslik || '';
    var meta = [];
    if (y.yazar) meta.push('<span class="yazi-author">' + esc(y.yazar) + '</span>' + (y.kurum ? ' <span class="yazi-kurum">· ' + esc(y.kurum) + '</span>' : ''));
    if (y.tarih) meta.push('<time datetime="' + esc(y.tarih) + '">' + esc(yaziDate(y.tarih)) + '</time>');
    $('yaziMeta').innerHTML = meta.join(' · ');
    var src = imgSrc(y.kapak);
    if (src) { img.hidden = false; img.src = src; img.alt = y.baslik || ''; }
    else { img.hidden = true; img.removeAttribute('src'); }
    $('yaziBody').innerHTML = yaziHtml(y.icerik) || '<p class="empty">Bu yazının metni henüz eklenmedi.</p>';
    var desc = y.ozet ? String(y.ozet) : plainText(y.icerik).slice(0, 160);
    document.title = (y.baslik || 'Köşe Yazısı') + ' | Elit Vizyon Medya';
    setMeta(desc);
    var ld = {
      '@context': 'https://schema.org', '@type': 'Article',
      headline: y.baslik || '', description: desc,
      mainEntityOfPage: SITE + '#/yazi/' + yaziSlug(y),
      publisher: { '@type': 'Organization', name: 'Elit Vizyon Medya', logo: { '@type': 'ImageObject', url: SITE + 'img/icon-512.png' } }
    };
    if (y.yazar) ld.author = { '@type': 'Person', name: String(y.yazar) };
    if (y.tarih) { ld.datePublished = String(y.tarih); ld.dateModified = String(y.guncelleme || y.tarih); }
    if (src) ld.image = /^https:/i.test(src) ? src : SITE + src;
    setLd(ld);
    window.scrollTo(0, 0);
  }
  var PAGES = {
    'hakkimizda': 'Hakkımızda',
    'iletisim': 'İletişim',
    'gizlilik-politikasi': 'Gizlilik Politikası',
    'cerez-politikasi': 'Çerez Politikası',
    'kullanim-kosullari': 'Kullanım Koşulları'
  };
  var PAGE_DESC = {
    'hakkimizda': "Elit Vizyon Medya hakkında: Türkiye'nin ekonomi sayfası olma hedefiyle yayın yapan haber ve ekonomi portalı.",
    'iletisim': 'Elit Vizyon Medya iletişim: telefon +90 532 201 22 27 ve WhatsApp.',
    'gizlilik-politikasi': 'Elit Vizyon Medya gizlilik politikası ve KVKK kapsamında kişisel verilerin işlenmesi.',
    'cerez-politikasi': 'Elit Vizyon Medya çerez politikası: çerezler, analitik ve Google AdSense reklam çerezleri.',
    'kullanim-kosullari': 'Elit Vizyon Medya internet sitesi kullanım koşulları.'
  };
  function showPage(id) {
    hideViews(); vPage.hidden = false; setActive('');
    var tpl = $('pg-' + id);
    $('pageArt').innerHTML = tpl ? tpl.innerHTML : '';
    document.title = PAGES[id] + ' | Elit Vizyon Medya';
    setMeta(PAGE_DESC[id]);
    window.scrollTo(0, 0);
  }
  function bodyHtml(text) {
    if (!text) return '<p class="empty">Bu haberin ayrıntılı metni RSS kaynağında yer almıyor.</p>';
    return text.split(/\n\n+/).map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  function showArticle(id) {
    var i = INDEX[id];
    hideViews(); vArt.hidden = false;
    var back = window._listHash || '#/';
    if (back.charAt(1) === '/' && !/^#\/h\//.test(back)) $('artBack').href = back;
    else $('artBack').href = '#/';
    if ($('artShare')) $('artShare').hidden = true;
    if (!i) {
      $('artTag').textContent = '';
      $('artTitle').textContent = 'Haber bulunamadı';
      $('artDate').textContent = '';
      $('artImg').hidden = true; $('artImg').removeAttribute('src');
      $('artBody').innerHTML = '<p class="empty">Bu haber artık listede yok. <a href="#/">Ana sayfaya dön</a></p>';
      $('artSrc').innerHTML = '';
      $('artRelSec').hidden = true;
      document.title = 'Haber bulunamadı | Elit Vizyon Medya';
      setActive('home');
      window.scrollTo(0, 0);
      return;
    }
    var catId = tagCat(i.tag);
    setActive(catId || 'home');
    $('artTag').textContent = i.tag ? '#' + i.tag : '';
    $('artTitle').textContent = i.title;
    $('artDate').textContent = longDate(i.date);
    if (i.image) { $('artImg').hidden = false; $('artImg').src = i.image; $('artImg').alt = i.id === '115be1859acb3162' ? "Taksim Meydanı ve Cumhuriyet Anıtı, gece (2025). Fotoğraf: Giorgio Galeotti, CC BY-SA 4.0" : i.title; }
    else { $('artImg').hidden = true; $('artImg').removeAttribute('src'); }
    $('artImg').style.aspectRatio = i.id === '115be1859acb3162' ? 'auto' : ''; $('artImg').style.height = i.id === '115be1859acb3162' ? 'auto' : '';
    $('artBody').innerHTML = bodyHtml(i.body || i.summary || '');
    if (i.id === '115be1859acb3162') $('artBody').insertAdjacentHTML('afterbegin', "<p class=\"photo-credit\" style=\"font-size:.78rem;line-height:1.4;color:#666;margin:5px 0 12px\">Taksim Meydanı ve Cumhuriyet Anıtı, arşiv fotoğrafı (Ekim 2025). Fotoğraf: <a href=\"https://commons.wikimedia.org/wiki/File:Monument_of_the_Republic_-_Kocatepe,_Beyo%C4%9Flu,_%C4%B0stanbul,_Turkey_-_October_9,_2025_04.jpg\" target=\"_blank\" rel=\"noopener\">Giorgio Galeotti</a> / Wikimedia Commons, <a href=\"https://creativecommons.org/licenses/by-sa/4.0\" target=\"_blank\" rel=\"noopener\">CC BY-SA 4.0</a></p>");
    if (i.id === "115be1859acb3162") $('artBody').insertAdjacentHTML('afterbegin', "<div class=\"taksim-live\" style=\"margin:22px 0;text-align:center\"><a href=\"https://istanbuluseyret.ibb.istanbul/\" target=\"_blank\" rel=\"noopener\" style=\"display:inline-block;background:#e30613;color:#fff;font-weight:800;font-size:1.3rem;line-height:1.2;padding:16px 42px;border-radius:8px;text-decoration:none;box-shadow:0 4px 14px rgba(227,6,19,.25)\">Canlı İzle</a><p style=\"font-size:.9rem;margin:8px 0 0\">İstanbul Büyükşehir Belediyesi kamuya açık kamera yayını</p><p style=\"margin:12px 0 0\"><a href=\"/canli-kameralar/\" style=\"color:#e30613;font-weight:700\">Diğer canlı kameraları görüntüleyin →</a></p></div>");
    $('artSrc').innerHTML = '';
    $('artSrc').hidden = true;
    var rel = (catId ? cat(catId) : cat('anasayfa')).filter(function (x) { return x.id !== i.id; }).slice(0, 6);
    $('artRel').innerHTML = rel.map(function (x) { return card(x); }).join('');
    $('artRelSec').hidden = !rel.length;
    document.title = i.title + ' | Elit Vizyon Medya';
    setArticleShare(i);
    window.scrollTo(0, 0);
  }
  /* ---------- paylaşım çubuğu: zengin önizlemeli temiz adres /haber/<id>/ paylaşılır ---------- */
  var shareUrl = '', shareTimer = null, shareTimer2 = null;
  function shareToast(msg) {
    var t = $('shareToast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(shareTimer); shareTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  function shareCopied() {
    shareToast('Kopyalandı!');
    var b = $('shareCopy'); if (!b) return;
    var sp = b.querySelector('span');
    b.classList.add('ok'); if (sp) sp.textContent = 'Kopyalandı!';
    clearTimeout(shareTimer2);
    shareTimer2 = setTimeout(function () { b.classList.remove('ok'); if (sp) sp.textContent = 'Link Kopyala'; }, 2200);
  }
  function shareCopyFallback(url) {
    try {
      var ta = document.createElement('textarea');
      ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) shareCopied(); else shareToast(url);
    } catch (e) { shareToast(url); }
  }
  function setArticleShare(i) {
    var bar = $('artShare'); if (!bar) return;
    if (!i || !i.id || !/^[A-Za-z0-9_-]{1,64}$/.test(i.id)) { bar.hidden = true; return; }
    shareUrl = SITE + 'haber/' + i.id + '/';
    var title = String(i.title || '');
    $('shareWa').href = 'https://wa.me/?text=' + encodeURIComponent(title + ' ' + shareUrl);
    $('shareX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(title) + '&url=' + encodeURIComponent(shareUrl);
    $('shareFb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(shareUrl);
    bar.hidden = false;
  }
  if ($('shareCopy')) $('shareCopy').addEventListener('click', function () {
    if (!shareUrl) return;
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) navigator.clipboard.writeText(shareUrl).then(shareCopied, function () { shareCopyFallback(shareUrl); });
    else shareCopyFallback(shareUrl);
  });
  function showAstro() {
    hideViews();
    if (vAstro) vAstro.hidden = false;
    setActive('astroloji');
    document.title = 'Astroloji | Günlük Burç Yorumları | Elit Vizyon Medya';
    window.scrollTo(0, 0);
    var a = qs('#catNav a.on'); if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function showBurc(id) {
    hideViews();
    if (vBurc) vBurc.hidden = false;
    setActive('astroloji');
    var back = window._listHash || '#/astroloji';
    if (back === '#/' || back === '#/astroloji' || back === '#astroloji') $('burcBack').href = back === '#/' ? '#astroloji' : back;
    else $('burcBack').href = '#/astroloji';
    var meta = null;
    for (var i = 0; i < SIGNS.length; i++) if (SIGNS[i].id === id) meta = SIGNS[i];
    if (!meta) {
      $('burcSym').textContent = '';
      $('burcTitle').textContent = 'Burç bulunamadı';
      $('burcDates').textContent = '';
      $('burcWhen').textContent = '';
      $('burcBody').innerHTML = '<p class="empty">Bu burç adresi geçersiz. <a href="#/astroloji">Tüm burçlara dön</a></p>';
      $('burcSrc').innerHTML = '';
      document.title = 'Burç bulunamadı | Elit Vizyon Medya';
      window.scrollTo(0, 0);
      return;
    }
    var data = astroById(id);
    $('burcSym').textContent = meta.symbol;
    $('burcTitle').textContent = meta.name + ' Burcu';
    $('burcDates').textContent = meta.dates;
    var when = data && data.date;
    var today = todayISO();
    if (when) {
      var label = (data && data.dateLabel) || dayLabel(when);
      $('burcWhen').textContent = when === today ? label : (label + ' tarihli yorum');
      $('burcWhen').classList.toggle('burc-stale', when !== today);
    } else {
      $('burcWhen').textContent = '';
      $('burcWhen').classList.remove('burc-stale');
    }
    var text = data && data.text;
    if (text) $('burcBody').innerHTML = bodyHtml(text);
    else $('burcBody').innerHTML = '<p class="empty">Bu burç için kayıtlı bir yorum yok. Lütfen daha sonra tekrar deneyin.</p>';
    var src = (data && data.source) || (ASTRO && ASTRO.source) || '';
    var url = (data && https(data.url)) || (ASTRO && https(ASTRO.sourceUrl)) || '';
    if (src && url) $('burcSrc').innerHTML = 'Kaynak: <a href="' + esc(url) + '" target="_blank" rel="noopener nofollow">' + esc(src) + '</a>';
    else if (src) $('burcSrc').textContent = 'Kaynak: ' + src;
    else $('burcSrc').innerHTML = '';
    document.title = meta.name + ' Burcu | Elit Vizyon Medya';
    window.scrollTo(0, 0);
  }
  function route() {
    var h = location.hash || '#/';
    if (h === '#') h = '#/';
    var isArt = /^#\/h\//.test(h);
    var isBurc = /^#\/burc\//.test(h);
    if (!isArt && !isBurc) window._listHash = h;
    var hm = h.match(/^#\/h\/([a-f0-9]{8,40})$/i);
    if (hm) { showArticle(hm[1].toLowerCase()); return; }
    var bm = h.match(/^#\/burc\/([a-z]+)\/?$/);
    if (bm) { showBurc(bm[1]); return; }
    if (h === '#/astroloji') { showAstro(); return; }
    if (h === '#/kose-yazilari') { showKose(); return; }
    if (/^#\/uyelik\/?$/.test(h)) { hideViews(); if (vUyelik) vUyelik.hidden = false; setActive(''); document.title = 'Üyelik | Elit Vizyon Medya'; setMeta('Elit Vizyon Medya üyelik: giriş yap, kayıt ol veya şifreni sıfırla.'); window.scrollTo(0, 0); return; }
    if (/^#\/elitx\/?$/.test(h)) { hideViews(); if (vElitx) vElitx.hidden = false; setActive('elitx'); document.title = 'ElitX – Software & Technology | Elit Vizyon Medya'; setMeta('ElitX (Software & Technology), Elitvizyon Medya Grubu çatısı altında yazılım çözümleri, web çözümleri, mobil uygulamalar ve yapay zeka destekli şirket çözümleri sunar.'); window.scrollTo(0, 0); return; }
    if (window.EVDergi && window.EVDergi.route(h)) return;
    var ym = h.match(/^#\/yazi\/([\w-]+)\/?$/);
    if (ym) { showYazi(ym[1].toLowerCase()); return; }
    var pm = h.match(/^#\/([a-z-]+)\/?$/);
    if (pm && PAGES[pm[1]]) { showPage(pm[1]); return; }
    var m = h.match(/^#\/k\/(\w+)/);
    if (m && CAT_TITLES[m[1]]) {
      var id = m[1], list = cat(id);
      $('catTitle').textContent = CAT_TITLES[id];
      $('catGrid').innerHTML = list.map(function (i) { return card(i, true); }).join('');
      $('catEmpty').hidden = list.length > 0;
      hideViews(); vCat.hidden = false; setActive(id);
      document.title = CAT_TITLES[id] + ' Haberleri | Elit Vizyon Medya';
      window.scrollTo(0, 0);
      var a = qs('#catNav a.on'); if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest', inline: 'center' });
      return;
    }
    hideViews(); vHome.hidden = false; setActive('home');
    document.title = 'Elit Vizyon Medya | Haber, Programlar ve Elitvizyon Dergi – Elitlerin Buluşma Adresi';
    if (h === '#/') { if (window._lastHash && window._lastHash !== h) window.scrollTo(0, 0); }
    else if (h.charAt(1) !== '/') { var el = document.getElementById(h.slice(1)); if (el) setTimeout(function () { el.scrollIntoView(); }, 30); }
    window._lastHash = h;
  }
  window.addEventListener('hashchange', route);

  /* ---------- anasayfa slider altı reklam alanı ölçüsü ---------- */
  (function () {
    var box = $('sliderAd'), out = $('sliderAdDim');
    if (!box || !out) return;
    function upd() { var w = box.offsetWidth, h = box.offsetHeight; if (w && h) out.textContent = w + ' × ' + h + ' px (' + (window.innerWidth < 700 ? 'Mobil' : 'Masaüstü') + ')'; }
    upd();
    window.addEventListener('resize', upd);
    window.addEventListener('hashchange', function () { setTimeout(upd, 0); });
    if (window.ResizeObserver) new ResizeObserver(upd).observe(box);
  })();

  /* ---------- ticker ---------- */
  var tkItems = [], tkIdx = 0, tkTimer;
  function tkShow() {
    if (!tkItems.length) return;
    var i = tkItems[tkIdx % tkItems.length], a = $('tkA');
    var clone = a.cloneNode(false);
    clone.href = hrefArt(i); clone.removeAttribute('target'); clone.removeAttribute('rel');
    clone.innerHTML = '<b>#' + esc(i.tag) + ':</b> <span>' + esc(i.title) + '</span>';
    clone.id = 'tkA'; a.parentNode.replaceChild(clone, a);
  }
  function tkNext() { tkIdx++; tkShow(); clearInterval(tkTimer); tkTimer = setInterval(tkNext, 5000); }
  $('tkN').addEventListener('click', tkNext);

  /* ---------- manşet ---------- */
  var slides = $('slides'), pager = $('pager'), cur = 0, auto, nSlides = 0;
  function buildSlider(news, posters) {
    var out = [], pi = 0, ni = 0, pattern = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
    for (var k = 0; k < pattern.length; k++) {
      if (pattern[k] === 1 && pi < posters.length) out.push({ ev: posters[pi++] });
      else if (ni < news.length) out.push({ n: news[ni++] });
    }
    while (pi < posters.length && out.length < 14) out.push({ ev: posters[pi++] });
    if (!out.length) return;
    slides.innerHTML = out.map(function (s) {
      if (s.ev) {
        var p = s.ev, img = localImg(p.gorsel);
        return '<a class="slide ev" href="' + esc(https(p.link) || YT) + '" target="_blank" rel="noopener"><img class="bg" src="' + esc(img) + '" alt="" aria-hidden="true"><img class="posterfit" src="' + esc(img) + '" alt="' + esc(p.baslik) + ' – program afişi"><span class="badge">#ELİTVİZYON PROGRAM</span><h2>' + esc(p.baslik) + '</h2><div class="strip"><span>' + esc(p.altBaslik || 'Sektörel ve iş dünyası programı – Feyman TV') + '</span><em>Elitvizyon</em></div></a>';
      }
      var i = s.n;
      return '<a class="slide" href="' + (i.href || hrefArt(i)) + '"><img class="bg" src="' + esc(i.image) + '" alt="" referrerpolicy="no-referrer"' + (out.indexOf(s) < 1 ? ' fetchpriority="high"' : ' loading="lazy"') + '>' + (hasVideo({ id: i.id, href: i.href || hrefArt(i) }) ? VBADGE : '') + '<span class="badge">#' + esc(i.tag) + '</span><h2>' + esc(i.title) + '</h2><div class="strip"><span>' + esc(i.summary || i.title) + '</span></div></a>';
    }).join('');
    nSlides = out.length;
    pager.innerHTML = out.map(function (_, k) { return '<button type="button" role="tab" aria-label="Manşet ' + (k + 1) + '" data-i="' + k + '"' + (k === 0 ? ' class="on"' : '') + '>' + (k + 1) + '</button>'; }).join('');
    cur = 0;
  }
  function go(i, user) {
    if (!nSlides) return;
    cur = (i + nSlides) % nSlides;
    slides.scrollTo({ left: cur * slides.clientWidth, behavior: 'smooth' });
    mark();
    if (user) restart();
  }
  function mark() {
    qsa('button', pager).forEach(function (b, k) { b.classList.toggle('on', k === cur); });
    var b = qs('button.on', pager); if (b) { var l = b.offsetLeft - pager.clientWidth / 2 + 16; pager.scrollTo({ left: l, behavior: 'smooth' }); }
  }
  function restart() { clearInterval(auto); if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) auto = setInterval(function () { go(cur + 1); }, 7000); }
  $('prev').addEventListener('click', function () { go(cur - 1, true); });
  $('next').addEventListener('click', function () { go(cur + 1, true); });
  pager.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) go(+b.dataset.i, true); });
  var st;
  slides.addEventListener('scroll', function () {
    clearTimeout(st);
    st = setTimeout(function () { var i = Math.round(slides.scrollLeft / slides.clientWidth); if (i !== cur) { cur = i; mark(); } }, 80);
  }, { passive: true });
  slides.addEventListener('touchstart', function () { clearInterval(auto); }, { passive: true });
  slides.addEventListener('touchend', restart, { passive: true });

  /* ---------- sayfayı doldur ---------- */
  function render(posters) {
    used = {};
    var hasNews = NEWS && NEWS.categories && cat('anasayfa').length;
    qsa('[data-news]').forEach(function (el) { el.hidden = !hasNews; });
    var news = [];
    if (hasNews) {
      // Manşet: ana sayfa haberleri (görselli)
      news = pick(cat('anasayfa'), 10, true);
      // Sıcak gündem: gündem kategorisinden 3 görselli haber
      var hot = pick(cat('gundem'), 3, true);
      $('hotRow').innerHTML = hot.map(function (i) {
        var w = i.title.split(' '), cut = Math.min(w.length, 3);
        return '<a class="hc" href="' + hrefArt(i) + '"><img src="' + esc(i.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' + vBadge(i) + '<h3><em>' + esc(w.slice(0, cut).join(' ')) + '</em> ' + esc(w.slice(cut).join(' ')) + '</h3></a>';
      }).join('');
      $('hot').hidden = !hot.length;
      // Sağ sütun
      var side = pick(cat('anasayfa').concat(cat('ekonomi')), 4, true);
      $('side').innerHTML = side.map(function (i) { return card(i); }).join('');
      // Ticker
      var seq = ['gundem', 'ekonomi', 'spor', 'dunya', 'teknoloji', 'magazin'], tk = [];
      for (var r = 0; r < 3; r++) seq.forEach(function (c) { var l = cat(c); if (l[r]) tk.push(l[r]); });
      tkItems = tk;
      // Kategori blokları
      qsa('.grid[data-cat]').forEach(function (g) {
        var l = pick(cat(g.dataset.cat), +g.dataset.n, true);
        g.innerHTML = l.map(function (i) { return card(i, true); }).join('');
        if (!l.length) { var p = g.closest('section'); if (p) p.hidden = true; }
      });
      qsa('.two-col').forEach(function (w) { if (!qsa('section:not([hidden])', w).length) w.hidden = true; });
      if (NEWS.updated) $('upd').textContent = 'Haberler en son ' + clock(NEWS.updated) + ' (İstanbul) itibarıyla derlendi.';
    }
    indexNews();
    // Manşet yalnızca haber: afiş (program) slaytlarının yerine ek haberler (sayfanın diğer bölümlerini etkilemez)
    var sliderNews = news.slice();
    if (hasNews) {
      var seenSl = {};
      sliderNews.forEach(function (i) { seenSl[key(i)] = 1; });
      var pool = cat('anasayfa');
      for (var q = 0; q < pool.length && sliderNews.length < 14; q++) {
        var it = pool[q];
        if (seenSl[key(it)] || !it.image) continue;
        seenSl[key(it)] = 1; sliderNews.push(it);
      }
    }
    // Sabit manşet: 2027 asgari ücret işveren maliyeti (4.) ve 2027 asgari ücret haberi (5.) (süreli; bitiş tarihinden sonra kendiliğinden kalkar)
    var PIN_UNTIL = Date.parse('2026-12-24T21:30:00+03:00');
    if (Date.now() < PIN_UNTIL) {
      var pinWage = {
        id: 'pin-asgari-ucret-2027',
        href: '/son-dakika/son-dakika-2027-asgari-ucret-belli-oldu-net-36-521-tl-15d264/',
        title: '2027 Asgari Ücret Belli Oldu! Net 36.521 TL',
        summary: '2027 yılında geçerli olacak net asgari ücret 36.521 TL olarak açıklandı. Asgari ücrete yüzde 30 oranında artış yapıldı.',
        image: 'img/asgari-ucret-2027.webp',
        tag: 'SON DAKİKA'
      };
      var pinCost = {
        id: 'pin-asgari-ucret-isveren-maliyeti-2027',
        href: '/ekonomi/2027-asgari-ucret-isveren-maliyeti/',
        title: '2027 Asgari Ücretin İşverene Maliyeti Belli Oldu: 53.170,28 TL',
        summary: '2027 asgari ücretinin işverene aylık toplam maliyeti, SGK prim indirimi uygulanmayan iş yerlerinde 53.170,28 TL olarak hesaplandı.',
        image: 'img/asgari-ucret-isveren-maliyeti-2027.webp',
        tag: 'EKONOMİ'
      };
      // Sabit haberlerin kopyaları varsa ayıkla; ilk 3 sıra en yeni haberler, sabitler 4. ve 5. sırada
      var pinPaths = [pinCost.href, pinWage.href];
      var pinTitles = [pinCost.title, pinWage.title];
      sliderNews = sliderNews.filter(function (i) {
        var h = String(i.href || i.url || '');
        return !pinPaths.some(function (p) { return h.indexOf(p) !== -1; }) && pinTitles.indexOf(i.title) === -1;
      });
      sliderNews = sliderNews.slice(0, 3).concat([pinCost, pinWage], sliderNews.slice(3));
      if (sliderNews.length > 14) sliderNews = sliderNews.slice(0, 14);
    }
    buildSlider(sliderNews, []);
    if (tkItems.length) { tkShow(); clearInterval(tkTimer); tkTimer = setInterval(tkNext, 5000); } else { $('tkN').hidden = true; }
    restart();
    renderMarket();
    renderTape();
    renderAstro();
    renderWeather();
    route();
  }


  function renderTape() {
    var el = $('tape'), track = $('tapeTrack');
    if (!el || !track) return;
    var m = MARKET;
    var list = (m && Array.isArray(m.ticker) && m.ticker.length) ? m.ticker : (m && Array.isArray(m.items) ? m.items : []);
    list = list.filter(function (it) { return it && typeof it.value === 'number' && isFinite(it.value); });
    if (!list.length) { el.hidden = true; return; }
    var fmt = function (it) {
      var d = (it.unit === '₺' && it.value >= 10000) ? 0 : (it.unit === '$' || it.unit === '₺' ? 2 : 2);
      if (it.key === 'usd' || it.key === 'eur' || it.key === 'gbp') d = 2;
      var n = Number(it.value).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
      if (it.unit === '$') return '$' + n;
      if (it.unit === '₺') return n + ' ₺';
      return n;
    };
    var cells = list.map(function (it) {
      var chg = '';
      if (typeof it.change === 'number' && isFinite(it.change)) {
        var c = it.change, cls = c > 0.004 ? 'up' : c < -0.004 ? 'dn' : 'fl';
        var arrow = c > 0.004 ? '▲ ' : c < -0.004 ? '▼ ' : '';
        chg = '<span class="tape-chg ' + cls + '">' + arrow + '%' + Math.abs(c).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</span>';
      }
      return '<span class="tape-item"><span class="nm">' + esc(it.label) + '</span><span class="px">' + esc(fmt(it)) + '</span>' + chg + '</span>';
    }).join('');
    track.innerHTML = '<span class="tape-run">' + cells + '</span><span class="tape-run tape-copy" aria-hidden="true">' + cells + '</span>';
    var sec = Math.max(35, Math.min(80, list.length * 2.6));
    track.style.animationDuration = sec + 's';
    var tEl = $('tapeTime');
    if (tEl) {
      var times = list.map(function (it) { return Date.parse(it.time || it.date || ''); }).filter(function (t) { return !isNaN(t); });
      var last = times.length ? new Date(Math.max.apply(null, times)).toISOString() : (m && m.updated);
      var delay = (m && m.delay) || '15–20 dk gecikmeli';
      tEl.textContent = last ? clock(last) + ' · gecikmeli' : delay;
    }
    el.hidden = false;
  }


  function renderWeather() {
    var el = $('hava'), track = $('wxTrack');
    if (!el || !track) return;
    var w = WEATHER;
    var list = (w && Array.isArray(w.items) ? w.items : []).filter(function (it) {
      return it && typeof it.city === 'string' && typeof it.temp === 'number' && isFinite(it.temp);
    });
    if (!list.length) { el.hidden = true; return; }
    var deg = function (v) { return Math.round(v).toLocaleString('tr-TR') + '°'; };
    var cells = list.map(function (it) {
      var mm = '';
      if (typeof it.min === 'number' && isFinite(it.min) && typeof it.max === 'number' && isFinite(it.max)) {
        mm = '<span class="mm">' + deg(it.min) + ' / ' + deg(it.max) + '</span>';
      }
      var title = it.city + (it.desc ? ': ' + it.desc : '') + ', ' + deg(it.temp);
      return '<span class="wx-item" title="' + esc(title) + '"><span class="ct">' + esc(it.city) + '</span>' +
        (it.icon ? '<span class="ic" role="img" aria-label="' + esc(it.desc || '') + '">' + esc(it.icon) + '</span>' : '') +
        '<span class="tp">' + esc(deg(it.temp)) + '</span>' + mm + '</span>';
    }).join('');
    track.innerHTML = '<span class="wx-run">' + cells + '</span><span class="wx-run wx-copy" aria-hidden="true">' + cells + '</span>';
    track.style.animationDuration = Math.max(45, Math.min(110, list.length * 4)) + 's';
    var tEl = $('wxTime');
    if (tEl) {
      var obs = w && typeof w.observed === 'string' ? w.observed : '';
      var m = obs.match(/T(\d{2}:\d{2})/);
      tEl.textContent = m ? m[1] + ' itibarıyla' : '';
    }
    el.hidden = false;
  }

  function renderMarket() {
    var m = MARKET; if (!m || !Array.isArray(m.items) || !m.items.length) { $('market').hidden = true; return; }
    var fmt = function (it) {
      var d = it.key === 'usd' || it.key === 'eur' ? 4 : 2;
      return Number(it.value).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }) + (it.unit ? ' ' + it.unit : '');
    };
    var items = m.items.filter(function (it) { return typeof it.value === 'number' && isFinite(it.value); });
    if (!items.length) { $('market').hidden = true; return; }
    $('mkItems').innerHTML = items.map(function (it) {
      var b = '';
      if (typeof it.change === 'number') {
        var c = it.change, cls = c > 0.004 ? 'up' : c < -0.004 ? 'dn' : 'fl';
        b = '<i class="chg ' + cls + '">' + (c > 0 ? '▲ ' : c < 0 ? '▼ ' : '') + '%' + Math.abs(c).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</i>';
      }
      return '<div class="mk"><span>' + esc(it.label) + '</span><strong>' + esc(fmt(it)) + '</strong>' + b + '</div>';
    }).join('');
    var times = items.map(function (it) { return Date.parse(it.time || it.date || ''); }).filter(function (t) { return !isNaN(t); });
    var last = times.length ? new Date(Math.max.apply(null, times)).toISOString() : m.updated;
    $('mkTime').textContent = last ? 'Son veri: ' + clock(last) : '';
    $('mkNote').textContent = 'Kaynak: ' + (m.source || '') + '. Veriler gecikmeli ve bilgi amaçlıdır; yatırım tavsiyesi değildir.' + (m.note ? ' ' + m.note : '');
    $('market').hidden = false;
  }

  /* ---------- YouTube ---------- */
  $('videoBtn').addEventListener('click', function () {
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/videoseries?list=UU' + FEYMAN_CHANNEL_ID.slice(2) + '&autoplay=1';
    f.title = 'Feyman TV – YouTube yayınları';
    f.allow = 'accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    var v = $('video'); v.textContent = ''; v.appendChild(f);
  });
  $('yil').textContent = new Date().getFullYear();


  function skyPlaceholder(c) {
    var i = (c && c.iletisim) || {};
    var tel = i.telefonGosterim || '+90 532 201 22 27';
    var wa = (typeof i.whatsapp === 'string' && /^\d{10,15}$/.test(i.whatsapp)) ? i.whatsapp : '905322012227';
    var href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Merhaba, web sitesi yan reklam alanı hakkında bilgi almak istiyorum.');
    return '<a class="sky-ph wa-link" href="' + href + '" target="_blank" rel="noopener"><span class="sky-k">REKLAM ALANI</span><span class="sky-s">160 × 600</span><span class="sky-c">Reklam vermek için:<br>' + esc(tel) + '</span></a>';
  }
  function renderSky(c) {
    function fill(id, ad) {
      var box = $(id); if (!box) return;
      var img = ad && localImg(ad.gorsel);
      if (img) {
        var alt = ad.baslik ? String(ad.baslik) : 'Reklam';
        var inner = '<img src="' + esc(img) + '" width="160" height="600" alt="' + esc(alt) + '" loading="lazy">';
        var href = https(ad.link);
        box.innerHTML = href
          ? '<a class="sky-ad" href="' + esc(href) + '" target="_blank" rel="noopener">' + inner + '</a>'
          : '<div class="sky-ad">' + inner + '</div>';
      } else {
        // Yan reklam alanları: Turkish Airlines (uzaktan görsel tanımlanmadıysa).
        box.innerHTML = '<a class="sky-ad" href="https://www.turkishairlines.com/" target="_blank" rel="noopener sponsored"><img src="img/reklam-thy.jpg" width="160" height="600" alt="Turkish Airlines reklamı" loading="lazy"></a>';
      }
    }
    fill('skyLIn', c && c.yanReklamSol);
    fill('skyRIn', c && c.yanReklamSag);
    // Sayfa içi reklam (mobil/tablet): uzaktan sol, yoksa sağ yan reklam görseli; yoksa Turkish Airlines.
    var boxes = document.querySelectorAll('[data-inad]');
    if (boxes.length) {
      var ad = [c && c.yanReklamSol, c && c.yanReklamSag].filter(function (a) { return a && localImg(a.gorsel); })[0];
      var html;
      if (ad) {
        var inner = '<img src="' + esc(localImg(ad.gorsel)) + '" width="160" height="600" alt="' + esc(ad.baslik ? String(ad.baslik) : 'Reklam') + '" loading="lazy">';
        var href = https(ad.link);
        html = href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + inner + '</a>' : '<div>' + inner + '</div>';
      } else {
        html = '<a href="https://www.turkishairlines.com/" target="_blank" rel="noopener sponsored"><img src="img/reklam-thy.jpg" width="160" height="600" alt="Turkish Airlines reklamı" loading="lazy"></a>';
      }
      for (var k = 0; k < boxes.length; k++) boxes[k].innerHTML = html;
    }
  }
  function syncHeaderH() {
    var h = $('top');
    if (h) document.documentElement.style.setProperty('--header-h', (h.offsetHeight + 8) + 'px');
  }
  if (window.ResizeObserver && $('top')) new ResizeObserver(syncHeaderH).observe($('top'));
  window.addEventListener('resize', syncHeaderH);
  syncHeaderH();

  /* ---------- uygulama config.json (afiş, reklam, iletişim) ---------- */
  function applyConfig(c) {
    var posters = null;
    if (c && Array.isArray(c.afisler) && c.afisler.length) {
      posters = c.afisler.filter(function (a) { return a && localImg(a.gorsel); }).map(function (a) {
        return { baslik: String(a.baslik || 'Program'), altBaslik: a.altBaslik ? String(a.altBaslik) : '', gorsel: a.gorsel, link: https(a.link) || https(c.feymanTvYoutube) || YT };
      });
      if (posters.length) {
        $('posters').innerHTML = posters.map(function (a) {
          return '<a class="poster" href="' + esc(a.link) + '" target="_blank" rel="noopener"><img src="' + esc(localImg(a.gorsel)) + '" width="608" height="1080" loading="lazy" alt="' + esc(a.baslik) + ' – program afişi"><span class="cap"><i>#ELİTVİZYON</i><b>' + esc(a.baslik) + '</b>' + (a.altBaslik ? '<small>' + esc(a.altBaslik) + '</small>' : '') + '</span></a>';
        }).join('');
      } else posters = null;
    }
    if (c && Array.isArray(c.reklamlar) && c.reklamlar.length) {
      var ah = c.reklamlar.map(function (a) {
        if (a && /reklam2-beko/.test(String(a.gorsel || ''))) return '<figure class="ad ad-bos" aria-hidden="true"></figure>'; // boş reklam alanı
        var img = localImg(a && a.gorsel); if (!img) return '';
        return '<figure class="ad"><img src="' + esc(img) + '" loading="lazy" alt="' + esc(a.baslik || 'Reklam') + ' reklam görseli"></figure>';
      }).filter(Boolean).join('');
      if (ah) $('ads').innerHTML = ah;
    }
    var yt = c && https(c.feymanTvYoutube); if (yt) $('ytLink').href = yt;
    var i = (c && c.iletisim) || {};
    var tel = typeof i.telefon === 'string' && /^\+?\d{10,15}$/.test(i.telefon) ? i.telefon : '';
    if (tel) { $('cTel').href = 'tel:' + tel; if (i.telefonGosterim) $('cTelT').textContent = i.telefonGosterim; }
    var wa = typeof i.whatsapp === 'string' && /^\d{10,15}$/.test(i.whatsapp) ? i.whatsapp : '';
    if (wa) qsa('.wa-link,#cWa').forEach(function (a) { a.setAttribute('href', a.getAttribute('href').replace(/wa\.me\/\d+/, 'wa.me/' + wa)); });
    var ig = c && c.sosyal && https(c.sosyal.instagram);
    if (ig) qsa('a[href*="instagram.com"]').forEach(function (a) { a.href = ig; });
    return posters;
  }

  function fetchJson(url, ms, opt) {
    return fetchJsonOnce(url, Math.max(ms, 20000), opt).catch(function () {
      return fetchJsonOnce(url.split('?')[0] + '?r=' + Date.now(), 25000, opt);
    });
  }
  function fetchJsonOnce(url, ms, opt) {
    return new Promise(function (res, rej) {
      var ctl = window.AbortController ? new AbortController() : null;
      var t = setTimeout(function () { if (ctl) ctl.abort(); rej(new Error('timeout')); }, ms);
      fetch(url, Object.assign({ signal: ctl ? ctl.signal : undefined }, opt || {})).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) { clearTimeout(t); res(j); }, function (e) { clearTimeout(t); rej(e); });
    });
  }

  var posters = null;
  render(null); // önce statik içerik (afişler)
  Promise.all([
    fetchJson('news.json?v=' + Math.floor(Date.now() / 600000), 8000).catch(function () { return null; }),
    fetchJson('market.json?v=' + Math.floor(Date.now() / 600000), 8000).catch(function () { return null; }),
    fetchJson(CONFIG_URL, 6000, { cache: 'no-cache' }).catch(function () { return null; }),
    fetchJson('astro.json?v=' + Math.floor(Date.now() / 600000), 8000).catch(function () { return null; }),
    fetchJson('weather.json?v=' + Math.floor(Date.now() / 600000), 8000).catch(function () { return null; }),
    fetchJson('yazilar.json?v=' + Math.floor(Date.now() / 600000), 8000).catch(function () { return null; }),
    fetchJson('haber-videolari.json?v=' + Math.floor(Date.now() / 600000), 8000).catch(function () { return null; })
  ]).then(function (r) {
    setVideos(r[6]);
    setYazilar(r[5]);
    NEWS = r[0]; MARKET = r[1];
    posters = r[2] ? applyConfig(r[2]) : null;
    ASTRO = r[3];
    WEATHER = r[4];
    render(posters);
  });
})();
