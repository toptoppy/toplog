# Align publish checklist rows to the Studio spacing scale

Written against: `66d6ab0c5d1d4a31955e799dcc88818b3af36e27` plus the existing working-tree changes.

**Status:** Implementation is present in this worktree: the check stack and rows use the documented 8px spacing step. Automated console tests and the production build pass. Responsive visual acceptance remains pending because a browser was unavailable.

## Evidence chain

- Surface: The main checks in the panel opened from “Publish checklist” on `/blogs/[blogId]/posts/[postId]`.
- Problem at audit time: `PublishChecklistPopover` rendered the check stack with `space-y-2.5` (10px). Each row used `gap-2.5` (10px) and `p-1.5` (6px); its label group used `gap-1.5` (6px).
- Design evidence: `docs/CONSOLE_UI_UX_PLAN.md:28` specifies 4px spacing increments. The existing icon-to-text gap in the same row already uses the 8px `gap-2` step.
- Owner: `console/src/components/posts/PublishChecklistPopover.tsx:137–163`, rendered by `console/src/app/blogs/[blogId]/posts/[postId]/page.tsx:752–770`.
- Scope and affected surfaces: Main checklist rows, including rows with an action.
- Uncertainty: Responsive fit was not rendered during the audit.

## Design decision

Use the existing 8px spacing step for the check stack and its row boxes.

## Reuse

- Reuse `space-y-2`, `gap-2`, and `p-2` on the existing Card and row composition.

## Changes

1. `console/src/components/posts/PublishChecklistPopover.tsx`
   - Implemented: Set `space-y-2` on the main checks stack, `gap-2 p-2` on each row, and `gap-2` on the label group. Retained the current `gap-2` between icon and text.
   - Preserve: Row order, icon alignment nudge, optional action, and Thai advisory section.
   - Verify: At 320px and a desktop viewport, open a checklist with long descriptions and an action such as “Upload cover”. Check wrapping and compare row padding and gaps in both themes.

## Scope

- Inherit: Main check rows for all supported post languages.
- Verify: Rows with and without an action.
- Exclude: Popover placement, Thai advisory spacing, and validation rules.

## Validation

- Product: Checklist actions still behave as before.
- Interface: Confirm 8px spacing on the specified row elements and no clipping introduced by the change.
- System: No new spacing token or component.
- Repository: `npm test`, `npx tsc --noEmit`, `npm run build`, and `git diff --check` pass. The 320px and desktop browser checks remain outstanding.

## Stop conditions

- If the existing popover placement prevents verifying the row change at 320px, record the placement issue separately.

## Design documentation

- No update needed; the spacing rule already exists.
