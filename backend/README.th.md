# แบ็กเอนด์ TopLog (Kotlin + Ktor)

[English](README.md) | [ไทย](README.th.md)

เอนจินบล็อกและระบบจัดการเนื้อหาแบบหลายเว็บ พัฒนาด้วย **Java 21**, **Kotlin 2.5**, **Ktor 3.6**, **Flyway 13** และ **PostgreSQL 18**

## สถาปัตยกรรมและความสามารถ

- **หลายเว็บในชุดติดตั้งเดียว**: เปิดบล็อกได้ไม่จำกัด ผ่านซับโดเมนหรือโดเมนของตัวเอง
- **สถาปัตยกรรมฉบับภาษา**: โพสต์หลัก `Post` มีเนื้อหา `PostVariant` แยกตามภาษา (TipTap JSON และ HTML ที่เรนเดอร์ไว้แล้ว)
- **ธีมไดนามิกด้วย Pebble**: เอนจินเทมเพลตบน JVM ที่เข้ากันได้กับ Twig/Jinja และรันใน sandbox
- **โดเมนของตัวเองอัตโนมัติ**: มีฮุก `/api/internal/check-domain` สำหรับ **Caddy On-Demand TLS**
- **การยืนยันตัวตนและความปลอดภัย**: โทเค็นเซสชันแบบ JWT และแฮชรหัสผ่านด้วย BCrypt
- **อัปโหลดสื่อ**: เก็บไฟล์ที่อัปโหลดบนดิสก์ท้องถิ่น
- **ฟีดและ SEO**: สร้างฟีด Atom/RSS (`/feed.atom`), sitemap XML (`/sitemap.xml`) และเมทาดาทา OpenGraph ให้อัตโนมัติ

---

## เริ่มต้นใช้งาน

### สิ่งที่ต้องมี

- Java 21 ขึ้นไป
- PostgreSQL 18 ขึ้นไป

### ตั้งค่าบนเครื่อง

1. **เริ่ม PostgreSQL**:
   ```bash
   docker run --name toplog-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=blogdb -p 5432:5432 -d postgres:18-alpine
   ```
   ถ้าพอร์ตโฮสต์ 5432 ถูกใช้อยู่ ให้เผยแพร่พอร์ตโฮสต์อื่น แล้วชี้ `DATABASE_URL` ไปที่พอร์ตนั้น

2. **รันแอป**:
   ```bash
   ./gradlew run
   ```
   Flyway จะรัน migration ของฐานข้อมูลให้อัตโนมัติตอนเริ่มทำงาน แบ็กเอนด์ฟังที่พอร์ต 8080 ถ้าพอร์ต 8080 ถูกใช้อยู่ ให้ตั้ง `PORT` และชี้ `DATABASE_URL` ไปที่พอร์ตโฮสต์ของ PostgreSQL ที่เผยแพร่ไว้

3. **ตรวจสุขภาพระบบ**:
   ```bash
   curl http://localhost:8080/health
   # ได้ผล: {"status": "UP"}
   ```
   ถ้าตั้ง `PORT` ไว้ ให้ใช้พอร์ตนั้นในการตรวจสุขภาพ

---

## ภาพรวม API

### 1. การยืนยันตัวตน (`/api/auth`)
- `POST /api/auth/register` - สร้างบัญชีผู้เขียน (`{ email, password, name }`)
- `POST /api/auth/login` - เข้าสู่ระบบและรับ JWT (`{ email, password }`)
- `GET /api/auth/me` - โปรไฟล์ผู้ใช้ที่เข้าสู่ระบบอยู่ (Bearer token)

### 2. การจัดการในคอนโซล (`/api/console`)
- `GET /api/console/blogs` - รายการบล็อกของผู้ใช้
- `POST /api/console/blogs` - สร้างบล็อกใหม่ (`{ subdomain, title, defaultLanguage }`) โดย `defaultLanguage` เป็น `en` หรือ `th`
- `GET /api/console/blogs/{blogId}/posts` - รายการโพสต์ (รองรับ `?language=en&status=PUBLISHED&isPage=false`)
- `POST /api/console/blogs/{blogId}/posts` - สร้างโพสต์พร้อมฉบับภาษาแรก
- `PUT /api/console/blogs/{blogId}/posts/{postId}/variants/{lang}` - อัปเดตหรือสร้างฉบับภาษา (TipTap JSON และ HTML) โดย `{lang}` เป็น `en` หรือ `th`
- `POST /api/console/blogs/{blogId}/media` - อัปโหลดรูปหรือไฟล์ (multipart)

### 3. เอนจินส่งหน้าบล็อกสาธารณะ
- `GET /` - หน้าแรกของบล็อก (เรนเดอร์ธีม `index.pebble`)
- `GET /{slug}` - โพสต์หรือหน้า (เรนเดอร์ธีม `post.pebble`)
- `GET /tag/{slug}` - คลังแท็ก (เรนเดอร์ธีม `tag.pebble`)
- `GET /feed.atom` - ฟีด Atom RSS
- `GET /sitemap.xml` - sitemap XML
- `GET /assets/{file}` - ไฟล์คงที่ของธีม (CSS, รูป, JS)
