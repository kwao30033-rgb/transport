/* หน้าสรุปคำขอหลังส่งฟอร์มจอง: อ่านจาก sessionStorage ที่ main.js เก็บไว้ ไม่ใส่ข้อมูลลูกค้าไว้ใน URL */
(function () {
  'use strict';
  var A = window.SongwaiAuth;
  var $ = function (s) { return document.querySelector(s); };
  var data = null;
  try { data = JSON.parse(sessionStorage.getItem('songwai.order') || 'null'); } catch (e) {}
  if (!data || !data.ref) { $('#orderEmpty').hidden = false; return; }

  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
    return m ? m[3] + '/' + m[2] + '/' + (Number(m[1]) + 543) : d;
  }
  var rows = [
    ['ชื่อ', data.name],
    ['เบอร์โทร', data.phone],
    ['บริการ', data.service],
    ['วันที่เดินทาง', fmtDate(data.date)],
    ['เวลารับ', data.time],
    ['จุดรับ', data.from],
    ['จุดหมาย', data.to],
    ['จำนวนผู้โดยสาร', data.pax ? data.pax + ' คน' : ''],
    ['เที่ยว', data.trip],
    ['รายละเอียดเพิ่มเติม', data.note],
    ['ส่งเมื่อ', data.sentAt ? new Date(data.sentAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '']
  ];
  var dl = $('#oList');
  rows.forEach(function (r) {
    if (!r[1]) return;
    var dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = r[0]; dd.textContent = r[1];
    dl.appendChild(dt); dl.appendChild(dd);
  });
  $('#oRef').textContent = data.ref;
  document.title = 'สรุปคำขอจอง ' + data.ref + ' | ส่งไวบริการเดินทาง';
  $('#orderBody').hidden = false;
  window.scrollTo(0, 0);

  $('#copyRef').addEventListener('click', function () {
    var b = this;
    var done = function () { b.textContent = 'คัดลอกแล้ว'; setTimeout(function () { b.textContent = 'คัดลอก'; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(data.ref).then(done, function () {});
  });
  $('#printBtn').addEventListener('click', function () { window.print(); });

  // ส่วนท้าย: ชวนสมัครสมาชิก หรือบอกว่าดูประวัติได้
  var box = $('#memberBox'), h = document.createElement('h2'), p = document.createElement('p'), a = document.createElement('a');
  p.className = 'muted'; a.className = 'btn btn--ghost-dark';
  if (A.token() && A.user() && data.member) {
    h.textContent = 'ดูสถานะได้ที่บัญชีของคุณ';
    p.textContent = 'คำขอนี้ถูกบันทึกในประวัติของบัญชีแล้ว';
    a.href = 'profile.html'; a.textContent = 'ไปที่โปรไฟล์';
  } else {
    h.textContent = 'สมัครสมาชิกเพื่อติดตามคำขอ';
    p.textContent = 'ครั้งหน้ากรอกข้อมูลอัตโนมัติและดูประวัติคำขอได้ (คำขอนี้ส่งแบบไม่ล็อคอิน จะไม่แสดงในประวัติ)';
    a.href = 'account.html#register'; a.textContent = 'สมัครสมาชิก';
  }
  p.style.margin = '0 0 14px';
  box.appendChild(h); box.appendChild(p); box.appendChild(a); box.hidden = false;
})();
