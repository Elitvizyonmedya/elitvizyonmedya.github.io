/* Elit Vizyon Medya – üyelik (Supabase Auth). Yalnızca herkese açık URL ve publishable key kullanılır. */
(function () {
  'use strict';

  var SB_URL = 'https://zlgkuvtexdoixazsmejm.supabase.co';
  var SB_KEY = 'sb_publishable_MfuD5r8jRDcFxU2Oiuo9Bw_JbXAX6e9';
  var REDIRECT = 'https://elitvizyon.net/#/uyelik';

  function $(id) { return document.getElementById(id); }

  var sb = null;
  try {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      sb = window.supabase.createClient(SB_URL, SB_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
  } catch (e) { sb = null; }
  window.EVUyelik = { client: sb, ready: !!sb };

  var session = null, recovery = false, profile = null, tab = 'giris';
  var urlNotice = readUrlNotice();

  /* ---------- URL'den gelen doğrulama / sıfırlama bilgileri ---------- */
  function readUrlNotice() {
    var out = null, changed = false;
    try {
      var qs = new URLSearchParams(location.search);
      var h = location.hash || '';
      var hp = h.indexOf('access_token=') >= 0 || h.indexOf('error=') >= 0 ? new URLSearchParams(h.replace(/^#\/?/, '').replace(/^\/?uyelik&?/, '')) : null;
      var type = qs.get('type') || (hp && hp.get('type'));
      var err = qs.get('error_description') || qs.get('error') || (hp && (hp.get('error_description') || hp.get('error')));
      var code = qs.get('error_code') || (hp && hp.get('error_code'));
      if (type === 'recovery') recovery = true;
      if (err) {
        var t = (err + ' ' + (code || '')).toLowerCase();
        if (/expired|otp_expired/.test(t)) out = { kind: 'err', text: 'Bağlantının süresi dolmuş veya bağlantı daha önce kullanılmış. Lütfen yeni bir bağlantı iste.' };
        else out = { kind: 'err', text: 'Bağlantı doğrulanamadı. Lütfen yeni bir bağlantı iste.' };
      }
      if (qs.has('error') || qs.has('error_description') || qs.has('type')) {
        ['error', 'error_description', 'error_code', 'type'].forEach(function (k) { qs.delete(k); });
        changed = true;
      }
      if (changed && window.history && history.replaceState) {
        var s = qs.toString();
        history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + (location.hash || ''));
      }
    } catch (e) { /* yoksay */ }
    return out;
  }

  function cleanCodeParam() {
    try {
      var qs = new URLSearchParams(location.search);
      if (!qs.has('code') || !window.history || !history.replaceState) return;
      qs.delete('code');
      var s = qs.toString();
      history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + (location.hash || ''));
    } catch (e) { /* yoksay */ }
  }

  /* ---------- Hata mesajları ---------- */
  function trError(err) {
    if (!err) return 'Bir hata oluştu. Lütfen tekrar dene.';
    var msg = String(err.message || err.error_description || err.msg || '').toLowerCase();
    var code = String(err.code || '').toLowerCase();
    var status = err.status || 0;
    if (err.name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|network request failed|load failed|fetch/.test(msg) || (typeof navigator !== 'undefined' && navigator.onLine === false))
      return 'Bağlantı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.';
    if (code === 'invalid_credentials' || /invalid login credentials/.test(msg)) return 'E-posta veya şifre hatalı. Bilgilerini kontrol edip tekrar dene.';
    if (code === 'email_not_confirmed' || /email not confirmed/.test(msg)) return 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki doğrulama linkine tıklayıp tekrar dene.';
    if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already exists/.test(msg)) return 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapabilir veya şifreni sıfırlayabilirsin.';
    if (code === 'weak_password' || /password should be at least|password is too short|weak password/.test(msg)) return 'Şifre çok kısa. En az 6 karakterlik bir şifre belirle.';
    if (code === 'same_password' || /should be different from the old password/.test(msg)) return 'Yeni şifre eski şifrenle aynı olamaz. Farklı bir şifre belirle.';
    if (status === 429 || /rate limit|too many requests|security purposes/.test(msg) || /rate_limit/.test(code)) return 'Çok fazla deneme yapıldı. Lütfen birkaç dakika bekleyip tekrar dene.';
    if (code === 'validation_failed' || /unable to validate email|invalid email|invalid format/.test(msg)) return 'Geçerli bir e-posta adresi gir.';
    if (code === 'signup_disabled' || /signups not allowed/.test(msg)) return 'Yeni üyelik şu anda kapalı. Lütfen daha sonra tekrar dene.';
    if (/email address .* is invalid/.test(msg)) return 'Bu e-posta adresi geçersiz görünüyor. Lütfen kontrol et.';
    if (code === 'session_not_found' || /session/.test(msg) && /missing|not found|expired/.test(msg)) return 'Oturumun sona ermiş. Lütfen tekrar giriş yap.';
    return 'İşlem tamamlanamadı. Lütfen tekrar dene.';
  }

  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }

  /* ---------- Mesaj alanları ---------- */
  function showMsg(id, text, kind) {
    var el = $(id); if (!el) return;
    el.textContent = text || '';
    el.className = 'uy-msg' + (text ? ' is-' + (kind || 'err') : '');
    el.hidden = !text;
  }
  function busy(form, on) {
    var b = form.querySelector('button[type="submit"]');
    if (!b) return;
    if (on) { b.dataset.label = b.textContent; b.disabled = true; b.textContent = 'Lütfen bekle…'; }
    else { b.disabled = false; if (b.dataset.label) b.textContent = b.dataset.label; }
  }
  function unavailable(id) {
    showMsg(id, 'Üyelik servisine şu anda ulaşılamıyor. Lütfen sayfayı yenileyip tekrar dene.', 'err');
  }

  /* ---------- Görünümler ---------- */
  function setTab(t) {
    tab = t;
    ['giris', 'kayit'].forEach(function (k) {
      var b = $('uyTab-' + k);
      if (b) { b.classList.toggle('on', k === t); b.setAttribute('aria-selected', k === t ? 'true' : 'false'); }
    });
    $('uyPane-giris').hidden = t !== 'giris';
    $('uyPane-kayit').hidden = t !== 'kayit';
    $('uyPane-sifirla').hidden = t !== 'sifirla';
    $('uyTabs').hidden = t === 'sifirla';
  }
  function render() {
    var v = $('view-uyelik'); if (!v) return;
    var signed = !!(session && session.user);
    $('uyLoading').hidden = true;
    if (recovery && signed) {
      $('uyAuth').hidden = true; $('uyAccount').hidden = true; $('uyNewPass').hidden = false;
      return;
    }
    $('uyNewPass').hidden = true;
    if (signed) {
      $('uyAuth').hidden = true; $('uyAccount').hidden = false;
      fillAccount();
    } else {
      $('uyAccount').hidden = true; $('uyAuth').hidden = false;
      setTab(tab);
    }
  }

  function fmtDate(s) {
    if (!s) return '–';
    try { return new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }); }
    catch (e) { return String(s).slice(0, 10); }
  }
  function metaName(u) { return (u && u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || ''; }

  function fillAccount() {
    var u = session.user;
    var name = (profile && profile.full_name) || metaName(u);
    var email = (profile && profile.email) || u.email || '';
    var created = (profile && profile.created_at) || u.created_at;
    $('uyAccName').textContent = name || '–';
    $('uyAccEmail').textContent = email || '–';
    $('uyAccDate').textContent = fmtDate(created);
    var inp = $('uyNameInput');
    if (document.activeElement !== inp) inp.value = name || '';
    $('uyAccHello').textContent = name ? 'Hoş geldin, ' + name.split(/\s+/)[0] + '!' : 'Hoş geldin!';
  }

  function loadProfile() {
    if (!sb || !session || !session.user) { profile = null; return Promise.resolve(); }
    var uid = session.user.id;
    return sb.from('profiles').select('id, full_name, email, created_at').eq('id', uid).maybeSingle()
      .then(function (r) { profile = (r && !r.error && r.data) ? r.data : null; })
      .catch(function () { profile = null; })
      .then(function () { updateHeader(); if (session && session.user && session.user.id === uid) render(); });
  }

  /* ---------- Üst menü / mobil menü ---------- */
  function shortName() {
    var u = session && session.user; if (!u) return '';
    var n = ((profile && profile.full_name) || metaName(u) || '').trim();
    if (n) { var f = n.split(/\s+/)[0]; return f.length > 14 ? f.slice(0, 13) + '…' : f; }
    return (u.email || '').split('@')[0].slice(0, 14) || 'Üye';
  }
  function updateHeader() {
    var signed = !!(session && session.user);
    var btn = $('uyeBtn'), dr = $('uyeDrawer');
    if (btn) {
      if (signed) {
        btn.classList.add('is-in');
        btn.innerHTML = '<span class="uye-n"></span><span class="uye-h">Hesabım</span>';
        btn.querySelector('.uye-n').textContent = shortName();
        btn.setAttribute('aria-label', 'Hesabım – ' + shortName());
      } else {
        btn.classList.remove('is-in');
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg><span>Üye Girişi</span>';
        btn.setAttribute('aria-label', 'Üye Girişi');
      }
    }
    if (dr) {
      dr.textContent = signed ? shortName() + ' · Hesabım' : 'Üye Girişi';
    }
  }

  /* ---------- Başlatma ---------- */
  function init() {
    if (!$('view-uyelik')) return;
    bindForms();
    if (!sb) { $('uyLoading').hidden = true; $('uyAuth').hidden = false; setTab('giris'); if (urlNotice) showMsg('uyLoginMsg', urlNotice.text, 'err'); return; }

    sb.auth.onAuthStateChange(function (event, s) {
      if (event === 'PASSWORD_RECOVERY') {
        recovery = true;
        session = s;
        if (!/^#\/uyelik/.test(location.hash)) location.hash = '#/uyelik';
        updateHeader(); render();
        return;
      }
      if (event === 'SIGNED_OUT') { session = null; profile = null; recovery = false; updateHeader(); render(); return; }
      var prevId = session && session.user && session.user.id;
      session = s;
      updateHeader();
      if (s && s.user && s.user.id !== prevId) loadProfile();
      else if (!s) { profile = null; }
      render();
    });

    sb.auth.getSession().then(function (r) {
      session = (r && r.data && r.data.session) || null;
      cleanCodeParam();
      updateHeader();
      if (session) return loadProfile();
    }).catch(function () { /* yoksay */ }).then(function () {
      render();
      if (urlNotice && !(session && session.user)) { setTab('sifirla'); showMsg('uyResetMsg', urlNotice.text, 'err'); }
    });
  }

  function onRoute() {
    if (!/^#\/uyelik\/?$/.test(location.hash || '')) return;
    render();
  }
  window.addEventListener('hashchange', onRoute);

  /* ---------- Formlar ---------- */
  function bindForms() {
    $('uyTab-giris').addEventListener('click', function () { setTab('giris'); });
    $('uyTab-kayit').addEventListener('click', function () { setTab('kayit'); });
    $('uyForgot').addEventListener('click', function (e) { e.preventDefault(); showMsg('uyResetMsg', ''); var em = $('uyLoginEmail').value.trim(); if (em) $('uyResetEmail').value = em; setTab('sifirla'); });
    $('uyBackLogin').addEventListener('click', function (e) { e.preventDefault(); setTab('giris'); });
    Array.prototype.forEach.call(document.querySelectorAll('.uy-go-kayit'), function (a) { a.addEventListener('click', function (e) { e.preventDefault(); setTab('kayit'); }); });
    Array.prototype.forEach.call(document.querySelectorAll('.uy-go-giris'), function (a) { a.addEventListener('click', function (e) { e.preventDefault(); setTab('giris'); }); });

    /* Giriş */
    $('uyLoginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.currentTarget;
      var email = $('uyLoginEmail').value.trim(), pass = $('uyLoginPass').value;
      showMsg('uyLoginMsg', '');
      if (!validEmail(email)) { showMsg('uyLoginMsg', 'Geçerli bir e-posta adresi gir.'); return; }
      if (!pass) { showMsg('uyLoginMsg', 'Şifreni gir.'); return; }
      if (!sb) { unavailable('uyLoginMsg'); return; }
      busy(f, true);
      sb.auth.signInWithPassword({ email: email, password: pass }).then(function (r) {
        if (r.error) { showMsg('uyLoginMsg', trError(r.error)); return; }
        session = r.data.session; $('uyLoginPass').value = '';
        updateHeader(); render(); loadProfile();
      }).catch(function (err) { showMsg('uyLoginMsg', trError(err)); }).then(function () { busy(f, false); });
    });

    /* Kayıt */
    $('uyRegForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.currentTarget;
      var name = $('uyRegName').value.trim().replace(/\s+/g, ' ');
      var email = $('uyRegEmail').value.trim();
      var p1 = $('uyRegPass').value, p2 = $('uyRegPass2').value;
      showMsg('uyRegMsg', '');
      if (name.length < 2) { showMsg('uyRegMsg', 'Adını ve soyadını gir.'); return; }
      if (!validEmail(email)) { showMsg('uyRegMsg', 'Geçerli bir e-posta adresi gir.'); return; }
      if (p1.length < 6) { showMsg('uyRegMsg', 'Şifre en az 6 karakter olmalı.'); return; }
      if (p1 !== p2) { showMsg('uyRegMsg', 'Şifreler birbiriyle eşleşmiyor.'); return; }
      if (!sb) { unavailable('uyRegMsg'); return; }
      busy(f, true);
      sb.auth.signUp({ email: email, password: p1, options: { data: { full_name: name }, emailRedirectTo: REDIRECT } }).then(function (r) {
        if (r.error) { showMsg('uyRegMsg', trError(r.error)); return; }
        var d = r.data || {};
        // Zaten kayıtlı ve doğrulanmış e-posta: Supabase boş kimlik listesi döndürür.
        if (d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0) {
          showMsg('uyRegMsg', 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapabilir veya şifreni sıfırlayabilirsin.');
          return;
        }
        f.reset();
        if (!d.session) {
          setTab('giris');
          $('uyLoginEmail').value = email;
          showMsg('uyLoginMsg', 'Hesabın oluşturuldu! E-posta adresine gelen doğrulama linkine tıkladıktan sonra giriş yapabilirsin.', 'ok');
        } else {
          session = d.session; updateHeader(); render(); loadProfile();
        }
      }).catch(function (err) { showMsg('uyRegMsg', trError(err)); }).then(function () { busy(f, false); });
    });

    /* Şifre sıfırlama isteği */
    $('uyResetForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.currentTarget;
      var email = $('uyResetEmail').value.trim();
      showMsg('uyResetMsg', '');
      if (!validEmail(email)) { showMsg('uyResetMsg', 'Geçerli bir e-posta adresi gir.'); return; }
      if (!sb) { unavailable('uyResetMsg'); return; }
      busy(f, true);
      sb.auth.resetPasswordForEmail(email, { redirectTo: REDIRECT }).then(function (r) {
        if (r.error) { showMsg('uyResetMsg', trError(r.error)); return; }
        showMsg('uyResetMsg', 'Şifre sıfırlama bağlantısı e-posta adresine gönderildi. Gelen kutunu (ve gerekiyorsa spam klasörünü) kontrol et.', 'ok');
      }).catch(function (err) { showMsg('uyResetMsg', trError(err)); }).then(function () { busy(f, false); });
    });

    /* Yeni şifre belirleme (sıfırlama bağlantısından dönüş) */
    $('uyNewPassForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.currentTarget;
      var p1 = $('uyNewPass1').value, p2 = $('uyNewPass2').value;
      showMsg('uyNewPassMsg', '');
      if (p1.length < 6) { showMsg('uyNewPassMsg', 'Şifre en az 6 karakter olmalı.'); return; }
      if (p1 !== p2) { showMsg('uyNewPassMsg', 'Şifreler birbiriyle eşleşmiyor.'); return; }
      if (!sb) { unavailable('uyNewPassMsg'); return; }
      busy(f, true);
      sb.auth.updateUser({ password: p1 }).then(function (r) {
        if (r.error) { showMsg('uyNewPassMsg', trError(r.error)); return; }
        recovery = false; f.reset();
        return sb.auth.getSession().then(function (s) { session = (s && s.data && s.data.session) || session; render(); loadProfile(); showMsg('uyAccMsg', 'Şifren güncellendi.', 'ok'); });
      }).catch(function (err) { showMsg('uyNewPassMsg', trError(err)); }).then(function () { busy(f, false); });
    });

    /* Ad Soyad kaydet */
    $('uyNameForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.currentTarget;
      var name = $('uyNameInput').value.trim().replace(/\s+/g, ' ');
      showMsg('uyAccMsg', '');
      if (name.length < 2) { showMsg('uyAccMsg', 'Adını ve soyadını gir.'); return; }
      if (!sb || !session || !session.user) { showMsg('uyAccMsg', 'Oturumun sona ermiş. Lütfen tekrar giriş yap.'); return; }
      busy(f, true);
      sb.from('profiles').update({ full_name: name }).eq('id', session.user.id).select('id, full_name, email, created_at').maybeSingle().then(function (r) {
        if (r.error) { showMsg('uyAccMsg', 'Ad soyad kaydedilemedi. Lütfen tekrar dene.'); return; }
        if (r.data) profile = r.data; else profile = Object.assign({}, profile || {}, { full_name: name });
        fillAccount(); updateHeader();
        showMsg('uyAccMsg', 'Bilgilerin kaydedildi.', 'ok');
      }).catch(function () { showMsg('uyAccMsg', 'Bağlantı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.'); }).then(function () { busy(f, false); });
    });

    /* Çıkış */
    $('uySignOut').addEventListener('click', function () {
      var b = this; b.disabled = true;
      var done = function () { session = null; profile = null; recovery = false; b.disabled = false; tab = 'giris'; updateHeader(); render(); showMsg('uyLoginMsg', 'Çıkış yaptın.', 'ok'); };
      if (!sb) { done(); return; }
      sb.auth.signOut().then(done, done);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
