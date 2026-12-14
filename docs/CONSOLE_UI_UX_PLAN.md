# TopLog console: readability, theme, and AI provider setup

## Direction for review

- **Product:** TopLog is the workspace where blog owners and editors draft, translate, preview, and publish posts.
- **Character:** Quiet, legible, and editorial.
- **World:** The warm paper and matte obsidian of `toppy-personal-web`, adapted for a workspace people use repeatedly.
- **Focal moment:** The draft and its preview get the largest, clearest surface; navigation and settings stay quiet.
- **Signature:** A compact publishing line pairs the post language and lifecycle state, such as `TH · Draft`, using real data from the post.

## Why the console is hard to read today

The initial audit below was based on source. See the implementation notes for subsequent browser checks.

| Where | What the source shows | Planned correction |
| --- | --- | --- |
| `console/src/app/globals.css` and `console/src/app/blogs/[blogId]/layout.tsx` | Hard-coded cool-gray canvas, near-black navigation in a light-only console, a blue–indigo blog avatar, and a pulsing dot that doesn't report a live check | Theme the shell together; flatten the avatar and remove the decorative pulse and component-library badge |
| Blog navigation, `PostSettingsDrawer.tsx`, `PublishChecklistPopover.tsx`, and `AiSettingsTab.tsx` | Important labels and helper text at 10–12px, often uppercase, low-emphasis, or monospace | Use sentence case, readable text colors, and 14–16px text for controls and instructions. Reserve smaller mono text for IDs and timestamps |
| `AiSettingsTab.tsx` | OpenRouter-specific heading, recommendations and fallback copy on a generic provider form; long URLs and model IDs truncate; a configured key is shown as “Connected” | Make effective settings readable and distinguish a saved configuration from a successful test |
| `AiService.kt` and the settings page handlers | The test accepts draft overrides, while saved runtime settings only use blog-level endpoint/model overrides when a blog key is present | Keep the existing default resolution, make the UI explicit about it, and ensure the tested settings match what will run when saved |

## Implementation order

### 1. Readability and theme foundation

Use `toppy-personal-web/DESIGN.md` and its live styles as the reference. Start with warm paper (`#F7F5EF`), white or off-white panels, stone text, and a restrained emerald accent for selection and primary actions. Use subtle dividers for grouping, stronger boundaries where needed to identify controls, and a distinct focus ring. Keep status colors meaningful and pair them with text. Use Anuphan for Thai and Latin UI text and IBM Plex Mono for technical identifiers and times, subject to the browser baseline.

Map canvas, panel, text, border, accent, focus, and status roles onto the existing console theme and shared controls. Reuse the current Astryx components and icon set rather than replacing them. Keep 4px spacing increments, with clear section spacing and aligned labels. Ship the warm light theme first; add a matte obsidian theme (`#0D0D0E`) only after hard-coded light surfaces and editor/modal states are covered. The existing light-only guard addresses a real text/surface mismatch, so a global dark-mode toggle alone is insufficient.

### 2. Pilot the shell and AI Settings

Keep existing routes and groups. Use a quiet active row in the sidebar, a compact mobile navigation treatment, and one clear page heading. In Settings → AI provider:

1. Show the effective configuration: **System default** or **Blog override**, with its actual endpoint, model, and key availability. Use **Configured** for saved settings, **Test passed** for the specific input that passed, and **Couldn’t test** if status could not be fetched. Keep long values readable.
2. Use one form with **Provider**, **API base URL**, **Model ID**, and **API key**. Put **Custom (OpenAI-compatible)** alongside optional presets. Presets fill editable values; a model ID can be entered directly without requiring discovery. Explain that the base URL is the provider’s API root, such as `https://api.example.com/v1`; TopLog appends `/chat/completions` to that root and does not assume every provider uses the same path prefix.
3. Offer **Test connection**, **Save settings**, and a secondary **Use system default** action with a clear confirmation. Test with a synthetic prompt. Test results apply to the tested values and become stale on edit. Make failure messages actionable for bad credentials, wrong URL or model, rate limits, timeouts, and unsupported responses.
4. Treat credentials as write-only in the console, with a separate saved-key indicator. A model-only edit at the same approved provider can retain its existing key. When switching providers, require a key for that provider under the existing authenticated contract; don't silently send a stored or system key to a different endpoint. Restoring defaults clears the blog override as a unit.

Reuse the current authenticated TopLog status, test, and save endpoints and the server-side [Chat Completions contract](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create). The current service already sends `model` and `messages` with Bearer auth and reads `choices[0].message.content`. Scope server changes to aligning test/save resolution and returning safe, actionable errors. Verify whether the existing fixed `temperature` and attribution headers work with the intended providers before making broader compatibility claims. A passing connection test verifies a response, not the quality or structured output of translation and SEO.

### 3. Apply the same system to Posts and the editor

- **Posts list:** Emphasize the title and the primary action, then status, language, and date. Give filters clear labels and provide an empty state that distinguishes no posts from no matches.
- **Editor and preview:** Give the draft a readable line length, start body text at 18px with generous line height, and validate mixed Thai/English wrapping and formatting. Make save state, preview, and publish easy to tell apart. Bring the publish checklist, SEO drawer, and translation dialog onto the same type and spacing scale.
- Carry the tested components to other console pages in a follow-up pass. Keep public reader presentation and `toppy-personal-web` outside the implementation scope. Shared theme templates may receive preview-only safety guards, but their normal public output must remain unchanged.

## Acceptance and rollout

- Establish before/after screenshots for the sidebar, AI Settings, Posts, and an existing draft with mixed Thai/English content. Check 320px, a laptop viewport, and 200% zoom; verify keyboard flow, visible focus, reduced motion, and no page-level horizontal overflow. Check both palettes before offering both.
- Measure rendered contrast: at least 4.5:1 for normal text, 3:1 for large text and applicable control/state indicators. Verify loading, empty, error, and saved states without relying on color alone.
- Exercise system defaults, a saved override, preset-to-custom edits, test-success followed by an edit, save/reload, and reset. Mock invalid key, invalid endpoint/model, rate limit, timeout, and unsupported response. On an approved environment, verify a custom OpenAI-compatible endpoint and run one translation and one SEO generation using a disposable draft.
- Run `npm test`, `npm run lint`, and `npm run build` in `console/`, plus focused backend tests if provider resolution changes. Keep production deployment behind the existing rollout hold.

**First review:** Approve the warm-light shell and AI Settings pilot before applying the patterns across the console. Dark mode follows once it can be verified end to end.

## Implementation notes — 2026-12-11

- Implemented the warm-light shell, shared fonts and surfaces, AI Settings, Posts list readability, and edit/preview typography. The console's selected color mode is independent of the OS preference.
- Added a Studio theme picker inspired by `toppy-personal-web`: seven light palettes plus an Obsidian dark mode, applied through shared console/Astryx tokens and remembered in browser storage. Existing neutral utility classes and fixed page canvases are bridged to dark surfaces so older screens remain legible.
- AI Settings accepts an HTTPS OpenAI-compatible API root and model, distinguishes saved configuration from a tested connection, and requires a new key when changing endpoints. `Use system default` clears the blog override. Backend tests cover Chat Completions against a local fixture and reject switching endpoints with a previously saved key.
- `npm test` (109 passed, 2 skipped), `npm run build`, and `./gradlew test` passed. `npm run lint` prompted for a first-time ESLint configuration, which was left unchanged.
- Chrome checks with mock console API data passed for Settings at 1280px, 390px, and 320px, keyboard navigation, test/save/reset, and a mixed Thai/English draft and preview. Production, real external provider calls, and full dark-mode coverage are pending.
