# สถาปัตยกรรมและรายละเอียดทางเทคนิคของ TopLog

[English](ARCHITECTURE.md) | [ไทย](ARCHITECTURE.th.md)

เอกสารนี้อธิบายสถาปัตยกรรมภายใน การตัดสินใจออกแบบ การไหลของข้อมูล และระบบย่อยของ TopLog

---

## 1. สถาปัตยกรรมระบบระดับสูง

```mermaid
flowchart TD
    subgraph Clients["Clients & External Consumers"]
        BrowserVisitor["Public Readers / Web Browsers"]
        BrowserAuthor["Blog Owners / Editors (Console)"]
        SocialScrapers["Social Scrapers (Twitter, Slack, LinkedIn)"]
        WebhookReceivers["External Webhook Endpoints"]
    end

    subgraph Gateway["Edge Proxy (Caddy 2)"]
        CaddyProxy["Caddy HTTP/HTTPS Reverse Proxy"]
        CaddyTLS["On-Demand TLS Engine"]
    end

    subgraph Applications["Application Tier"]
        ConsoleApp["Admin Console (Next.js 15 App Router)<br/>Port 3000"]
        BackendApp["Core Backend & Delivery (Java 21, Kotlin 2.5, Ktor 3.6)<br/>Port 8080"]
    end

    subgraph BackendModules["Ktor Core Subsystems"]
        RoutingDelivery["Public Delivery Routes<br/>(Pebble Template Engine)"]
        RoutingConsole["Console REST API<br/>(JWT Authentication)"]
        RoutingOg["Dynamic OG Image Service<br/>(SVG Vector Cards)"]
        ServiceRevision["Revision History Service<br/>(Automated Snapshots)"]
        ServiceExport["Full Export & Backup Service<br/>(Zip Packaging)"]
        ServiceScheduler["Post Scheduler & Cron<br/>(Coroutine Background Worker)"]
        ServiceWebhook["Webhook Dispatcher<br/>(HMAC-SHA256 Signing)"]
    end

    subgraph Persistence["Storage & Persistence Tier"]
        PostgresDB[("PostgreSQL 18 Database<br/>Exposed SQL + Flyway")]
        DiskStorage[("Media File Storage<br/>/app/uploads")]
    end

    BrowserVisitor -->|HTTP / HTTPS| CaddyProxy
    BrowserAuthor -->|HTTP / HTTPS| CaddyProxy
    SocialScrapers -->|GET /api/og/:slug| CaddyProxy

    CaddyProxy -->|console.localhost| ConsoleApp
    CaddyProxy -->|*.localhost, custom domains| BackendApp
    CaddyTLS -.->|GET /api/internal/check-domain| BackendApp

    ConsoleApp -->|REST API + Bearer Token| RoutingConsole
    BackendApp --- RoutingDelivery
    BackendApp --- RoutingConsole
    BackendApp --- RoutingOg
    BackendApp --- ServiceRevision
    BackendApp --- ServiceExport
    BackendApp --- ServiceScheduler
    BackendApp --- ServiceWebhook

    BackendApp -->|HikariCP Pool| PostgresDB
    BackendApp -->|Multipart Uploads| DiskStorage
    ServiceWebhook -->|Signed HTTP POST| WebhookReceivers
```

---

## 2. สแตกเทคโนโลยีและการตัดสินใจหลัก

| ชั้น | เทคโนโลยี | เหตุผล |
|---|---|---|
| **ส่งหน้าเว็บและ API** | **Java 21, Kotlin 2.5, Ktor 3.6** | รองรับงานพร้อมกันสูงด้วย coroutine ที่เบา เริ่มทำงานเร็ว มีชนิดข้อมูลชัด ใช้หน่วยความจำต่ำ (ประมาณ 90MB ตอนมีโหลด) และส่งหน้าบล็อกสาธารณะได้ปริมาณสูง |
| **หน้าคอนโซล** | **Next.js 15 + React 19** | เปลี่ยนหน้า SSR/ฝั่งไคลเอนต์ได้เร็ว ใช้ React Server Components เมื่อมีประโยชน์ โครงสร้าง App Router ชัด และรองรับ TypeScript สมัยใหม่ |
| **ตัวแก้ไขข้อความจัดรูปแบบ** | **TipTap (ProseMirror)** | เป็นแบบ headless ขยายได้ สร้าง HTML เชิงความหมายและ JSON ที่มีโครงสร้าง รองรับทางลัด Markdown การฝังเนื้อหา การไฮไลต์โค้ด และตาราง |
| **เอนจินเทมเพลต** | **Pebble Templates** | ไวยากรณ์แนว Jinja/Twig สำหรับ Java/Kotlin อยู่ใน sandbox แปลงเร็ว มีการสืบทอดในตัว (`{% extends %}` และ `{% block %}`) และนักพัฒนาเว็บปรับธีมได้ง่าย |
| **ฐานข้อมูลและ ORM** | **PostgreSQL 18 + Exposed SQL** | ความสอดคล้องของข้อมูลเชิงสัมพันธ์ การรับประกัน ACID รองรับ JSONB และ DSL ของ Kotlin ผ่าน JetBrains Exposed |
| **Migration** | **Flyway 13** | วิวัฒนาการสคีมาที่ปลอดภัย ทำซ้ำได้ อยู่ในระบบควบคุมเวอร์ชัน และรันอัตโนมัติตอนเริ่มทำงาน |
| **พร็อกซีขอบและ TLS** | **Caddy 2** | HTTPS อัตโนมัติ รองรับ HTTP/2 และ HTTP/3 และมี **On-Demand TLS** ให้โดเมนของตัวเองรับใบรับรองได้โดยไม่ต้องรีสตาร์ทเซิร์ฟเวอร์ |

---

## 3. ภาพรวมสคีมาฐานข้อมูล

Flyway migrations (`backend/src/main/resources/db/migration/`) สร้างโมเดลเชิงสัมพันธ์:

```mermaid
erDiagram
    USERS ||--o{ BLOGS : "owns"
    USERS ||--o{ BLOG_MEMBERS : "participates in"
    BLOGS ||--o{ BLOG_MEMBERS : "has members"
    BLOGS ||--o{ POSTS : "contains"
    BLOGS ||--o{ TAGS : "defines"
    BLOGS ||--o{ WEBHOOKS : "configures"
    BLOGS ||--o{ SUBSCRIBERS : "has readers"
    BLOGS ||--o{ COMMENTS : "contains comments"

    POSTS ||--o{ POST_VARIANTS : "has localized versions"
    POSTS ||--o{ POST_TAGS : "tagged with"
    TAGS ||--o{ POST_TAGS : "assigned to"
    POST_VARIANTS ||--o{ POST_REVISIONS : "has version snapshots"
    POSTS ||--o{ COMMENTS : "has discussion"

    WEBHOOKS ||--o{ WEBHOOK_DELIVERIES : "logs attempts"

    BLOGS {
        bigint id PK
        varchar subdomain UK
        varchar custom_domain UK
        varchar title
        varchar default_language
        varchar theme_name
        varchar accent_color
        varchar font_family
        boolean dark_mode_enabled
        varchar domain_dns_status
    }

    POSTS {
        bigint id PK
        bigint blog_id FK
        boolean is_featured
        boolean is_page
        varchar featured_image_url
        timestamp created_at
    }

    POST_VARIANTS {
        bigint id PK
        bigint post_id FK
        varchar language_code
        varchar slug
        varchar title
        text content_html
        text content_json
        varchar status
        timestamp scheduled_at
        timestamp published_at
    }

    POST_REVISIONS {
        bigint id PK
        bigint post_variant_id FK
        varchar title
        varchar slug
        text content_html
        text content_json
        varchar status
        bigint created_by_user_id FK
        timestamp created_at
    }
```

---

## 4. รายละเอียดระบบย่อย

### 4.1 เอนจินส่งคำขอหลายเว็บ

1. **แปลง Host header**:
   - โมดูล `DeliveryRoutes` ของ Ktor รับคำขอที่เข้ามา
   - อ่าน header `Host` (เช่น `tech.localhost:8080` หรือ `blog.company.com`)
   - หาผู้เช่า:
     ```kotlin
     val blog = blogService.getBlogByHost(host)
         ?: return@get call.respond(HttpStatusCode.NotFound, "Blog not found")
     ```
2. **เรนเดอร์ธีม Pebble**:
   - ใส่บริบทของบล็อกที่หาได้ metadata ของสิ่งพิมพ์ สีเน้น และสคริปต์ติดตามใน `<head>` / `<body>`
   - รันการสืบทอดเทมเพลตจาก `themes/${blog.themeName}/layout.pebble`

---

### 4.2 ประวัติการแก้ไขโพสต์และการย้อนกลับทันที

```mermaid
sequenceDiagram
    autonumber
    actor Author as Blog Author
    participant Studio as Post Studio (Console)
    participant API as Ktor PostService
    participant RevService as RevisionService
    participant DB as PostgreSQL

    Author->>Studio: Edits title, content, or metadata
    Author->>Studio: Clicks "Save Draft" or "Publish"
    Studio->>API: PUT /api/console/blogs/:id/posts/:id/variants/:lang
    API->>DB: Lock post; validate public URL claims; update variant and insert snapshot in one transaction
    API-->>Studio: 200 OK (Updated Variant)

    Note over Author,Studio: Author inspects past versions
    Author->>Studio: Clicks "History" button
    Studio->>API: GET /api/console/.../revisions
    API->>DB: SELECT * FROM post_revisions ORDER BY created_at DESC
    API-->>Studio: List of revisions with word counts & timestamps
    Author->>Studio: Selects snapshot and clicks "Restore This Snapshot"
    Studio->>API: POST /api/console/.../revisions/:revId/studio-restore (StudioVersion body)
    API->>DB: Save snapshot as a private working copy; archive the displaced copy in History
    API-->>Studio: 200 OK (Variant with private working copy)
    Studio->>Author: Editor reloads with restored content; public story is unchanged
```

`POST /api/console/.../revisions/:revId/restore` ยังเป็นจุดย้อนกลับแบบเดิมที่ไม่มี body สำหรับไคลเอนต์ที่มีอยู่แล้ว จุดนี้คืนฉบับที่บันทึกไว้ตามสิทธิ์ผู้เขียนหรือบรรณาธิการปกติ และตรวจ slug สาธารณะ สตูดิโอใช้จุด `studio-restore` แยกต่างหาก เพื่อไม่ให้การกู้สำเนางานแทนที่บทความที่เผยแพร่อยู่โดยไม่ตั้งใจ

รหัสภาษาที่รองรับคือ `en` และ `th` การสร้างฉบับภาษาที่ยังไม่มีใช้ `POST /api/console/blogs/:id/posts/:id/variants/:lang` จุดนี้สร้างได้อย่างเดียว และคืน `409 Conflict` ถ้าเซสชันอื่นสร้างภาษานั้นไปก่อน จุด `PUT` ของฉบับภาษายังเป็น upsert สำหรับระบบเชื่อมต่อที่มีอยู่

---

### 4.3 Open Graph และการ์ดแชร์โซเชียลแบบไดนามิก

- **เส้นทาง**: `GET /api/og/{slug}`
- **ตัวเรนเดอร์**: [`OgImageService.kt`](../backend/src/main/kotlin/com/app/service/OgImageService.kt)
- **รูปแบบ**: SVG (`image/svg+xml`) ที่เรนเดอร์ด้วย:
  - ผืนผ้าใบขนาด 1200×630
  - แสงพื้นหลังแบบรัศมีตามสีเน้นของบล็อก (`blog.accentColor`)
  - ชื่อโพสต์ที่ตัดบรรทัดตามความกว้าง
  - เวลาเผยแพร่และเวลาอ่านแบบไดนามิก (`X min read`)
  - ป้ายสิ่งพิมพ์และลายน้ำโดเมนของตัวเอง
  - header ของคำตอบ: `Cache-Control: public, max-age=86400` เพื่อให้ CDN และตัวเก็บข้อมูลของแพลตฟอร์มโซเชียลแคชที่ขอบเครือข่ายได้

---

### 4.4 ขั้นตอนสำรองและส่งออกทั้งบล็อก

- **เส้นทาง**: `GET /api/console/blogs/{blogId}/export.zip`
- **ผลลัพธ์**: สตรีมไฟล์ ZIP ที่สร้างโดย [`ExportService.kt`](../backend/src/main/kotlin/com/app/service/ExportService.kt):
  1. `metadata.json`: คุณสมบัติของบล็อกทั้งชุด (ธีม ตัวอักษร สีเน้น การตั้งค่าโดเมน)
  2. `data/tags.json`: ข้อมูลแท็กทั้งหมดในรูป JSON
  3. `data/comments.json`: คอมเมนต์ของผู้อ่าน รวมลำดับการตอบกลับแม่และลูก
  4. `data/subscribers.csv`: รายชื่ออีเมลและสถานะผู้ติดตามตาม RFC-4180
  5. `posts/{lang}/{slug}.md`: เอกสาร Markdown แต่ละไฟล์พร้อม YAML frontmatter:
     ```yaml
     ---
     title: "Building High-Performance Systems with Kotlin"
     slug: "building-high-performance-systems"
     language: "en"
     status: "PUBLISHED"
     published_at: "2026-10-30T02:02:46Z"
     tags: ["Kotlin", "Architecture"]
     ---

     <p>Body content...</p>
     ```

---

### 4.5 ตั้งเวลาเผยแพร่และตัวส่ง webhook

- **ตัวทำงาน**: [`SchedulerService.kt`](../backend/src/main/kotlin/com/app/service/SchedulerService.kt) ใช้ลูป Kotlin Coroutine ที่รันทุก 30 วินาที
- **ลำดับงาน**:
  1. ค้นหาฉบับภาษาที่ `status = 'SCHEDULED'` และ `scheduled_at <= NOW()`
  2. เปลี่ยนสถานะเป็น `'PUBLISHED'` และตั้ง `published_at = NOW()` แบบอะตอมมิก
  3. ส่ง payload ของ webhook (`post.published`) แบบอะซิงโครนัสไปยัง URL ที่เปิดใช้ของบล็อกนั้น
  4. คำขอ HTTP ของ webhook แต่ละครั้งมี:
     - `X-Blog-Event`: `post.published`
     - `X-Blog-Signature`: `sha256=HMAC_SHA256(secret, payload)`
  5. บันทึกรหัสตอบกลับ HTTP และเวลาที่ใช้ใน `webhook_deliveries`

---

## 5. โมเดลความปลอดภัยและการแยกข้อมูล

1. **การยืนยันตัวตน**: โทเค็น JWT แบบ HMAC-SHA256 ที่ไม่เก็บสถานะ หมดอายุใน 24 ชั่วโมง และตรวจด้วยผู้ให้บริการยืนยันตัวตน `jwt("auth-jwt")` ของ Ktor
2. **การแยกข้อมูลหลายเว็บ**: คิวรีฐานข้อมูลของจุดคอนโซลทุกจุดบังคับ `WHERE blog_id = :blogId` และตรวจว่าผู้เรียกมีสมาชิกที่ยังใช้งานใน `blog_members` หรือเป็น `owner_id` ของบล็อก
3. **การควบคุมสิทธิ์ตามบทบาท (RBAC)**:
   - `ADMIN`: ควบคุมได้ทั้งหมด รวมการเรียกเก็บเงิน จัดการสมาชิก แทรกโค้ด และการลบ
   - `EDITOR`: สร้าง แก้ไข และเผยแพร่โพสต์ รวมถึงจัดการแท็กและคอมเมนต์
   - `AUTHOR`: สร้างและแก้ไขฉบับร่างของตนเอง เผยแพร่ไม่ได้ถ้าบรรณาธิการยังไม่อนุมัติ
4. **กัน TLS แบบ On-Demand**: Caddy ถามเส้นทางตรวจภายในของแบ็กเอนด์ก่อนขอใบรับรองจาก Let's Encrypt เพื่อกันการโจมตีด้วยโดเมนจำนวนมากจนใบรับรองหมดโควตา
