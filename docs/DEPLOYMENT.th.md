# คู่มือขึ้นเซิร์ฟเวอร์จริงของ TopLog

[English](DEPLOYMENT.md) | [ไทย](DEPLOYMENT.th.md)

คู่มือทีละขั้นสำหรับโฮสต์ **TopLog** บน VPS คลาวด์ใดก็ได้ (DigitalOcean, Hetzner, AWS EC2, Linode, Vultr) ด้วยอิมเมจสำเร็จรูปจาก GitHub Container Registry (GHCR), DNS แบบ wildcard, HTTPS อัตโนมัติสำหรับโฮสต์ของแพลตฟอร์ม และ TLS แบบ on-demand สำหรับโดเมนของตัวเองที่ลงทะเบียนแล้ว

---

## ภาพรวมสถาปัตยกรรม

```
                      Internet
                         │
             ┌───────────┴───────────┐
             │   Ports 80 & 443      │
             ▼                       ▼
   ┌──────────────────────────────────────────────┐
   │                  Caddy Proxy                 │
   │   - Automatic HTTPS for console and blogs    │
   │   - On-demand TLS for custom domains         │
   │   - Zstandard & Gzip Compression             │
   └───────────────┬──────────────┬───────────────┘
                   │              │
      console.yourdomain.com      *.yourdomain.com / Custom Domains
                   │              │
                   ▼              ▼
           ┌──────────────┐ ┌──────────────┐
           │ Next.js      │ │ Kotlin Ktor  │
           │ Studio Admin │ │ Backend API  │
           │ (:3000)      │ │ (:8080)      │
           └──────────────┘ └──────┬───────┘
                                   │
                                   ▼
                           ┌──────────────┐
                           │ PostgreSQL 18│
                           │ Database     │
                           └──────────────┘
```

---

## 1. สิ่งที่เซิร์ฟเวอร์ต้องมี

* **ฮาร์ดแวร์**: อย่างน้อย 1 vCPU และ RAM 2 GB (แนะนำ 4 GB) ขีดจำกัดหน่วยความจำของ Compose รวมกันประมาณ 1.7 GB ก่อนนับระบบปฏิบัติการของโฮสต์
* **ระบบปฏิบัติการ**: Ubuntu 22.04 LTS, Ubuntu 24.04 LTS หรือ Debian 12
* **ไฟร์วอลล์ / พอร์ต**:
  * `80/tcp` (HTTP - จำเป็นสำหรับ ACME HTTP-01 challenge)
  * `443/tcp` และ `443/udp` (HTTPS และ HTTP/3)
  * `22/tcp` (SSH)

ติดตั้ง Docker และ Docker Compose บน Ubuntu/Debian:
```bash
curl -fsSL https://get.docker.com | sh
sudo systemctl enable --now docker
```

---

## 2. ตั้งค่า DNS

ตั้งระเบียน DNS ต่อไปนี้ที่ผู้ให้บริการ DNS (Cloudflare, Route53, Namecheap และอื่น ๆ):

| ชนิด | ชื่อ / โฮสต์ | ค่า / ปลายทาง | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| **A** | `@` | `<SERVER_IP>` | โดเมนราก (`yourdomain.com`) |
| **A** | `*` | `<SERVER_IP>` | **Wildcard** สำหรับบล็อกของผู้เช่าทั้งหมด (`*.yourdomain.com`) |
| **A** | `console` | `<SERVER_IP>` | คอนโซลสตูดิโอผู้ดูแล (`console.yourdomain.com`) |

> [!IMPORTANT]
> ถ้าใช้ Cloudflare ให้ตั้งสถานะ Proxy เป็น **DNS Only (Gray Cloud)** ตอนตั้งค่าครั้งแรก เพื่อให้ Caddy ออกใบรับรอง Let's Encrypt ได้โดยตรง

### ตั้งค่าโดเมนของลูกค้า
เมื่อผู้เช่าชี้โดเมนของตัวเอง (เช่น `blog.acme.com`) มาที่ TopLog:
* สร้าง **CNAME** ให้ `blog.acme.com` ชี้ไปที่ `yourdomain.com` (หรือระเบียน **A** ที่ชี้ไป `<SERVER_IP>`)
* Caddy ออกใบรับรองให้ `console.yourdomain.com`, `yourdomain.com` และซับโดเมนของผู้เช่าด้วย HTTPS อัตโนมัติ
* สำหรับโดเมนของตัวเอง `on_demand_tls` ของ Caddy จะถามแบ็กเอนด์ TopLog (`/api/internal/check-domain`) และออกใบรับรองก็ต่อเมื่อแบ็กเอนด์ยืนยันว่าโดเมนนั้นลงทะเบียนแล้ว

---

## 3. ขั้นตอนขึ้นเซิร์ฟเวอร์

### ขั้นที่ 1: สร้างไดเรกทอรี TopLog
```bash
mkdir -p /opt/toplog && cd /opt/toplog
```

### ขั้นที่ 2: ดาวน์โหลดไฟล์ตั้งค่า
ดาวน์โหลดไฟล์จากแท็กรีลีสที่ตั้งใจจะรัน:

```bash
curl -sSL https://raw.githubusercontent.com/toptoppy/toplog/v1.8.3/docker-compose.prod.yml -o docker-compose.yml
curl -sSL https://raw.githubusercontent.com/toptoppy/toplog/v1.8.3/Caddyfile -o Caddyfile
```

### ขั้นที่ 3: ตั้งค่าตัวแปรสภาพแวดล้อม
สร้างไฟล์ `.env` สำหรับเซิร์ฟเวอร์จริง:
```bash
nano .env
```

วางแล้วปรับค่า:
```env
# Domain Configuration
BASE_DOMAIN=yourdomain.com
CONSOLE_DOMAIN=console.yourdomain.com

# Database Security
DB_NAME=toplog
DB_USER=toplog_admin
DB_PASSWORD=GENERATE_STRONG_PASSWORD_HERE

# JWT Authentication
JWT_SECRET=GENERATE_RANDOM_64_CHARACTER_SECRET_HERE
JWT_ISSUER=toplog-backend
JWT_AUDIENCE=toplog-console

# Image tag. Use a released version, not latest.
TOPLOG_VERSION=1.8.3

# System-Wide AI Fallback (Optional - can also be configured per-blog in UI)
OPENROUTER_API_KEY=
AI_MODEL=google/gemini-2.0-flash-001
```

> [!TIP]
> สร้างความลับที่เดายากด้วย `openssl rand -hex 32`

### ขั้นที่ 4: เปิด TopLog
```bash
docker compose pull
docker compose up -d
```

### ขั้นที่ 5: ตรวจสถานะการรัน
```bash
docker compose ps
```
คอนเทนเนอร์ทั้ง 4 ตัว (`toplog-caddy`, `toplog-console`, `toplog-backend`, `toplog-postgres`) ต้องขึ้นสถานะ `Up` โดย `toplog-postgres` และ `toplog-console` ต้องเป็น `healthy` ด้วย

---

## 4. เข้าสู่ระบบและตั้งค่าครั้งแรก

1. เปิดเบราว์เซอร์แล้วไปที่:
   ```
   https://console.yourdomain.com
   ```
2. เข้าสู่ระบบด้วยบัญชีเริ่มต้น:
   * **อีเมล**: `admin@example.com`
   * **รหัสผ่าน**: `password123`
3. **ไปที่ Team / Settings ทันทีเพื่อเปลี่ยนรหัสผ่านและอีเมล**
4. ไปที่ **Blog Settings** → **AI & OpenRouter** เพื่อตั้งค่า API key สำหรับแปลหลายภาษาและปรับ SEO อัตโนมัติ

---

## 5. ดูแลรักษาและอัปเกรด

### อัปเดตเป็นรีลีสล่าสุด
TopLog เผยแพร่อิมเมจ Docker `linux/amd64` ทุกแท็กรีลีสไปที่ GitHub Container Registry (`ghcr.io/toptoppy/toplog-*`) ให้ปัก `TOPLOG_VERSION` เป็นแท็กที่ปล่อยแล้ว เช่น `1.8.3`

วิธีอัปเดต:
```bash
cd /opt/toplog
# Download docker-compose.prod.yml and Caddyfile from the new release tag
# Set TOPLOG_VERSION in .env to the release you want, for example 1.8.3
docker compose pull
docker compose up -d
```
Flyway จะรัน migration ของฐานข้อมูลอัตโนมัติตอนเริ่มทำงาน

### สำรองฐานข้อมูลอัตโนมัติ
สร้างไดเรกทอรีสำรอง แล้วเพิ่ม cron รายวัน:
```bash
mkdir -p /opt/toplog/backups
sudo crontab -e
```
เพิ่มบรรทัดนี้เพื่อสำรองฐานข้อมูลทุกวันเวลา 03:00 น.:
```cron
0 3 * * * docker exec toplog-postgres pg_dump -U toplog_admin toplog | gzip > /opt/toplog/backups/db_$(date +\%F).sql.gz
```

### กู้คืนจากไฟล์สำรอง
```bash
gunzip -c /opt/toplog/backups/db_YYYY-MM-DD.sql.gz | docker exec -i toplog-postgres psql -U toplog_admin -d toplog
```

---

## 6. แก้ปัญหา

| อาการ | สาเหตุ | วิธีแก้ |
| :--- | :--- | :--- |
| `SSL Handshake Failed` บนโดเมนของตัวเอง | ไฟร์วอลล์ของ VPS ปิดพอร์ต 80 | เปิด `80/tcp` ขาเข้าใน UFW หรือ security group ของคลาวด์ เพื่อให้ Let's Encrypt ตรวจโดเมนได้ |
| `404 Blog Not Found` บนซับโดเมนของบล็อก | โดเมนไม่ตรงกับระเบียนในฐานข้อมูล | ให้ซับโดเมนของบล็อกตรงกับชื่อโฮสต์ที่เข้ามา (เช่น `tech.yourdomain.com`) |
| `Token is invalid or expired` | `JWT_SECRET` ไม่ตรงกัน | ตรวจว่า `JWT_SECRET` ใน `.env` เหมือนเดิมหลังรีสตาร์ท |
