/* หน้าโปรไฟล์ลูกค้า */
(function () {
  'use strict';
  var A = window.SongwaiAuth;
  var $ = function (s) { return document.querySelector(s); };
  if (!A.token()) { location.replace('account.html'); return; }

  var STATUS_TEXT = { 'ใหม่': 'รอทีมงานติดต่อ', 'โทรแล้ว': 'ทีมงานโทรแล้ว', 'ยืนยันแล้ว': 'ยืนยันแล้ว', 'เสร็จ': 'เสร็จสิ้น', 'ยกเลิก': 'ยกเลิก' };
  var STATUS_CLASS = { 'ใหม่': 'new', 'โทรแล้ว': 'called', 'ยืนยันแล้ว': 'ok', 'เสร็จ': 'done', 'ยกเลิก': 'cancel' };

  var pf = $('#profileForm'), pw = $('#pwForm');

  function fillUser(u) {
    $('#hello').textContent = 'สวัสดี คุณ' + (u.name || '');
    $('#adminLink').hidden = u.role !== 'admin'; // แค่ซ่อนปุ่ม สิทธิ์จริงตรวจที่ api/admin.php
    pf.elements.name.value = u.name || '';
    pf.elements.phone.value = u.phone || '';
    pf.elements.email.value = u.email || '';
    pf.elements.address.value = u.address || '';
  }
  function text(el, t) { el.textContent = t; return el; }
  function li(cls, parts) {
    var el = document.createElement('li'); if (cls) el.className = cls;
    parts.forEach(function (p) { el.appendChild(p); });
    return el;
  }
  function span(cls, t) { var s = document.createElement('span'); s.className = cls; s.textContent = t; return s; }

  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
    return m ? m[3] + '/' + m[2] + '/' + (Number(m[1]) + 543) : (d || '-');
  }

  function renderBookings(list) {
    var ul = $('#bkList');
    ul.textContent = '';
    $('#bkLoading').hidden = true;
    $('#bkEmpty').hidden = list.length > 0;
    list.forEach(function (b) {
      var route = (b.from || b.to) ? (b.from || '-') + ' → ' + (b.to || '-') : '';
      var price = b.price != null && !isNaN(b.price) && b.price > 0 ? 'ราคาที่เสนอ ' + b.price.toLocaleString('th-TH') + ' บาท' : '';
      var top = document.createElement('div'); top.className = 'bk__top';
      top.appendChild(span('bk__ref', b.ref || 'ไม่มีเลขที่'));
      top.appendChild(span('bk__st bk__st--' + (STATUS_CLASS[b.status] || 'new'), STATUS_TEXT[b.status] || b.status || '-'));
      var body = document.createElement('div');
      body.appendChild(span('bk__svc', b.service || ''));
      var meta = [fmtDate(b.date), route, price].filter(Boolean).join(' · ');
      body.appendChild(span('muted bk__meta', meta));
      ul.appendChild(li('', [top, body]));
    });
  }

  function loadBookings() {
    A.api('bookings').then(function (r) {
      if (r.ok) return renderBookings(r.bookings || []);
      $('#bkLoading').hidden = true;
      if (r.error === 'auth') return;
      var e = $('#bkError'); e.textContent = 'โหลดประวัติไม่สำเร็จ ' + A.errorText(r.error); e.hidden = false;
    });
  }

  // แสดงข้อมูลที่แคชไว้ทันที แล้วยืนยันกับเซิร์ฟเวอร์ (token หมดอายุ -> กลับไปหน้าล็อคอิน)
  var cached = A.user();
  if (cached) { fillUser(cached); $('#profileLoading').hidden = true; $('#profileBody').hidden = false; }
  A.api('me').then(function (r) {
    if (r.ok) {
      A.save(r); fillUser(r.user);
      $('#profileLoading').hidden = true; $('#profileBody').hidden = false;
      loadBookings();
    } else if (r.error === 'auth') {
      location.replace('account.html');
    } else {
      $('#profileLoading').textContent = A.errorText(r.error);
      $('#profileLoading').hidden = false;
      if (cached) loadBookings();
    }
  });

  pf.addEventListener('submit', function (e) {
    e.preventDefault();
    A.formMsg(pf, '');
    var f = pf.elements, bad = null;
    A.fieldError(f.name, f.name.value.trim() ? '' : 'กรุณากรอกชื่อ');
    A.fieldError(f.email, A.emailOk(f.email.value.trim()) ? '' : 'อีเมลไม่ถูกต้อง');
    bad = !f.name.value.trim() ? f.name : !A.emailOk(f.email.value.trim()) ? f.email : null;
    if (bad) { bad.focus(); return; }
    A.busy(pf, true, 'กำลังบันทึก...');
    A.api('update', { name: f.name.value.trim(), email: f.email.value.trim(), address: f.address.value.trim() })
      .then(function (r) {
        A.busy(pf, false);
        if (r.ok) { A.save(r); fillUser(r.user); A.formMsg(pf, '✅ บันทึกข้อมูลเรียบร้อย'); }
        else if (r.error === 'auth') location.replace('account.html');
        else A.formMsg(pf, A.errorText(r.error), 'warn');
      });
  });

  pw.addEventListener('submit', function (e) {
    e.preventDefault();
    A.formMsg(pw, '');
    var f = pw.elements;
    var e1 = f.password.value ? '' : 'กรุณากรอกรหัสผ่านปัจจุบัน';
    var e2 = f.newPassword.value.length >= 8 ? '' : 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร';
    var e3 = f.newPassword2.value === f.newPassword.value ? '' : 'รหัสผ่านไม่ตรงกัน';
    A.fieldError(f.password, e1); A.fieldError(f.newPassword, e2); A.fieldError(f.newPassword2, e3);
    var bad = e1 ? f.password : e2 ? f.newPassword : e3 ? f.newPassword2 : null;
    if (bad) { bad.focus(); return; }
    A.busy(pw, true, 'กำลังเปลี่ยน...');
    A.api('password', { password: f.password.value, newPassword: f.newPassword.value }).then(function (r) {
      A.busy(pw, false);
      if (r.ok) { pw.reset(); A.formMsg(pw, '✅ เปลี่ยนรหัสผ่านเรียบร้อย'); }
      else if (r.error === 'auth') location.replace('account.html');
      else A.formMsg(pw, r.error === 'bad_credentials' ? 'รหัสผ่านปัจจุบันไม่ถูกต้อง' : A.errorText(r.error), 'warn');
    });
  });
  [pf, pw].forEach(function (form) {
    form.addEventListener('input', function (e) {
      var l = e.target.closest('label');
      if (l && l.classList.contains('invalid')) A.fieldError(e.target, '');
    });
  });

  $('#logoutBtn').addEventListener('click', function () {
    // ล้างฝั่งเครื่องทันที แล้วรอเซิร์ฟเวอร์ลบ token (สูงสุด 2 วินาที) ก่อนกลับหน้าแรก
    var go = function () { location.href = './'; };
    setTimeout(go, 2000);
    A.logout().then(go);
  });
})();
