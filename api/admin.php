<?php
/**
 * คำสั่งของหน้าแอดมิน (admin.html) เรียกผ่าน api/index.php
 * ทุกคำสั่งต้องมี token ของสมาชิกที่ role = 'admin' โดยอ่านสิทธิ์จากฐานข้อมูลใหม่ทุกครั้ง
 */

declare(strict_types=1);

if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) {
    http_response_code(404);
    exit;
}

const ADMIN_PAGE_SIZE = 25;
const MEMO_LEN        = 2000;
const BOOKING_COLUMNS = "id, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at, ref, form, name, phone, service,
    COALESCE(DATE_FORMAT(travel_date, '%Y-%m-%d'), '') AS travel_date, pickup_time, pickup, destination, pax, trip,
    note, status, price, staff_memo, member_phone,
    COALESCE(travel_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 1 DAY, 0) AS soon";

function handle_admin(array $p): array
{
    $u = session_member($p['token'] ?? '');
    if (!$u) return ['ok' => false, 'error' => 'auth'];
    if (($u['role'] ?? 'member') !== 'admin') return ['ok' => false, 'error' => 'forbidden'];

    switch ($p['action']) {
        case 'admin_summary':  return admin_summary();
        case 'admin_bookings': return admin_bookings($p);
        case 'admin_update':   return admin_update($p);
    }
    return ['ok' => false, 'error' => 'unknown action'];
}

function admin_summary(): array
{
    $counts = array_fill_keys(STATUSES, 0);
    foreach (db()->query('SELECT status, COUNT(*) AS n FROM bookings GROUP BY status') as $r) {
        $counts[$r['status']] = (int)$r['n'];
    }
    // เงื่อนไขเดียวกับ v_summary ใน schema.sql
    $t = db()->query(
        "SELECT COUNT(*) AS total,
                COALESCE(SUM(created_at >= CURDATE()), 0) AS today,
                COALESCE(SUM(created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')), 0) AS month,
                COALESCE(SUM(CASE WHEN status IN ('ยืนยันแล้ว','เสร็จ') THEN price END), 0) AS confirmed_amount,
                COALESCE(SUM(CASE WHEN status = 'เสร็จ' AND created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                                  THEN price END), 0) AS done_month_amount
         FROM bookings")->fetch();
    return ['ok' => true, 'summary' => [
        'status'            => $counts,
        'total'             => (int)$t['total'],
        'today'             => (int)$t['today'],
        'month'             => (int)$t['month'],
        'confirmed_amount'  => (float)$t['confirmed_amount'],
        'done_month_amount' => (float)$t['done_month_amount'],
    ]];
}

/** status: ว่าง = ทั้งหมด, open = งานที่ยังไม่ปิด, หรือชื่อสถานะ / q: คำค้น / page: หน้า เริ่มที่ 1 */
function admin_bookings(array $p): array
{
    $where = [];
    $args = [];
    $order = 'created_at DESC, id DESC';

    $status = clean($p['status'] ?? '');
    if ($status === 'open') {
        $where[] = "status NOT IN ('เสร็จ','ยกเลิก')";
        // งานเดินทางใกล้สุดก่อน งานที่เลยวันแล้วหรือไม่ระบุวันไว้ท้าย
        $order = 'COALESCE(travel_date >= CURDATE(), 0) DESC, travel_date IS NULL, travel_date, id DESC';
    } elseif ($status !== '') {
        if (!in_array($status, STATUSES, true)) return ['ok' => false, 'error' => 'invalid_status'];
        $where[] = 'status = ?';
        $args[] = $status;
    }

    $q = clean($p['q'] ?? '');
    if ($q !== '') {
        $like = '%' . addcslashes($q, '\\%_') . '%';
        $cols = ['name', 'phone', 'ref', 'service', 'pickup', 'destination', 'staff_memo'];
        $or = array_map(function ($c) { return "$c LIKE ?"; }, $cols);
        $args = array_merge($args, array_fill(0, count($cols), $like));
        // ค้นเบอร์ได้ไม่ว่าจะพิมพ์มีขีดหรือไม่มีขีด
        if (preg_match('/^[\d\s-]{3,}$/', $q)) {
            $or[] = "REPLACE(REPLACE(phone, '-', ''), ' ', '') LIKE ?";
            $args[] = '%' . norm_phone($q) . '%';
        }
        $where[] = '(' . implode(' OR ', $or) . ')';
    }

    $sqlWhere = $where ? ' WHERE ' . implode(' AND ', $where) : '';
    $st = db()->prepare('SELECT COUNT(*) FROM bookings' . $sqlWhere);
    $st->execute($args);
    $total = (int)$st->fetchColumn();

    $pages = max(1, (int)ceil($total / ADMIN_PAGE_SIZE));
    $page = min($pages, max(1, (int)clean($p['page'] ?? '1')));
    $st = db()->prepare('SELECT ' . BOOKING_COLUMNS . ' FROM bookings' . $sqlWhere . ' ORDER BY ' . $order .
        sprintf(' LIMIT %d OFFSET %d', ADMIN_PAGE_SIZE, ($page - 1) * ADMIN_PAGE_SIZE));
    $st->execute($args);
    return ['ok' => true, 'bookings' => array_map('admin_booking_row', $st->fetchAll()),
            'total' => $total, 'page' => $page, 'pages' => $pages];
}

/** แก้ได้เฉพาะ status / price / staff_memo ข้อมูลที่ลูกค้ากรอกแก้จากหน้านี้ไม่ได้ */
function admin_update(array $p): array
{
    $id = (int)clean($p['id'] ?? '');
    $set = [];
    $args = [];

    if (isset($p['status'])) {
        $status = clean($p['status']);
        if (!in_array($status, STATUSES, true)) return ['ok' => false, 'error' => 'invalid_status'];
        $set[] = 'status = ?';
        $args[] = $status;
    }
    if (isset($p['price'])) {
        $price = str_replace([',', ' '], '', clean($p['price']));
        if ($price !== '' && !preg_match('/^\d{1,8}(\.\d{1,2})?$/D', $price)) return ['ok' => false, 'error' => 'invalid_price'];
        $set[] = 'price = ?';
        $args[] = $price === '' ? null : $price;
    }
    if (isset($p['staff_memo'])) {
        $memo = clean($p['staff_memo'], MEMO_LEN);
        $set[] = 'staff_memo = ?';
        $args[] = $memo === '' ? null : $memo;
    }
    if (!$set) return ['ok' => false, 'error' => 'invalid'];

    $args[] = $id;
    db()->prepare('UPDATE bookings SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($args);

    // อ่านกลับมาเสมอ เพราะ rowCount() เป็น 0 ทั้งกรณีไม่พบแถวและกรณีค่าเดิมไม่เปลี่ยน
    $st = db()->prepare('SELECT ' . BOOKING_COLUMNS . ' FROM bookings WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    return $row ? ['ok' => true, 'booking' => admin_booking_row($row)] : ['ok' => false, 'error' => 'not_found'];
}

function admin_booking_row(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['price'] = $r['price'] === null ? null : (float)$r['price'];
    $r['soon'] = (bool)$r['soon'];
    return $r;
}
