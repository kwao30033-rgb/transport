<?php
/**
 * API ของเว็บ "ส่งไวบริการเดินทาง" (แทน Google Apps Script เดิม)
 * รับคำขอจองและคำสั่งระบบสมาชิก แล้วบันทึกลง MySQL (จัดการผ่าน phpMyAdmin)
 *
 * รับ POST แบบ urlencoded เหมือนเดิม ตอบกลับเป็น JSON {ok: true/false, ...}
 *   - ไม่มี action  = ส่งคำขอจอง
 *   - action=register|login|logout|me|update|password|bookings = ระบบสมาชิก
 *   - action=admin_summary|admin_bookings|admin_update = หน้าแอดมิน (ดู admin.php)
 * เปิด GET เพื่อเช็กว่าติดตั้งและต่อฐานข้อมูลได้
 */

declare(strict_types=1);

require __DIR__ . '/db.php';
require __DIR__ . '/admin.php';

const STATUSES     = ['ใหม่', 'โทรแล้ว', 'ยืนยันแล้ว', 'เสร็จ', 'ยกเลิก'];
const FORM_NAMES   = ['quickForm' => 'ขอใบเสนอราคาด่วน', 'bookForm' => 'ฟอร์มจองบริการ'];
const MAX_LEN      = 500;
const SESSION_DAYS = 30;
const MAX_FAILS    = 5;
const LOCK_MIN     = 10;
const LEGACY_ROUNDS = 300; // รหัสผ่านแบบเก่าที่ย้ายมาจาก Google Sheet

/* ---------- จุดเริ่ม ---------- */

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

try {
    $cfg = app_config();
    date_default_timezone_set($cfg['timezone'] ?? 'Asia/Bangkok');
    if (!empty($cfg['allowed_origin'])) {
        header('Access-Control-Allow-Origin: ' . $cfg['allowed_origin']);
        header('Vary: Origin');
    }

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        db()->query('SELECT 1 FROM bookings LIMIT 1');
        reply(['ok' => true, 'message' => 'ระบบรับคำขอจองพร้อมใช้งาน']);
    }
    if ($method !== 'POST') {
        http_response_code(405);
        reply(['ok' => false, 'error' => 'method']);
    }

    $p = $_POST;
    if (!empty($p['action'])) reply(handle_auth($p));
    reply(submit_booking($p));
} catch (Throwable $e) {
    error_log('[songwai api] ' . $e->getMessage());
    http_response_code(500);
    reply(['ok' => false, 'error' => 'server']);
}

function reply(array $obj): void
{
    echo json_encode($obj, JSON_UNESCAPED_UNICODE);
    exit;
}

/* ---------- คำขอจอง ---------- */

function submit_booking(array $p): array
{
    // ช่องกันสแปม: คนทั่วไปมองไม่เห็นช่องนี้ ถ้ามีค่าแปลว่าเป็นบอต ตอบ ok แต่ไม่บันทึก
    if (!empty($p['website'])) return ['ok' => true];
    $name = clean($p['name'] ?? '');
    $phone = clean($p['phone'] ?? '');
    if ($name === '' || $phone === '') return ['ok' => false, 'error' => 'missing fields'];

    $formKey = (string)($p['form'] ?? '');
    $row = [
        'ref'          => mb_substr(clean($p['ref'] ?? ''), 0, 20),
        'form'         => mb_substr(FORM_NAMES[$formKey] ?? clean($formKey), 0, 50),
        'name'         => mb_substr($name, 0, 200),
        'phone'        => mb_substr($phone, 0, 20),
        'service'      => mb_substr(clean($p['service'] ?? ''), 0, 200),
        'travel_date'  => valid_date($p['date'] ?? ''),
        'pickup_time'  => mb_substr(clean($p['time'] ?? ''), 0, 10),
        'pickup'       => clean($p['from'] ?? ''),
        'destination'  => clean($p['to'] ?? ''),
        'pax'          => mb_substr(clean($p['pax'] ?? ''), 0, 20),
        'trip'         => mb_substr(clean($p['trip'] ?? ''), 0, 50),
        'note'         => clean($p['note'] ?? ''),
        'consent'      => empty($p['consent']) ? 0 : 1,
        // ตรวจ token ที่ฝั่งเซิร์ฟเวอร์ ปลอมเบอร์สมาชิกไม่ได้
        'member_phone' => !empty($p['token']) ? (session_member($p['token'])['phone'] ?? null) : null,
    ];

    $cols = array_keys($row);
    $sql = 'INSERT INTO bookings (' . implode(',', $cols) . ') VALUES (:' . implode(',:', $cols) . ')';
    db()->prepare($sql)->execute($row);

    $to = app_config()['notify_email'] ?? '';
    if ($to !== '') {
        try { notify($to, $row); } catch (Throwable $e) { error_log('[songwai notify] ' . $e->getMessage()); }
    }
    return ['ok' => true, 'ref' => $row['ref']];
}

function notify(string $to, array $row): void
{
    $labels = [
        'ref' => 'เลขที่คำขอ', 'form' => 'ฟอร์ม', 'name' => 'ชื่อ', 'phone' => 'เบอร์โทร', 'service' => 'บริการ',
        'travel_date' => 'วันที่เดินทาง', 'pickup_time' => 'เวลารับ', 'pickup' => 'จุดรับ', 'destination' => 'จุดหมาย',
        'pax' => 'ผู้โดยสาร', 'trip' => 'เที่ยว', 'note' => 'รายละเอียด', 'member_phone' => 'สมาชิก (เบอร์)',
    ];
    $lines = [];
    foreach ($labels as $k => $label) $lines[] = $label . ': ' . ($row[$k] ?? '');
    $admin = app_config()['admin_url'] ?? '';
    if ($admin !== '') $lines[] = "\nดูทั้งหมด: " . $admin;
    // ตัดขึ้นบรรทัดใหม่ออกจากหัวเรื่อง กัน header injection
    $subject = preg_replace('/[\r\n]+/', ' ', 'คำขอจองใหม่: ' . $row['name'] . ' (' . $row['service'] . ')');
    mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', implode("\n", $lines),
        "Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit");
}

/* ---------- ระบบสมาชิก ---------- */

function handle_auth(array $p): array
{
    switch ($p['action']) {
        case 'register': return register($p);
        case 'login':    return login($p);
        case 'logout':   return logout($p);
        case 'me':       return me($p);
        case 'update':   return update_profile($p);
        case 'password': return change_password($p);
        case 'bookings': return member_bookings($p);
        case 'admin_summary':
        case 'admin_bookings':
        case 'admin_update':
            return handle_admin($p);
    }
    return ['ok' => false, 'error' => 'unknown action'];
}

function norm_phone($v): string { return preg_replace('/\D/', '', (string)$v); }
function valid_phone(string $v): bool { return (bool)preg_match('/^0\d{8,9}$/', $v); }

function public_user(array $u): array
{
    return ['name' => $u['name'], 'phone' => $u['phone'], 'email' => $u['email'], 'address' => $u['address'],
            'role' => $u['role'] ?? 'member']; // ฐานข้อมูลเก่าที่ยังไม่นำเข้า schema.sql ใหม่จะไม่มี role
}

function find_member(string $phone, bool $forUpdate = false): ?array
{
    $st = db()->prepare('SELECT * FROM members WHERE phone = ?' . ($forUpdate ? ' FOR UPDATE' : ''));
    $st->execute([$phone]);
    return $st->fetch() ?: null;
}

function new_session(int $memberId): string
{
    $token = bin2hex(random_bytes(32));
    $pdo = db();
    // ล้างเซสชันที่หมดอายุทิ้งเป็นครั้งคราว
    if (random_int(1, 20) === 1) $pdo->exec('DELETE FROM sessions WHERE expires_at < NOW()');
    $pdo->prepare('INSERT INTO sessions (token_hash, member_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ? DAY)')
        ->execute([hash('sha256', $token), $memberId, SESSION_DAYS]);
    return $token;
}

/** คืนข้อมูลสมาชิกของ token ที่ยังใช้ได้ หรือ null */
function session_member($token): ?array
{
    $token = (string)$token;
    if (strlen($token) < 40) return null;
    $st = db()->prepare(
        'SELECT m.* FROM sessions s JOIN members m ON m.id = s.member_id
         WHERE s.token_hash = ? AND s.expires_at >= NOW()');
    $st->execute([hash('sha256', $token)]);
    return $st->fetch() ?: null;
}

function legacy_hash(string $salt, string $pw): string
{
    $d = $salt . $pw;
    for ($i = 0; $i < LEGACY_ROUNDS; $i++) $d = hash('sha256', $d . $salt);
    return $d;
}

/** ตรวจรหัสผ่าน รองรับทั้งแบบใหม่ (password_hash) และแบบเก่าจาก Google Sheet */
function check_password(array $u, string $pw): bool
{
    if (!empty($u['legacy_salt'])) return hash_equals((string)$u['password_hash'], legacy_hash($u['legacy_salt'], $pw));
    return password_verify($pw, (string)$u['password_hash']);
}

function is_locked(array $u): bool
{
    return $u['locked_until'] !== null && strtotime($u['locked_until']) > time();
}

/** นับครั้งที่ใส่ผิด ครบ MAX_FAILS ล็อค LOCK_MIN นาที คืนค่า true ถ้าโดนล็อค */
function record_fail(array $u): bool
{
    $fails = (int)$u['failed_attempts'] + 1;
    $locked = $fails >= MAX_FAILS;
    db()->prepare('UPDATE members SET failed_attempts = ?, locked_until = ' .
        ($locked ? 'NOW() + INTERVAL ' . LOCK_MIN . ' MINUTE' : 'NULL') . ' WHERE id = ?')
        ->execute([$locked ? 0 : $fails, $u['id']]);
    return $locked;
}

function register(array $p): array
{
    $name = mb_substr(clean($p['name'] ?? ''), 0, 200);
    $phone = norm_phone($p['phone'] ?? '');
    $pw = (string)($p['password'] ?? '');
    if ($name === '' || !valid_phone($phone)) return ['ok' => false, 'error' => 'invalid'];
    if (strlen($pw) < 8 || strlen($pw) > 100) return ['ok' => false, 'error' => 'weak_password'];
    $email = mb_substr(clean($p['email'] ?? ''), 0, 200);
    try {
        db()->prepare('INSERT INTO members (name, phone, email, password_hash) VALUES (?, ?, ?, ?)')
            ->execute([$name, $phone, $email, password_hash($pw, PASSWORD_DEFAULT)]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') return ['ok' => false, 'error' => 'exists']; // เบอร์ซ้ำ
        throw $e;
    }
    $id = (int)db()->lastInsertId();
    return ['ok' => true, 'token' => new_session($id),
            'user' => ['name' => $name, 'phone' => $phone, 'email' => $email, 'address' => '', 'role' => 'member']];
}

function login(array $p): array
{
    $phone = norm_phone($p['phone'] ?? '');
    $pw = (string)($p['password'] ?? '');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $u = find_member($phone, true);
        if (!$u) {
            password_hash($pw, PASSWORD_DEFAULT); // ให้ใช้เวลาใกล้เคียงกับกรณีมีบัญชี เดาไม่ได้ว่าเบอร์ไหนสมัครแล้ว
            $pdo->commit();
            return ['ok' => false, 'error' => 'bad_credentials'];
        }
        if (is_locked($u)) { $pdo->commit(); return ['ok' => false, 'error' => 'locked']; }
        if (!check_password($u, $pw)) {
            $locked = record_fail($u);
            $pdo->commit();
            return ['ok' => false, 'error' => $locked ? 'locked' : 'bad_credentials'];
        }
        // ล็อคอินผ่าน: ล้างตัวนับ และอัปเกรดรหัสแบบเก่า/อัลกอริทึมเก่าเป็นแบบใหม่
        if (!empty($u['legacy_salt']) || password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
            $pdo->prepare('UPDATE members SET password_hash = ?, legacy_salt = NULL WHERE id = ?')
                ->execute([password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
        }
        $pdo->prepare('UPDATE members SET failed_attempts = 0, locked_until = NULL WHERE id = ?')->execute([$u['id']]);
        $token = new_session((int)$u['id']);
        $pdo->commit();
        return ['ok' => true, 'token' => $token, 'user' => public_user($u)];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function logout(array $p): array
{
    if (!empty($p['token'])) {
        db()->prepare('DELETE FROM sessions WHERE token_hash = ?')->execute([hash('sha256', (string)$p['token'])]);
    }
    return ['ok' => true];
}

function me(array $p): array
{
    $u = session_member($p['token'] ?? '');
    return $u ? ['ok' => true, 'user' => public_user($u)] : ['ok' => false, 'error' => 'auth'];
}

function update_profile(array $p): array
{
    $u = session_member($p['token'] ?? '');
    if (!$u) return ['ok' => false, 'error' => 'auth'];
    $name = mb_substr(clean($p['name'] ?? ''), 0, 200);
    if ($name === '') return ['ok' => false, 'error' => 'invalid'];
    $email = mb_substr(clean($p['email'] ?? ''), 0, 200);
    $address = clean($p['address'] ?? '');
    db()->prepare('UPDATE members SET name = ?, email = ?, address = ? WHERE id = ?')
        ->execute([$name, $email, $address, $u['id']]);
    return ['ok' => true, 'user' => public_user(['name' => $name, 'email' => $email, 'address' => $address] + $u)];
}

function change_password(array $p): array
{
    $s = session_member($p['token'] ?? '');
    if (!$s) return ['ok' => false, 'error' => 'auth'];
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $u = find_member($s['phone'], true);
        if (is_locked($u)) { $pdo->commit(); return ['ok' => false, 'error' => 'locked']; }
        if (!check_password($u, (string)($p['password'] ?? ''))) {
            record_fail($u);
            $pdo->commit();
            return ['ok' => false, 'error' => 'bad_credentials'];
        }
        $np = (string)($p['newPassword'] ?? '');
        if (strlen($np) < 8 || strlen($np) > 100) { $pdo->commit(); return ['ok' => false, 'error' => 'weak_password']; }
        $pdo->prepare('UPDATE members SET password_hash = ?, legacy_salt = NULL, failed_attempts = 0, locked_until = NULL WHERE id = ?')
            ->execute([password_hash($np, PASSWORD_DEFAULT), $u['id']]);
        $pdo->commit();
        return ['ok' => true];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function member_bookings(array $p): array
{
    $u = session_member($p['token'] ?? '');
    if (!$u) return ['ok' => false, 'error' => 'auth'];
    $st = db()->prepare(
        "SELECT ref, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS time, service,
                COALESCE(DATE_FORMAT(travel_date, '%Y-%m-%d'), '') AS date,
                pickup AS `from`, destination AS `to`, status, price
         FROM bookings WHERE member_phone = ? ORDER BY created_at DESC, id DESC LIMIT 50");
    $st->execute([$u['phone']]);
    $out = [];
    foreach ($st as $r) {
        $r['price'] = $r['price'] === null ? null : (float)$r['price'];
        $out[] = $r;
    }
    return ['ok' => true, 'bookings' => $out];
}

/* ---------- ตัวช่วย ---------- */

function clean($v, int $max = MAX_LEN): string
{
    $v = is_string($v) ? $v : (is_scalar($v) ? (string)$v : '');
    if (!mb_check_encoding($v, 'UTF-8')) $v = mb_convert_encoding($v, 'UTF-8', 'UTF-8');
    return mb_substr(trim($v), 0, $max);
}

/** รับเฉพาะวันที่รูปแบบ YYYY-MM-DD ที่มีจริง อื่นๆ เก็บเป็น NULL */
function valid_date($v): ?string
{
    $v = trim((string)$v);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) return null;
    return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) ? $v : null;
}
