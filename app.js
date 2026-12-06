(function () {
  'use strict';
  var CONFIG_URL = 'https://raw.githubusercontent.com/Elitvizyonmedya/elitvizyon-uygulama/main/config.json';
  var REPO_IMG = 'https://raw.githubusercontent.com/Elitvizyonmedya/elitvizyon-uygulama/main/images/';
  var LOCAL_IMGS = ['slayt1-onder-akgun','slayt2-eylul-yildirim','slayt3-saniye-sen','slayt4-ercan-kezer','reklam1-mcdonalds','reklam2-shell','reklam3-arcelik','reklam4-elitx'];
  var FEYMAN_CHANNEL_ID = 'UC-y0kUnL0BfYlkbnYjadvDw';

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function https(u) { return typeof u === 'string' && /^https:\/\//i.test(u) ? u : ''; }
  function localImg(u) {
    if (typeof u !== 'string') return '';
    if (u.indexOf(REPO_IMG) === 0) {
      var m = u.slice(REPO_IMG.length).match(/^([\w-]+)\.webp$/);
      if (m && LOCAL_IMGS.indexOf(m[1]) > -1) return 'img/' + m[1] + '.webp';
    }
    return https(u);
  }

  /* menü */
  var nav = $('nav'), burger = $('burger'), menu = $('menu');
  function onScroll() { nav.classList.toggle('solid', window.scrollY > 24); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  burger.addEventListener('click', function () {
    var open = menu.classList.toggle('open');
    burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
  });
  menu.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') { menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }
  });
  $('yil').textContent = new Date().getFullYear();

  /* YouTube: tıklayınca yükle (hızlı sayfa) */
  $('videoBtn').addEventListener('click', function () {
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/videoseries?list=UU' + FEYMAN_CHANNEL_ID.slice(2) + '&autoplay=1';
    f.title = 'Feyman TV – YouTube yayınları';
    f.allow = 'accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    var v = $('video'); v.textContent = ''; v.appendChild(f);
  });

  /* scroll reveal */
  var rv = document.querySelectorAll('.head,.two>*,.posters,.chips,.ads,.cards,.video');
  rv.forEach(function (el) { el.classList.add('rv'); });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else { rv.forEach(function (el) { el.classList.add('in'); }); }

  /* ----- Uygulama config.json'dan canlı içerik (başarısız olursa sayfadaki statik içerik kalır) ----- */
  function applyConfig(c) {
    if (!c || typeof c !== 'object') return;

    // Afişler
    if (Array.isArray(c.afisler) && c.afisler.length) {
      var html = c.afisler.map(function (a) {
        var img = localImg(a && a.gorsel); if (!img) return '';
        var link = https(a.link) || https(c.feymanTvYoutube) || 'https://www.youtube.com/@FeymanTV';
        var t = a.baslik ? String(a.baslik) : 'Program afişi';
        return '<a class="poster" href="' + esc(link) + '" target="_blank" rel="noopener"><img src="' + esc(img) + '" width="608" height="1080" loading="lazy" alt="' + esc(t) + ' – program afişi"><span class="cap"><b>' + esc(t) + '</b>' + (a.altBaslik ? '<small>' + esc(a.altBaslik) + '</small>' : '') + '</span></a>';
      }).filter(Boolean).join('');
      if (html) $('posters').innerHTML = html;
    }

    // Reklamlar
    if (Array.isArray(c.reklamlar) && c.reklamlar.length) {
      var ah = c.reklamlar.map(function (a) {
        var img = localImg(a && a.gorsel); if (!img) return '';
        var t = a.baslik ? String(a.baslik) : 'Reklam';
        return '<figure class="ad"><img src="' + esc(img) + '" loading="lazy" alt="' + esc(t) + ' reklam görseli"></figure>';
      }).filter(Boolean).join('');
      if (ah) $('ads').innerHTML = ah;
    }

    // Feyman TV bağlantısı
    var yt = https(c.feymanTvYoutube); if (yt) $('ytLink').href = yt;

    // İletişim
    var i = c.iletisim || {};
    var tel = typeof i.telefon === 'string' && /^\+?\d{10,15}$/.test(i.telefon) ? i.telefon : '';
    if (tel) { $('cTel').href = 'tel:' + tel; if (i.telefonGosterim) $('cTelT').textContent = i.telefonGosterim; }
    var wa = typeof i.whatsapp === 'string' && /^\d{10,15}$/.test(i.whatsapp) ? i.whatsapp : '';
    if (wa) document.querySelectorAll('.wa-link,#cWa,.social a[aria-label=WhatsApp]').forEach(function (a) {
      var h = a.getAttribute('href'); a.setAttribute('href', h.replace(/wa\.me\/\d+/, 'wa.me/' + wa));
    });
    var mail = typeof i.eposta === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(i.eposta) ? i.eposta : '';
    if (mail) { $('cMail').href = 'mailto:' + mail; $('cMailT').textContent = mail; }

    // Instagram
    var ig = c.sosyal && https(c.sosyal.instagram);
    if (ig) document.querySelectorAll('a[href*="instagram.com"]').forEach(function (a) { a.href = ig; });
  }

  if (window.fetch) {
    var ctl = window.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    fetch(CONFIG_URL, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(applyConfig)
      .catch(function () { /* statik içerik geçerli */ })
      .then(function () { clearTimeout(to); });
  }
})();
