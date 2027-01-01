/* Elitvizyon Medya – haber yorumları (Supabase). Yalnızca herkese açık URL ve publishable key kullanılır.
   Kullanıcı metinleri asla innerHTML ile yazılmaz; yalnızca textContent / DOM oluşturma kullanılır. */
(function () {
  'use strict';

  var SB_URL = 'https://zlgkuvtexdoixazsmejm.supabase.co';
  var SB_KEY = 'sb_publishable_MfuD5r8jRDcFxU2Oiuo9Bw_JbXAX6e9';
  var TABLE = 'article_comments';
  var MIN = 2, MAX = 1500, NAME_MAX = 80;
  var RETURN_KEY = 'ev_yorum_donus';

  var sb = null, ownClient = false;
  var user = null, myName = '', authReady = false, subscribed = false;
  var currentId = null, loadSeq = 0, comments = [];
  var root = null, ui = {};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* Kurumsal kitap reklamı: haber içeriğinden bağımsız. */
  function mountBookAd() {
    if (!detectArticle() || document.getElementById('ev-kod-sifir-ad')) return;
    var art = document.querySelector('main article.art') || document.querySelector('#view-haber article.art');
    if (!art) return;
    var ad = el('aside'); ad.id = 'ev-kod-sifir-ad';
    ad.setAttribute('aria-label','Reklam');
    ad.style.cssText='margin:24px 0;padding:12px;border:1px solid #ddd;border-radius:12px;background:#fff;color:#222';
    var label=el('p',null,'REKLAM · ELİTVİZYON MEDYA YAYINLARI');
    label.style.cssText='font:12px Arial,sans-serif;color:#555;margin:0 0 8px';
    ad.appendChild(label);
    var frame=el('iframe'); frame.title='KOD SIFIR kitap tanıtımı'; frame.src='/kod-sifir/banner.html?v=54892459'; frame.loading='lazy';
    frame.style.cssText='display:block;width:100%;height:clamp(242px,21vw,300px);border:0;border-radius:8px';
    ad.appendChild(frame);
    var links=el('div'); links.style.cssText='display:flex;flex-wrap:wrap;gap:12px;margin-top:10px';
    var preview=el('a',null,'İlk 15 sayfayı oku'); preview.href='/kod-sifir/'; preview.style.color='#cb1020';
    var buy=el('a',null,'149,90 TL · Satın al'); buy.href='https://shopier.com/54892459'; buy.rel='sponsored'; buy.style.color='#cb1020';
    links.appendChild(preview); links.appendChild(buy); ad.appendChild(links);
    var paragraphs=Array.prototype.slice.call(art.querySelectorAll('p')).filter(function(p){return p.textContent.trim().length>100;});
    var anchor=paragraphs[2] || paragraphs[paragraphs.length-1];
    if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(ad,anchor.nextSibling); else art.appendChild(ad);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mountBookAd); else mountBookAd();
  window.addEventListener('hashchange',function(){var old=document.getElementById('ev-kod-sifir-ad');if(old)old.remove();setTimeout(mountBookAd,300);});

  /* ---------- Supabase istemcisi ---------- */
  function getClient() {
    if (sb) return sb;
    try {
      if (window.EVUyelik && window.EVUyelik.client) { sb = window.EVUyelik.client; return sb; }
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        sb = window.supabase.createClient(SB_URL, SB_KEY, {
          auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        ownClient = true;
      }
    } catch (e) { sb = null; }
    return sb;
  }

  /* ---------- Hangi haber? ---------- */
  function detectArticle() {
    var p = location.pathname || '';
    var m = p.match(/^\/haber\/([A-Za-z0-9_-]{4,64})\/?(?:index\.html)?$/);
    if (m) return { id: m[1], statik: true };
    if (document.getElementById('view-haber')) {
      var hm = (location.hash || '').match(/^#\/h\/([A-Za-z0-9_-]{4,64})$/);
      if (hm) return { id: hm[1], statik: false };
    }
    return null;
  }

  /* ---------- Görünüm iskeleti ---------- */
  function build() {
    root = el('section', 'yorumlar');
    root.id = 'yorumlar';
    root.setAttribute('aria-label', 'Yorumlar');

    var head = el('div', 'yorumlar-bas');
    var h = el('h2', 'yorumlar-h');
    h.appendChild(document.createTextNode('Yorumlar '));
    ui.count = el('span', 'yorumlar-sayi', '(0)');
    h.appendChild(ui.count);
    head.appendChild(h);
    root.appendChild(head);

    ui.form = el('div', 'yorumlar-form');
    root.appendChild(ui.form);

    ui.status = el('p', 'yorumlar-durum', 'Yorumlar yükleniyor…');
    ui.status.setAttribute('role', 'status');
    ui.status.setAttribute('aria-live', 'polite');
    root.appendChild(ui.status);

    ui.list = el('ul', 'yorumlar-liste');
    root.appendChild(ui.list);
  }

  function mount(info) {
    if (!root) build();
    var pre = document.getElementById('yorumlar');
    if (pre && pre !== root && pre.parentNode) pre.parentNode.removeChild(pre);
    if (info.statik) {
      var art = document.querySelector('main article.art') || document.querySelector('article.art');
      if (!art) return false;
      var all = art.querySelector('.sh-all');
      var anchor = all ? all.parentNode : null;
      if (anchor && anchor.parentNode === art) art.insertBefore(root, anchor); else art.appendChild(root);
    } else {
      var a = document.querySelector('#view-haber article.art');
      if (!a) return false;
      a.appendChild(root);
    }
    return true;
  }

  /* ---------- Tarih ---------- */
  function fmtDate(s) {
    try {
      return new Date(s).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return String(s || '').slice(0, 16); }
  }

  /* ---------- Yorum listesi ---------- */
  function renderList() {
    if (!ui.list || !ui.count) return;
    ui.list.textContent = '';
    ui.count.textContent = '(' + comments.length + ')';
    comments.forEach(function (c) {
      var li = el('li', 'yorum');
      var top = el('div', 'yorum-ust');
      var av = el('span', 'yorum-avatar', (String(c.author_name || 'Ü').trim().charAt(0) || 'Ü').toLocaleUpperCase('tr-TR'));
      av.setAttribute('aria-hidden', 'true');
      top.appendChild(av);
      var meta = el('div', 'yorum-meta');
      meta.appendChild(el('span', 'yorum-ad', String(c.author_name || 'Üye')));
      var t = el('time', 'yorum-tarih', fmtDate(c.created_at));
      if (c.created_at) t.setAttribute('datetime', String(c.created_at));
      meta.appendChild(t);
      top.appendChild(meta);
      if (user && c.user_id && c.user_id === user.id) {
        var del = el('button', 'yorum-sil', 'Sil');
        del.type = 'button';
        del.setAttribute('aria-label', 'Yorumunu sil');
        del.addEventListener('click', function () { removeComment(c, del); });
        top.appendChild(del);
      }
      li.appendChild(top);
      li.appendChild(el('p', 'yorum-metin', String(c.content || '')));
      ui.list.appendChild(li);
    });
  }

  function setStatus(text, kind) {
    ui.status.textContent = text || '';
    ui.status.hidden = !text;
    ui.status.className = 'yorumlar-durum' + (kind ? ' ' + kind : '');
  }

  function loadComments() {
    var id = currentId; if (!id) return;
    var seq = ++loadSeq;
    setStatus('Yorumlar yükleniyor…');
    var url = SB_URL + '/rest/v1/' + TABLE + '?select=id,article_id,user_id,author_name,content,created_at&article_id=eq.' + encodeURIComponent(id) + '&order=created_at.desc&limit=500';
    fetch(url, { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (rows) {
        if (seq !== loadSeq || id !== currentId) return;
        comments = Array.isArray(rows) ? rows : [];
        renderList();
        setStatus(comments.length ? '' : 'Henüz yorum yok. İlk yorumu sen yaz!');
      })
      .catch(function () {
        if (seq !== loadSeq || id !== currentId) return;
        setStatus('Yorumlar şu anda yüklenemedi. Lütfen daha sonra tekrar dene.', 'hata');
      });
  }

  /* ---------- Form ---------- */
  function msg(text, kind) {
    if (!ui.msg) return;
    ui.msg.textContent = text || '';
    ui.msg.hidden = !text;
    ui.msg.className = 'yorumlar-msg' + (kind ? ' ' + kind : '');
  }

  var formMode = null;
  function renderForm(force) {
    if (!ui.form) return;
    var mode = !authReady ? 'bekle' : (user ? 'uye:' + user.id + ':' + (currentId || '') : 'misafir');
    if (!force && mode === formMode) return;
    formMode = mode;
    ui.form.textContent = '';
    ui.msg = null;
    if (!authReady) return;
    if (user) {
      var who = el('p', 'yorumlar-kim');
      who.appendChild(document.createTextNode('Yorum yapan: '));
      who.appendChild(el('strong', '', myName || 'Üye'));
      ui.form.appendChild(who);

      var ta = el('textarea', 'yorumlar-alan');
      ta.id = 'yorumMetin';
      ta.rows = 4;
      ta.maxLength = MAX;
      ta.placeholder = 'Bu haber hakkında ne düşünüyorsun?';
      ta.setAttribute('aria-label', 'Yorumun');
      ui.form.appendChild(ta);

      var row = el('div', 'yorumlar-satir');
      var cnt = el('span', 'yorumlar-karakter', '0 / ' + MAX);
      row.appendChild(cnt);
      var btn = el('button', 'yorumlar-gonder', 'Yorum Gönder');
      btn.type = 'button';
      row.appendChild(btn);
      ui.form.appendChild(row);

      ui.msg = el('p', 'yorumlar-msg');
      ui.msg.hidden = true;
      ui.msg.setAttribute('role', 'status');
      ui.msg.setAttribute('aria-live', 'polite');
      ui.form.appendChild(ui.msg);

      ta.addEventListener('input', function () { cnt.textContent = ta.value.length + ' / ' + MAX; });
      btn.addEventListener('click', function () { submit(ta, btn); });
      ui.ta = ta;
    } else {
      var box = el('div', 'yorumlar-giris');
      box.appendChild(el('p', 'yorumlar-giris-yazi', 'Yorum yapmak için giriş yapın veya ücretsiz üye olun.'));
      var btns = el('div', 'yorumlar-giris-btn');
      var b1 = el('button', 'yorumlar-gonder', 'Giriş Yap');
      b1.type = 'button';
      b1.addEventListener('click', function () { goAuth('giris'); });
      var b2 = el('button', 'yorumlar-uye', 'Ücretsiz Üye Ol');
      b2.type = 'button';
      b2.addEventListener('click', function () { goAuth('kayit'); });
      btns.appendChild(b1); btns.appendChild(b2);
      box.appendChild(btns);
      ui.form.appendChild(box);
    }
  }

  function goAuth(mode) {
    var back = location.href;
    try { sessionStorage.setItem(RETURN_KEY, back); sessionStorage.setItem(RETURN_KEY + '_mod', mode); } catch (e) { /* yoksay */ }
    if (document.getElementById('view-uyelik')) {
      if (!/^#\/uyelik/.test(location.hash || '')) location.hash = '#/uyelik';
      if (mode === 'kayit') {
        setTimeout(function () { var t = document.getElementById('uyTab-kayit'); if (t) t.click(); }, 60);
      }
    } else {
      location.href = '/#/uyelik';
    }
  }

  /* Giriş/kayıt sayfasından dönüş: yorum bölümünden gidildiyse ve giriş yapıldıysa habere geri dön */
  function applyKayitTab() {
    if (!document.getElementById('view-uyelik')) return;
    if (!/^#\/uyelik/.test(location.hash || '')) return;
    var m = null;
    try { m = sessionStorage.getItem(RETURN_KEY + '_mod'); } catch (e) { /* yoksay */ }
    if (m !== 'kayit') return;
    try { sessionStorage.removeItem(RETURN_KEY + '_mod'); } catch (e) { /* yoksay */ }
    setTimeout(function () { var t = document.getElementById('uyTab-kayit'); if (t && !user) t.click(); }, 80);
  }

  function maybeReturn() {
    applyKayitTab();
    if (!user) return;
    if (!/^#\/uyelik\/?(\?.*)?$/.test(location.hash || '')) return;
    var back = null;
    try { back = sessionStorage.getItem(RETURN_KEY); } catch (e) { /* yoksay */ }
    if (!back) return;
    try { sessionStorage.removeItem(RETURN_KEY); } catch (e) { /* yoksay */ }
    var u;
    try { u = new URL(back, location.href); } catch (e) { return; }
    if (u.origin !== location.origin) return;
    if (/^\/haber\/[A-Za-z0-9_-]{4,64}\/?$/.test(u.pathname)) { location.href = u.pathname + '#yorumlar'; return; }
    if (u.pathname === location.pathname && /^#\/h\/[A-Za-z0-9_-]{4,64}$/.test(u.hash)) {
      location.hash = u.hash;
      setTimeout(function () { if (root && root.scrollIntoView) root.scrollIntoView({ block: 'start' }); }, 150);
    }
  }

  function submit(ta, btn) {
    var c = getClient();
    var text = (ta.value || '').trim();
    msg('');
    if (!user) { msg('Yorum yapmak için giriş yapmalısın.', 'hata'); return; }
    if (text.length < MIN) { msg('Yorum en az ' + MIN + ' karakter olmalı.', 'hata'); ta.focus(); return; }
    if (text.length > MAX) { msg('Yorum en fazla ' + MAX + ' karakter olabilir.', 'hata'); return; }
    if (!c || !currentId) { msg('Bağlantı kurulamadı. Lütfen sayfayı yenileyip tekrar dene.', 'hata'); return; }
    var id = currentId, uid = user.id;
    btn.disabled = true; ta.disabled = true;
    c.from(TABLE).insert({ article_id: id, user_id: uid, author_name: (myName || 'Üye').slice(0, NAME_MAX), content: text })
      .select('id,article_id,user_id,author_name,content,created_at').single()
      .then(function (r) {
        if (r.error) throw r.error;
        if (id === currentId && r.data) {
          comments.unshift(r.data);
          renderList();
          setStatus('');
          if (ui.ta) { ui.ta.value = ''; }
          msg('Yorumun yayınlandı.', 'ok');
          var cnt = ui.form.querySelector('.yorumlar-karakter'); if (cnt) cnt.textContent = '0 / ' + MAX;
        }
      })
      .catch(function () { msg('Yorum gönderilemedi. Lütfen tekrar dene.', 'hata'); })
      .then(function () { btn.disabled = false; ta.disabled = false; });
  }

  function removeComment(c, btn) {
    var cl = getClient();
    if (!cl || !user || c.user_id !== user.id) return;
    if (!window.confirm('Bu yorumu silmek istediğine emin misin?')) return;
    btn.disabled = true;
    cl.from(TABLE).delete().eq('id', c.id).eq('user_id', user.id)
      .then(function (r) {
        if (r.error) throw r.error;
        comments = comments.filter(function (x) { return x.id !== c.id; });
        renderList();
        if (!comments.length) setStatus('Henüz yorum yok. İlk yorumu sen yaz!');
      })
      .catch(function () { btn.disabled = false; window.alert('Yorum silinemedi. Lütfen tekrar dene.'); });
  }

  /* ---------- Oturum ---------- */
  function metaName(u) { return (u && u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || ''; }

  function resolveName(u) {
    var fallback = (metaName(u) || '').trim() || ((u && u.email) || '').split('@')[0] || 'Üye';
    var c = getClient();
    if (!c || !u) return Promise.resolve(fallback);
    return c.from('profiles').select('full_name').eq('id', u.id).maybeSingle()
      .then(function (r) {
        var n = r && !r.error && r.data && r.data.full_name ? String(r.data.full_name).trim() : '';
        return n || fallback;
      })
      .catch(function () { return fallback; });
  }

  function setUser(u) {
    var prev = user && user.id;
    var next = u && u.id;
    user = u || null;
    authReady = true;
    if (!next) { myName = ''; renderForm(); renderList(); maybeReturn(); return; }
    if (prev !== next) {
      myName = (metaName(u) || '').trim() || ((u.email) || '').split('@')[0] || 'Üye';
      renderForm(); renderList();
      resolveName(u).then(function (n) {
        if (user && user.id === next) { myName = n; var s = ui.form.querySelector('.yorumlar-kim strong'); if (s) s.textContent = n; }
      });
    } else {
      renderForm(); renderList();
    }
    maybeReturn();
  }

  function initAuth() {
    var c = getClient();
    if (!c) { authReady = true; renderForm(); return; }
    if (!subscribed) {
      subscribed = true;
      try {
        c.auth.onAuthStateChange(function (event, s) {
          setTimeout(function () { setUser(s && s.user ? s.user : null); }, 0);
        });
      } catch (e) { /* yoksay */ }
    }
    c.auth.getSession().then(function (r) {
      setUser(r && r.data && r.data.session && r.data.session.user ? r.data.session.user : null);
    }).catch(function () { setUser(null); });
  }

  /* ---------- Rota ---------- */
  function sync() {
    var info = detectArticle();
    if (!info) {
      currentId = null;
      if (root && root.parentNode) root.parentNode.removeChild(root);
      maybeReturn();
      return;
    }
    if (!mount(info)) return;
    if (info.id !== currentId) {
      currentId = info.id;
      comments = [];
      renderList();
      renderForm();
      loadComments();
    }
    if (location.hash === '#yorumlar' && root.scrollIntoView) setTimeout(function () { root.scrollIntoView({ block: 'start' }); }, 100);
  }

  function start() {
    sync();
    initAuth();
    window.addEventListener('hashchange', sync);
    /* SPA haber içeriği sonradan çizilebilir; görünüm değişimlerini izle */
    var v = document.getElementById('view-haber');
    if (v && window.MutationObserver) {
      new MutationObserver(function () { if (!v.hidden) sync(); }).observe(v, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
