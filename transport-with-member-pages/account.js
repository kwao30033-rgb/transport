/* หน้าเข้าสู่ระบบ / สมัครสมาชิก */
(function () {
  'use strict';
  var A = window.SongwaiAuth;
  var $ = function (s) { return document.querySelector(s); };
  if (A.token() && A.user()) { location.replace('profile.html'); return; }

  var loginForm = $('#loginForm'), regForm = $('#regForm');
  var tabs = [
    { btn: $('#tabLogin'), form: loginForm },
    { btn: $('#tabReg'), form: regForm }
  ];
  function show(i) {
    tabs.forEach(function (t, j) {
      t.btn.classList.toggle('is-active', i === j);
      t.btn.setAttribute('aria-selected', String(i === j));
      t.form.hidden = i !== j;
    });
  }
  tabs.forEach(function (t, i) { t.btn.addEventListener('click', function () { show(i); }); });
  if (location.hash === '#register') show(1);

  function clearOnInput(form) {
    form.addEventListener('input', function (e) {
      var l = e.target.closest('label');
      if (l && l.classList.contains('invalid')) A.fieldError(e.target, '');
    });
  }
  clearOnInput(loginForm); clearOnInput(regForm);

  function check(form, rules) {
    var first = null;
    Object.keys(rules).forEach(function (name) {
      var f = form.elements[name], msg = rules[name](f.type === 'checkbox' ? f.checked : f.value.trim());
      A.fieldError(f, msg || '');
      if (msg && !first) first = f;
    });
    if (first) first.focus();
    return !first;
  }

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    A.formMsg(loginForm, '');
    var ok = check(loginForm, {
      phone: function (v) { return !v ? 'กรุณากรอกเบอร์โทร' : !A.phoneOk(v) ? 'เบอร์โทรไม่ถูกต้อง' : ''; },
      password: function (v) { return v ? '' : 'กรุณากรอกรหัสผ่าน'; }
    });
    if (!ok) return;
    A.busy(loginForm, true, 'กำลังเข้าสู่ระบบ...');
    A.api('login', { phone: loginForm.elements.phone.value, password: loginForm.elements.password.value })
      .then(function (r) {
        if (r.ok) { A.save(r); location.href = 'profile.html'; return; }
        A.formMsg(loginForm, A.errorText(r.error), 'warn');
        A.busy(loginForm, false);
      });
  });

  regForm.addEventListener('submit', function (e) {
    e.preventDefault();
    A.formMsg(regForm, '');
    var f = regForm.elements;
    var ok = check(regForm, {
      name: function (v) { return v ? '' : 'กรุณากรอกชื่อ'; },
      phone: function (v) { return !v ? 'กรุณากรอกเบอร์โทร' : !A.phoneOk(v) ? 'เบอร์โทรไม่ถูกต้อง' : ''; },
      email: function (v) { return A.emailOk(v) ? '' : 'อีเมลไม่ถูกต้อง'; },
      password: function (v) { return f.password.value.length >= 8 ? '' : 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร'; },
      password2: function () { return f.password2.value === f.password.value ? '' : 'รหัสผ่านไม่ตรงกัน'; },
      consent: function (v) { return v ? '' : 'กรุณาให้ความยินยอมก่อนสมัคร'; }
    });
    if (!ok) return;
    A.busy(regForm, true, 'กำลังสมัคร...');
    A.api('register', {
      name: f.name.value.trim(), phone: f.phone.value, email: f.email.value.trim(), password: f.password.value
    }).then(function (r) {
      if (r.ok) { A.save(r); location.href = 'profile.html'; return; }
      A.formMsg(regForm, A.errorText(r.error), 'warn');
      A.busy(regForm, false);
    });
  });
})();
