<?php
/** เชื่อมต่อฐานข้อมูลด้วย PDO (ใช้ prepared statements ทุกคำสั่ง) */

if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) {
    http_response_code(404);
    exit;
}

function app_config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            throw new RuntimeException('ไม่พบ api/config.php ให้คัดลอกจาก config.sample.php แล้วใส่ค่าจริง');
        }
        $cfg = require $file;
    }
    return $cfg;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = app_config()['db'];
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], $c['port'] ?? 3306, $c['name']);
        $pdo = new PDO($dsn, $c['user'], $c['password'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        // ให้ NOW() / CURDATE() เป็นเวลาไทย ไม่ว่าเซิร์ฟเวอร์ตั้งเขตเวลาอะไร
        $pdo->exec("SET time_zone = '+07:00'");
    }
    return $pdo;
}
