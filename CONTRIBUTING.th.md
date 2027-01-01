# การร่วมพัฒนา

[English](CONTRIBUTING.md) | [ไทย](CONTRIBUTING.th.md)

ขอบคุณที่ช่วยพัฒนา TopLog

โปรดปฏิบัติตาม [มาตรฐานชุมชน](CODE_OF_CONDUCT.th.md)

## ตั้งค่าสำหรับพัฒนา

1. ติดตั้ง JDK 21, Node.js 22 และ Docker
2. คัดลอก `.env.example` เป็น `.env.app`
3. ถ้าพอร์ตโฮสต์ 5432, 8080 หรือ 3000 ถูกใช้อยู่ ให้ตั้ง `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT` หรือ `CONSOLE_HOST_PORT` ในไฟล์ `.env` ที่อยู่ข้าง `docker-compose.yml` หรือส่งออกในเชลล์
4. ทำตาม [DEV.th.md](DEV.th.md) หากพัฒนาบนเครื่องโดยตรง หรือรัน `docker compose up -d --build`

## การทดสอบ

```bash
cd backend && ./gradlew test
cd console && npm ci && npm test && npm run build
```

## Pull request

- ให้การเปลี่ยนแปลงโฟกัสที่ปัญหาเดียว
- กรอกแม่แบบ pull request
- อัปเดตเอกสารสาธารณะเมื่อขั้นตอนติดตั้ง การตั้งค่า หรือพฤติกรรมของระบบเปลี่ยน
- บันทึกการเปลี่ยนแปลงที่ผู้ใช้เห็นใน [CHANGELOG.th.md](CHANGELOG.th.md)
- อย่า commit ความลับ ไฟล์ `.env.app` ของเครื่อง หรือบันทึกวางแผนส่วนตัว

## ความปลอดภัย

รายงานช่องโหว่แบบส่วนตัวตามที่อธิบายใน [SECURITY.th.md](SECURITY.th.md)
