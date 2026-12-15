/* Elitvizyon Dergi: sayı listesi (dergiler.json) ve site içi PDF okuyucu (PDF.js). */
(function () {
  'use strict';
  var PDFJS_URL = 'vendor/pdfjs/pdf.min.mjs';
  var WORKER_URL = 'vendor/pdfjs/pdf.worker.min.mjs';
  var RATIO = 949.606 / 680.315; // varsayılan sayfa oranı (yükseklik/genişlik)

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safePath(u) { return typeof u === 'string' && (/^https:\/\//i.test(u) || (/^[\w./?=&-]+$/.test(u) && u.indexOf('..') < 0)) ? u : ''; }

  var ISSUES = [];
  var pdfjsLib = null, pdfjsLoading = null;

  /* ---------- sayı kartları ---------- */
  function card(d) {
    var cover = safePath(d.kapak), pdf = safePath(d.pdf);
    var href = '#/dergi/' + encodeURIComponent(d.id);
    var meta = [d.sayi, d.tarih].filter(Boolean).map(esc).join(' · ');
    return '<article class="dg-card">' +
      '<a class="dg-cover" href="' + href + '" aria-label="' + esc(d.baslik) + ' – dergiyi oku">' +
      (cover ? '<img src="' + esc(cover) + '" alt="' + esc(d.baslik) + ' kapak" loading="lazy" width="720" height="1005">' : '<span class="dg-nocover">ELİTVİZYON<br>DERGİ</span>') +
      '<span class="dg-read">Oku</span></a>' +
      '<div class="dg-info"><b>' + esc(d.baslik) + '</b>' + (meta ? '<small>' + meta + '</small>' : '') +
      '<div class="dg-actions"><a class="btn dg-open" href="' + href + '">Dergiyi Oku</a>' +
      (pdf ? '<a class="dg-dll" href="' + esc(pdf) + '" download>PDF indir</a>' : '') + '</div></div></article>';
  }
  function renderLists() {
    var html = ISSUES.map(card).join('');
    var home = $('dergiHome'), list = $('dergiList');
    if (home) {
      home.innerHTML = html;
      var sec = $('dergiVitrin'); if (sec) sec.hidden = !ISSUES.length;
    }
    if (list) list.innerHTML = html || '<p class="empty">Dergi sayıları çok yakında burada.</p>';
  }
  function loadIssues() {
    return fetch('dergiler.json?v=' + Math.floor(Date.now() / 600000)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var arr = Array.isArray(j) ? j : (j && Array.isArray(j.dergiler) ? j.dergiler : []);
        ISSUES = arr.filter(function (d) { return d && d.id && d.pdf; });
        renderLists();
        routeNow();
      }).catch(function () { ISSUES = []; renderLists(); routeNow(); });
  }

  /* ---------- okuyucu ---------- */
  var R = {
    issue: null, pdf: null, pages: [], zoom: 1, current: 1, token: 0,
    observer: null, renderTasks: {}, rendered: {}, baseW: 0
  };

  function loadPdfJs() {
    if (pdfjsLib) return Promise.resolve(pdfjsLib);
    if (!pdfjsLoading) {
      pdfjsLoading = import(new URL(PDFJS_URL, document.baseURI).href).then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = new URL(WORKER_URL, document.baseURI).href;
        pdfjsLib = lib;
        return lib;
      });
    }
    return pdfjsLoading;
  }

  function status(msg, isErr) {
    var s = $('dgStatus');
    if (!s) return;
    if (!msg) { s.hidden = true; return; }
    s.hidden = false;
    s.innerHTML = msg;
    s.classList.toggle('err', !!isErr);
  }

  function closeReader() {
    R.token++;
    if (R.observer) { R.observer.disconnect(); R.observer = null; }
    Object.keys(R.renderTasks).forEach(function (k) { try { R.renderTasks[k].cancel(); } catch (e) {} });
    R.renderTasks = {}; R.rendered = {};
    if (R.pdf) { try { R.pdf.destroy(); } catch (e) {} R.pdf = null; }
    R.pages = [];
  }

  function stageWidth() {
    var st = $('dgStage');
    var cs = getComputedStyle(st);
    return st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  }

  function layout() {
    var avail = Math.max(200, stageWidth());
    var fit = Math.min(avail, 980);
    R.baseW = fit;
    var w = Math.round(fit * R.zoom);
    R.pages.forEach(function (p) {
      p.el.style.width = w + 'px';
      if (!R.rendered[p.num]) p.el.style.height = Math.round(w * p.ratio) + 'px';
    });
    $('dgZoom').textContent = Math.round(R.zoom * 100) + '%';
  }

  function clearRendered() {
    Object.keys(R.renderTasks).forEach(function (k) { try { R.renderTasks[k].cancel(); } catch (e) {} });
    R.renderTasks = {};
    R.pages.forEach(function (p) {
      var c = p.el.querySelector('canvas');
      if (c) c.remove();
      p.el.classList.remove('done');
      p.el.style.height = '';
    });
    R.rendered = {};
  }

  function renderPage(p) {
    if (!R.pdf || R.rendered[p.num]) return;
    R.rendered[p.num] = 'loading';
    var token = R.token;
    R.pdf.getPage(p.num).then(function (page) {
      if (token !== R.token) return;
      var cssW = p.el.clientWidth || R.baseW;
      var vp1 = page.getViewport({ scale: 1 });
      p.ratio = vp1.height / vp1.width;
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var scale = (cssW / vp1.width) * dpr;
      // bellek sınırı: çok büyük tuvaller mobilde çöker
      var vp = page.getViewport({ scale: scale });
      var maxPx = 4096 * 4096;
      if (vp.width * vp.height > maxPx) { scale *= Math.sqrt(maxPx / (vp.width * vp.height)); vp = page.getViewport({ scale: scale }); }
      var canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
      canvas.setAttribute('aria-label', 'Sayfa ' + p.num);
      var ctx = canvas.getContext('2d', { alpha: false });
      var task = page.render({ canvasContext: ctx, viewport: vp });
      R.renderTasks[p.num] = task;
      return task.promise.then(function () {
        if (token !== R.token) return;
        delete R.renderTasks[p.num];
        p.el.style.height = '';
        p.el.appendChild(canvas);
        p.el.classList.add('done');
        R.rendered[p.num] = 'done';
      });
    }).catch(function (e) {
      if (e && e.name === 'RenderingCancelledException') return;
      delete R.rendered[p.num];
      console.warn('Sayfa çizilemedi', p.num, e);
    });
  }

  function releasePage(p) {
    if (R.renderTasks[p.num]) { try { R.renderTasks[p.num].cancel(); } catch (e) {} delete R.renderTasks[p.num]; }
    var c = p.el.querySelector('canvas');
    if (c) { c.width = 0; c.height = 0; c.remove(); }
    p.el.classList.remove('done');
    delete R.rendered[p.num];
    p.el.style.height = Math.round((p.el.clientWidth || R.baseW) * p.ratio) + 'px';
  }

  function setupObserver() {
    if (!('IntersectionObserver' in window)) {
      R.pages.forEach(renderPage);
      return;
    }
    R.observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var num = +en.target.dataset.page;
        var p = R.pages[num - 1];
        if (!p) return;
        if (en.isIntersecting) renderPage(p);
        else if (R.rendered[num] && Math.abs(num - R.current) > 3) releasePage(p);
      });
    }, { root: null, rootMargin: '600px 0px', threshold: 0.01 });
    R.pages.forEach(function (p) { R.observer.observe(p.el); });
  }

  function updateCurrent() {
    var stage = $('dgStage');
    if (!R.pages.length) return;
    var mid = window.innerHeight * 0.45;
    var best = R.current, bestDist = Infinity;
    R.pages.forEach(function (p) {
      var r = p.el.getBoundingClientRect();
      var d = (r.top <= mid && r.bottom >= mid) ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
      if (d < bestDist) { bestDist = d; best = p.num; }
    });
    if (best !== R.current) {
      R.current = best;
      var inp = $('dgPage');
      if (document.activeElement !== inp) inp.value = best;
    }
    $('dgPrev').disabled = R.current <= 1;
    $('dgNext').disabled = R.pdf ? R.current >= R.pdf.numPages : true;
  }

  function goTo(n) {
    if (!R.pdf) return;
    n = Math.max(1, Math.min(R.pdf.numPages, n | 0));
    var p = R.pages[n - 1];
    if (!p) return;
    var header = $('top');
    var off = (header ? header.offsetHeight : 0) + 8;
    var y = p.el.getBoundingClientRect().top + window.scrollY - off;
    window.scrollTo(0, Math.max(0, y));
    R.current = n;
    $('dgPage').value = n;
    renderPage(p);
    updateCurrent();
  }

  function setZoom(z) {
    z = Math.max(0.5, Math.min(3, Math.round(z * 100) / 100));
    if (z === R.zoom) return;
    var keep = R.current;
    R.zoom = z;
    clearRendered();
    layout();
    goTo(keep);
    R.pages.forEach(function (p) {
      var r = p.el.getBoundingClientRect();
      if (r.bottom > -600 && r.top < window.innerHeight + 600) renderPage(p);
    });
  }

  function openReader(id) {
    var app = window.EVApp;
    var issue = null;
    for (var i = 0; i < ISSUES.length; i++) if (ISSUES[i].id === id) issue = ISSUES[i];
    app.showOku();
    closeReader();
    var token = R.token;
    R.zoom = 1; R.current = 1;
    $('dgPage').value = 1;
    var stage = $('dgStage');
    stage.innerHTML = '';
    var st = document.createElement('p'); st.className = 'dg-status'; st.id = 'dgStatus'; stage.appendChild(st);
    if (!issue) {
      $('dgTitle').textContent = 'Dergi bulunamadı';
      $('dgDownload').hidden = true;
      status('Bu dergi sayısı bulunamadı. <a href="#/dergi">Dergi sayfasına dön</a>', true);
      document.title = 'Dergi bulunamadı | Elit Vizyon Medya';
      return;
    }
    R.issue = issue;
    $('dgTitle').textContent = issue.baslik + (issue.sayi ? ' – ' + issue.sayi : '');
    var pdfUrl = safePath(issue.pdf);
    var dl = $('dgDownload');
    dl.hidden = !pdfUrl;
    dl.href = pdfUrl || '#';
    dl.setAttribute('download', (pdfUrl.split('?')[0].split('/').pop() || 'dergi.pdf'));
    $('dgTotal').textContent = '–';
    document.title = issue.baslik + ' | Elit Vizyon Medya';
    app.setMeta(issue.baslik + ' sayısını Elit Vizyon Medya sitesinde okuyun.');
    status('Dergi yükleniyor…');

    Promise.all([loadPdfJs(), Promise.resolve(pdfUrl)]).then(function (r) {
      if (token !== R.token) return null;
      var lib = r[0];
      return lib.getDocument({ url: new URL(pdfUrl, document.baseURI).href }).promise;
    }).then(function (pdf) {
      if (!pdf) return;
      if (token !== R.token) { pdf.destroy(); return; }
      R.pdf = pdf;
      $('dgTotal').textContent = pdf.numPages;
      $('dgPage').max = pdf.numPages;
      status('');
      var chain = Promise.resolve();
      for (var n = 1; n <= pdf.numPages; n++) {
        (function (num) {
          var el = document.createElement('div');
          el.className = 'dg-page';
          el.dataset.page = num;
          el.innerHTML = '<span class="dg-num">' + num + '</span>';
          stage.appendChild(el);
          R.pages.push({ num: num, el: el, ratio: RATIO });
        })(n);
      }
      layout();
      // ilk sayfanın gerçek oranını al
      pdf.getPage(1).then(function (pg) {
        if (token !== R.token) return;
        var v = pg.getViewport({ scale: 1 });
        var ratio = v.height / v.width;
        R.pages.forEach(function (p) { p.ratio = ratio; });
        layout();
        setupObserver();
        renderPage(R.pages[0]);
        updateCurrent();
      });
    }).catch(function (e) {
      if (token !== R.token) return;
      console.warn(e);
      status('Dergi şu an görüntülenemiyor. ' + (pdfUrl ? '<a href="' + esc(pdfUrl) + '" download>PDF olarak indirin</a>.' : ''), true);
    });
  }

  function showList() {
    window.EVApp.showDergi();
    renderLists();
    document.title = 'Dergi | Elit Vizyon Medya';
    window.EVApp.setMeta('Elitvizyon Dergi sayılarını Elit Vizyon Medya sitesinde okuyun.');
    var a = document.querySelector('#catNav a.on'); if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  var loaded = false;
  function routeNow() {
    loaded = true;
    var h = location.hash || '';
    if (/^#\/dergi\/?$/.test(h) || /^#\/dergi\/[\w-]+\/?$/.test(h)) window.EVApp && routeFromApp(h);
  }
  function routeFromApp(h) {
    if (/^#\/dergi\/?$/.test(h)) { showList(); return true; }
    var m = h.match(/^#\/dergi\/([\w-]+)\/?$/);
    if (m) { openReader(m[1]); return true; }
    return false;
  }

  window.EVDergi = {
    route: function (h) {
      if (!/^#\/dergi(\/|$)/.test(h)) return false;
      if (!loaded) {
        // liste henüz gelmedi: görünümü aç, yüklenince tekrar yönlendirilir
        if (/^#\/dergi\/?$/.test(h)) { showList(); return true; }
        window.EVApp.showOku(); status('Dergi yükleniyor…'); return true;
      }
      return routeFromApp(h);
    },
    close: function () { if (R.pdf || R.pages.length) closeReader(); }
  };

  /* ---------- araçlar ---------- */
  function bind() {
    $('dgPrev').addEventListener('click', function () { goTo(R.current - 1); });
    $('dgNext').addEventListener('click', function () { goTo(R.current + 1); });
    $('dgZoomIn').addEventListener('click', function () { setZoom(R.zoom + 0.25); });
    $('dgZoomOut').addEventListener('click', function () { setZoom(R.zoom - 0.25); });
    $('dgFit').addEventListener('click', function () { setZoom(1); });
    $('dgPage').addEventListener('change', function () { goTo(parseInt(this.value, 10) || 1); });
    $('dgPage').addEventListener('keydown', function (e) { if (e.key === 'Enter') { goTo(parseInt(this.value, 10) || 1); this.blur(); } });
    document.addEventListener('keydown', function (e) {
      if ($('view-oku').hidden || /input|textarea/i.test((e.target.tagName || ''))) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); goTo(R.current + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goTo(R.current - 1); }
      else if (e.key === '+' || e.key === '=') setZoom(R.zoom + 0.25);
      else if (e.key === '-') setZoom(R.zoom - 0.25);
    });
    var tick = false;
    window.addEventListener('scroll', function () {
      if ($('view-oku').hidden || tick) return;
      tick = true;
      requestAnimationFrame(function () { tick = false; updateCurrent(); });
    }, { passive: true });
    var rt;
    window.addEventListener('resize', function () {
      if ($('view-oku').hidden || !R.pdf) return;
      clearTimeout(rt);
      rt = setTimeout(function () { var keep = R.current; clearRendered(); layout(); goTo(keep); R.pages.forEach(function (p) { var r = p.el.getBoundingClientRect(); if (r.bottom > -600 && r.top < innerHeight + 600) renderPage(p); }); }, 200);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { bind(); loadIssues(); });
  else { bind(); loadIssues(); }
})();
