/* ระบบสมาชิกฝั่งเว็บ: ล็อคอิน/สมัคร/โปรไฟล์ คุยกับ Google Apps Script (google-apps-script/Code.gs)
   token เก็บใน localStorage ของเบราว์เซอร์นี้เท่านั้น รหัสผ่านไม่ถูกเก็บไว้ที่ใด */
(function () {
  'use strict';
  var TOKEN_KEY = 'songwai.token', USER_KEY = 'songwai.user';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) {
    try {
      if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) {}
  }

  var ERRORS = {
    bad_credentials: 'เบอร์โทรหรือรหัสผ่านไม่ถูกต้อง',
    locked: 'ใส่รหัสผ่านผิดหลายครั้ง ระบบล็อคชั่วคราว กรุณารอ 10 นาทีแล้วลองใหม่',
    exists: 'เบอร์นี้สมัครสมาชิกไว้แล้ว กรุณาเข้าสู่ระบบ',
    weak_password: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร',
    invalid: 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง',
    auth: 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบอีกครั้ง',
    network: 'เชื่อมต่อระบบไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่',
    unavailable: 'ขณะนี้ระบบสมาชิกยังไม่เปิดใช้งาน กรุณาติดต่อทีมงาน',
    server: 'ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง',
    outdated: 'ระบบสมาชิกฝั่ง Google Sheet ยังไม่ได้อัปเดต (ทีมงาน: วาง Code.gs ใหม่แล้ว Deploy เวอร์ชันใหม่ ดู SETUP.md)'
  };

  function clear() { set(TOKEN_KEY, null); set(USER_KEY, null); }
  function cachedUser() { try { return JSON.parse(get(USER_KEY) || 'null'); } catch (e) { return null; } }

  // ส่งคำสั่งไป Apps Script แบบ urlencoded (เป็น simple request ไม่ติด preflight) แล้วอ่านผลลัพธ์ JSON
  function api(action, fields) {
    var endpoint = window.SONGWAI_ENDPOINT;
    if (!endpoint) return Promise.resolve({ ok: false, error: 'unavailable' });
    var data = new URLSearchParams();
    data.append('action', action);
    var t = get(TOKEN_KEY);
    if (t) data.append('token', t);
    Object.keys(fields || {}).forEach(function (k) { data.append(k, fields[k]); });
    return fetch(endpoint, { method: 'POST', body: data, credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.error === 'auth') clear();
        if (!j) return { ok: false, error: 'server' };
        // สคริปต์เวอร์ชันเก่าไม่รู้จัก action: ตอบ 'missing fields' หรือ ok โดยไม่มี token
        if (j.error === 'missing fields' || ((action === 'register' || action === 'login') && j.ok && !j.token)) {
          return { ok: false, error: 'outdated' };
        }
        return j;
      })
      .catch(function () { return { ok: false, error: 'network' }; });
  }

  function save(res) {
    if (res && res.ok && res.token) set(TOKEN_KEY, res.token);
    if (res && res.ok && res.user) set(USER_KEY, JSON.stringify(res.user));
    return res;
  }

  // เลขที่คำขอ เช่น SW-261214-K7QM (ตัดตัวที่สับสนง่าย เช่น O/0 I/1)
  function newRef() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '', a = new Uint8Array(4);
    window.crypto.getRandomValues(a);
    for (var i = 0; i < 4; i++) s += abc.charAt(a[i] % abc.length);
    var d = new Date();
    var ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    return 'SW-' + ymd + '-' + s;
  }

  // ตัวช่วยฟอร์ม (ใช้ร่วมกันในหน้า account/profile)
  function fieldError(f, msg) {
    var label = f.closest('label'), err = label && label.querySelector('.err');
    if (!label) return;
    label.classList.toggle('invalid', !!msg);
    f.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) {
      if (!err.id) err.id = (f.form.id || 'f') + '-' + f.name + '-err';
      f.setAttribute('aria-describedby', err.id);
      err.textContent = msg;
    }
  }
  function formMsg(form, text, kind) {
    var box = form.querySelector('.form-ok');
    box.textContent = text;
    box.className = 'form-ok' + (kind ? ' form-ok--' + kind : '');
    box.hidden = !text;
  }
  function busy(form, on, text) {
    var b = form.querySelector('button[type="submit"]');
    if (on) { b.dataset.label = b.textContent; b.textContent = text || 'กำลังดำเนินการ...'; }
    else if (b.dataset.label) b.textContent = b.dataset.label;
    b.disabled = on;
  }
  function phoneOk(v) { return /^0\d{8,9}$/.test(String(v).replace(/[-\s]/g, '')); }
  function emailOk(v) { return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

  window.SongwaiAuth = {
    fieldError: fieldError, formMsg: formMsg, busy: busy, phoneOk: phoneOk, emailOk: emailOk,
    api: api, save: save, clear: clear, user: cachedUser,
    token: function () { return get(TOKEN_KEY); },
    newRef: newRef,
    errorText: function (code) { return ERRORS[code] || ERRORS.server; },
    logout: function () { var p = api('logout'); clear(); return p; }
  };

  /* ---- เมนู: "เข้าสู่ระบบ" เปลี่ยนเป็นชื่อลูกค้าเมื่อล็อคอินแล้ว ---- */
  var u = cachedUser(), logged = !!(get(TOKEN_KEY) && u);
  $$('[data-account-link]').forEach(function (a) {
    if (logged) {
      a.href = 'profile.html';
      a.textContent = '👤 ' + (u.name || 'บัญชีของฉัน').split(/\s+/)[0];
    } else {
      a.href = 'account.html';
      a.textContent = 'เข้าสู่ระบบ';
    }
  });

  /* ---- กรอกฟอร์มจองให้สมาชิกอัตโนมัติ ---- */
  if (logged) {
    [['#bookForm', true], ['#quickForm', false]].forEach(function (x) {
      var f = $(x[0]);
      if (!f) return;
      if (f.elements.name && !f.elements.name.value) f.elements.name.value = u.name || '';
      if (f.elements.phone && !f.elements.phone.value) f.elements.phone.value = u.phone || '';
      if (x[1] && f.elements.from && !f.elements.from.value) f.elements.from.value = u.address || '';
    });
  }
})();
