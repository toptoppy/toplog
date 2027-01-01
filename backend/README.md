# TopLog backend (Kotlin + Ktor)

[English](README.md) | [ไทย](README.th.md)

Modern, high-performance blogging engine and multi-tenant headless CMS built with **Java 21**, **Kotlin 2.5**, **Ktor 3.6**, **Flyway 13**, and **PostgreSQL 18**.

## Architecture & Features

- **Multi-Tenant / Multi-Blog**: Host unlimited blogs with custom subdomains or custom domains.
- **Variant i18n Architecture**: Base `Post` containers with locale-specific `PostVariant` content (TipTap rich-text JSON + pre-rendered HTML).
- **Dynamic Theming with Pebble**: Twig/Jinja-compatible JVM templating engine with sandboxed execution.
- **Automatic Custom Domains**: Includes `/api/internal/check-domain` hook for **Caddy On-Demand TLS**.
- **Auth & Security**: JWT-based session tokens with BCrypt password hashing.
- **Media Uploads**: Local volume storage for uploaded assets.
- **Syndication & SEO**: Automatic Atom/RSS feeds (`/feed.atom`), XML sitemaps (`/sitemap.xml`), and OpenGraph metadata.

---

## Getting Started

### Prerequisites

- Java 21+
- PostgreSQL 18+

### Local Setup

1. **Start PostgreSQL**:
   ```bash
   docker run --name toplog-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=blogdb -p 5432:5432 -d postgres:18-alpine
   ```
   If host port 5432 is already taken, publish another host port and point `DATABASE_URL` at that port.

2. **Run the Application**:
   ```bash
   ./gradlew run
   ```
   Flyway will automatically apply database migrations on startup. The backend listens on port 8080. Set `PORT` when 8080 is already taken, and point `DATABASE_URL` at the published PostgreSQL host port.

3. **Verify Health**:
   ```bash
   curl http://localhost:8080/health
   # Returns: {"status": "UP"}
   ```
   If `PORT` is set, use that port in the health check.

---

## API Overview

### 1. Authentication (`/api/auth`)
- `POST /api/auth/register` - Create an author account (`{ email, password, name }`)
- `POST /api/auth/login` - Authenticate and obtain JWT (`{ email, password }`)
- `GET /api/auth/me` - Current authenticated user profile (Bearer token)

### 2. Console Management (`/api/console`)
- `GET /api/console/blogs` - List user's blogs
- `POST /api/console/blogs` - Create a new blog (`{ subdomain, title, defaultLanguage }`). `defaultLanguage` is `en` or `th`.
- `GET /api/console/blogs/{blogId}/posts` - List posts (supports `?language=en&status=PUBLISHED&isPage=false`)
- `POST /api/console/blogs/{blogId}/posts` - Create post with initial language variant
- `PUT /api/console/blogs/{blogId}/posts/{postId}/variants/{lang}` - Update/create localized variant (TipTap JSON & HTML). `{lang}` is `en` or `th`.
- `POST /api/console/blogs/{blogId}/media` - Upload image/asset (multipart)

### 3. Public Blog Delivery Engine
- `GET /` - Blog homepage (renders theme `index.pebble`)
- `GET /{slug}` - Post or page (renders theme `post.pebble`)
- `GET /tag/{slug}` - Tag archive (renders theme `tag.pebble`)
- `GET /feed.atom` - Atom RSS feed
- `GET /sitemap.xml` - XML sitemap
- `GET /assets/{file}` - Theme static assets (CSS, images, JS)
