# TopLog Cookbook: hands-on recipes and troubleshooting

[English](COOKBOOK.md) | [ไทย](COOKBOOK_TH.md)

Welcome to the **TopLog Cookbook**. This guide collects practical recipes, from first boot to production operations, for operators, developers, and authors on **TopLog (`v1.8.4`)**.

---

## Recipes

1. [System overview](#1-system-overview)
2. [Recipe 1: Start the stack quickly with Docker Compose](#recipe-1-start-the-stack-quickly-with-docker-compose)
3. [Recipe 2: Create a blog and set branding](#recipe-2-create-a-blog-and-set-branding)
4. [Recipe 3: TipTap studio and multilingual variants](#recipe-3-tiptap-studio-and-multilingual-variants)
5. [Recipe 4: Revision history and rollback](#recipe-4-revision-history-and-rollback)
6. [Recipe 5: Connect the AI assistant](#recipe-5-connect-the-ai-assistant)
7. [Recipe 6: Schedule posts](#recipe-6-schedule-posts)
8. [Recipe 7: SEO and social share preview](#recipe-7-seo-and-social-share-preview)
9. [Recipe 8: Instant search and topic archives](#recipe-8-instant-search-and-topic-archives)
10. [Recipe 9: Custom domains and on-demand TLS](#recipe-9-custom-domains-and-on-demand-tls)
11. [Recipe 10: Subscribers, newsletters, and comments](#recipe-10-subscribers-newsletters-and-comments)
12. [Recipe 11: Backup, export, and import](#recipe-11-backup-export-and-import)
13. [Recipe 12: Tests and JaCoCo coverage](#recipe-12-tests-and-jacoco-coverage)
14. [Recipe 13: Production deployment](#recipe-13-production-deployment)
15. [Troubleshooting and FAQs](#troubleshooting-and-faqs)

---

## 1. System overview

TopLog is built around **separation of concerns** and **multi-tenant first**:

```mermaid
graph TD
    User["Reader / visitor"] -->|HTTP/HTTPS| Caddy["Caddy Edge Proxy (:80, :443)"]
    Admin["Author and admin"] -->|HTTP/HTTPS| Caddy

    subgraph Platform_Cluster["TopLog Stack"]
        Caddy -->|console.localhost| ConsoleApp["Console Frontend: Next.js 15 (:3000)"]
        Caddy -->|*.localhost or custom domains| BackendApp["Delivery and API: Kotlin Ktor (:8080)"]

        ConsoleApp -->|REST API + JWT Bearer| BackendApp
        BackendApp -->|Exposed ORM + HikariCP| PostgresDB[("PostgreSQL 18 (:5432)")]
        BackendApp -->|Template Engine| PebbleThemes["Pebble Engine (HTML Rendering)"]
        BackendApp -->|Coroutine Daemons| Workers["Scheduler and Auto-DNS Daemon"]
        Caddy -.->|On-Demand TLS Hook /check-domain| BackendApp
    end
```

### Main services
- **Backend (`toplog-backend`)**: **Java 21, Kotlin 2.5, and Ktor 3.6**. Uses Exposed ORM, Flyway migrations, and the Pebble template engine to render public pages.
- **Console (`toplog-console`)**: **Next.js 15 (App Router), React 19, TypeScript, and Tailwind CSS**, with the TipTap editor.
- **Gateway (`toplog-caddy`)**: **Caddy 2**. Reverse proxy, TLS termination, and on-demand Let's Encrypt certificates.
- **Database (`toplog-postgres`)**: **PostgreSQL 18**. Stores tenant data separately.

---

## Recipe 1: Start the stack quickly with Docker Compose

This recipe starts TopLog on a local machine in a few minutes.

### Steps
1. **Copy the environment file:**
   ```bash
   cp .env.example .env.app
   ```
   If host ports 5432, 8080, or 3000 are already taken, set `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT`, or `CONSOLE_HOST_PORT` in a `.env` file next to `docker-compose.yml`, or export them in the shell.

2. **Start every container with Docker Compose:**
   ```bash
   docker compose up -d --build
   ```

3. **Check container status:**
   ```bash
   docker compose ps
   ```
   *All four containers should be `Up`. `toplog-postgres` and `toplog-console` should also be `healthy`:*
   - `toplog-backend` (port 8080, or `BACKEND_HOST_PORT`)
   - `toplog-console` (port 3000, or `CONSOLE_HOST_PORT`)
   - `toplog-caddy` (ports 80 and 443)
   - `toplog-postgres` (port 5432, or `POSTGRES_HOST_PORT`)

4. **Add local hostnames in `/etc/hosts`:**
   Open `/etc/hosts` on macOS or Linux, or `C:\Windows\System32\drivers\etc\hosts` on Windows, as an administrator, and add:
   ```text
   127.0.0.1   console.localhost
   127.0.0.1   tech.localhost
   ```

5. **Open the apps:**
   - **Admin console**: [http://console.localhost](http://console.localhost)
     - **Email**: `admin@example.com`
     - **Password**: `password123`
   - **Sample blog**: [http://tech.localhost](http://tech.localhost) (English seed content, default language `en`)

---

## Recipe 2: Create a blog and set branding

TopLog can host many blogs. Each blog has its own subdomain, theme, logo, and settings.

### 1. Create a blog in the console
1. Sign in at `http://console.localhost`.
2. Open the blog switcher in the top-left corner and choose **"Create New Publication"**.
3. Fill in:
   - **Subdomain**: for example `mytech` (the URL becomes `mytech.localhost`)
   - **Title**: for example `My Tech Journal`
   - **Language**: the default language. New blogs start at `en`.
4. Click **"Create Blog"**.

### 2. Create a blog through the REST API
```bash
TOKEN="<YOUR_JWT_TOKEN>"

curl -X POST https://api.localhost/api/console/blogs \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "subdomain": "devjournal",
    "title": "Developer Journal",
    "description": "Notes on software development and system architecture",
    "defaultLanguage": "en",
    "accentColor": "#0ea5e9",
    "fontFamily": "Inter"
  }'
```

### 3. Branding and code injection
Open **Settings (`/blogs/[blogId]/settings`)**:
- **Branding tab**: accent color, main font, logo, and favicon
- **Code Injection tab**: extra scripts for analytics or styling
  - `Code Head`: Google Analytics, Google Tag Manager, or Thai fonts such as Prompt and Sarabun:
    ```html
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;600;700&display=swap" rel="stylesheet">
    <style>
      :root { --font-sans: 'Prompt', sans-serif !important; }
    </style>
    ```
  - `Code Foot`: a custom chat widget or survey

---

## Recipe 3: TipTap studio and multilingual variants

The TipTap editor supports rich formatting, image drop, and parallel language variants on the same post.

### 1. Common TipTap shortcuts
- `#` + Space: heading 1 (`<h1>`)
- `##` + Space: heading 2 (`<h2>`)
- `###` + Space: heading 3 (`<h3>`)
- ```` ``` ```` + Space: code block with syntax highlighting
- `-` or `*` + Space: bullet list
- `1.` + Space: numbered list
- `>` + Space: blockquote
- `Ctrl/Cmd + B`: bold
- `Ctrl/Cmd + I`: italic
- `Ctrl/Cmd + K`: insert a link

### 2. Drag-and-drop image upload
- Drop `.png`, `.jpg`, or `.webp` files into the editor.
- Paste a copied image with `Ctrl/Cmd + V`.
- TopLog stores the file in that blog's upload folder, keyed by blog ID, and blocks path traversal.

### 3. Language variants
One post (`Posts`) can have several language variants (`PostVariants`). Supported languages are `en` and `th`.
1. The post toolbar shows language buttons such as `[EN]`, `[TH]`, and `[+ Add Language]`.
2. Click **"+ Add Language"** and choose a language, for example `th`.
3. Enter the title and slug for that language, for example `getting-started-th`.
4. Write the Thai body separately. Public pages can switch among the linked variants.

---

## Recipe 4: Revision history and rollback

Each save stores the previous snapshot in `post_revisions`.

### View and restore a version
1. In the post editor, click **"History"** on the top toolbar.
2. The modal lists revisions by time and editor.
3. Select an older version to preview the content difference.
4. Click **"Restore this Version"** to bring that content back.

---

## Recipe 5: Connect the AI assistant

TopLog can call **OpenRouter**, **OpenAI**, **Groq**, **DeepSeek**, or another provider that speaks the OpenAI API.

### 1. Set the API key
You can set a key at two levels:
- **System level**: in `.env.app` (`OPENROUTER_API_KEY=sk-or-v1-...` or `AI_API_KEY=sk-...`)
- **Per-blog key**: **Settings > AI provider** in the console
  - Choose a provider preset (OpenRouter, OpenAI, Groq, DeepSeek, or Custom)
  - Enter the blog's own API key
  - Click **"Test connection"**

### 2. One-click translation
1. Open the source post, for example the English version.
2. Click **"AI Translate"**.
3. Choose the target language, for example `Thai (th)`.
4. Click **"Translate to Thai"**. The assistant translates the title, slug, excerpt, and HTML body, and keeps Markdown, code, and images.
5. Review the result, then click **"Save as draft"**.

### 3. Generate an SEO meta description
1. Open the **"Settings"** drawer or click **"SEO & Social"**.
2. Next to Meta Description, click **"AI Generate"**.
3. The assistant summarizes the post in at most 160 characters for search snippets.

---

## Recipe 6: Schedule posts

A background coroutine scheduler publishes posts when their scheduled time arrives. Work is isolated per blog tenant.

### 1. Schedule from the UI
1. In Post Studio, open the dropdown next to Publish and choose **"Schedule Publication"**.
2. Pick the date and time.
3. Click **"Schedule Post"**. The post status becomes `SCHEDULED`.

### 2. Background behavior
- `SchedulerService.kt` runs every 30 seconds.
- It finds posts with status `SCHEDULED` and `scheduledAt <= Instant.now()`.
- It sets the status to `PUBLISHED`, clears `scheduledAt`, and sets `publishedAt`.
- It fires **outgoing webhooks** so other services can react.

### 3. Run the scheduler by hand
```bash
curl -X POST https://api.localhost/api/console/blogs/1/posts/scheduler/run \
  -H "Authorization: Bearer $TOKEN"
```
*Sample response:*
```json
{
  "publishedCount": 2,
  "message": "Scheduler run successfully completed. Published 2 post(s)."
}
```

---

## Recipe 7: SEO and social share preview

Authors can preview how a post will look on Google and social networks before publishing.

### Open the preview
Click **"SEO & Social"** on the Post Studio toolbar:

```
+-----------------------------------------------------------------------+
|  SEO & Social Share Preview                               [SEO: 95/100] |
+-----------------------------------------------------------------------+
|  [Google SERP]   [Social Cards]   [Metadata & Canonical]   [Checklist]|
+-----------------------------------------------------------------------+
```

### Tabs
1. **Google SERP**:
   - Switch between **Desktop** and **Mobile**
   - Shows the favicon, breadcrumb URL (`domain › slug`), blue title, and snippet
   - Gauges title length (keep at most 60 characters) and description length (120-160 characters)
2. **Social Cards**:
   - Previews **Twitter / X** (large summary card), **Facebook Feed**, and **LinkedIn Article**
   - Uses the cover image or a live SVG card from `/og-preview`
3. **Metadata & Canonical Override**:
   - Edit slug, meta title, and meta description in one place
   - **Canonical URL**: for posts first published on Medium, Substack, or another site, set the original URL here so search engines do not treat the copy as duplicate content
4. **Audit Checklist**:
   - Scores SEO readiness from 0 to 100 and lists five checks

---

## Recipe 8: Instant search and topic archives

TopLog includes full-text search and tag archives.

### 1. Reader site
- Press **`Cmd + K`** on macOS or **`Ctrl + K`** on Windows or Linux to open Instant Search.
- Type to search titles and body text.
- Click a tag in the navigation bar, such as `#Architecture` or `#Kotlin`, to open that archive.

### 2. Public search API
```bash
# Search for "system" in the "architecture" tag
curl -s "https://tech.localhost/api/search?q=system&tag=architecture" | jq .
```
*Sample result:*
```json
{
  "query": "system",
  "total": 1,
  "results": [
    {
      "id": 1,
      "title": "High-Performance System Architecture",
      "slug": "high-performance-system-architecture",
      "description": "Deep dive into reactive pipelines and scalable databases.",
      "featuredImageUrl": "https://images.unsplash.com/photo-...",
      "publishedAt": "2026-11-01T12:00:00Z",
      "tags": ["Architecture", "Kotlin"]
    }
  ]
}
```

---

## Recipe 9: Custom domains and on-demand TLS

TopLog uses **automatic DNS verification** and **Caddy on-demand TLS** so you can attach a domain such as `blog.mycompany.com` without editing the web server config by hand.

### Domain setup

#### 1. Add a DNS record
At your DNS provider (Cloudflare, Namecheap, Route 53, and others), add a **CNAME**:
- **Type**: `CNAME`
- **Host / Name**: `blog`, another subdomain, or `@` for a root domain
- **Target / Value**: the TopLog server hostname, for example `tech.yourdomain.com`, or the server IP
- **TTL**: `Auto` or `300`

#### 2. Attach the domain in Settings
1. Open **Settings > General & Domain** in the console.
2. Enter the domain in **Custom Domain**, for example `blog.mycompany.com`.
3. Click **"Save Settings"**.

#### 3. DNS verification
- The page shows DNS details and a **"Verify DNS Now"** button.
- The button calls `POST /api/console/blogs/{id}/domain/verify` and checks that the domain points at this server.
- **Background Auto-DNS**: if DNS is still propagating, you can leave the page. TopLog retries every 60 seconds and sets the status to `VERIFIED` when the record is ready.

#### 4. Caddy on-demand TLS hook
When a visitor opens `https://blog.mycompany.com`, Caddy asks the backend:
```text
GET http://backend:8080/api/internal/check-domain?domain=blog.mycompany.com
```
- If the domain is registered and `VERIFIED`, the backend returns `200 OK`. Caddy then requests a Let's Encrypt certificate and serves HTTPS.
- If the domain is unknown or DNS does not point here, the backend returns `403` or `404`. Caddy does not request a certificate, which avoids Let's Encrypt rate limits.

---

## Recipe 10: Subscribers, newsletters, and comments

### 1. Subscribers and newsletters
- **Subscribe form**: every theme includes a signup box at the end of a post. It posts to `POST /api/subscribe`.
- **Send a newsletter**: on the post list or post detail page, choose a published post and click **"Send as Newsletter"** to email every subscriber.
- **One-click unsubscribe**: each newsletter includes a personal token (`/unsubscribe?token=...`) for PDPA and GDPR unsubscribe flows.

### 2. Comments and moderation
- Readers can comment at the end of a post.
- New comments start as `PENDING`.
- Moderators open **Comments (`/blogs/[blogId]/comments`)** to:
  - **Approve**: show the comment on the public site
  - **Mark as Spam**: hide it as spam
  - **Delete**: remove the comment

---

## Recipe 11: Backup, export, and import

TopLog keeps blog data exportable.

### 1. Download a full backup archive (.zip)
1. Open **Settings > General & Domain**.
2. Scroll to **Full Blog Backup & Data Export**.
3. Click **"Download Full Archive (.zip)"**.
4. The ZIP contains:
   - Markdown files (`.md`) with YAML front matter for every post and language variant
   - `tags.json`: tags and categories
   - `subscribers.csv`: subscriber emails
   - `comments.json`: comment history

### 2. Import from WordPress or Markdown
1. Open **Import (`/blogs/[blogId]/import`)**.
2. Choose the source format:
   - **WordPress XML (WXR Export)**: posts, publish dates, tags, and images from the old blog
   - **Markdown ZIP**: many `.md` files at once
3. TopLog converts the files and stores them in that blog.

---

## Recipe 12: Tests and JaCoCo coverage

TopLog has automated tests for the backend and the console.

### 1. Backend tests and JaCoCo
```bash
cd backend
./gradlew test jacocoTestReport
```
- Password hashing (BCrypt)
- Scheduled publishing and scheduler isolation
- Upload path traversal and extension stripping
- API integration: auth, posts, SEO preview, RSS, sitemap, search, and domain verification
- **Open the coverage report:**
  ```bash
  open build/reports/jacoco/test/html/index.html
  ```

### 2. Console tests with Vitest
```bash
cd console
npm test
```
- Component tests include `SeoPreviewModal.test.tsx`, `PostSettingsDrawer.test.tsx`, `GeneralDomainTab.test.tsx`, and `api.test.ts`.
- The suite runs with Vitest and React Testing Library (JSDOM).

---

## Recipe 13: Production deployment

The full guide is [DEPLOYMENT.md](DEPLOYMENT.md). This recipe summarizes a production run with GHCR images for tag `v1.8.4`.

### 1. Prepare the server (Ubuntu or Debian VPS)
1. Install Docker Engine and Docker Compose v2.
2. Open the firewall (UFW):
   ```bash
   ufw allow 80/tcp
   ufw allow 443/tcp
   ufw allow 443/udp
   ufw allow 22/tcp
   ufw enable
   ```

### 2. Download files from the release tag
```bash
mkdir -p /opt/toplog && cd /opt/toplog
curl -sSL https://raw.githubusercontent.com/toptoppy/toplog/v1.8.4/docker-compose.prod.yml -o docker-compose.yml
curl -sSL https://raw.githubusercontent.com/toptoppy/toplog/v1.8.4/Caddyfile -o Caddyfile
```

### 3. Create the production environment file
Create `.env` on the server. `docker-compose.prod.yml` reads this file:
```ini
BASE_DOMAIN=yourdomain.com
CONSOLE_DOMAIN=console.yourdomain.com

DB_USER=toplog_admin
DB_PASSWORD=<GENERATE_STRONG_RANDOM_PASSWORD>
DB_NAME=toplog

JWT_SECRET=<GENERATE_SECURE_64_CHAR_HEX_STRING>
JWT_ISSUER=toplog-backend
JWT_AUDIENCE=toplog-console

TOPLOG_VERSION=1.8.4

# Optional OpenRouter or OpenAI API key for AI features
OPENROUTER_API_KEY=
```

Generate the password and JWT secret with `openssl rand -hex 32`.

### 4. Pull images and start the production stack
```bash
docker compose pull
docker compose up -d
docker compose ps
```

All four containers (`toplog-caddy`, `toplog-console`, `toplog-backend`, `toplog-postgres`) should be `Up`.

---

## Troubleshooting and FAQs

### Q1: `http://tech.localhost` returns 404 Not Found
* **Cause**: `/etc/hosts` is missing the hostname, or the request has no `Host` header.
* **Fix**: Confirm `/etc/hosts` contains `127.0.0.1 tech.localhost`, then test:
  ```bash
  curl -i -H "Host: tech.localhost" http://localhost:8080/
  ```
  If `BACKEND_HOST_PORT` is set, use that host port instead of 8080.

### Q2: Caddy does not issue a TLS certificate for a custom domain
* **Cause**: DNS does not point at the server yet, or `/api/internal/check-domain` rejected the request.
* **Fix**:
  1. Check that the blog domain is verified (`domain_dns_status = 'VERIFIED'`).
  2. Call the check endpoint:
     ```bash
     curl -i "http://localhost:8080/api/internal/check-domain?domain=yourdomain.com"
     ```
     If `BACKEND_HOST_PORT` is set, use that host port instead of 8080.
     If it returns `200 OK`, Caddy can issue a certificate on the next HTTPS request to port 443.

### Q3: Reset a forgotten admin password
* **Fix**: Generate a new BCrypt hash and update the database through Docker:
  ```bash
  # Example password: password123
  NEW_HASH='$2a$12$IRtxFEz6WBvgVf9o/ZRDleLBg7MaJV7XLXPaGhjbDtdoUOTZFsK4O'
  docker compose exec db psql -U postgres -d blogdb -c \
    "UPDATE users SET password_hash = '$NEW_HASH' WHERE email = 'admin@example.com';"
  ```

### Q4: Read container logs
```bash
# Follow logs for every service
docker compose logs -f

# Backend only
docker compose logs -f backend

# Caddy only
docker compose logs -f caddy
```

---

*This document is current for **TopLog v1.8.4**.*
