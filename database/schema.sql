-- =====================================================================
--  ส่งไวบริการเดินทาง : โครงสร้างฐานข้อมูล MySQL / MariaDB
--  แทน Google Sheet เดิม (แท็บ คำขอจอง / สรุป / สมาชิก / เซสชัน)
--
--  วิธีใช้: phpMyAdmin -> เลือกฐานข้อมูล -> แท็บ "นำเข้า (Import)"
--          -> เลือกไฟล์นี้ -> กด "นำเข้า (Import)"
--  รันซ้ำได้: ใช้ IF NOT EXISTS / CREATE OR REPLACE ข้อมูลเดิมไม่หาย
--  ต้องการ MySQL 5.7+ หรือ MariaDB 10.2+
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';

-- ถ้ายังไม่มีฐานข้อมูล ให้สร้างใน phpMyAdmin ก่อน (Collation: utf8mb4_unicode_ci)
-- หรือเอา -- ออกจาก 2 บรรทัดนี้
-- CREATE DATABASE IF NOT EXISTS songwai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE songwai;

-- ---------------------------------------------------------------------
--  สมาชิก (เดิมคือแท็บ "สมาชิก")
--  ไม่เก็บรหัสผ่านจริง เก็บเฉพาะค่า hash จาก password_hash() ของ PHP
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS members (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'สมัครเมื่อ',
  name            VARCHAR(200) NOT NULL                            COMMENT 'ชื่อ',
  phone           VARCHAR(15)  NOT NULL                            COMMENT 'เบอร์โทร (ใช้ล็อคอิน)',
  email           VARCHAR(200) NOT NULL DEFAULT ''                 COMMENT 'อีเมล',
  address         VARCHAR(500) NOT NULL DEFAULT ''                 COMMENT 'ที่อยู่/จุดรับประจำ',
  password_hash   VARCHAR(255) NOT NULL                            COMMENT 'รหัสผ่าน (เข้ารหัส)',
  role            ENUM('member','admin') NOT NULL DEFAULT 'member' COMMENT 'สิทธิ์ (admin = เข้าหน้าแอดมินได้)',
  legacy_salt     VARCHAR(64)  NULL DEFAULT NULL                   COMMENT 'salt ของรหัสแบบเก่าจาก Google Sheet (ว่าง = แบบใหม่)',
  failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0              COMMENT 'ใส่ผิด (ครั้ง)',
  locked_until    DATETIME     NULL DEFAULT NULL                   COMMENT 'ล็อคถึง',
  PRIMARY KEY (id),
  UNIQUE KEY uq_members_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='สมาชิก';

-- ฐานข้อมูลเดิมที่ยังไม่มีคอลัมน์ role: เพิ่มให้ (ถ้ามีแล้วไม่ทำอะไร ใช้ได้ทั้ง MySQL และ MariaDB)
SET @add_role = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'members' AND COLUMN_NAME = 'role') = 0,
  'ALTER TABLE members ADD COLUMN role ENUM(''member'',''admin'') NOT NULL DEFAULT ''member'' COMMENT ''สิทธิ์ (admin = เข้าหน้าแอดมินได้)'' AFTER password_hash',
  'DO 0');
PREPARE add_role FROM @add_role;
EXECUTE add_role;
DEALLOCATE PREPARE add_role;

-- ---------------------------------------------------------------------
--  เซสชันล็อคอิน (เดิมคือแท็บ "เซสชัน") เก็บ token แบบ SHA-256 อายุ 30 วัน
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64)     NOT NULL                            COMMENT 'token (เข้ารหัส)',
  member_id  INT UNSIGNED NOT NULL                            COMMENT 'สมาชิก',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME     NOT NULL                            COMMENT 'หมดอายุ',
  PRIMARY KEY (token_hash),
  KEY idx_sessions_member (member_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='เซสชันล็อคอิน';

-- ---------------------------------------------------------------------
--  คำขอจอง (เดิมคือแท็บ "คำขอจอง")
--  ทีมงานแก้ status / price / staff_memo ที่หน้า admin.html หรือใน phpMyAdmin
--  (status เป็น ENUM phpMyAdmin จะแสดงเป็นดรอปดาวน์ให้เลือก)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'เวลาที่ส่ง',
  ref          VARCHAR(20)  NOT NULL DEFAULT ''                COMMENT 'เลขที่คำขอ',
  form         VARCHAR(50)  NOT NULL DEFAULT ''                COMMENT 'ฟอร์ม',
  name         VARCHAR(200) NOT NULL                           COMMENT 'ชื่อ',
  phone        VARCHAR(20)  NOT NULL                           COMMENT 'เบอร์โทร',
  service      VARCHAR(200) NOT NULL DEFAULT ''                COMMENT 'บริการ',
  travel_date  DATE         NULL DEFAULT NULL                  COMMENT 'วันที่เดินทาง',
  pickup_time  VARCHAR(10)  NOT NULL DEFAULT ''                COMMENT 'เวลารับ',
  pickup       VARCHAR(500) NOT NULL DEFAULT ''                COMMENT 'จุดรับ',
  destination  VARCHAR(500) NOT NULL DEFAULT ''                COMMENT 'จุดหมาย',
  pax          VARCHAR(20)  NOT NULL DEFAULT ''                COMMENT 'ผู้โดยสาร',
  trip         VARCHAR(50)  NOT NULL DEFAULT ''                COMMENT 'เที่ยว',
  note         TEXT         NULL                               COMMENT 'รายละเอียด',
  consent      TINYINT(1)   NOT NULL DEFAULT 0                 COMMENT 'ยินยอม (1 = ยินยอม)',
  status       ENUM('ใหม่','โทรแล้ว','ยืนยันแล้ว','เสร็จ','ยกเลิก') NOT NULL DEFAULT 'ใหม่' COMMENT 'สถานะ',
  price        DECIMAL(10,2) UNSIGNED NULL DEFAULT NULL        COMMENT 'ราคาที่เสนอ (บาท)',
  staff_memo   TEXT         NULL                               COMMENT 'หมายเหตุทีมงาน',
  member_phone VARCHAR(15)  NULL DEFAULT NULL                  COMMENT 'สมาชิก (เบอร์) ว่าง = จองแบบไม่ล็อคอิน',
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'แก้ไขล่าสุด',
  PRIMARY KEY (id),
  KEY idx_bookings_created (created_at),
  KEY idx_bookings_status (status),
  KEY idx_bookings_travel (travel_date),
  KEY idx_bookings_member (member_phone),
  KEY idx_bookings_ref (ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='คำขอจอง';

-- ---------------------------------------------------------------------
--  View สำหรับดูใน phpMyAdmin (อยู่ในรายการตารางด้านซ้าย)
-- ---------------------------------------------------------------------

-- งานที่ยังไม่ปิด เรียงงานเดินทางใกล้สุดไว้บน (แทนเมนู "ดูเฉพาะงานที่ยังไม่ปิด")
CREATE OR REPLACE VIEW v_open_bookings AS
SELECT id, created_at, ref, status,
       CASE WHEN travel_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 1 DAY
            THEN 'ด่วน: วันนี้/พรุ่งนี้' ELSE '' END AS urgent,
       name, phone, service, travel_date, pickup_time, pickup, destination,
       pax, trip, note, price, staff_memo, member_phone
FROM bookings
WHERE status NOT IN ('เสร็จ','ยกเลิก')
ORDER BY travel_date IS NULL, travel_date, created_at DESC;

-- เฉพาะงานใหม่ที่ยังไม่ได้ติดต่อ (แทนเมนู "ดูเฉพาะงานใหม่")
CREATE OR REPLACE VIEW v_new_bookings AS
SELECT id, created_at, ref, name, phone, service, travel_date, pickup_time,
       pickup, destination, pax, trip, note
FROM bookings
WHERE status = 'ใหม่'
ORDER BY created_at DESC;

-- สรุป (แทนแท็บ "สรุป")
CREATE OR REPLACE VIEW v_summary AS
SELECT 1 AS seq, 'สถานะ: ใหม่' AS item, FORMAT(COUNT(*), 0) AS value FROM bookings WHERE status = 'ใหม่'
UNION ALL SELECT 2, 'สถานะ: โทรแล้ว',    FORMAT(COUNT(*), 0) FROM bookings WHERE status = 'โทรแล้ว'
UNION ALL SELECT 3, 'สถานะ: ยืนยันแล้ว', FORMAT(COUNT(*), 0) FROM bookings WHERE status = 'ยืนยันแล้ว'
UNION ALL SELECT 4, 'สถานะ: เสร็จ',      FORMAT(COUNT(*), 0) FROM bookings WHERE status = 'เสร็จ'
UNION ALL SELECT 5, 'สถานะ: ยกเลิก',     FORMAT(COUNT(*), 0) FROM bookings WHERE status = 'ยกเลิก'
UNION ALL SELECT 6, 'ทั้งหมด',            FORMAT(COUNT(*), 0) FROM bookings
UNION ALL SELECT 7, 'คำขอวันนี้',         FORMAT(COUNT(*), 0) FROM bookings WHERE created_at >= CURDATE()
UNION ALL SELECT 8, 'คำขอเดือนนี้',       FORMAT(COUNT(*), 0) FROM bookings
          WHERE created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
UNION ALL SELECT 9, 'ยอดเสนอราคา งานที่ยืนยันแล้ว/เสร็จ (บาท)', FORMAT(COALESCE(SUM(price), 0), 0) FROM bookings
          WHERE status IN ('ยืนยันแล้ว','เสร็จ')
UNION ALL SELECT 10, 'ยอดเสนอราคา งานเสร็จเดือนนี้ (บาท)', FORMAT(COALESCE(SUM(price), 0), 0) FROM bookings
          WHERE status = 'เสร็จ' AND created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01');
