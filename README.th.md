# TopLog

[English](README.md) | [ไทย](README.th.md)

แพลตฟอร์มบล็อกแบบ self-hosted ที่รองรับหลายเว็บในชุดติดตั้งเดียว ติดตั้งครั้งเดียวแล้วเปิดบล็อกได้หลายเว็บผ่านซับโดเมนหรือโดเมนของตัวเอง มีสตูดิโอ Next.js สำหรับผู้เขียน และแบ็กเอนด์ Kotlin/Ktor สำหรับเสิร์ฟหน้าเว็บสาธารณะ

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Latest tag](https://img.shields.io/github/v/tag/toptoppy/toplog?label=version)](https://github.com/toptoppy/toplog/tags)
[![CI](https://github.com/toptoppy/toplog/actions/workflows/security.yml/badge.svg)](https://github.com/toptoppy/toplog/actions/workflows/security.yml)
[![GHCR](https://img.shields.io/badge/images-ghcr.io%2Ftoptoppy-blue)](https://github.com/toptoppy/toplog/pkgs/container/toplog-backend)

**สแตก:** Java 21 · Kotlin 2.5 · Ktor 3.6 · Next.js 15 · React 19 · PostgreSQL 18 · Caddy 2

บล็อกตัวอย่างภาษาอังกฤษหลังบูตครั้งแรก: [http://tech.localhost](http://tech.localhost) ชุดที่ขึ้นเซิร์ฟเวอร์แล้ว: [tech.blog.kananek.top](https://tech.blog.kananek.top)

คู่มือปฏิบัติ: [docs/COOKBOOK_TH.md](docs/COOKBOOK_TH.md) ([English](docs/COOKBOOK.md))

![หน้าแรกของบล็อกตัวอย่างภาษาอังกฤษ](docs/screenshots/blog-home.png)

![แดชบอร์ดของสตูดิโอ](docs/screenshots/studio-dashboard.png)

![ตัวแก้ไขบทความของสตูดิโอ](docs/screenshots/studio-editor.png)

![หน้าเข้าสู่ระบบของสตูดิโอ](docs/screenshots/console-login.png)

---

## ความสามารถ

**การเผยแพร่**
- เปิดได้หลายบล็อกจากชุดติดตั้งเดียว โดยแยกเว็บตามซับโดเมนหรือโดเมนของตัวเอง
- แต่ละโพสต์มีฉบับภาษาแยกกันได้ ทั้ง slug, metadata และเนื้อหา
- ฉบับร่าง ตั้งเวลาเผยแพร่ ประวัติการแก้ไข และย้อนกลับเวอร์ชัน
- นำเข้าจาก WordPress WXR และไฟล์ zip ของ Markdown
- ฟีด RSS/Atom, sitemap, แท็ก Open Graph และการ์ดแชร์โซเชียลที่สร้างให้อัตโนมัติ

**สตูดิโอ**
- ตัวแก้ไข TipTap รองรับทางลัด Markdown อัปโหลดรูป และบล็อกโค้ด
- ตัวอย่าง SEO, กำหนด canonical URL, แท็ก, ซีรีส์ และคลังสื่อ
- แปลภาษาและช่วยเรื่อง SEO ด้วย AI ได้ เมื่อตั้งค่า OpenRouter หรือ API ที่เข้ากันได้กับ OpenAI
- เชิญทีม กลั่นกรองคอมเมนต์ ผู้ติดตาม และจดหมายข่าว
- สถิติรายบล็อก ทั้งยอดเข้าชมและโพสต์ยอดนิยม
- webhook ที่ลงนามแล้ว และส่งออกทั้งบล็อกเป็นไฟล์ zip

**หน้าเว็บสำหรับผู้อ่าน**
- ธีม Pebble ที่เรนเดอร์ฝั่งเซิร์ฟเวอร์
- ค้นหา คลังแท็ก สารบัญ เวลาอ่าน และคอมเมนต์
- ธีมสว่างและธีมมืด

**การดูแลระบบ**
- รันด้วย Docker Compose ทั้งตอนพัฒนาและตอนขึ้นเซิร์ฟเวอร์จริง
- Caddy ออกใบรับรอง TLS แบบ on-demand ให้โดเมนของตัวเอง
- Flyway รัน migration ตอนแบ็กเอนด์เริ่มทำงาน
- GitHub Actions สร้างอิมเมจ `ghcr.io/toptoppy/toplog-backend` และ `ghcr.io/toptoppy/toplog-console`

## สถาปัตยกรรม

```mermaid
graph LR
    Visitor["ผู้อ่าน"] --> Caddy["Caddy :80 / :443"]
    Author["ผู้เขียน"] --> Caddy
    Caddy -->|"โฮสต์ของคอนโซล"| Console["สตูดิโอ Next.js :3000"]
    Caddy -->|"โฮสต์ของบล็อก"| Backend["แบ็กเอนด์ Ktor :8080"]
    Console -->|"REST + JWT"| Backend
    Backend --> DB[("PostgreSQL 18")]
    Backend --> Themes["ธีม Pebble"]
    Backend --> Jobs["ตัวตั้งเวลาและ webhook"]
```

Caddy ส่งโฮสต์ของคอนโซลไปที่แอป Next.js และส่งโฮสต์ของบล็อกไปที่แบ็กเอนด์ Ktor ใบรับรองของโดเมนลูกค้าจะออกให้ก็ต่อเมื่อแบ็กเอนด์ยืนยันว่าโดเมนนั้นลงทะเบียนแล้ว

## เริ่มต้นอย่างรวดเร็ว

ต้องมี [Docker](https://docs.docker.com/get-docker/) และ Docker Compose

```bash
git clone https://github.com/toptoppy/toplog.git
cd toplog
cp .env.example .env.app
docker compose up -d --build
```

ถ้าพอร์ตโฮสต์ 5432, 8080 หรือ 3000 ถูกใช้อยู่ ให้ตั้ง `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT` หรือ `CONSOLE_HOST_PORT` ในไฟล์ `.env` ที่อยู่ข้าง `docker-compose.yml` หรือส่งออกในเชลล์

ถ้าเครื่องยังไม่แปลงชื่อ `*.localhost` ให้เพิ่มรายการนี้:

```text
127.0.0.1   console.localhost
127.0.0.1   tech.localhost
```

จากนั้นเปิด:

| ส่วน | URL |
| --- | --- |
| สตูดิโอ | [http://console.localhost](http://console.localhost) หรือ [http://localhost:3000](http://localhost:3000) |
| บล็อกตัวอย่าง | [http://tech.localhost](http://tech.localhost) |

การบูตครั้งแรกจะสร้างบล็อกตัวอย่างภาษาอังกฤษและบัญชีผู้ดูแลสำหรับเครื่องท้องถิ่น:

- อีเมล: `admin@example.com`
- รหัสผ่าน: `password123`

บัญชีนี้ใช้ทดลองบนเครื่องเท่านั้น เปลี่ยนรหัสผ่านก่อนเปิดสตูดิโอให้คนอื่นเข้าถึง

คีย์ AI ใส่ได้ใน `.env.app` หรือไฟล์ `.env.ai.local` ที่ไม่ถูก commit ดูรายละเอียดใน [`.env.example`](.env.example)

## ขึ้นเซิร์ฟเวอร์จริง

อิมเมจที่เผยแพร่แล้ว:

- `ghcr.io/toptoppy/toplog-backend`
- `ghcr.io/toptoppy/toplog-console`

ใช้ [`docker-compose.prod.yml`](docker-compose.prod.yml) และทำตาม [คู่มือขึ้นเซิร์ฟเวอร์จริง](docs/DEPLOYMENT.th.md) สำหรับ DNS, TLS, ความลับ และการอัปเกรด

ตั้ง `DB_PASSWORD` และ `JWT_SECRET` ให้เดายาก อย่าเปิด PostgreSQL สู่อินเทอร์เน็ตสาธารณะ และเปลี่ยนบัญชีผู้ดูแลที่ระบบสร้างให้อัตโนมัติตั้งแต่ครั้งแรกที่เข้าใช้

## เอกสาร

| เอกสาร | สำหรับใคร |
| --- | --- |
| [ติดตั้งและตั้งค่า](docs/SETUP_GUIDE.th.md) ([English](docs/SETUP_GUIDE.md)) | ติดตั้งบนเครื่อง ตัวแปรสภาพแวดล้อม และโดเมน |
| [ขึ้นเซิร์ฟเวอร์จริง](docs/DEPLOYMENT.th.md) ([English](docs/DEPLOYMENT.md)) | โฮสต์บน VPS อิมเมจ GHCR และการสำรองข้อมูล |
| [สถาปัตยกรรม](docs/ARCHITECTURE.th.md) ([English](docs/ARCHITECTURE.md)) | สคีมา ลำดับคำขอ และโมเดลความปลอดภัย |
| [พัฒนาบนเครื่อง](DEV.th.md) ([English](DEV.md)) | รันแบ็กเอนด์และคอนโซลบนเครื่องโดยตรง |
| [Cookbook](docs/COOKBOOK_TH.md) ([English](docs/COOKBOOK.md)) | สูตรใช้งานประจำวันสำหรับผู้ดูแล |
| [บันทึกการเปลี่ยนแปลง](CHANGELOG.th.md) ([English](CHANGELOG.md)) | บันทึกรีลีส |
| [แนวทางร่วมพัฒนา](CONTRIBUTING.th.md) ([English](CONTRIBUTING.md)) | วิธีเสนอการเปลี่ยนแปลง |
| [ความปลอดภัย](SECURITY.th.md) ([English](SECURITY.md)) | การรายงานช่องโหว่ |
| [มาตรฐานชุมชน](CODE_OF_CONDUCT.th.md) ([English](CODE_OF_CONDUCT.md)) | กติกาของชุมชน |
| [README แบ็กเอนด์](backend/README.th.md) ([English](backend/README.md)) | API ของ Ktor และการรันแบ็กเอนด์บนเครื่อง |
| [README คอนโซล](console/README.th.md) ([English](console/README.md)) | การรันสตูดิโอ Next.js บนเครื่อง |

## โครงสร้างรีโพ

```text
toplog/
├── backend/                 API Kotlin + Ktor, Flyway migrations, ธีม Pebble
├── console/                 สตูดิโอ Next.js
├── docs/                    คู่มือติดตั้ง ขึ้นเซิร์ฟเวอร์ สถาปัตยกรรม cookbook และภาพหน้าจอ
├── Caddyfile                reverse proxy และ TLS แบบ on-demand
├── docker-compose.yml       ชุดท้องถิ่น: ฐานข้อมูล แบ็กเอนด์ คอนโซล และ Caddy
├── docker-compose.prod.yml  ชุดขึ้นเซิร์ฟเวอร์จริงที่ใช้อิมเมจจาก GHCR
├── .env.example             แม่แบบตัวแปรสภาพแวดล้อม
├── README.md                README ภาษาอังกฤษ
├── README.th.md             README ภาษาไทย
├── CHANGELOG.md             บันทึกรีลีส
├── CHANGELOG.th.md          บันทึกรีลีสภาษาไทย
├── CODE_OF_CONDUCT.md       มาตรฐานชุมชน
├── CODE_OF_CONDUCT.th.md    มาตรฐานชุมชนภาษาไทย
├── SECURITY.md              การรายงานช่องโหว่
├── SECURITY.th.md           การรายงานช่องโหว่ภาษาไทย
├── CONTRIBUTING.md          แนวทางร่วมพัฒนา
├── CONTRIBUTING.th.md       แนวทางร่วมพัฒนาภาษาไทย
├── DEV.md                   พัฒนาบนเครื่องโดยตรง
└── DEV.th.md                พัฒนาบนเครื่องโดยตรง ฉบับภาษาไทย
```

## การพัฒนา

การพัฒนาบนเครื่องต้องมี JDK 21, Node.js 22 และ Docker สำหรับ PostgreSQL ขั้นตอนเต็มอยู่ใน [DEV.th.md](DEV.th.md)

```bash
# ทดสอบแบ็กเอนด์และสร้างรายงาน JaCoCo
cd backend && ./gradlew test jacocoTestReport

# ทดสอบคอนโซล
cd console && npm test
```

รายงาน HTML ของ JaCoCo อยู่ที่ `backend/build/reports/jacoco/test/html/index.html`

## ความปลอดภัย

รายงานช่องโหว่ผ่าน [GitHub Security Advisories](https://github.com/toptoppy/toplog/security/advisories/new) หรือทำตาม [SECURITY.th.md](SECURITY.th.md) ([English](SECURITY.md)) อย่าเปิด issue สาธารณะสำหรับช่องโหว่ที่ยังไม่ได้แก้

แนวทางร่วมพัฒนาอยู่ใน [CONTRIBUTING.th.md](CONTRIBUTING.th.md) ([English](CONTRIBUTING.md)) มาตรฐานชุมชนอยู่ใน [CODE_OF_CONDUCT.th.md](CODE_OF_CONDUCT.th.md) ([English](CODE_OF_CONDUCT.md))

## สัญญาอนุญาต

TopLog ใช้สัญญาอนุญาต [GNU Affero General Public License v3.0](LICENSE)
