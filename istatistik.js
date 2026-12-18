/* Elit Vizyon Medya – gizli ziyaret sayacı ve yalnızca yöneticiye açık istatistik sayfası (#/istatistik).
   Ziyaretçiler için hiçbir görünür öğe eklemez. Yalnızca herkese açık URL ve publishable key kullanılır. */
(function () {
  'use strict';

  var SB_URL = 'https://zlgkuvtexdoixazsmejm.supabase.co';
  var SB_KEY = 'sb_publishable_MfuD5r8jRDcFxU2Oiuo9Bw_JbXAX6e9';
  var ADMINS = ['cedkan@elitvizyon.net', 'batirel@gmail.com', 'batirel16@gmail.com'];
  var VID_KEY = 'ev_vid';
  var DEDUPE_MS = 1500;

  function $(id) { return document.getElementById(id); }
  function isStatsRoute(h) { return /^#\/istatistik\/?$/.test(h || ''); }

  /* ======================= sessiz ziyaret kaydı ======================= */
  var memVid = null;
  function randId() {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
      if (window.crypto && crypto.getRandomValues) {
        var a = new Uint8Array(16); crypto.getRandomValues(a);
        return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }
    } catch (e) { /* devam */ }
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }
  function visitorId() {
    var v = null;
    try { v = localStorage.getItem(VID_KEY); } catch (e) { v = null; }
    if (!v) { try { v = sessionStorage.getItem(VID_KEY); } catch (e) { v = null; } }
    if (!v) v = memVid;
    if (!v || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) v = randId();
    memVid = v;
    try { localStorage.setItem(VID_KEY, v); } catch (e) { /* yoksay */ }
    try { sessionStorage.setItem(VID_KEY, v); } catch (e) { /* yoksay */ }
    return v;
  }

  function refHost() {
    try {
      if (!document.referrer) return null;
      var h = new URL(document.referrer).hostname.toLowerCase();
      if (!h || h === location.hostname.toLowerCase() || /(^|\.)elitvizyon\.net$/.test(h)) return null;
      return h.slice(0, 200);
    } catch (e) { return null; }
  }

  var lastPath = null, lastAt = 0, refSent = false;
  function track() {
    try {
      var h = location.hash || '#/';
      if (h === '#' || h === '') h = '#/';
      if (/access_token=|error=/.test(h)) return; // giriş/doğrulama dönüşü
      if (isStatsRoute(h)) return; // istatistik sayfası sayılmaz
      var now = Date.now();
      if (h === lastPath && now - lastAt < DEDUPE_MS) return;
      lastPath = h; lastAt = now;
      var path = h.slice(0, 200);
      var m = h.match(/^#\/h\/([A-Za-z0-9_-]{1,64})/);
      var body = { path: path, visitor_id: visitorId() };
      if (m) body.article_id = m[1].toLowerCase();
      if (!refSent) { var r = refHost(); if (r) body.referrer = r; refSent = true; }
      fetch(SB_URL + '/rest/v1/page_views', {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
        body: JSON.stringify(body),
        keepalive: true,
        credentials: 'omit'
      }).catch(function () { /* sessiz */ });
    } catch (e) { /* sessiz */ }
  }

  /* ======================= istatistik sayfası ======================= */
  var sb = null;
  function client() {
    if (sb) return sb;
    try {
      if (window.EVUyelik && window.EVUyelik.client) sb = window.EVUyelik.client;
      else if (window.supabase && typeof window.supabase.createClient === 'function') {
        sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
      }
    } catch (e) { sb = null; }
    return sb;
  }

  var view = null, seq = 0, authBound = false, newsTitles = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { n = Number(n) || 0; try { return n.toLocaleString('tr-TR'); } catch (e) { return String(n); } }
  function fmtDay(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
    if (!m) return d || '';
    try { return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'short', timeZone: 'UTC' }); }
    catch (e) { return m[3] + '.' + m[2] + '.' + m[1]; }
  }

  function showViews() {
    if (window.EVApp && window.EVApp.hideViews) window.EVApp.hideViews();
    else ['view-home', 'view-cat', 'view-haber'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
    if (view) view.hidden = false;
    if (window.EVApp && window.EVApp.setActive) window.EVApp.setActive('');
    document.title = 'İstatistik | Elit Vizyon Medya';
    window.scrollTo(0, 0);
  }

  function renderGate(kind) {
    var box = $('istBody');
    if (!box) return;
    if (kind === 'login') {
      box.innerHTML = '<div class="uy-card ist-gate"><div class="uy-head"><span class="uy-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span><h1>İstatistik</h1></div>' +
        '<p class="ist-gate-t">Bu sayfa yalnızca site yöneticisine açıktır.</p><a class="uy-btn ist-login" href="#/uyelik">Giriş Yap</a></div>';
    } else if (kind === 'denied') {
      box.innerHTML = '<div class="uy-card ist-gate"><div class="uy-head"><span class="uy-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span><h1>İstatistik</h1></div>' +
        '<p class="ist-gate-t">Bu sayfaya erişim yetkiniz yok.</p><a class="art-back" href="#/">‹ Anasayfa</a></div>';
    } else if (kind === 'loading') {
      box.innerHTML = '<p class="ist-loading">Yükleniyor…</p>';
    } else if (kind === 'error') {
      box.innerHTML = '<div class="uy-card ist-gate"><p class="ist-gate-t">İstatistikler şu anda yüklenemedi.</p><button type="button" class="uy-btn" id="istRetry">Yenile</button></div>';
      var b = $('istRetry'); if (b) b.addEventListener('click', function () { evaluate(); });
    }
  }

  function loadTitles() {
    if (newsTitles) return Promise.resolve(newsTitles);
    return fetch('news.json?v=' + Math.floor(Date.now() / 600000)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var map = {};
      if (j && j.categories) Object.keys(j.categories).forEach(function (c) {
        (j.categories[c] || []).forEach(function (i) { if (i && i.id && !map[i.id]) map[i.id] = i.title || ''; });
      });
      newsTitles = map;
      return map;
    }).catch(function () { return {}; });
  }

  function kpi(label, views, uniq) {
    return '<div class="ist-kpi"><span class="ist-kpi-l">' + esc(label) + '</span><b class="ist-kpi-v">' + fmt(views) + '</b><span class="ist-kpi-s">Görüntüleme</span>' +
      '<span class="ist-kpi-u"><b>' + fmt(uniq) + '</b> Tekil Ziyaretçi</span></div>';
  }

  function renderStats(s, titles) {
    var box = $('istBody');
    if (!box) return;
    var daily = Array.isArray(s.daily) ? s.daily : [];
    var top = Array.isArray(s.top_articles) ? s.top_articles : [];
    var maxV = daily.reduce(function (m, d) { return Math.max(m, Number(d.views) || 0); }, 0) || 1;
    var gen = '';
    try { if (s.generated_at) gen = new Date(s.generated_at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) { gen = ''; }
    var html = '<div class="ist-head"><div><h1>Site İstatistikleri</h1><p class="ist-sub">Yalnızca site yöneticisi görebilir.' + (gen ? ' Son güncelleme: ' + esc(gen) + ' (İstanbul)' : '') + '</p></div>' +
      '<button type="button" class="ist-refresh" id="istRefresh">↻ Yenile</button></div>';
    html += '<div class="ist-kpis">' + kpi('Bugün', s.today_views, s.today_unique) + kpi('Son 7 Gün', s.last_7d_views, s.last_7d_unique) +
      kpi('Son 30 Gün', s.last_30d_views, s.last_30d_unique) + kpi('Toplam', s.total_views, s.total_unique) + '</div>';
    html += '<div class="ist-cols"><section class="ist-panel"><div class="sh"><h2>Son 14 Gün</h2></div><div class="ist-tw"><table class="ist-table"><thead><tr><th>Tarih</th><th class="n">Görüntüleme</th><th class="n">Tekil Ziyaretçi</th></tr></thead><tbody>' +
      daily.map(function (d) {
        var w = Math.round(((Number(d.views) || 0) / maxV) * 100);
        return '<tr><td><span class="ist-day">' + esc(fmtDay(d.day)) + '</span><span class="ist-bar" aria-hidden="true"><i style="width:' + w + '%"></i></span></td><td class="n">' + fmt(d.views) + '</td><td class="n">' + fmt(d.unique) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    html += '<section class="ist-panel"><div class="sh"><h2>En Çok Okunan Haberler (Son 30 Gün)</h2></div>' +
      (top.length ? '<ol class="ist-top">' + top.map(function (t) {
        var id = String(t.article_id || '');
        var title = titles[id] || ('Haber #' + id);
        return '<li><a href="#/h/' + esc(id) + '">' + esc(title) + '</a><b>' + fmt(t.views) + '</b></li>';
      }).join('') + '</ol>' : '<p class="ist-empty">Henüz haber görüntülemesi yok.</p>') + '</section></div>';
    box.innerHTML = html;
    var rb = $('istRefresh');
    if (rb) rb.addEventListener('click', function () { rb.disabled = true; rb.textContent = 'Yenileniyor…'; evaluate(true); });
  }

  function evaluate(keepVisible) {
    if (!view || !isStatsRoute(location.hash)) return;
    var my = ++seq;
    if (!keepVisible) renderGate('loading');
    var c = client();
    if (!c) { renderGate('login'); return; }
    c.auth.getSession().then(function (r) {
      if (my !== seq) return;
      var sess = r && r.data && r.data.session;
      if (!sess || !sess.user) { renderGate('login'); return; }
      var email = String(sess.user.email || '').toLowerCase();
      if (ADMINS.indexOf(email) < 0) { renderGate('denied'); return; }
      return Promise.all([c.rpc('get_visit_summary'), loadTitles()]).then(function (res) {
        if (my !== seq || !isStatsRoute(location.hash)) return;
        var out = res[0] || {};
        if (out.error) {
          var code = String(out.error.code || ''), msg = String(out.error.message || '');
          if (code === '42501' || /unauthorized|permission denied/i.test(msg)) renderGate('denied');
          else renderGate('error');
          return;
        }
        var s = out.data;
        if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } }
        if (!s || typeof s !== 'object') { renderGate('error'); return; }
        renderStats(s, res[1] || {});
      });
    }).catch(function () { if (my === seq) renderGate('error'); });
  }

  function onRoute() {
    if (!view) return;
    if (isStatsRoute(location.hash)) {
      // app.js bilinmeyen rotayı ana sayfaya yönlendirir; görünümü ondan sonra uygula.
      showViews();
      evaluate();
      setTimeout(function () { if (isStatsRoute(location.hash)) showViews(); }, 0);
    } else if (!view.hidden) {
      view.hidden = true;
      seq++;
    }
  }

  function bindAuth() {
    if (authBound) return;
    var c = client();
    if (!c) return;
    authBound = true;
    try {
      c.auth.onAuthStateChange(function () {
        if (isStatsRoute(location.hash)) setTimeout(function () { evaluate(); }, 0);
      });
    } catch (e) { /* yoksay */ }
  }

  function init() {
    view = $('view-istatistik');
    track();
    window.addEventListener('hashchange', function () { track(); onRoute(); });
    bindAuth();
    if (isStatsRoute(location.hash)) {
      onRoute();
      // app.js ilk yönlendirmeyi veri yüklendikten sonra yapar; sonrasında tekrar uygula.
      window.addEventListener('load', function () { setTimeout(onRoute, 0); });
      [300, 1000, 2500, 5000].forEach(function (t) { setTimeout(function () { if (isStatsRoute(location.hash) && view && view.hidden) onRoute(); }, t); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
