-- =====================================================================
--  คำสั่งดูข้อมูลสำเร็จรูป สำหรับโฮสต์ที่สร้าง VIEW ไม่ได้ (เช่น InfinityFree)
--  วิธีใช้: phpMyAdmin -> แท็บ SQL -> วางทีละคำสั่ง -> Go
--  ติ๊ก "Bookmark this SQL query" แล้วตั้งชื่อ จะเรียกใช้ซ้ำได้จากแท็บ SQL
-- =====================================================================

-- งานที่ยังไม่ปิด เรียงงานเดินทางใกล้สุดไว้บน (แทนเมนู "ดูเฉพาะงานที่ยังไม่ปิด")
SELECT id, created_at, ref, status,
       CASE WHEN travel_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 1 DAY
            THEN 'ด่วน: วันนี้/พรุ่งนี้' ELSE '' END AS urgent,
       name, phone, service, travel_date, pickup_time, pickup, destination,
       pax, trip, note, price, staff_memo, member_phone
FROM bookings
WHERE status NOT IN ('เสร็จ','ยกเลิก')
ORDER BY travel_date IS NULL, travel_date, created_at DESC;

-- เฉพาะงานใหม่ที่ยังไม่ได้ติดต่อ (แทนเมนู "ดูเฉพาะงานใหม่")
SELECT id, created_at, ref, name, phone, service, travel_date, pickup_time,
       pickup, destination, pax, trip, note
FROM bookings
WHERE status = 'ใหม่'
ORDER BY created_at DESC;

-- สรุป (แทนแท็บ "สรุป")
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
