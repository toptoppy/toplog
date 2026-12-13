# Give the publish checklist one name

Written against: `66d6ab0c5d1d4a31955e799dcc88818b3af36e27` plus the existing working-tree changes.

**Status:** Implementation is present in this worktree: the trigger and panel both say “Publish checklist”. Automated console tests and the production build pass. Visual acceptance in both themes remains pending because a browser was unavailable.

## Evidence chain

- Surface: Existing-post editor at `/blogs/[blogId]/posts/[postId]`.
- Problem at audit time: The editor opened `PublishChecklistPopover` from a button labeled “Publish checklist” (`console/src/app/blogs/[blogId]/posts/[postId]/page.tsx:741–770`); the component rendered “Pre-Flight Checklist” as its title.
- Design evidence: These are two names for the same panel in one flow. The existing visible button provides the wording.
- Owner: `console/src/components/posts/PublishChecklistPopover.tsx:133`.
- Scope and affected surfaces: Checklist panel title in the existing-post editor.
- Uncertainty: The audit was source-only.

## Design decision

Match the panel title to its trigger: “Publish checklist”.

## Reuse

- Keep the existing panel title element and styling. Use the visible trigger label in the editor route as the wording reference.

## Changes

1. `console/src/components/posts/PublishChecklistPopover.tsx`
   - Implemented: Replaced the visible title “Pre-Flight Checklist” with “Publish checklist”.
   - Preserve: Checks, summary, publishing behavior, and trigger.
   - Verify: Opening the checklist shows the same words on the trigger and the panel.

## Scope

- Inherit: All languages and post states using this checklist.
- Verify: Existing-post editor.
- Exclude: Other checklist labels and publishing logic.

## Validation

- Product and interface: Open the checklist from the editor and verify both labels in light and dark mode.
- System: Reuse the current panel and trigger.
- Repository: `npm test`, `npx tsc --noEmit`, `npm run build`, and `git diff --check` pass. The browser-only light/dark visual check is still outstanding.

## Stop conditions

- Recheck the wording if the editor trigger has changed since this audit.

## Design documentation

- No update needed.
