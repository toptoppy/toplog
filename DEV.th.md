# คู่มือพัฒนาบนเครื่อง

[English](DEV.md) | [ไทย](DEV.th.md)

คู่มือนี้อธิบายวิธีพัฒนา TopLog บนเครื่องโดยตรง โดยไม่ต้องรันทั้งชุดแอปใน Docker

---

## สิ่งที่ต้องมี

- **Java Development Kit (JDK) 21** ขึ้นไป (`java -version`)
- **Node.js 22+** และ **npm** (`node -v`)
- **Docker** (ใช้เฉพาะตอนรัน PostgreSQL บนเครื่อง)

---

## 1. เริ่มฐานข้อมูล PostgreSQL บนเครื่อง

วิธีที่เร็วที่สุดคือใช้ Docker:

```bash
docker compose up -d db
```

คำสั่งนี้เริ่ม PostgreSQL ที่พอร์ต `5432` ด้วยผู้ใช้ `postgres` และฐานข้อมูล `blogdb` หากพอร์ตนี้ถูกใช้อยู่ ให้ตั้ง `POSTGRES_HOST_PORT` ในไฟล์ `.env` ที่อยู่ข้าง `docker-compose.yml` หรือส่งออกในเชลล์ แล้วชี้ `DATABASE_URL` ไปที่พอร์ตโฮสต์ที่เผยแพร่ไว้

---

## 2. รันแบ็กเอนด์ (Kotlin + Ktor)

บริการแบ็กเอนด์อยู่ใน `backend/` และจัดการด้วย Gradle

```bash
cd backend

# ตั้งตัวแปรสภาพแวดล้อมสำหรับเชื่อมต่อบนเครื่อง
export DATABASE_URL="jdbc:postgresql://localhost:5432/blogdb"
export DATABASE_USER="postgres"
export DATABASE_PASSWORD="supersecurepassword123"
export JWT_SECRET="super-secret-jwt-key-replace-with-a-random-32-char-string-in-prod"
export STORAGE_UPLOADS_DIR="./uploads"

# รันแอป Ktor
./gradlew run
```

- Flyway รัน migration อัตโนมัติตอนเริ่มทำงาน
- เซิร์ฟเวอร์ Ktor ฟังที่ **`http://localhost:8080`** ถ้าพอร์ต 8080 ถูกใช้อยู่ ให้ตั้ง `PORT`
- ถ้าตั้ง `POSTGRES_HOST_PORT` ไว้ ให้ใช้พอร์ตนั้นใน `DATABASE_URL` แทน `5432`
- ตรวจสุขภาพ: `curl http://localhost:8080/health` ถ้าตั้ง `PORT` ไว้ ให้ใช้พอร์ตนั้น
- ถ้าสตาร์ทไม่ขึ้นเพราะ Flyway ตรวจ volume เก่าไม่ผ่าน ให้เก็บ volume นั้นไว้เป็นสำรอง แล้วเริ่ม volume ใหม่ ซ่อมประวัติได้เฉพาะเมื่อไฟล์ migration ที่ใช้ไปแล้วยังตรงกับไฟล์ปัจจุบัน

### คำสั่ง Gradle ที่ใช้บ่อย

```bash
# คอมไพล์ซอร์ส Kotlin
./gradlew compileKotlin

# รันเทสต์หน่วยและเทสต์รวม พร้อมรายงาน JaCoCo
./gradlew test jacocoTestReport

# สร้างไฟล์แจกจ่าย zip/tar แบบสแตนด์อโลน
./gradlew assemble
```

---

## 3. รันคอนโซล (Next.js 15)

คอนโซลผู้ดูแลอยู่ใน `console/`

```bash
cd console

# ติดตั้งแพ็กเกจ
npm install

# เริ่มเซิร์ฟเวอร์พัฒนาของ Next.js
npm run dev
```

- เซิร์ฟเวอร์พัฒนาของ Next.js เริ่มที่ **`http://localhost:3000`** พร้อม Hot Module Replacement (HMR)
- คำขอ API ถูกส่งต่อไปที่ `http://localhost:8080` เป็นค่าเริ่มต้น ถ้าแบ็กเอนด์ไม่ได้อยู่ที่พอร์ต 8080 ให้ตั้ง `BACKEND_API_URL` เป็น URL ของแบ็กเอนด์นั้นก่อน `npm run dev`

### สคริปต์ฝั่งหน้าเว็บที่ใช้บ่อย

```bash
# รันเทสต์หน่วยและเทสต์คอมโพเนนต์ (Vitest)
npm test

# ตรวจบิลด์สำหรับขึ้นเซิร์ฟเวอร์จริงและตรวจชนิดข้อมูล
npm run build

# ตรวจ lint
npm run lint
```

---

## 4. ธีม Pebble และการพัฒนาเทมเพลต

เทมเพลตบล็อกอยู่ที่:
`backend/src/main/resources/themes/default/`

- `layout.pebble`: เทมเพลตหลัก สคริปต์ธีมมืด แถบความคืบหน้า ส่วนหัว และส่วนท้าย
- `index.pebble`: รายการบทความหน้าแรก
- `post.pebble`: หน้าบทความเต็ม สารบัญ เวลาอ่าน และคอมเมนต์
- `tag.pebble`: หน้ากรองตามแท็กหรือหมวด
- `assets/style.css`: สไตล์ธีม ตัวแปร CSS และกฎธีมมืด

เมื่อรัน `./gradlew run` การแก้ไฟล์เทมเพลต Pebble ใน `src/main/resources` จะถูกโหลดในคำขอถัดไป

---

## 5. บัญชีเริ่มต้น

- **อีเมลผู้ดูแล**: `admin@example.com`
- **รหัสผ่าน**: `password123`
