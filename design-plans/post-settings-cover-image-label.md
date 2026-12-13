# Make the cover-image label match Studio form typography

Written against: `66d6ab0c5d1d4a31955e799dcc88818b3af36e27` plus the existing working-tree changes.

**Status:** Implementation is present in this worktree: the visible label is sentence case and uses the shared 14px Studio text style. Automated console tests and the production build pass. Visual acceptance in both themes remains pending because a browser was unavailable.

## Evidence chain

- Surface: Cover image field in the Post settings drawer on `/blogs/[blogId]/posts/[postId]`.
- Problem at audit time: The visible “Featured Cover Image” label was rendered as 11px uppercase monospaced text with wide tracking.
- Design evidence: `docs/CONSOLE_UI_UX_PLAN.md:18` explicitly names this drawer and calls for sentence case, readable color, 14–16px control text, and monospace reserved for IDs and timestamps.
- Owner: `console/src/components/posts/PostSettingsDrawer.tsx:158–188`, rendered by `console/src/app/blogs/[blogId]/posts/[postId]/page.tsx:979`.
- Scope and affected surfaces: Visible cover-image field label in the drawer.
- Uncertainty: Appearance has not been visually verified.

## Design decision

Display “Featured cover image” at 14px in the inherited Studio UI font, with normal tracking and the console ink color.

## Reuse

- Use the existing `text-sm`, `font-medium`, and `text-console-ink` utilities. The Studio UI font is inherited from the root layout and global theme styles.

## Changes

1. `console/src/components/posts/PostSettingsDrawer.tsx`
   - Implemented: Set the visible label text to “Featured cover image” and replaced its 11px, monospace, uppercase, tracked, muted styling with `text-sm font-medium text-console-ink`. Kept its block layout and existing bottom margin.
   - Preserve: The separate URL input label, controls, preview, and upload behavior.
   - Verify: Open Post settings with and without a cover image. Confirm the visible label is sentence case and 14px in both Light and Dark.

## Scope

- Inherit: Cover-image field in every existing-post settings drawer.
- Verify: Desktop side-by-side drawer and narrow stacked layout.
- Exclude: Other drawer fields and image upload logic.

## Validation

- Product: Cover-image URL and upload controls still work.
- Interface: Check the label’s computed font size, font family, and color in both modes.
- System: Verify the label uses shared utilities rather than a local font or color.
- Repository: `npm test`, `npx tsc --noEmit`, `npm run build`, and `git diff --check` pass. The light/dark visual check remains outstanding.

## Stop conditions

- Recheck ownership if the cover-image field moves to a shared component.

## Design documentation

- No update needed; the typography rule already exists.
