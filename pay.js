/* หน้าชำระเงิน: สร้าง QR พร้อมเพย์ตามยอดที่ลูกค้ากรอก
   ทำงานบนเครื่องลูกค้าทั้งหมด ไม่ส่งยอดเงินหรือข้อมูลไปที่ไหน
   เบอร์พร้อมเพย์ตั้งที่ SITE.promptpay ใน main.js */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var SITE = window.SONGWAI_SITE || {};
  var MAX_AMOUNT = 999999.99;

  /* ---------- PromptPay payload (EMVCo, มาตรฐาน Thai QR ของ ธปท.) ---------- */
  function tlv(id, value) { return id + String(value.length).padStart(2, '0') + value; }

  function crc16(str) { // CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var b = 0; b < 8; b++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  // เบอร์มือถือ 0812345678 -> 0066812345678, เลขประจำตัว 13 หลักใช้ตามเดิม
  function promptpayTarget(id) {
    var d = String(id).replace(/\D/g, '');
    if (d.length === 13) return { tag: '02', value: d };
    if (d.length === 10 && d.charAt(0) === '0') return { tag: '01', value: '0066' + d.slice(1) };
    return null;
  }

  function promptpayPayload(id, amount) {
    var t = promptpayTarget(id);
    if (!t) return '';
    var body =
      tlv('00', '01') +
      tlv('01', amount ? '12' : '11') +
      tlv('29', tlv('00', 'A000000677010111') + tlv(t.tag, t.value)) +
      tlv('58', 'TH') +
      tlv('53', '764') +
      (amount ? tlv('54', amount) : '') +
      '6304';
    return body + crc16(body);
  }
  window.promptpayPayload = promptpayPayload; // ใช้ตรวจสอบจาก console ได้

  /* ---------- UI ---------- */
  var form = $('#payForm');
  if (!form) return;
  var amountInput = form.elements.amount, refInput = form.elements.ref;
  var result = $('#payResult'), qrImg = $('#qrImg'), saveBtn = $('#qrSave');

  if (!promptpayTarget(SITE.promptpay || '')) {
    form.hidden = true;
    $('#payUnavailable').hidden = false;
    return;
  }

  function setError(msg) {
    var label = amountInput.closest('label'), err = label.querySelector('.err');
    label.classList.toggle('invalid', !!msg);
    amountInput.setAttribute('aria-invalid', msg ? 'true' : 'false');
    err.textContent = msg;
  }

  // คืนค่าเป็นข้อความ "1500.00" หรือ null ถ้าไม่ถูกต้อง
  function parseAmount(raw) {
    var v = String(raw).replace(/[,\s฿]/g, '').replace(/บาท$/, '');
    if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
    var n = Number(v);
    if (!(n > 0) || n > MAX_AMOUNT) return null;
    return n.toFixed(2);
  }

  function fmt(amount) {
    return Number(amount).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function drawQr(payload, amount, ref) {
    var qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    var n = qr.getModuleCount(), quiet = 4, scale = 10;
    var size = (n + quiet * 2) * scale, textH = ref ? 110 : 76;
    var c = document.createElement('canvas');
    c.width = size; c.height = size + textH;
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) {
      if (qr.isDark(r, col)) g.fillRect((col + quiet) * scale, (r + quiet) * scale, scale, scale);
    }
    g.fillStyle = '#0b2a63'; g.textAlign = 'center';
    g.font = '600 34px Prompt, "Noto Sans Thai", sans-serif';
    g.fillText('ยอด ' + fmt(amount) + ' บาท', size / 2, size + 30);
    g.fillStyle = '#5b6679';
    g.font = '24px "Noto Sans Thai", sans-serif';
    var y = size + 66;
    if (ref) { g.fillText('อ้างอิง: ' + ref, size / 2, y); y += 34; }
    g.fillText('พร้อมเพย์ ' + (SITE.phone || SITE.promptpay), size / 2, y);
    return c.toDataURL('image/png');
  }

  function generate() {
    setError('');
    var amount = parseAmount(amountInput.value);
    if (!amount) {
      result.hidden = true;
      setError('กรุณาใส่ยอดเงินเป็นตัวเลขมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง เช่น 1500 หรือ 1500.50');
      amountInput.focus();
      return;
    }
    var ref = refInput.value.trim().slice(0, 40);
    var url = drawQr(promptpayPayload(SITE.promptpay, amount), amount, ref);
    qrImg.src = url;
    qrImg.alt = 'QR พร้อมเพย์ ยอด ' + fmt(amount) + ' บาท';
    saveBtn.href = url;
    saveBtn.download = 'promptpay-' + amount.replace('.00', '') + '.png';
    result.hidden = false;
    // เก็บเฉพาะยอดไว้ในลิงก์ เผื่อลูกค้ากดรีเฟรช (ไม่ใส่ชื่อ/เลขอ้างอิงลงลิงก์)
    history.replaceState(null, '', '?amount=' + amount);
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); generate(); result.hidden || result.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
  amountInput.addEventListener('input', function () { if (amountInput.closest('label').classList.contains('invalid')) setError(''); });

  // ลิงก์จากร้าน เช่น pay.html?amount=1500&ref=คุณสมชาย
  var params = new URLSearchParams(location.search);
  if (params.get('ref')) refInput.value = params.get('ref').slice(0, 40);
  if (params.get('amount')) {
    amountInput.value = params.get('amount');
    var go = function () { generate(); };
    document.fonts && document.fonts.ready ? document.fonts.ready.then(go) : go();
  }
})();
