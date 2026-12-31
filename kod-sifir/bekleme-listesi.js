/* KOD SIFIR bekleme listesi. Yalnızca herkese açık, kayıt ekleme yetkisi olan anahtar kullanılır. */
(function () {
  'use strict';
  var URL = 'https://zlgkuvtexdoixazsmejm.supabase.co/rest/v1/rpc/kod_sifir_waitlist_join';
  var KEY = 'sb_publishable_MfuD5r8jRDcFxU2Oiuo9Bw_JbXAX6e9';

  function init() {
    var forms = document.querySelectorAll('form[data-ksw]');
    Array.prototype.forEach.call(forms, function (form) {
      if (form.getAttribute('data-ksw-ready')) return;
      form.setAttribute('data-ksw-ready', '1');
      var box = form.closest('.ksw');
      var email = form.elements.namedItem('email');
      var name = form.elements.namedItem('name');
      var consent = form.elements.namedItem('consent');
      var trap = form.elements.namedItem('website');
      var submit = form.querySelector('.ksw-submit');
      var status = box.querySelector('.ksw-status');
      var busy = false;

      function show(message, kind) {
        status.textContent = message;
        status.className = 'ksw-status' + (kind ? ' ksw-' + kind : '');
      }
      function invalid(field, message) {
        field.setAttribute('aria-invalid', 'true');
        show(message, 'error');
        field.focus();
      }
      function finish(message, kind) {
        form.reset();
        form.hidden = true;
        show(message, kind);
        status.focus();
      }
      [email, name, consent].forEach(function (field) {
        field.addEventListener('input', function () {
          field.removeAttribute('aria-invalid');
          if (status.classList.contains('ksw-error')) show('', '');
        });
        field.addEventListener('change', function () {
          field.removeAttribute('aria-invalid');
          if (status.classList.contains('ksw-error')) show('', '');
        });
      });

      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (busy) return;
        show('', '');
        var address = email.value.trim().toLowerCase();
        var person = name.value.trim();
        if (!address || address.length > 254 ||
            !/^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(address) ||
            !email.validity.valid) {
          invalid(email, 'Lütfen geçerli bir e-posta adresi yazın.');
          return;
        }
        if (person.length > 100) {
          invalid(name, 'Adınız en fazla 100 karakter olabilir.');
          return;
        }
        if (!consent.checked) {
          invalid(consent, 'Kayıt olmak için e-posta alma onayı kutusunu işaretlemeniz gerekiyor.');
          return;
        }
        if (trap.value) {
          finish('Kaydınız alındı. KOD SIFIR yayınlandığında size e-posta ile haber vereceğiz.', 'success');
          return;
        }

        busy = true;
        submit.disabled = true;
        submit.textContent = 'Kaydediliyor…';
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
        try {
          var options = {
            method: 'POST',
            headers: {
            'apikey': KEY,
            'Authorization': 'Bearer ' + KEY,
            'Content-Type': 'application/json'
          },
          credentials: 'omit',
          body: JSON.stringify({
            p_email: address,
            p_name: person || null,
            p_consent: true,
            p_source: form.getAttribute('data-ksw')
          })
        };
          if (controller) options.signal = controller.signal;
          var response = await fetch(URL, options);
          var result = response.ok ? await response.json() : null;
          if (result === 'created') {
            finish('Kaydınız alındı. KOD SIFIR yayınlandığında size e-posta ile haber vereceğiz.', 'success');
          } else if (result === 'duplicate') {
            finish('Zaten listedesiniz. Bu e-posta adresi daha önce kaydedilmiş.', 'duplicate');
          } else if (result === 'consent_required') {
            invalid(consent, 'Kayıt olmak için e-posta alma onayı kutusunu işaretlemeniz gerekiyor.');
          } else if (result === 'invalid_email') {
            invalid(email, 'Lütfen geçerli bir e-posta adresi yazın.');
          } else {
            show('Kaydınız şu anda alınamadı. Lütfen biraz sonra tekrar deneyin.', 'error');
          }
        } catch (_) {
          show('Bağlantı kurulamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.', 'error');
        } finally {
          if (timer) clearTimeout(timer);
          busy = false;
          submit.disabled = false;
          submit.textContent = 'Çıkınca haber ver';
        }
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
