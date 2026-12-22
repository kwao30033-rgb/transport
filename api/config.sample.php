<?php
/**
 * ตัวอย่างไฟล์ตั้งค่า: คัดลอกไฟล์นี้เป็น config.php แล้วใส่ค่าจริง
 * ห้ามอัปโหลด config.php ขึ้น GitHub หรือแชร์ให้คนอื่น (มีรหัสผ่านฐานข้อมูล)
 *
 * ค่าในไฟล์นี้ใช้กับ XAMPP ในเครื่องได้ทันที (root ไม่มีรหัสผ่าน)
 * บนโฮสต์จริงให้ใส่ค่าจากหน้าจัดการโฮสต์ ส่วน MySQL Databases เช่น InfinityFree:
 *   host = sqlXXX.infinityfree.com, name = if0_XXXXXXXX_songwai, user = if0_XXXXXXXX
 */
return [
    'db' => [
        'host'     => 'localhost',      // XAMPP และโฮสต์ส่วนมากใช้ localhost
        'port'     => 3306,
        'name'     => 'songwai',        // ชื่อฐานข้อมูล
        'user'     => 'root',           // ชื่อผู้ใช้ฐานข้อมูล
        'password' => '',               // รหัสผ่านฐานข้อมูล (XAMPP เว้นว่าง)
    ],

    // อีเมลแจ้งเตือนเมื่อมีคำขอใหม่ (เว้นว่าง = ไม่ส่ง) ใช้ mail() ของ PHP โฮสต์ต้องเปิดให้ส่งเมลได้
    'notify_email' => '',

    // ลิงก์หน้าแอดมิน ใส่ไว้ในอีเมลแจ้งเตือน (ไม่บังคับ) เช่น 'https://โดเมนของคุณ/admin.html'
    'admin_url' => '',

    // ถ้าหน้าเว็บกับ api อยู่คนละโดเมน ใส่โดเมนหน้าเว็บ เช่น 'https://songwai.example.com'
    // ถ้าอยู่โดเมนเดียวกัน (แนะนำ) เว้นว่างไว้
    'allowed_origin' => '',

    'timezone' => 'Asia/Bangkok',
];
