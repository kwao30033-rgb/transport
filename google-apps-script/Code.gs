/**
 * รับคำขอจองจากเว็บ "ส่งไวบริการเดินทาง" แล้วบันทึกลง Google Sheet
 * และจัด Sheet ให้ใช้เป็นหน้า admin ได้ (เมนู "ส่งไว Admin")
 * วิธีติดตั้งดูที่ SETUP.md ในโฟลเดอร์เดียวกัน
 */

// ใส่อีเมลที่ต้องการให้แจ้งเตือนเมื่อมีคำขอใหม่ (เว้นว่างไว้ถ้าไม่ต้องการ)
var NOTIFY_EMAIL = '';

var SHEET_NAME = 'คำขอจอง';
var SUMMARY_NAME = 'สรุป';
var TIMEZONE = 'Asia/Bangkok';

// สถานะงาน (ตัวเลือกในคอลัมน์ "สถานะ")
var STATUSES = ['ใหม่', 'โทรแล้ว', 'ยืนยันแล้ว', 'เสร็จ', 'ยกเลิก'];
var CLOSED = ['เสร็จ', 'ยกเลิก'];

// ลำดับคอลัมน์ใน Sheet: [ชื่อฟิลด์, หัวคอลัมน์, ความกว้าง(px)]
// ฟิลด์ที่ขึ้นต้นด้วย _ สคริปต์เป็นคนเติม ส่วน 2 คอลัมน์สุดท้ายทีมงานกรอกเอง
var COLUMNS = [
  ['_time',   'เวลาที่ส่ง',      140],
  ['form',    'ฟอร์ม',          120],
  ['name',    'ชื่อ',            140],
  ['phone',   'เบอร์โทร',        105],
  ['service', 'บริการ',          150],
  ['date',    'วันที่เดินทาง',    100],
  ['time',    'เวลารับ',          70],
  ['from',    'จุดรับ',          150],
  ['to',      'จุดหมาย',         150],
  ['pax',     'ผู้โดยสาร',        75],
  ['trip',    'เที่ยว',           80],
  ['note',    'รายละเอียด',      220],
  ['consent', 'ยินยอม',          70],
  ['_status', 'สถานะ',           100],
  ['_price',  'ราคาที่เสนอ (บาท)', 115],
  ['_memo',   'หมายเหตุทีมงาน',  220]
];

var FORM_NAMES = { quickForm: 'ขอใบเสนอราคาด่วน', bookForm: 'ฟอร์มจองบริการ' };
var MAX_LEN = 500;

/* ---------- รับข้อมูลจากเว็บ ---------- */

function doPost(e) {
  var p = (e && e.parameter) || {};

  // ช่องกันสแปม: คนทั่วไปมองไม่เห็นช่องนี้ ถ้ามีค่าแปลว่าเป็นบอต ตอบ ok แต่ไม่บันทึก
  if (p.website) return reply_({ ok: true });
  if (!p.name || !p.phone) return reply_({ ok: false, error: 'missing fields' });

  // เติมเฉพาะคอลัมน์จากฟอร์มจนถึง "สถานะ" ไม่แตะคอลัมน์ที่ทีมงานกรอก
  var formCols = col_('_status');
  var values = COLUMNS.slice(0, formCols).map(function (c) {
    var key = c[0];
    if (key === '_time') return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    if (key === '_status') return STATUSES[0];
    if (key === 'form') return FORM_NAMES[p.form] || p.form || '';
    if (key === 'consent') return p.consent ? 'ยินยอม' : '';
    return clean_(p[key]);
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getSheet_();
    var row = sheet.getLastRow() + 1;
    if (row > sheet.getMaxRows()) {
      // Sheet เต็ม: เพิ่มแถว แล้วต่อสี/ตัวเลือก/ตัวกรองให้แถวใหม่ด้วย
      sheet.insertRowsAfter(sheet.getMaxRows(), 500);
      styleSheet_(sheet);
    }
    sheet.getRange(row, 1, 1, values.length)
      .setNumberFormat('@')   // เก็บเป็นข้อความ เบอร์โทรจะไม่หายเลข 0 ข้างหน้า
      .setValues([values]);
  } finally {
    lock.releaseLock();
  }

  if (NOTIFY_EMAIL) {
    try { notify_(values); } catch (err) { console.error(err); }
  }
  return reply_({ ok: true });
}

// เปิด URL ของ Web App ในเบราว์เซอร์เพื่อเช็กว่าติดตั้งสำเร็จ
function doGet() {
  return reply_({ ok: true, message: 'ระบบรับคำขอจองพร้อมใช้งาน' });
}

/* ---------- เมนู admin ใน Google Sheet ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ส่งไว Admin')
    .addItem('ดูเฉพาะงานที่ยังไม่ปิด', 'showOpenOnly')
    .addItem('ดูเฉพาะงานใหม่', 'showNewOnly')
    .addItem('ดูทั้งหมด', 'showAll')
    .addSeparator()
    .addItem('เรียงงานล่าสุดไว้บน', 'sortNewestFirst')
    .addSeparator()
    .addItem('ตั้งค่าหน้าตา Sheet ใหม่', 'setupSheet')
    .addToUi();
}

function showOpenOnly() { filterStatus_(CLOSED); }
function showNewOnly()  { filterStatus_(STATUSES.filter(function (s) { return s !== STATUSES[0]; })); }
function showAll()      { filterStatus_(null); }

function sortNewestFirst() {
  var sheet = getSheet_();
  if (sheet.getLastRow() < 3) return;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, COLUMNS.length).sort({ column: col_('_time'), ascending: false });
}

function filterStatus_(hidden) {
  var sheet = getSheet_();
  var filter = sheet.getFilter() || ensureFilter_(sheet);
  var c = col_('_status');
  if (hidden) filter.setColumnFilterCriteria(c, SpreadsheetApp.newFilterCriteria().setHiddenValues(hidden).build());
  else filter.removeColumnFilterCriteria(c);
  sheet.activate();
}

/* ---------- จัดหน้าตา Sheet ---------- */

// รันได้ซ้ำ ไม่ทำให้ข้อมูลเดิมหาย
function setupSheet() {
  styleSheet_(getSheet_());
  setupSummary_();
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME, 0);
    styleSheet_(sheet);
    setupSummary_();
  }
  return sheet;
}

function styleSheet_(sheet) {
  var n = COLUMNS.length;
  if (sheet.getMaxColumns() < n) sheet.insertColumnsAfter(sheet.getMaxColumns(), n - sheet.getMaxColumns());
  var rows = sheet.getMaxRows() - 1;

  // หัวตาราง
  sheet.getRange(1, 1, 1, n)
    .setValues([COLUMNS.map(function (c) { return c[1]; })])
    .setFontWeight('bold').setBackground('#0b2a63').setFontColor('#ffffff')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  COLUMNS.forEach(function (c, i) { sheet.setColumnWidth(i + 1, c[2]); });
  sheet.getRange(2, col_('note'), rows, 1).setWrap(true);
  sheet.getRange(2, col_('_memo'), rows, 1).setWrap(true);

  // ตัวเลือกสถานะ
  sheet.getRange(2, col_('_status'), rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());

  // ราคา: ต้องเป็นตัวเลข
  sheet.getRange(2, col_('_price'), rows, 1).setNumberFormat('#,##0').setDataValidation(
    SpreadsheetApp.newDataValidation().requireNumberGreaterThanOrEqualTo(0)
      .setAllowInvalid(false).setHelpText('ใส่ราคาเป็นตัวเลข เช่น 3500').build());

  // สี
  var all = sheet.getRange(2, 1, rows, n);
  var dateCell = sheet.getRange(2, col_('date'), rows, 1);
  var S = '$' + letter_(col_('_status')) + '2';
  var D = '$' + letter_(col_('date')) + '2';
  var open = 'NOT(OR(' + S + '="' + CLOSED[0] + '",' + S + '="' + CLOSED[1] + '"))';
  var rule = function (formula, range, bg, fg, bold) {
    var b = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula).setRanges([range]);
    if (bg) b.setBackground(bg);
    if (fg) b.setFontColor(fg);
    if (bold) b.setBold(true);
    return b.build();
  };
  sheet.setConditionalFormatRules([
    // วันเดินทางคือวันนี้หรือพรุ่งนี้ และงานยังไม่ปิด: ตัวแดงหนา
    rule('=AND(' + D + '<>"",IFERROR(DATEVALUE(' + D + ')-TODAY(),99)<=1,IFERROR(DATEVALUE(' + D + ')-TODAY(),-1)>=0,' + open + ')',
      dateCell, '#fde2e1', '#b3261e', true),
    rule('=' + S + '="ใหม่"',       all, '#fff4d6'),
    rule('=' + S + '="โทรแล้ว"',    all, '#e3edff'),
    rule('=' + S + '="ยืนยันแล้ว"', all, '#e6f6ea'),
    rule('=' + S + '="เสร็จ"',      all, null, '#7a8699'),
    rule('=' + S + '="ยกเลิก"',     all, '#f1f3f5', '#9aa3ad')
  ]);

  ensureFilter_(sheet);
}

function ensureFilter_(sheet) {
  var f = sheet.getFilter();
  if (f && f.getRange().getNumRows() >= sheet.getMaxRows()) return f;
  if (f) f.remove(); // ตัวกรองเดิมไม่ครอบแถวที่เพิ่งเพิ่ม สร้างใหม่ให้ครอบทั้งหมด
  return sheet.getRange(1, 1, sheet.getMaxRows(), COLUMNS.length).createFilter();
}

/* ---------- แท็บสรุป ---------- */

function setupSummary_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SUMMARY_NAME) || ss.insertSheet(SUMMARY_NAME);
  sh.clear();

  var ref = function (key) {
    var L = letter_(col_(key));
    return "'" + SHEET_NAME + "'!" + L + '2:' + L;
  };
  var st = ref('_status'), tm = ref('_time'), pr = ref('_price');
  var today = 'TEXT(TODAY(),"yyyy-mm-dd")';
  var month = 'TEXT(TODAY(),"yyyy-mm")';

  var rows = [['สรุปคำขอจอง', '']];
  STATUSES.forEach(function (s) { rows.push(['สถานะ: ' + s, '=COUNTIF(' + st + ',"' + s + '")']); });
  rows.push(
    ['ทั้งหมด', '=COUNTA(' + tm + ')'],
    ['', ''],
    ['คำขอวันนี้', '=COUNTIF(' + tm + ',' + today + '&"*")'],
    ['คำขอเดือนนี้', '=COUNTIF(' + tm + ',' + month + '&"*")'],
    ['', ''],
    ['ยอดเสนอราคา งานที่ยืนยันแล้ว/เสร็จ (บาท)', '=SUMIF(' + st + ',"ยืนยันแล้ว",' + pr + ')+SUMIF(' + st + ',"เสร็จ",' + pr + ')'],
    ['ยอดเสนอราคา งานเสร็จเดือนนี้ (บาท)', '=SUMIFS(' + pr + ',' + st + ',"เสร็จ",' + tm + ',' + month + '&"*")']
  );
  sh.getRange(1, 1, rows.length, 2).setValues(rows);
  sh.getRange('A1').setFontWeight('bold').setFontSize(14).setFontColor('#0b2a63');
  sh.getRange(2, 2, rows.length - 1, 1).setNumberFormat('#,##0').setFontWeight('bold');
  sh.setColumnWidth(1, 300);
  sh.setColumnWidth(2, 120);
}

/* ---------- ตัวช่วย ---------- */

function col_(key) {
  for (var i = 0; i < COLUMNS.length; i++) if (COLUMNS[i][0] === key) return i + 1;
  throw new Error('ไม่มีคอลัมน์ ' + key);
}

function letter_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function clean_(v) {
  v = String(v == null ? '' : v).trim().slice(0, MAX_LEN);
  // กันสูตร Sheet ที่แฝงมากับข้อความ (formula injection)
  if (/^[=+\-@]/.test(v)) v = "'" + v;
  return v;
}

function notify_(values) {
  var lines = values.map(function (v, i) { return COLUMNS[i][1] + ': ' + v; });
  MailApp.sendEmail({
    to: NOTIFY_EMAIL,
    subject: 'คำขอจองใหม่: ' + values[col_('name') - 1] + ' (' + values[col_('service') - 1] + ')',
    body: lines.join('\n') + '\n\nดูทั้งหมด: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
  });
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// รันฟังก์ชันนี้ครั้งเดียวในหน้าแก้ไขสคริปต์ เพื่ออนุญาตสิทธิ์และทดสอบว่าบันทึกลง Sheet ได้
function testSubmit() {
  doPost({ parameter: {
    form: 'bookForm', name: 'ทดสอบระบบ', phone: '0812345678', service: 'รับ-ส่งสนามบิน',
    date: Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd'), time: '09:00',
    from: 'บ้าน', to: 'สุวรรณภูมิ', pax: '3', trip: 'เที่ยวเดียว',
    note: 'แถวทดสอบ ลบได้', consent: 'on'
  }});
}
