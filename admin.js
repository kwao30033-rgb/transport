/* หน้าแอดมิน: ดูและจัดการคำขอจอง (สิทธิ์ตรวจที่เซิร์ฟเวอร์ใน api/admin.php ทุกคำสั่ง)
   ข้อมูลลูกค้าใส่ลงหน้าด้วย textContent เท่านั้น ห้ามใช้ innerHTML */
(function () {
  'use strict';
  var A = window.SongwaiAuth;
  var $ = function (s) { return document.querySelector(s); };
  var STATUSES = ['ใหม่', 'โทรแล้ว', 'ยืนยันแล้ว', 'เสร็จ', 'ยกเลิก'];
  var STATUS_CLASS = { 'ใหม่': 'new', 'โทรแล้ว': 'called', 'ยืนยันแล้ว': 'ok', 'เสร็จ': 'done', 'ยกเลิก': 'cancel' };
  var FILTERS = [['open', 'ยังไม่ปิด']].concat(STATUSES.map(function (s) { return [s, s]; }), [['', 'ทั้งหมด']]);

  var state = { status: 'open', q: '', page: 1 };
  var lastRequest = 0;
  var loginForm = $('#adminLoginForm'), listEl = $('#bookings');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function num(n) { return Number(n || 0).toLocaleString('th-TH'); }
  function thaiDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(d || '');
    return m ? m[3] + '/' + m[2] + '/' + (Number(m[1]) + 543) + m[4] : '';
  }

  /* ---- สลับหน้าล็อคอิน / หน้าจัดการ ---- */
  function show(which) {
    $('#adminLoading').hidden = which !== 'loading';
    $('#adminLogin').hidden = which !== 'login';
    $('#adminBody').hidden = which !== 'body';
  }
  function showLogin(msg) {
    lastRequest++; // ทิ้งคำตอบที่ยังค้างอยู่
    listEl.textContent = '';
    $('#stats').textContent = '';
    show('login');
    A.formMsg(loginForm, msg || '', 'warn');
  }
  /** หมดเวลาหรือไม่มีสิทธิ์ กลับไปหน้าล็อคอิน คืน true ถ้าจัดการแล้ว */
  function denied(r) {
    if (r.error !== 'auth' && r.error !== 'forbidden') return false;
    showLogin(A.errorText(r.error));
    return true;
  }

  /* ---- สรุปและตัวกรอง ---- */
  function renderSummary(s) {
    var box = $('#stats');
    box.textContent = '';
    [['คำขอวันนี้', num(s.today)], ['คำขอเดือนนี้', num(s.month)], ['คำขอทั้งหมด', num(s.total)],
     ['ยอดงานยืนยันแล้วและเสร็จ (บาท)', num(s.confirmed_amount)],
     ['ยอดงานเสร็จจากคำขอเดือนนี้ (บาท)', num(s.done_month_amount)]].forEach(function (x) {
      var d = el('div');
      d.appendChild(el('dt', '', x[0]));
      d.appendChild(el('dd', '', x[1]));
      box.appendChild(d);
    });
    var n = s.status;
    renderFilters(Object.assign({ open: n['ใหม่'] + n['โทรแล้ว'] + n['ยืนยันแล้ว'], '': s.total }, n));
  }
  function renderFilters(counts) {
    FILTERS.forEach(function (f, i) {
      var b = $('#filters').children[i];
      if (!b) {
        b = el('button', 'chip');
        b.type = 'button';
        b.addEventListener('click', function () { state.status = f[0]; state.page = 1; renderFilters(); loadList(); });
        b.appendChild(document.createTextNode(f[1]));
        b.appendChild(el('b'));
        $('#filters').appendChild(b);
      }
      b.setAttribute('aria-pressed', String(state.status === f[0]));
      if (counts) b.lastChild.textContent = num(counts[f[0]]);
    });
  }
  function loadSummary() {
    return A.api('admin_summary').then(function (r) {
      if (r.ok) renderSummary(r.summary);
      return r;
    });
  }

  /* ---- รายการคำขอจอง ---- */
  function loadList() {
    var id = ++lastRequest;
    listEl.setAttribute('aria-busy', 'true');
    return A.api('admin_bookings', { status: state.status, q: state.q, page: state.page }).then(function (r) {
      if (id !== lastRequest) return; // กดตัวกรองใหม่ไปแล้ว
      listEl.setAttribute('aria-busy', 'false');
      if (denied(r)) return;
      if (!r.ok) { $('#listInfo').textContent = 'โหลดรายการไม่สำเร็จ ' + A.errorText(r.error); return; }
      state.page = r.page;
      $('#listInfo').textContent = r.total ? 'พบ ' + num(r.total) + ' รายการ'
        : state.q ? 'ไม่พบคำขอที่ตรงกับ "' + state.q + '"' : 'ยังไม่มีคำขอในสถานะนี้';
      listEl.textContent = '';
      r.bookings.forEach(function (b) { listEl.appendChild(card(b)); });
      $('#pager').hidden = r.pages < 2;
      $('#pageInfo').textContent = 'หน้า ' + r.page + ' จาก ' + r.pages;
      $('#prevPage').disabled = r.page <= 1;
      $('#nextPage').disabled = r.page >= r.pages;
    });
  }

  function info(b) {
    var box = el('div', 'job__info'), top = el('div', 'job__top');
    top.appendChild(el('span', 'bk__ref', b.ref || '#' + b.id));
    top.appendChild(el('span', 'bk__st bk__st--' + (STATUS_CLASS[b.status] || 'new'), b.status));
    if (b.soon && b.status !== 'เสร็จ' && b.status !== 'ยกเลิก') top.appendChild(el('span', 'job__soon', 'เดินทางวันนี้/พรุ่งนี้'));
    top.appendChild(el('span', 'muted', 'ส่งเมื่อ ' + thaiDate(b.created_at)));
    box.appendChild(top);
    box.appendChild(el('h2', '', b.name));
    var tel = el('a', 'job__phone', b.phone);
    tel.href = 'tel:' + b.phone.replace(/[^\d+]/g, '');
    box.appendChild(tel);

    var dl = el('dl', 'sum');
    [['บริการ', b.service],
     ['วันเดินทาง', [thaiDate(b.travel_date), b.pickup_time].filter(Boolean).join(' เวลา ')],
     ['จุดรับ', b.pickup], ['จุดหมาย', b.destination],
     ['ผู้โดยสาร', b.pax], ['เที่ยว', b.trip], ['รายละเอียด', b.note],
     ['ช่องทาง', [b.form, b.member_phone ? 'สมาชิก ' + b.member_phone : ''].filter(Boolean).join(' · ')]
    ].forEach(function (x) {
      if (!x[1]) return;
      dl.appendChild(el('dt', '', x[0]));
      dl.appendChild(el('dd', '', x[1]));
    });
    box.appendChild(dl);
    return box;
  }

  function field(text, input, name) {
    var l = el('label', '', text);
    input.name = name;
    l.appendChild(input);
    l.appendChild(el('span', 'err'));
    return l;
  }

  function card(b) {
    var art = el('article', 'card job'), form = el('form', 'job__edit');
    form.id = 'job' + b.id;
    form.noValidate = true;
    var status = el('select'), price = el('input'), memo = el('textarea');
    STATUSES.forEach(function (s) { status.appendChild(new Option(s, s)); });
    price.inputMode = 'decimal'; price.autocomplete = 'off'; price.maxLength = 14;
    memo.rows = 2; memo.maxLength = 2000; memo.placeholder = 'เช่น คนขับ ทะเบียนรถ';
    form.appendChild(field('สถานะ', status, 'status'));
    form.appendChild(field('ราคาที่เสนอ (บาท)', price, 'price'));
    form.appendChild(field('หมายเหตุทีมงาน (ลูกค้าไม่เห็น)', memo, 'staff_memo'));
    var btn = el('button', 'btn btn--accent btn--block', 'บันทึก');
    btn.type = 'submit';
    form.appendChild(btn);
    var msg = el('p', 'form-ok');
    msg.setAttribute('role', 'status'); msg.hidden = true;
    form.appendChild(msg);

    // ส่งเฉพาะช่องที่แก้ จะได้ไม่ทับช่องที่คนอื่นเพิ่งแก้
    function changes() {
      var c = {};
      [[status, b.status], [price, b.price == null ? '' : String(b.price)], [memo, b.staff_memo || '']].forEach(function (x) {
        if (x[0].value.trim() !== x[1]) c[x[0].name] = x[0].value.trim();
      });
      return c;
    }
    function fill() {
      status.value = b.status;
      price.value = b.price == null ? '' : String(b.price);
      memo.value = b.staff_memo || '';
      btn.disabled = true;
    }
    function onEdit() {
      btn.disabled = !Object.keys(changes()).length;
      A.fieldError(price, '');
      msg.hidden = true;
    }
    form.addEventListener('input', onEdit);
    form.addEventListener('change', onEdit);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = changes();
      if (!Object.keys(c).length) return;
      var inputs = [status, price, memo];
      A.busy(form, true, 'กำลังบันทึก...');
      inputs.forEach(function (i) { i.disabled = true; });
      A.api('admin_update', Object.assign({ id: b.id }, c)).then(function (r) {
        inputs.forEach(function (i) { i.disabled = false; });
        A.busy(form, false);
        if (r.ok) {
          b = r.booking;
          art.replaceChild(info(b), art.firstChild);
          fill();
          A.formMsg(form, 'บันทึกแล้ว');
          loadSummary();
        } else if (r.error === 'invalid_price') {
          A.fieldError(price, A.errorText(r.error));
          price.focus();
        } else if (!denied(r)) {
          A.formMsg(form, 'บันทึกไม่สำเร็จ ' + A.errorText(r.error), 'warn');
        }
      });
    });

    art.appendChild(info(b));
    art.appendChild(form);
    fill();
    return art;
  }

  /* ---- เริ่มทำงาน ---- */
  function start() {
    show('loading');
    return loadSummary().then(function (r) {
      if (r.ok) { show('body'); return loadList(); }
      if (!denied(r)) showLogin(A.errorText(r.error));
    });
  }

  loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    A.formMsg(loginForm, '');
    var f = loginForm.elements;
    var e1 = A.phoneOk(f.phone.value) ? '' : 'กรุณากรอกเบอร์โทรให้ถูกต้อง';
    var e2 = f.password.value ? '' : 'กรุณากรอกรหัสผ่าน';
    A.fieldError(f.phone, e1); A.fieldError(f.password, e2);
    if (e1 || e2) { (e1 ? f.phone : f.password).focus(); return; }
    A.busy(loginForm, true, 'กำลังเข้าสู่ระบบ...');
    A.api('login', { phone: f.phone.value, password: f.password.value }).then(function (r) {
      A.busy(loginForm, false);
      if (!r.ok) { A.formMsg(loginForm, A.errorText(r.error), 'warn'); return; }
      A.save(r);
      f.password.value = '';
      return start();
    });
  });
  loginForm.addEventListener('input', function (e) { A.fieldError(e.target, ''); });

  $('#searchForm').addEventListener('submit', function (e) {
    e.preventDefault();
    state.q = e.target.elements.q.value.trim();
    state.page = 1;
    loadList();
  });
  $('#refreshBtn').addEventListener('click', function () { loadSummary(); loadList(); });
  function turn(step) { state.page += step; loadList().then(function () { $('#listInfo').scrollIntoView({ block: 'center' }); }); }
  $('#prevPage').addEventListener('click', function () { turn(-1); });
  $('#nextPage').addEventListener('click', function () { turn(1); });
  $('#adminLogout').addEventListener('click', function () { A.logout(); showLogin(); });

  renderFilters();
  if (!/^https?:$/.test(location.protocol) || /\.github\.io$/i.test(location.hostname)) {
    showLogin('หน้าแอดมินต้องเปิดผ่านโฮสต์ที่มี PHP และ MySQL เช่น XAMPP หรือ InfinityFree');
    loginForm.querySelector('button').disabled = true;
  } else if (A.token()) {
    start();
  } else {
    showLogin();
  }
})();
