# TopLog

[English](README.md) | [ไทย](README.th.md)

Self-hosted, multi-tenant blogging platform. One deployment can host many blogs on subdomains or custom domains, with a Next.js studio for authors and a Kotlin/Ktor backend that serves the public sites.

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Latest tag](https://img.shields.io/github/v/tag/toptoppy/toplog?label=version)](https://github.com/toptoppy/toplog/tags)
[![CI](https://github.com/toptoppy/toplog/actions/workflows/security.yml/badge.svg)](https://github.com/toptoppy/toplog/actions/workflows/security.yml)
[![GHCR](https://img.shields.io/badge/images-ghcr.io%2Ftoptoppy-blue)](https://github.com/toptoppy/toplog/pkgs/container/toplog-backend)

**Stack:** Java 21 · Kotlin 2.5 · Ktor 3.6 · Next.js 15 · React 19 · PostgreSQL 18 · Caddy 2

Seeded English sample blog after first boot: [http://tech.localhost](http://tech.localhost). Live deployment: [tech.blog.kananek.top](https://tech.blog.kananek.top)

Operator cookbook: [docs/COOKBOOK.md](docs/COOKBOOK.md) ([ไทย](docs/COOKBOOK_TH.md))

![Seeded English sample blog homepage](docs/screenshots/blog-home.png)

![Studio dashboard](docs/screenshots/studio-dashboard.png)

![Studio editor](docs/screenshots/studio-editor.png)

![Studio sign-in](docs/screenshots/console-login.png)

---

## Features

**Publishing**
- Multiple blogs from one install, routed by subdomain or custom domain
- Per-post language variants with independent slugs, metadata, and body
- Drafts, scheduled publishing, revision history, and rollback
- WordPress WXR and Markdown zip import
- RSS/Atom feeds, sitemaps, Open Graph tags, and generated social cards

**Studio**
- TipTap editor with Markdown shortcuts, image upload, and code blocks
- SEO preview, canonical URL overrides, tags, series, and media library
- Optional AI translation and SEO help via OpenRouter or an OpenAI-compatible API
- Team invites, comments moderation, subscribers, and newsletters
- Per-blog analytics for views and popular posts
- Signed webhooks and full-blog zip export

**Reader sites**
- Server-rendered Pebble themes
- Search, tag archives, table of contents, reading time, and comments
- Light and dark reader themes

**Operations**
- Docker Compose for local and production runs
- Caddy on-demand TLS for custom domains
- Flyway migrations on backend startup
- GitHub Actions builds `ghcr.io/toptoppy/toplog-backend` and `ghcr.io/toptoppy/toplog-console`

## Architecture

```mermaid
graph LR
    Visitor["Reader"] --> Caddy["Caddy :80 / :443"]
    Author["Author"] --> Caddy
    Caddy -->|"console host"| Console["Next.js studio :3000"]
    Caddy -->|"blog hosts"| Backend["Ktor backend :8080"]
    Console -->|"REST + JWT"| Backend
    Backend --> DB[("PostgreSQL 18")]
    Backend --> Themes["Pebble themes"]
    Backend --> Jobs["Scheduler and webhooks"]
```

Caddy sends the console hostname to the Next.js app and blog hostnames to the Ktor backend. Custom-domain certificates are issued only after the backend confirms the domain is registered.

## Quick start

Requires [Docker](https://docs.docker.com/get-docker/) and Docker Compose.

```bash
git clone https://github.com/toptoppy/toplog.git
cd toplog
cp .env.example .env.app
docker compose up -d --build
```

If host ports 5432, 8080, or 3000 are already taken, set `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT`, or `CONSOLE_HOST_PORT` in a `.env` file next to `docker-compose.yml`, or export them in the shell.

Map local hostnames if your OS does not already resolve `*.localhost`:

```text
127.0.0.1   console.localhost
127.0.0.1   tech.localhost
```

Then open:

| Surface | URL |
| --- | --- |
| Studio | [http://console.localhost](http://console.localhost) or [http://localhost:3000](http://localhost:3000) |
| Sample blog | [http://tech.localhost](http://tech.localhost) |

The first boot seeds an English sample blog and a local admin account:

- Email: `admin@example.com`
- Password: `password123`

These credentials are for local evaluation only. Change them before exposing the studio.

Optional AI keys can go in `.env.app` or a gitignored `.env.ai.local` file. See [`.env.example`](.env.example).

## Production

Published images:

- `ghcr.io/toptoppy/toplog-backend`
- `ghcr.io/toptoppy/toplog-console`

Use [`docker-compose.prod.yml`](docker-compose.prod.yml) and follow the [production deployment guide](docs/DEPLOYMENT.md) for DNS, TLS, secrets, and upgrades.

Set a strong `DB_PASSWORD` and `JWT_SECRET`, keep PostgreSQL off the public internet, and replace the seeded admin login on first use.

## Documentation

| Document | Audience |
| --- | --- |
| [Setup and configuration](docs/SETUP_GUIDE.md) ([ไทย](docs/SETUP_GUIDE.th.md)) | Local install, environment variables, domains |
| [Production deployment](docs/DEPLOYMENT.md) ([ไทย](docs/DEPLOYMENT.th.md)) | VPS hosting, GHCR images, backups |
| [Architecture](docs/ARCHITECTURE.md) ([ไทย](docs/ARCHITECTURE.th.md)) | Schema, request flow, security model |
| [Local development](DEV.md) ([ไทย](DEV.th.md)) | Run the backend and console on the host |
| [Cookbook](docs/COOKBOOK.md) ([ไทย](docs/COOKBOOK_TH.md)) | Day-to-day operator recipes |
| [Changelog](CHANGELOG.md) ([ไทย](CHANGELOG.th.md)) | Release notes |
| [Contributing](CONTRIBUTING.md) ([ไทย](CONTRIBUTING.th.md)) | How to propose changes |
| [Security](SECURITY.md) ([ไทย](SECURITY.th.md)) | Vulnerability reporting |
| [Code of Conduct](CODE_OF_CONDUCT.md) ([ไทย](CODE_OF_CONDUCT.th.md)) | Community standards |
| [Backend README](backend/README.md) ([ไทย](backend/README.th.md)) | Ktor API and local backend run |
| [Console README](console/README.md) ([ไทย](console/README.th.md)) | Next.js studio local run |

## Repository layout

```text
toplog/
├── backend/                 Kotlin + Ktor API, Flyway migrations, Pebble themes
├── console/                 Next.js studio
├── docs/                    Setup, deployment, architecture, cookbooks, screenshots
├── Caddyfile                Reverse proxy and on-demand TLS
├── docker-compose.yml       Local stack: database, backend, console, Caddy
├── docker-compose.prod.yml  Production stack using GHCR images
├── .env.example             Environment template
├── README.th.md             Thai README
├── CHANGELOG.md             Release notes
├── CHANGELOG.th.md          Release notes in Thai
├── CODE_OF_CONDUCT.md       Community standards
├── CODE_OF_CONDUCT.th.md    Community standards in Thai
├── SECURITY.md              Vulnerability reporting
├── SECURITY.th.md           Vulnerability reporting in Thai
├── CONTRIBUTING.md          Contribution notes
├── CONTRIBUTING.th.md       Contribution notes in Thai
├── DEV.md                   Host-native development
└── DEV.th.md                Host-native development in Thai
```

## Development

Native development needs JDK 21, Node.js 22, and Docker for PostgreSQL. Full steps are in [DEV.md](DEV.md).

```bash
# Backend tests and JaCoCo report
cd backend && ./gradlew test jacocoTestReport

# Console tests
cd console && npm test
```

The JaCoCo HTML report is written to `backend/build/reports/jacoco/test/html/index.html`.

## Security

Report vulnerabilities through [GitHub Security Advisories](https://github.com/toptoppy/toplog/security/advisories/new) or as described in [SECURITY.md](SECURITY.md) ([ไทย](SECURITY.th.md)). Do not open a public issue for an unpatched vulnerability.

Contribution notes are in [CONTRIBUTING.md](CONTRIBUTING.md) ([ไทย](CONTRIBUTING.th.md)). Community standards are in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) ([ไทย](CODE_OF_CONDUCT.th.md)).

## License

TopLog is licensed under the [GNU Affero General Public License v3.0](LICENSE).
