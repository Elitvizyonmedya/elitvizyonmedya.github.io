/* Elit Vizyon Medya – "Elitvizyon Premium çok yakında" ilgi butonu. Üye başına bir kayıt (public.premium_ilgi). */
(function () {
  'use strict';
  var PENDING = 'evPremiumIlgi';
  var state = 'idle'; /* idle | saving | saved */
  var uid = null;

  function sb() { return window.EVUyelik && window.EVUyelik.client; }
  function cards() { return Array.prototype.slice.call(document.querySelectorAll('[data-premium]')); }
  function pending() { try { return sessionStorage.getItem(PENDING) === '1'; } catch (e) { return false; } }
  function setPending(v) { try { if (v) sessionStorage.setItem(PENDING, '1'); else sessionStorage.removeItem(PENDING); } catch (e) { /* yoksay */ } }

  function paint(msg, kind) {
    cards().forEach(function (c) {
      var b = c.querySelector('.pr-btn'), m = c.querySelector('.pr-msg');
      if (state === 'saved') { b.textContent = 'Kaydedildi, haber vereceğiz'; b.disabled = true; b.classList.add('is-saved'); }
      else { b.textContent = state === 'saving' ? 'Kaydediliyor…' : 'Haber ver'; b.disabled = state === 'saving'; b.classList.remove('is-saved'); }
      if (m) { m.textContent = msg || ''; m.hidden = !msg; m.classList.toggle('is-err', kind === 'err'); }
    });
  }

  function note(show) { var n = document.getElementById('prLoginNote'); if (n) n.hidden = !show; }

  function isDup(err) { return err && (String(err.code) === '23505' || /duplicate key/i.test(String(err.message || ''))); }

  function checkSaved(id) {
    return sb().from('premium_ilgi').select('user_id').eq('user_id', id).maybeSingle().then(function (r) {
      if (uid !== id) return;
      if (!r.error && r.data) { state = 'saved'; paint(); }
    }).catch(function () { /* sessiz */ });
  }

  function save(id) {
    if (state === 'saving' || state === 'saved') return;
    state = 'saving'; paint();
    var done = function (ok) {
      if (uid !== id) return;
      if (ok) { state = 'saved'; setPending(false); note(false); paint(); }
      else { state = 'idle'; paint('Kaydedilemedi. Lütfen tekrar dene.', 'err'); }
    };
    try {
      sb().from('premium_ilgi').insert({ user_id: id }).then(function (r) {
        done(!r.error || isDup(r.error));
      }, function () { done(false); });
    } catch (e) { done(false); }
  }

  function onSession(session, ev) {
    var id = session && session.user ? session.user.id : null;
    if (!id) {
      if (uid) { uid = null; state = 'idle'; paint(); }
      return;
    }
    var changed = id !== uid;
    uid = id;
    if (changed) state = 'idle';
    if (pending() && (changed || ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION')) {
      note(false);
      if (/^#\/uyelik/.test(location.hash)) location.hash = '#/';
      save(id);
      return;
    }
    if (changed) { paint(); checkSaved(id); }
  }

  function onClick() {
    var c = sb();
    if (state === 'saved' || state === 'saving') return;
    if (!c) { paint('Şu anda kaydedilemiyor. Lütfen daha sonra tekrar dene.', 'err'); return; }
    if (uid) { save(uid); return; }
    c.auth.getSession().then(function (s) {
      var sess = s && s.data && s.data.session;
      if (sess && sess.user) { uid = sess.user.id; save(uid); return; }
      setPending(true);
      note(true);
      location.hash = '#/uyelik';
    }, function () { paint('Bağlantı kurulamadı. Lütfen tekrar dene.', 'err'); });
  }

  function init() {
    if (!cards().length) return;
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('.pr-btn');
      if (b) onClick();
    });
    window.addEventListener('hashchange', function () { if (!/^#\/uyelik/.test(location.hash)) note(false); });
    var tries = 0;
    (function wait() {
      var c = sb();
      if (!c) {
        if (++tries < 50) { setTimeout(wait, 200); return; }
        if (pending()) setPending(false);
        return;
      }
      c.auth.getSession().then(function (s) { onSession(s && s.data && s.data.session, 'INITIAL_SESSION'); }, function () {});
      c.auth.onAuthStateChange(function (ev, s) { setTimeout(function () { onSession(s, ev); }, 0); });
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
