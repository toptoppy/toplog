# คู่มือติดตั้งและตั้งค่า TopLog

[English](SETUP_GUIDE.md) | [ไทย](SETUP_GUIDE.th.md)

คู่มือนี้พาคุณติดตั้ง ตั้งค่า และดูแล **TopLog** แพลตฟอร์มเผยแพร่แบบ self-hosted ที่รองรับหลายเว็บในชุดติดตั้งเดียว มีแบ็กเอนด์ส่งหน้าเว็บด้วย **Kotlin (Ktor)** และสตูดิโอ **Next.js 15 (App Router)**

---

## สารบัญ

1. [เริ่มต้นอย่างรวดเร็ว (Docker Compose)](#1-เริ่มต้นอย่างรวดเร็ว-docker-compose)
2. [แปลงชื่อโฮสต์บนเครื่อง (`/etc/hosts`)](#2-แปลงชื่อโฮสต์บนเครื่อง-etchosts)
3. [การตั้งค่าและตัวแปรสภาพแวดล้อม](#3-การตั้งค่าและตัวแปรสภาพแวดล้อม)
4. [บัญชีเริ่มต้นและการเข้าใช้ครั้งแรก](#4-บัญชีเริ่มต้นและการเข้าใช้ครั้งแรก)
5. [ระบบทำงานอย่างไร](#5-ระบบทำงานอย่างไร)
   - [ภาพรวมสถาปัตยกรรม](#ภาพรวมสถาปัตยกรรม)
   - [การส่งคำขอหลายเว็บและโดเมน](#การส่งคำขอหลายเว็บและโดเมน)
   - [การเรนเดอร์บล็อกสาธารณะและเอนจินธีม](#การเรนเดอร์บล็อกสาธารณะและเอนจินธีม)
   - [สตูดิโอเขียนบทความและฉบับหลายภาษา](#สตูดิโอเขียนบทความและฉบับหลายภาษา)
   - [ประวัติการแก้ไขและการย้อนกลับ](#ประวัติการแก้ไขและการย้อนกลับ)
   - [Open Graph และการ์ดแชร์โซเชียลแบบไดนามิก](#open-graph-และการ์ดแชร์โซเชียลแบบไดนามิก)
   - [ตั้งเวลาเผยแพร่และงานเบื้องหลัง](#ตั้งเวลาเผยแพร่และงานเบื้องหลัง)
   - [สำรองและส่งออกข้อมูลทั้งบล็อก](#สำรองและส่งออกข้อมูลทั้งบล็อก)
6. [พัฒนาบนเครื่องโดยไม่ใช้ Docker ทั้งชุด](#6-พัฒนาบนเครื่องโดยไม่ใช้-docker-ทั้งชุด)
7. [โดเมนของตัวเองและ SSL อัตโนมัติ (เซิร์ฟเวอร์จริง)](#7-โดเมนของตัวเองและ-ssl-อัตโนมัติ-เซิร์ฟเวอร์จริง)
8. [แนวทางขึ้นเซิร์ฟเวอร์จริง](#8-แนวทางขึ้นเซิร์ฟเวอร์จริง)
9. [แก้ปัญหาและคำถามที่พบบ่อย](#9-แก้ปัญหาและคำถามที่พบบ่อย)

---

## 1. เริ่มต้นอย่างรวดเร็ว (Docker Compose)

วิธีที่ง่ายและแนะนำคือใช้ Docker Compose ซึ่งจัดเซอร์วิสหลักทั้ง 4 ตัว:
- **`toplog-postgres`**: ฐานข้อมูล PostgreSQL 18
- **`toplog-backend`**: บริการส่งหน้าเว็บและ API ด้วย Java 21, Kotlin 2.5 และ Ktor
- **`toplog-console`**: สตูดิโอ Next.js 15 + React 19
- **`toplog-caddy`**: reverse proxy ที่จัดการใบรับรอง TLS แบบ On-Demand อัตโนมัติ

### ขั้นที่ 1: ตั้งค่าสภาพแวดล้อม

```bash
# Copy sample environment configuration
cp .env.example .env.app
```

ถ้าพอร์ตโฮสต์ 5432, 8080 หรือ 3000 ถูกใช้อยู่ ให้ตั้ง `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT` หรือ `CONSOLE_HOST_PORT` ในไฟล์ `.env` ที่อยู่ข้าง `docker-compose.yml` หรือส่งออกในเชลล์

### ขั้นที่ 2: เริ่มทุกเซอร์วิส

```bash
docker compose up -d --build
```

### ขั้นที่ 3: ตรวจสุขภาพคอนเทนเนอร์

```bash
docker compose ps
```

เซอร์วิสทั้ง 4 ตัวต้องขึ้นสถานะ `Up` โดย `toplog-postgres` และ `toplog-console` ต้องเป็น `healthy` ด้วย:
```text
NAME            SERVICE    STATUS                   PORTS
toplog-backend    backend    Up                       0.0.0.0:8080->8080/tcp
toplog-caddy      caddy      Up                       0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp
toplog-console    console    Up (healthy)             0.0.0.0:3000->3000/tcp
toplog-postgres   db         Up (healthy)             0.0.0.0:5432->5432/tcp
```

---

## 2. แปลงชื่อโฮสต์บนเครื่อง (`/etc/hosts`)

แพลตฟอร์มแยกบล็อกตาม host header (`<subdomain>.localhost` หรือโดเมนของตัวเอง) ให้เพิ่มรายการต่อไปนี้ในไฟล์ `/etc/hosts` (macOS / Linux) หรือ `C:\Windows\System32\drivers\etc\hosts` (Windows):

```text
127.0.0.1   console.localhost
127.0.0.1   tech.localhost
```

เมื่อแปลงชื่อแล้ว:
- **คอนโซลผู้ดูแล**: [http://console.localhost](http://console.localhost) (หรือเข้าตรงที่ [http://localhost:3000](http://localhost:3000) หรือ `CONSOLE_HOST_PORT` ถ้าตั้งพอร์ตโฮสต์นั้นไว้)
- **บล็อกตัวอย่าง "Tech"**: [http://tech.localhost](http://tech.localhost) (หรือเข้าตรงที่ [http://localhost:8080](http://localhost:8080) พร้อม `Host: tech.localhost` หรือ `BACKEND_HOST_PORT` ถ้าตั้งพอร์ตโฮสต์นั้นไว้)

---

## 3. การตั้งค่าและตัวแปรสภาพแวดล้อม

พารามิเตอร์หลักตอนรันอยู่ใน `.env.app`:

```ini
# Domain routing
BASE_DOMAIN=localhost
CONSOLE_DOMAIN=console.localhost

# PostgreSQL Credentials
DB_USER=postgres
DB_PASSWORD=supersecurepassword123
DB_NAME=blogdb

# Security & JSON Web Tokens (JWT)
JWT_SECRET=super-secret-jwt-key-replace-with-a-random-32-char-string-in-prod
JWT_ISSUER=toplog-backend
JWT_AUDIENCE=toplog-console

# File Upload Storage Directory
STORAGE_UPLOADS_DIR=/app/uploads

# Optional AI Assistant (OpenAI, Groq, Ollama, OpenRouter)
AI_API_KEY=
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

ถ้าพอร์ตโฮสต์ 5432, 8080 หรือ 3000 ถูกใช้อยู่ ให้ตั้ง `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT` หรือ `CONSOLE_HOST_PORT` ในไฟล์ `.env` ที่อยู่ข้าง `docker-compose.yml` หรือส่งออกในเชลล์ Compose อ่านพอร์ตที่เผยแพร่จาก `.env` หรือจากเชลล์

> [!IMPORTANT]
> บนเซิร์ฟเวอร์จริง ให้สร้างสตริงสุ่มที่เดายากยาวอย่างน้อย 32 ตัวอักษรสำหรับ `JWT_SECRET` และเปลี่ยน `DB_PASSWORD`

---

## 4. บัญชีเริ่มต้นและการเข้าใช้ครั้งแรก

ตอนบูตครั้งแรก Flyway จะรัน migration อัตโนมัติและใส่ข้อมูลตัวอย่างเริ่มต้น

### บัญชีผู้ดูแลเริ่มต้น
- **URL**: [http://console.localhost](http://console.localhost) หรือ [http://localhost:3000/login](http://localhost:3000/login)
- **อีเมล**: `admin@example.com`
- **รหัสผ่าน**: `password123`

### บล็อกตัวอย่างที่ระบบสร้างให้
- **ชื่อ**: `Engineering & Systems`
- **ซับโดเมน**: `tech`
- **ภาษาหลัก**: `en`
- **โพสต์ตัวอย่าง**: บันทึกและบทความวิศวกรรมภาษาอังกฤษ
- **บล็อกตัวอย่าง**: [http://tech.localhost](http://tech.localhost)

---

## 5. ระบบทำงานอย่างไร

```mermaid
graph TD
    User["Reader / Web Visitor"] -->|HTTP / HTTPS| Caddy["Caddy Reverse Proxy (:80, :443)"]
    Admin["Blog Author / Admin"] -->|HTTP / HTTPS| Caddy
    
    Caddy -->|console.localhost| Console["Next.js 15 Console (:3000)"]
    Caddy -->|*.localhost / Custom Domain| Backend["Kotlin Ktor Delivery Engine (:8080)"]
    
    Console -->|API Requests & JWT Auth| Backend
    Backend -->|Exposed SQL + HikariCP| DB[("PostgreSQL 18")]
    Backend -->|Pebble Template Engine| Themes["Themes & HTML Rendering"]
    Backend -->|Background Coroutine Loop| Scheduler["Post Scheduler & Webhook Dispatcher"]
    Backend -->|Media Assets| Storage["Local Disk Uploads (/app/uploads)"]
```

### จุดเด่นของสถาปัตยกรรม

### การส่งคำขอหลายเว็บและโดเมน
- คำขอที่เข้าเอนจินส่งหน้าเว็บของ Ktor จะอ่าน host header
- ถ้าโฮสต์ตรงกับ `<subdomain>.localhost` หรือ `<subdomain>.yourdomain.com` ระบบจะจับคู่ซับโดเมนกับ `blogs.subdomain`
- ถ้าโฮสต์ตรงกับโดเมนของตัวเอง (เช่น `blog.company.com`) ระบบจะจับคู่กับ `blogs.custom_domain`
- `on_demand_tls` ของ Caddy จะถาม `GET /api/internal/check-domain?domain=...` ก่อนขอใบรับรอง Let's Encrypt เพื่อกันการใช้ใบรับรองจนหมดโควตา

### การเรนเดอร์บล็อกสาธารณะและเอนจินธีม
- HTML ที่เรนเดอร์ฝั่งเซิร์ฟเวอร์ด้วย **Pebble Templates**
- อยู่ใน `backend/src/main/resources/themes/default/`:
  - `layout.pebble`: โครงหลักพร้อมแท็ก meta ใน `<head>` สคริปต์ธีมมืด แถบความคืบหน้าการอ่าน เมนู และการแทรกโค้ดส่วนท้าย
  - `index.pebble`: รายการบทความหน้าแรก โพสต์เด่น ปุ่มค้นหา และการแบ่งหน้า
  - `post.pebble`: หน้าบทความเต็มพร้อมป้ายเวลาอ่าน สารบัญแบบติดหน้า คอมเมนต์ และการ์ดผู้เขียน
  - `tag.pebble`: รายการโพสต์ที่กรองตามหมวดหรือแท็ก
- มีฟีด Atom/RSS ที่สร้างแบบไดนามิกที่ `/feed.atom` และ sitemap XML ที่ `/sitemap.xml`

### สตูดิโอเขียนบทความและฉบับหลายภาษา
- สตูดิโอเขียนข้อความแบบจัดรูปแบบด้วย **TipTap** รองรับทางลัด Markdown บล็อกโค้ด ตาราง กล่องเน้นข้อความ และอัปโหลดรูปโดยตรง
- **หลายภาษาเป็นส่วนหลักของระบบ**: โพสต์หนึ่งรายการเก็บฉบับภาษาอังกฤษและภาษาไทย (`en`, `th`) ได้ โดยชื่อ slug และเนื้อหา HTML แยกกันได้
- **ผู้ช่วย AI**: แปลโพสต์อัตโนมัติและสร้างคำอธิบาย SEO ได้ในคลิกเดียว

### ประวัติการแก้ไขและการย้อนกลับ
- ทุกครั้งที่บันทึกฉบับภาษา ระบบจะเก็บภาพนิ่งลง `post_revisions` อัตโนมัติ
- สตูดิโอโพสต์มีหน้าต่าง **History** ที่แสดง:
  - เวลาและอายุแบบสัมพัทธ์
  - ผู้เขียน
  - จำนวนคำและป้ายสถานะ
  - ตัวอย่างเนื้อหาเก่า
  - **ย้อนกลับในคลิกเดียว**: คืนภาพนิ่งเก่ากลับเข้าตัวแก้ไข

### Open Graph และการ์ดแชร์โซเชียลแบบไดนามิก
- การเปิด `/api/og/{slug}` จะสร้างการ์ดภาพ SVG (1200×630) ที่มีแสงไล่สี โลโก้สิ่งพิมพ์ ชื่อโพสต์ วันที่ เวลาอ่าน และชื่อโดเมน
- เครือข่ายโซเชียล (Twitter, LinkedIn, Slack, Discord) อ่านการ์ดตัวอย่างเหล่านี้ผ่านแท็ก `<meta property="og:image">` ตามมาตรฐาน

### ตั้งเวลาเผยแพร่และงานเบื้องหลัง
- ตั้งเวลาให้โพสต์ขึ้นเว็บในวันและเวลาที่กำหนดได้
- coroutine ของ `SchedulerService` ในแบ็กเอนด์ตรวจทุก 30 วินาที แล้วเปลี่ยนสถานะจาก `SCHEDULED` เป็น `PUBLISHED` พร้อมส่ง webhook ไปยังระบบภายนอก

### สำรองและส่งออกข้อมูลทั้งบล็อก
- อยู่ที่ **Settings → General & Domain → Full Blog Backup & Data Export**
- สร้างไฟล์ `.zip` สำหรับเก็บออฟไลน์ ซึ่งมี:
  - `metadata.json`: การตั้งค่าบล็อก ธีม ตัวอักษร และสไตล์
  - `data/tags.json`: ข้อมูลแท็กทั้งหมด
  - `data/comments.json`: คอมเมนต์ของผู้อ่านและสถานะการกลั่นกรอง
  - `data/subscribers.csv`: รายชื่ออีเมลผู้ติดตาม
  - `posts/{lang}/{slug}.md`: ไฟล์ Markdown พร้อม YAML frontmatter ครบ

---

## 6. พัฒนาบนเครื่องโดยไม่ใช้ Docker ทั้งชุด

ถ้าต้องการรันเซอร์วิสบนเครื่องโดยตรงเพื่อพัฒนา:

### สิ่งที่ต้องมี
- **JDK 21** (`java -version`)
- **Node.js 22+** และ **npm** (`node -v`)
- **PostgreSQL 18** ที่รันบนเครื่องที่พอร์ต `5432`

### 1. ตั้งฐานข้อมูล
สร้างฐานข้อมูล `blogdb` และผู้ใช้ `postgres`:
```bash
createdb blogdb
```

### 2. เริ่มแบ็กเอนด์
```bash
cd backend

export DATABASE_URL="jdbc:postgresql://localhost:5432/blogdb"
export DATABASE_USER="postgres"
export DATABASE_PASSWORD="supersecurepassword123"
export JWT_SECRET="your-development-jwt-secret-string-at-least-32-chars"
export STORAGE_UPLOADS_DIR="./uploads"

./gradlew run
```
แบ็กเอนด์เริ่มที่ `http://localhost:8080` ถ้าพอร์ต 8080 ถูกใช้อยู่ ให้ตั้ง `PORT` และชี้ `DATABASE_URL` ไปที่พอร์ตโฮสต์ของ PostgreSQL ที่เผยแพร่ไว้ Flyway จะใส่ migration ให้อัตโนมัติ

ถ้า volume ท้องถิ่นเดิมตรวจ Flyway ไม่ผ่าน ให้เก็บ volume นั้นไว้เป็นสำรอง แล้วเริ่ม volume ใหม่ ซ่อมประวัติได้เฉพาะเมื่อไฟล์ migration ที่ใช้ไปแล้วยังตรงกับไฟล์ปัจจุบัน ห้ามแก้ไฟล์ migration ที่ใช้ไปแล้ว

### 3. เริ่มคอนโซล
```bash
cd console
npm install
npm run dev
```
คอนโซล Next.js เริ่มที่ `http://localhost:3000` ถ้าแบ็กเอนด์ไม่ได้อยู่ที่พอร์ต 8080 ให้ตั้ง `BACKEND_API_URL` เป็น URL ของแบ็กเอนด์นั้นก่อน `npm run dev`

---

## 7. โดเมนของตัวเองและ SSL อัตโนมัติ (เซิร์ฟเวอร์จริง)

แพลตฟอร์มรองรับโดเมนของตัวเองได้ไม่จำกัด และออกใบรับรอง SSL ให้อัตโนมัติ

### ขั้นที่ 1: ตั้ง DNS ของโดเมนลูกค้า
ให้เจ้าของบล็อกหรือลูกค้าสร้างระเบียน DNS แบบ **CNAME**:
```text
Type:  CNAME
Name:  blog (or @ for apex domain)
Value: your-server-ip-or-domain.com
```

### ขั้นที่ 2: ยืนยันในคอนโซล
1. ไปที่ **Console → Blog Settings → General & Domain**
2. ใส่โดเมนใน **Custom Domain (Optional)** (เช่น `blog.mycompany.com`)
3. กด **Verify DNS Now** ตัวแปลง DNS ในระบบจะตรวจว่าโดเมนชี้มาถูกต้องก่อนทำเครื่องหมาย `VERIFIED`

### ขั้นที่ 3: Caddy ออก TLS แบบ On-Demand อัตโนมัติ
เมื่อผู้เยี่ยมชมเปิด `https://blog.mycompany.com`:
1. Caddy รับ TLS handshake
2. Caddy ส่งคำถามภายใน: `GET http://backend:8080/api/internal/check-domain?domain=blog.mycompany.com`
3. ถ้าผ่านการยืนยัน Caddy จะขอและออกใบรับรอง SSL จาก Let's Encrypt / ZeroSSL

---

## 8. แนวทางขึ้นเซิร์ฟเวอร์จริง

### สเปกเครื่องที่แนะนำ
- **CPU**: อย่างน้อย 2 vCPU (แนะนำ 4 vCPU เมื่อทราฟฟิกสูง)
- **RAM**: อย่างน้อย 2 GB (แนะนำ 4 GB)
- **ดิสก์**: SSD 20 GB ขึ้นไป (ขึ้นกับปริมาณสื่อที่อัปโหลด)

### กลยุทธ์สำรองข้อมูล
สำรอง Docker volume ที่เก็บข้อมูลถาวรเป็นประจำ:
1. **ฐานข้อมูล**:
   ```bash
   docker compose exec db pg_dump -U postgres blogdb | gzip > backup-$(date +%F).sql.gz
   ```
2. **ไฟล์สื่อที่อัปโหลด**:
   สำรอง volume `uploads_data` (`/var/lib/docker/volumes/..._uploads_data/_data`)

### ตรวจสุขภาพและติดตามระบบ
- ตรวจสุขภาพแบ็กเอนด์: `GET /health` คืน `200 OK` พร้อม JSON `{"status": "UP"}`
- เมตริกของ Caddy: อยู่ที่ `http://localhost:2019/metrics` ถ้าเปิดใช้

---

## 9. แก้ปัญหาและคำถามที่พบบ่อย

### พอร์ต 80 หรือ 443 ถูกใช้อยู่แล้ว
ถ้า Apache หรือ Nginx รันบนเครื่องโฮสต์:
```bash
sudo systemctl stop nginx
sudo systemctl disable nginx
```
หรือเปลี่ยนการผูกพอร์ตของโฮสต์ใน `docker-compose.yml`

### พอร์ต 5432, 8080 หรือ 3000 ถูกใช้อยู่แล้ว
ตั้ง `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT` หรือ `CONSOLE_HOST_PORT` ในไฟล์ `.env` ที่อยู่ข้าง `docker-compose.yml` หรือส่งออกในเชลล์ Compose อ่านพอร์ตโฮสต์ที่เผยแพร่จาก `.env` หรือจากเชลล์

### แปลงซับโดเมนบน localhost
ถ้าเบราว์เซอร์เปิด `tech.localhost` ไม่ได้:
- Chrome/Firefox รุ่นใหม่แปลง `*.localhost` เป็น `127.0.0.1` ให้อัตโนมัติ
- ถ้าใช้ Safari หรือตัวแปลง DNS แบบกำหนดเอง ให้เพิ่ม `127.0.0.1 tech.localhost` ใน `/etc/hosts`

### รีเซ็ตรหัสผ่านผู้ดูแล
อัปเดตรหัสผ่านผู้ดูแลใน PostgreSQL โดยตรง:
```bash
docker compose exec db psql -U postgres -d blogdb -c "
UPDATE users 
SET password_hash = '\$2a\$12\$IRtxFEz6WBvgVf9o/ZRDleLBg7MaJV7XLXPaGhjbDtdoUOTZFsK4O' 
WHERE email = 'admin@example.com';
"
```
*(ตั้งรหัสผ่านกลับเป็น `password123`)*
