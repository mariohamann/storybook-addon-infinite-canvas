---
name: changesets
description: 'Write concise, human-friendly, user-facing Changeset entries in .changeset/*.md for releases and changelog generation.'
---

# Writing Changesets

Write every changeset for **users reading the changelog**, not for maintainers reading a git diff.

## Rules

1. **User-facing only:** Describe what changed for someone using the package — new capabilities, fixed bugs, or breaking changes. Skip internal refactors, test-only updates, CI tweaks, or file paths.
2. **Concise & compact:** Aim for **1–2 short sentences** (or a tight bullet list only when shipping multiple distinct user-facing features). Cut filler, preamble, and implementation details.
3. **Human-friendly tone:** Plain, direct, active voice. Lead with the outcome ("Add…", "Fix…", "Support…").
4. **Semver bump:**
   - `patch` — bug fixes, doc/metadata fixes, small UX polish.
   - `minor` — backwards-compatible features or new options/tools.
   - `major` — breaking API, config, or peer-dependency changes (include a 1-line migration note).
5. **No changeset needed** for internal-only changes (tests, CI, formatting, repo docs).

## Format

Create `.changeset/<short-kebab-slug>.md` (or run `pnpm changeset`):

```md
---
'storybook-addon-infinite-canvas': patch
---

Fix story frame URLs so boards work across custom ports, tunnels, and static hosts.
```

## Good vs. Bad

- **Good:** `Add a canvas_validate CLI/MCP command to check board JSON against the tldraw schema offline.`
- **Bad:** `Refactored src/board-storage.ts to export collectStoreValidationErrors and wired it into src/canvas-cli.ts and src/canvas-mcp.ts with 95% c8 coverage.`
