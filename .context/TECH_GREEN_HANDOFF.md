# Context Handoff: TopLog Console — Tech Green Dark Mode Modern Overhaul

> **Context status:** Historical snapshot, not the active UI specification. The Tech Green direction and version/branch state below are superseded for current console work by `docs/CONSOLE_UI_UX_PLAN.md`; use that plan’s warm-paper editorial direction and current implementation notes.

## 1. Objective
Transform the TopLog Console web interface (`console/`) into a **Tech Green Dark Mode Modern** design system: a modern, analytical, technical, and premium interface featuring matte-black surfaces, emerald signal accents, mono system labeling, framed dashboard cards, and restrained glow.

---

## 2. Design System Specification (`tech-green-dark-mode-modern`)

### Core Visual Language:
- **Base Surfaces**: Built on a black / near-black base (e.g., `#090a0f`, `#0d1117`, `#050508`) with subtle tonal separation between page background, sidebars, panels, and elevated card surfaces.
- **Signal Color (Tech Green / Emerald)**: Emerald, mint, or controlled tech-green accents (`#10b981`, `#059669`, `#34d399`) used intentionally as primary signal indicators for active navigation, status chips, live indicators, focused borders, and data highlights.
- **Technical Framing & Instrumentation**:
  - Faint 1px structural grid lines and border dividers (`border-emerald-500/10` or `border-zinc-800`).
  - Corner brackets, tick marks, and subtle framing marks.
  - Monospace utility labels (`font-mono text-[10px] uppercase tracking-wider text-emerald-400/80` or `text-zinc-500`) for system IDs, status badges, version markers, and timestamps.
- **Cards & Containers**:
  - Dark glass or matte shells with fine 1px borders (`border-zinc-800 hover:border-emerald-500/30`).
  - Soft, localized inner/outer emerald glow (`shadow-[0_0_20px_rgba(16,185,129,0.06)]`).
  - Clean gutters, consistent padding, and segmented data surfaces.
- **Typography & Motion**:
  - High-contrast clean sans-serif for primary titles and content body.
  - Paired with crisp monospace text for telemetry, badges, codes, and metadata.
  - Subtle micro-interactions: slight border brightening on hover, smooth tab transitions, quiet glow shifts.
- **Anti-patterns to Avoid**:
  - Do NOT create neon cyberpunk or blinding green washes.
  - Do NOT leave flat, unlayered pure black with no surface hierarchy.
  - Avoid generic SaaS cards that lack technical framing.

---

## 3. Project Architecture & Codebase Map

### Repository Structure:
- `console/`: Next.js 16 (App Router), React 19, Tailwind CSS v4, Lucide React icons, Astryx design tokens.
- `backend/`: Kotlin 2.1, Ktor 3.0, Exposed ORM, PostgreSQL, Dockerized.
- `blog/`: Public blog frontend rendering SSR/SSG.

### Key Console Files:
- Global Styles & Design Tokens: `console/src/app/globals.css`
- App Shell & Navigation Layout: `console/src/app/blogs/[blogId]/layout.tsx`
- Dashboard Overview: `console/src/app/blogs/[blogId]/page.tsx`
- Posts Management: `console/src/app/blogs/[blogId]/posts/page.tsx`
- Post Editor (TipTap): `console/src/app/blogs/[blogId]/posts/[postId]/page.tsx` & `posts/new/page.tsx`
- Content Importer (Markdown / WordPress): `console/src/app/blogs/[blogId]/import/page.tsx`
- Media Assets: `console/src/app/blogs/[blogId]/media/page.tsx`
- Analytics: `console/src/app/blogs/[blogId]/analytics/page.tsx`
- Subscribers & Newsletters: `console/src/app/blogs/[blogId]/subscribers/page.tsx`
- Team & Settings: `console/src/app/blogs/[blogId]/team/page.tsx`, `settings/page.tsx`

---

## 4. Current State & Recent Accomplishments
- **Version**: `v1.6.0` was recently released and deployed to production VPS.
- **Dual Language**: Fully supports localized content (`th` / `en`) with multi-variant post support.
- **Markdown Importer**: Fully operational for `.md` files and `.zip` bundles with YAML frontmatter parsing.
- **Branch**: Currently on `main` branch, working tree is clean.

---

## 5. Immediate Next Steps for OpenCode
1. Inspect `console/src/app/globals.css` and `console/src/app/blogs/[blogId]/layout.tsx`.
2. Define the Tech Green Dark Mode Modern CSS variables / Tailwind tokens (backgrounds, borders, emerald signal accents, mono utility typography).
3. Modernize the sidebar navigation, header status bar, and dashboard cards with technical framing, subtle corner brackets, and emerald signal indicators.
4. Verify using `npm run build` or `npm run dev` in `console/`.
