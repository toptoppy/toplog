# Align the Studio theme picker and shell with Toppy Personal Web

Written against: `66d6ab0c5d1d4a31955e799dcc88818b3af36e27` (working tree was already modified)

**Status:** The grouped theme model and shell changes are present in this worktree. Automated console tests and the production build pass. Browser acceptance for keyboard use, responsive fit, and representative light/dark surfaces remains pending.

## Evidence chain

- Surface: TopLog Studio blog workspace shell, especially the desktop header and its theme controls (`/blogs/[blogId]/*`).
- Problem at audit time: The shell presented palette and color mode as separate native selects, while Toppy Personal Web presents one grouped theme menu with System, Light, and Dark choices. The shell also had off-grid 10px gaps and mixed icon sizes; the breadcrumb said “New Post” while its action said “New post”.
- Design evidence: `toppy-personal-web/DESIGN.md` documents Field Guide light and Night Trail dark tokens. `toppy-personal-web/src/components/ThemeProvider.tsx` models a `system | palette` choice and maps system to Field Guide/Night Trail. `toppy-personal-web/src/components/ThemeToggle.tsx` groups palette choices and marks the selected choice. The TopLog direction in `docs/CONSOLE_UI_UX_PLAN.md` asks for 4px spacing increments and the warm-paper/matte-obsidian world. The requested `unslop` skill calls for one icon size and sentence case.
- Owner: `console/src/components/theme/ConsoleThemeProvider.tsx`, `console/src/components/theme/ConsoleThemePicker.tsx`, and `console/src/app/blogs/[blogId]/layout.tsx`.
- Scope and affected surfaces: The theme control in the blog workspace header and shared blog shell across its routes. Theme preferences are global, so verify unauthenticated and top-level console pages also resolve their surfaces correctly.
- Uncertainty: No rendered screenshot was available during this source audit. Confirm dropdown density, responsive fit, dark-mode contrast, and all legacy surfaces in a browser before accepting.

## Design decision

Replace the two independent selects with one grouped theme menu following Toppy Personal Web’s selection model. Offer System, the existing light palettes, and a Night Trail dark palette; System resolves to Field Guide or Night Trail from the OS preference. Keep the existing TopLog palette names and browser preference, migrating stored selections so users do not lose their choice. Quiet the surrounding shell with a 4px spacing rhythm, consistent 16px/1.5-stroke icons, and sentence-case copy.

## Reuse

- Reuse the console tokens (`--console-paper`, `--console-panel`, `--console-ink`, `--console-muted`, `--console-line`, `--console-accent`, `--console-selection`) and `ConsoleThemeProvider`.
- Reuse the existing Astryx `DropdownMenu` and `IconButton` pattern, if the installed TopLog package exposes the same component entry points; do not add a second menu primitive or dependency.
- Exemplar: `toppy-personal-web/src/components/ThemeToggle.tsx`; palette tokens: `toppy-personal-web/src/app/globals.css`.

## Changes

1. `console/src/components/theme/ConsoleThemeProvider.tsx`
   - Change: Model the selected theme as `system` or a palette ID. Add Night Trail with the reference palette tokens, and make System resolve to Field Guide or Night Trail. Listen for OS color-scheme changes only while System is selected.
   - Preserve: Existing light palette IDs, keyboard/browser storage resilience, Astryx token application, and existing users’ preference. Migrate the current `toplog-console-theme` plus `toplog-console-mode` values to the new selection; a saved dark mode maps to Night Trail.
   - Verify: A saved palette survives reload; System follows the current OS setting and subsequent changes; legacy stored preferences map to the expected result.

2. `console/src/components/theme/ConsoleThemePicker.tsx` and `console/src/app/blogs/[blogId]/layout.tsx`
   - Change: Replace the two selects with one accessible, grouped menu: System first, then Light and Dark sections, with a checkmark on the selected item and a concise trigger label. Keep the picker in the existing header action group.
   - Preserve: Existing palette choices, selected-state feedback, keyboard operation, and all other header actions.
   - Verify: Open, navigate, select, and dismiss the menu by keyboard and pointer; check that it fits at narrow and desktop widths without covering the primary action.

3. `console/src/app/blogs/[blogId]/layout.tsx` and `console/src/components/theme/ConsoleThemePicker.tsx`
   - Change: Replace shell spacing values that break the documented 4px rhythm (including 10px `gap-2.5` / `px-2.5` and 6px `gap-1.5`) with consistent 4px multiples. Standardize shell icons to 16px with 1.5px stroke, including breadcrumb chevrons and the New post icon.
   - Preserve: Current sidebar width, responsive breakpoints, target sizes, and navigation hierarchy.
   - Verify: Compare sidebar row alignment and header action spacing at mobile and desktop widths.

4. `console/src/app/blogs/[blogId]/layout.tsx`
   - Change: Use “New post” in the breadcrumb, matching the action label and sentence case.
   - Preserve: Route and action behavior.
   - Verify: Both labels use identical casing on the new-post route.

5. `console/src/app/layout.tsx` and `console/src/app/globals.css`
   - Change: If needed for System mode, apply the saved/resolved theme before first paint using the same root-token owner; keep light/dark values aligned to the reference palette definitions.
   - Preserve: The existing editor, dialogs, status colors, and user-selected explicit Light/Dark behavior.
   - Verify: Reloading in both OS color schemes does not flash the opposite theme; check representative editor, modal, table, form, and status states.

## Scope

- Inherit: Blog workspace routes using `console/src/app/blogs/[blogId]/layout.tsx`.
- Verify: `/blogs`, `/login`, `/register`, `/accept-invite`, and `/users`, because the preference and tokens are document-wide.
- Exclude: Public blog themes, the personal website itself, new color palettes beyond the existing light set plus Night Trail, dashboard/content redesign, and production deployment.

## Validation

- Product: Change the Studio theme, navigate between blog sections, reload, and confirm the selected appearance remains correct.
- Interface: Check System/Light/Dark selection, keyboard operation, focus visibility, narrow mobile and desktop header fit, and representative dark/light editor and overlay states. Capture browser screenshots for both modes before acceptance.
- System: Confirm the existing provider remains the single theme owner; no second palette store, menu primitive, or dependency is introduced.
- Repository: `cd console && npm test` → theme migration, menu, and shell tests pass; `cd console && npm run build` → production build and type checks pass; `git diff --check` → no whitespace errors.

## Stop conditions

- Stop if the installed Astryx menu primitive cannot represent the grouped options accessibly; identify a compatible existing primitive before changing dependencies.
- Stop if the browser check finds any major console surface that cannot be made legible with the existing shared tokens without broadening the scope.

## Design documentation

- After acceptance and validation: update `docs/CONSOLE_UI_UX_PLAN.md` to record the grouped System/Light/Dark selection model, preference migration, and verified dark-mode coverage.
