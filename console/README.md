# TopLog studio - Next.js console

[English](README.md) | [ไทย](README.th.md)

Modern, reactive author console and rich-text editing studio built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **TipTap Editor**, and **Tailwind CSS 3**.

## Features

- **Auth & Session**: Seamless login and author registration with JWT persistence.
- **Multi-Blog Management**: Create, switch, and configure multiple blogs with custom subdomains and custom domains.
- **TipTap Rich-Text Studio**:
  - Full block editor (Headings, bold/italic/code, blockquotes, lists, links, images).
  - Generates TipTap structured JSON for revisioning and pre-rendered HTML for fast SSR delivery.
- **Variant i18n Switcher**:
  - Dynamic language tabs to create and manage localized translations for the same post.
  - Granular draft/publishing workflow per translation.
- **Media Uploads**: Direct multipart image upload to the backend.
- **Taxonomy & Tags**: Create, link, and organize tags.
- **Transparent API Rewriting**: Built-in Next.js rewrites proxy `/api/*` and `/uploads/*` to the Ktor backend (`http://localhost:8080` by default), eliminating CORS issues. Set `BACKEND_API_URL` when the backend is not on that URL.

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser. If the backend is not on `http://localhost:8080`, set `BACKEND_API_URL` before `npm run dev`.
