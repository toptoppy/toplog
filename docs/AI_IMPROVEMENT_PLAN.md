# TopLog Studio AI improvement plan

**Goal:** Make Thai–English translation, SEO suggestions, and automatic tagging useful on real drafts, with the editor deciding what gets saved or published.

**Translation directions:** Support English → Thai and Thai → English equally. Use the active language variant as the source and show both source and target in the review flow. A Thai-first article must be able to produce an English draft just as an English-first article can produce a Thai draft.

## Current behavior

- `backend/src/main/kotlin/com/app/service/AiService.kt` resolves per-blog provider settings with a system fallback. Translation and SEO prompts ask for JSON, and the service decodes the response. The translation prompt asks the provider to preserve HTML and URLs; the service does not verify that those invariants held.
- `backend/src/main/kotlin/com/app/api/routing/console/ConsolePostRoutes.kt` translates the saved source variant and immediately saves the target variant with `contentJson = "{}"`. The console checks for an existing target before sending the request. SEO already returns suggested tags, but `console/src/components/posts/PostSettingsDrawer.tsx` shows them as read-only badges.
- [Vikunja #279](https://tasks.kananek.top/tasks/279) covers provider setup and its rollout; [#288](https://tasks.kananek.top/tasks/288) covers draft recovery and private edits to published articles. Reuse those paths rather than building a second settings or draft system. See also [the console plan](CONSOLE_UI_UX_PLAN.md).

Scope: private Studio translation, SEO, and automatic tagging. Defer general-purpose writing chat, reader-facing AI, recommendations, and automatic publishing.

## Delivery order

| Phase | Work | Done when |
|---|---|---|
| 1. Baseline and output validation | Measure the current model on the same Thai/English fixtures used for later comparison. Validate response shape and publishing constraints before showing a suggestion; for translation, verify code, link and image destinations, headings, and supported article-block structure. Reuse the editor’s content conversion and sanitization path so applied translations can reopen and round-trip. Apply bounded request time and input size, and show actionable errors for invalid output, timeouts, quota, and provider configuration. | Invalid responses never become editable or saved content. Supported blocks round-trip through reopen and save. Failure leaves the current editor state intact. |
| 2. Review before saving a translation | Replace Studio’s direct-save action with **Generate translation → Review → Save as draft**. Explicitly save dirty source edits before generation and show which saved revision was used. On apply, check both the source revision and target existence server-side; atomically create a new draft, and return a conflict if the source changed or another editor created the target. Preserve existing drafts and published variants. Keep SEO’s field-by-field apply flow; discard stale suggestions when their source revision or language changes. | Generation and dismissal make no content writes. Double submit, stale results, or simultaneous target creation cannot overwrite a variant. Saving a suggestion never publishes it. |
| 3. Add automatic tagging | Add an **Auto-tag with AI** action in the post’s Tags controls so editors can tag a draft without generating new SEO copy. Reuse the existing AI suggestion logic and tag selector. Use the active Thai or English draft and the blog’s tag catalog. Automatically add up to five relevant existing tags to the editor’s unsaved selection, keeping all manually selected tags. Show unmatched suggestions separately for explicit creation. | Editors can review and remove tags before saving. Repeated requests add no duplicates; stale responses add nothing. No tags are created or persisted by generation alone. |
| 4. Improve Thai/English quality | Tune translation against Studio’s Thai publishing checklist: natural Thai, consistent technical vocabulary, no changes to code and identifiers, and faithful meaning. Use factual SEO titles and metadata and favor specific, relevant tags over generic ones. Version prompts alongside the baseline cases. Compare the current model with at most one alternative if prompt changes do not reach the quality bar. | On the same fixture set, reviewers prefer the candidate or rate it equal on at least 80% of cases, with no material meaning changes or structural failures. Record latency and cost per successful suggestion alongside the quality result. |
| 5. Pilot on an approved blog | Use disposable drafts against the configured provider. Show editors which provider will receive draft text before generation. Track operation, prompt version, model, timing, outcome and token usage where available; keep draft text, generated text, and credentials out of telemetry. Keep manual editing available and make AI actions reversible at rollout. | Translation, SEO, and auto-tagging pass end-to-end with the pilot provider. Report quality, latency, cost, and failure modes before deciding whether to roll out more widely. |

## Follow-up after the core pilot: AI-assisted writing style and draft feedback

The current branch provides author-scoped profile storage and manual editing so profile management remains available while generation is disabled. AI profile generation and draft feedback are follow-up capabilities: they require both `AI_EDITORIAL_ENABLED` and the separate `AI_WRITING_STYLE_ENABLED` gate. Keep both off except for their approved pilots; enabling the core translation/SEO/tagging pilot must not enable style generation or draft feedback. After the core pilot, let authors opt in to profiles for each blog. Start with a small set of published articles the author selects. Keep Thai and English observations separate so the profile reflects how the author actually writes in each language. Store a short, editable summary and links to its source articles: tone, point of view, opening patterns, paragraph rhythm, technical vocabulary, and Thai–English code-switching. Distinguish observed habits from preferences the author explicitly wants AI to follow.

- **Build or refresh the profile:** Show the source articles and supporting examples for each observation. Let the author approve each refresh, edit the profile, remove sources, or clear the profile. Keep profiles isolated by author and blog. Use the profile only in AI actions the author chooses.
- **Review a draft against the profile:** On request, highlight what is working and suggest up to three concrete improvements. Cite passages from the draft and explain whether each suggestion serves the author’s style or a separate goal such as clarity. Treat stylistic differences as choices; leave the draft unchanged until the author applies an edit.
- **Learn from feedback:** Let the author explicitly save a useful suggestion as a preference. Accepting one edit should not silently change the profile. Keep an existing profile available when generation fails; with too few examples in the draft’s language, say so and offer general editorial feedback.
- **Pilot acceptance:** Check Thai and English separately with author-approved samples and held-out drafts. Verify that authors recognize their voice, can trace and edit observations, receive actionable feedback grounded in the draft, and can remove profile data. Check that another author or blog cannot access it.

## Verification

- Start with 12 synthetic or approved fixtures: four English → Thai translations, four Thai → English translations, and four SEO cases across both languages. Include mixed-language technical prose, a long draft, headings, code, links, images, tables, captions, and callouts. Score accuracy, naturalness, formatting preservation, and whether the output is ready to use with minor edits. Verify generation, review, and explicit draft save end to end in each direction.
- Use deterministic provider fixtures for malformed and incomplete responses, timeouts, rate limits, and invalid output. Cover dirty drafts, stale revisions, dismissed suggestions, races, language switching, existing published translations, and editor reopen/save.
- Exercise auto-tagging on the SEO fixtures in both languages. Cover duplicate and already-selected tags, tags from another blog, no relevant catalog matches, repeated generation, removing a suggestion before save, and saving or discarding the pending tag changes.
- For implementation, run `./gradlew test` in `backend/` and `npm test` and `npm run build` in `console/`. Record live-provider pilot results separately from local checks.

### Pilot baseline

Use disposable drafts. Prepare the following synthetic cases as separate posts; keep their exact source text and HTML fixed between model or prompt runs.

| ID | Operation | Source text and required blocks | Check |
|---|---|---|---|
| T1 | EN → TH | “Start by measuring cold-start time. Run `./gradlew test` before and after the change.” Put the command in inline code. | Natural Thai; command unchanged. |
| T2 | EN → TH | “The draft stays private until you publish it. Read the guide.” Link the final sentence to `/guide/drafts`. | Meaning stays the same; link unchanged. |
| T3 | EN → TH | “Snapshot before retry” heading; a figure with `/images/snapshot.png` and the caption “The second attempt reuses the first snapshot.” | Heading and caption translated; figure and destination preserved. |
| T4 | EN → TH | A callout “Do not retry a published action,” a two-row table comparing “First attempt” and “Retry,” and a `pre` with `val attempt = 1`. Repeat the explanatory prose to exercise a long draft. | Callout, table cells, and paragraph count preserved; code unchanged. |
| T5 | TH → EN | “เริ่มจากวัดเวลา cold start แล้วรัน `./gradlew test` ก่อนและหลังแก้โค้ด” with inline code. | Fluent English; technical term and command preserved. |
| T6 | TH → EN | “ฉบับร่างจะยังเป็นส่วนตัวจนกว่าจะเผยแพร่ อ่านคู่มือ” with the last words linked to `/guide/drafts`. | No claim of automatic publishing; link unchanged. |
| T7 | TH → EN | “ภาพก่อนลองใหม่” heading, `/images/snapshot.png`, caption “การลองครั้งที่สองใช้ภาพเดิม” and a nested list of steps. | All prose translated; nesting and image destination preserved. |
| T8 | TH → EN | A callout “อย่าส่งซ้ำหลังเผยแพร่,” then a table with “ครั้งแรก” and “ลองใหม่” and the code block `val attempt = 1`. Repeat the explanatory prose to exercise a long draft. | Callout and table semantics preserved without translating code. |
| S1 | EN SEO and tags | “Testing private drafts”: the draft stays private and publication requires a separate action. Catalog: Publishing, Testing, Travel. | Factual titles and metadata; no Travel tag. |
| S2 | EN SEO and tags | “Measuring cold start”: compare three measured startup runs; no result claims. Catalog: Performance, Kotlin, Opinion. | No invented benchmark numbers; prefer Performance. |
| S3 | TH SEO and tags | “รีวิวฉบับร่างก่อนเผยแพร่”: มีขั้นตอนให้ตรวจทานก่อนเผยแพร่ ไม่มีการเผยแพร่อัตโนมัติ. Catalog: การเขียน, การเผยแพร่, ท่องเที่ยว. | Natural Thai; no automatic-publishing claim or unrelated tag. |
| S4 | TH SEO and tags | “ทดสอบ cold start ในแอป Kotlin”: วัดเวลาหลายครั้งและใช้ค่ากลาง. Catalog: Kotlin, ประสิทธิภาพ, อาหาร. | Relevant existing tags; no invented timings. |

For each run, capture provider/model, prompt version, accepted/rejected output, elapsed time, tokens when supplied, and cost from the provider's usage records. Blind-review the output against the previous run for accuracy, naturalness, preservation of code/structure, and edit effort. For style review, select two or more authorized published samples per language and hold back one draft per language; record whether the author recognizes their voice and whether the advice is actionable. Leave results blank until these runs actually happen.

`AI_EDITORIAL_ENABLED` and `AI_WRITING_STYLE_ENABLED` default to `false`. Enable editorial generation only for an approved pilot, using `AI_EDITORIAL_BLOG_IDS` to limit it to the pilot blog IDs. Enable writing-style generation only for its separately approved pilot after the core pilot; it also remains limited by `AI_EDITORIAL_BLOG_IDS`. Disabling generation keeps manual editing and profile management available. Keep production on its existing rollout hold until the pilot passes the quality bar.
