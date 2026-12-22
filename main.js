(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ===== ข้อมูลติดต่อ: แก้ที่นี่ที่เดียว ทั้งเว็บจะเปลี่ยนตาม =====
     ช่องไหนเว้นว่าง ปุ่มและข้อความที่เกี่ยวข้องจะถูกซ่อนเอง ใส่เมื่อไรก็แสดงเอง
     phone   : เบอร์โทร เช่น '081-234-5678'
     lineId  : LINE ID เช่น '@songwai' (LINE OA) หรือ 'sarika_31' (LINE ส่วนตัว)
     lineUrl : ลิงก์ LINE เช่น 'https://lin.ee/xxxx' (เว้นว่างได้ ระบบจะสร้างจาก lineId ให้)
     email   : อีเมล
     address : ที่อยู่
     promptpay : เบอร์มือถือที่ผูกพร้อมเพย์ ใช้สร้าง QR ในหน้า pay.html (เว้นว่าง = ปิดหน้าชำระเงิน) */
  var SITE = {
    phone: '082-187-9968',
    lineId: 'sarika_31',
    lineUrl: '',
    email: '',
    address: '',
    promptpay: '0821879968'
  };
  window.SONGWAI_SITE = SITE; // ให้ pay.js อ่านเบอร์พร้อมเพย์

  // LINE OA (ขึ้นต้นด้วย @) ใช้ /R/ti/p/@id ส่วน LINE ส่วนตัวใช้ /ti/p/~id
  var lineUrl = SITE.lineUrl || (SITE.lineId
    ? (SITE.lineId.charAt(0) === '@'
        ? 'https://line.me/R/ti/p/' + encodeURIComponent(SITE.lineId)
        : 'https://line.me/ti/p/~' + encodeURIComponent(SITE.lineId))
    : '');
  var has = { phone: !!SITE.phone, line: !!lineUrl, email: !!SITE.email, address: !!SITE.address };
  $$('[data-if]').forEach(function (el) { el.hidden = !has[el.dataset.if]; });
  $$('[data-if-not]').forEach(function (el) { el.hidden = !!has[el.dataset.ifNot]; });

  if (has.phone) {
    $$('[data-phone]').forEach(function (a) { a.href = 'tel:' + SITE.phone.replace(/[^\d+]/g, ''); });
    $$('[data-phone-text]').forEach(function (el) { el.textContent = SITE.phone; });
  }
  if (has.line) {
    $$('[data-line]').forEach(function (a) { a.href = lineUrl; a.target = '_blank'; a.rel = 'noopener'; });
    $$('[data-line-text]').forEach(function (el) { el.textContent = SITE.lineId || 'LINE Official'; });
  }
  if (has.email) $$('[data-email]').forEach(function (a) { a.href = 'mailto:' + SITE.email; a.textContent = SITE.email; });
  if (has.address) $$('[data-address]').forEach(function (el) { el.textContent = SITE.address; });

  // ช่องทางติดต่อสำรอง ใช้ในข้อความของฟอร์ม
  var contactAlt = has.phone ? 'โทร ' + SITE.phone : has.line ? 'ทัก LINE ' + (SITE.lineId || '') : '';

  var nav = $('#nav'), menu = $('#menu'), burger = $('#burger'), toTop = $('#toTop');

  /* sticky nav + back-to-top */
  function onScroll() {
    var y = window.scrollY;
    nav.classList.toggle('scrolled', y > 40);
    toTop.classList.toggle('show', y > 600);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });

  /* mobile menu */
  function setMenu(open) {
    menu.classList.toggle('open', open);
    nav.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'ปิดเมนู' : 'เปิดเมนู');
  }
  burger.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  /* scroll reveal */
  var revealEls = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    revealEls.forEach(function (el, i) {
      el.style.transitionDelay = (i % 4) * 80 + 'ms';
      io.observe(el);
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* FAQ: open one at a time */
  var faqs = $$('.faq details');
  faqs.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) faqs.forEach(function (o) { if (o !== d) o.open = false; });
    });
  });

  /* forms
     FORM_ENDPOINT: ที่อยู่ของ api/index.php (บันทึกลง MySQL) ดูวิธีติดตั้งใน database/SETUP.md
     GitHub Pages รัน PHP ไม่ได้ เว็บที่เปิดจาก *.github.io จึงยังส่งเข้า Google Sheet เดิม (SHEET_ENDPOINT)
     ถ้าวาง api ไว้คนละโดเมนกับหน้าเว็บ ให้ใส่ URL เต็ม เช่น 'https://api.example.com/api/index.php'
     ถ้ายังว่าง ฟอร์มจะไม่แกล้งบอกว่าส่งสำเร็จ แต่จะแนะนำให้โทร/LINE แทน */
  var SHEET_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwVC476DFx2VaCtY45d0t4YpBgdP3Zf5OL9-d8aipuwSR4CoaeDSqD3tMiQoLCJLfdJ/exec';
  var USE_SHEET = /\.github\.io$/i.test(location.hostname);
  var FORM_ENDPOINT = USE_SHEET ? SHEET_ENDPOINT : 'api/index.php';
  window.SONGWAI_ENDPOINT = FORM_ENDPOINT; // ให้ auth.js ใช้ endpoint เดียวกัน

  function setFieldError(f, msg) {
    var label = f.closest('label'), err = label && $('.err', label);
    if (!label) return;
    label.classList.toggle('invalid', !!msg);
    f.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) {
      if (!err.id) err.id = (f.form.id || 'f') + '-' + f.name + '-err';
      f.setAttribute('aria-describedby', err.id);
      err.textContent = msg;
    }
  }
  function validate(form) {
    var firstBad = null;
    $$('input[required],select[required]', form).forEach(function (f) {
      var msg = '', v = f.value.trim();
      if (f.type === 'checkbox') { if (!f.checked) msg = 'กรุณาให้ความยินยอมก่อนส่งข้อมูล'; }
      else if (!v) msg = 'กรุณากรอกข้อมูล';
      else if (f.type === 'tel' && !/^0\d{8,9}$/.test(v.replace(/[-\s]/g, ''))) msg = 'เบอร์โทรไม่ถูกต้อง';
      setFieldError(f, msg);
      if (msg && !firstBad) firstBad = f;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }
  function showMsg(form, text, kind) {
    var box = $('.form-ok', form);
    box.textContent = text;
    box.className = 'form-ok' + (kind ? ' form-ok--' + kind : '');
    box.hidden = false;
  }
  function localToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  [$('#quickForm'), $('#bookForm')].forEach(function (form) {
    if (!form) return;
    var dateInput = form.querySelector('input[type="date"]');
    if (dateInput) dateInput.min = localToday();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      $('.form-ok', form).hidden = true;
      if (!validate(form)) return;

      if (!FORM_ENDPOINT) {
        showMsg(form, contactAlt
          ? 'ขณะนี้ระบบรับคำขอออนไลน์ยังไม่เปิดใช้งาน กรุณา' + contactAlt + ' เพื่อจองบริการ'
          : 'ขออภัย ขณะนี้ระบบรับคำขอออนไลน์ยังไม่เปิดใช้งาน', 'warn');
        return;
      }
      var btn = $('button[type="submit"]', form), label = btn.textContent;
      btn.disabled = true; btn.textContent = 'กำลังส่ง...';
      // ส่งแบบ urlencoded (simple request ไม่ติด preflight แม้ api อยู่คนละโดเมน)
      var data = new URLSearchParams(new FormData(form));
      data.append('form', form.id);
      var auth = window.SongwaiAuth;
      var ref = auth ? auth.newRef() : '';
      data.append('ref', ref);
      if (auth && auth.token()) data.append('token', auth.token());
      var summary = { ref: ref, form: form.id, sentAt: new Date().toISOString(), member: !!(auth && auth.token()) };
      Array.prototype.forEach.call(form.elements, function (f) {
        if (f.name && f.name !== 'website' && f.name !== 'consent' && f.type !== 'submit') summary[f.name] = f.value.trim();
      });
      // Google Sheet เดิมส่งแบบ no-cors จึงอ่านผลไม่ได้ ส่วน MySQL อ่านผลได้ ถ้าบันทึกไม่สำเร็จจะไม่พาไปหน้าสรุป
      var sent = USE_SHEET
        ? fetch(FORM_ENDPOINT, { method: 'POST', body: data, mode: 'no-cors' }).then(function () { return { ok: true }; })
        : fetch(FORM_ENDPOINT, { method: 'POST', body: data }).then(function (r) { return r.json(); });
      sent
        .then(function (res) {
          if (!res || !res.ok) throw new Error((res && res.error) || 'server');
          // หน้าสรุปอ่านจาก sessionStorage (ไม่ใส่ข้อมูลลูกค้าไว้ใน URL)
          try { sessionStorage.setItem('songwai.order', JSON.stringify(summary)); } catch (e) {}
          form.reset();
          location.href = 'order.html';
        })
        .catch(function () {
          showMsg(form, 'ส่งไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่' + (contactAlt ? ' หรือ' + contactAlt : ''), 'warn');
        })
        .then(function () { btn.disabled = false; btn.textContent = label; });
    });
    var clear = function (e) {
      var l = e.target.closest('label');
      if (l && l.classList.contains('invalid')) setFieldError(e.target, '');
    };
    form.addEventListener('input', clear);
    form.addEventListener('change', clear);
  });

  /* "สอบถามราคา" on a service card pre-selects that service in the booking form */
  var bookService = $('#bookForm select[name="service"]');
  $$('[data-service]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (bookService) { bookService.value = a.dataset.service; setFieldError(bookService, ''); }
    });
  });

  var y = $('#year');
  if (y) y.textContent = new Date().getFullYear();
})();
