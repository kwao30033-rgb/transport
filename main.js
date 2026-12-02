(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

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

  /* count-up stats */
  function countUp(el) {
    var target = +el.dataset.count, suffix = el.dataset.suffix || '', dur = 1600, start = null;
    function step(t) {
      if (!start) start = t;
      var p = Math.min((t - start) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('th-TH') + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var counters = $$('[data-count]');
  if ('IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { countUp(en.target); cio.unobserve(en.target); }
      });
    }, { threshold: 0.6 });
    counters.forEach(function (c) { cio.observe(c); });
  } else {
    counters.forEach(function (c) { c.textContent = (+c.dataset.count).toLocaleString('th-TH') + (c.dataset.suffix || ''); });
  }

  /* FAQ: open one at a time */
  var faqs = $$('.faq details');
  faqs.forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) faqs.forEach(function (o) { if (o !== d) o.open = false; });
    });
  });

  /* forms */
  function validate(form) {
    var ok = true;
    $$('input[required],select[required]', form).forEach(function (f) {
      var label = f.closest('label'), err = $('.err', label), msg = '';
      var v = f.value.trim();
      if (!v) msg = 'กรุณากรอกข้อมูล';
      else if (f.type === 'tel' && !/^0\d{8,9}$/.test(v.replace(/[-\s]/g, ''))) msg = 'เบอร์โทรไม่ถูกต้อง';
      label.classList.toggle('invalid', !!msg);
      if (err) err.textContent = msg;
      if (msg) ok = false;
    });
    return ok;
  }
  [$('#quickForm'), $('#bookForm')].forEach(function (form) {
    if (!form) return;
    var dateInput = form.querySelector('input[type="date"]');
    if (dateInput) dateInput.min = new Date().toISOString().split('T')[0];
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var okMsg = $('.form-ok', form);
      okMsg.hidden = true;
      if (!validate(form)) return;
      // TODO: เชื่อมต่อส่งข้อมูลจริง (เช่น Google Forms / LINE Notify / backend)
      form.reset();
      okMsg.hidden = false;
    });
    form.addEventListener('input', function (e) {
      var l = e.target.closest('label');
      if (l && l.classList.contains('invalid')) { l.classList.remove('invalid'); var er = $('.err', l); if (er) er.textContent = ''; }
    });
  });

  var y = $('#year');
  if (y) y.textContent = new Date().getFullYear();
})();
