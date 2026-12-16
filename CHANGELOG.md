# storybook-addon-infinite-canvas

## 0.5.0

### Minor Changes

- 6abcea4: Add `canvas_update_shape` and `canvas_delete_shape` MCP tools (and `update-shape` / `delete-shape` CLI commands) so agents can edit or remove shapes in place while Storybook is running.
  Keep Markdown spec card previews automatically in sync with `specs/<file>.md` on startup, on file edits, and on MCP/HTTP updates without needing to reopen the card.

## 0.4.2

### Patch Changes

- c1aa525: Restore display-name editing from the Presence popover, updating your name live across presence, comments, spotlight, and collaborative specs.

## 0.4.1

### Patch Changes

- 0260306: Fix Markdown spec cards opening empty when reopened after editing, and flush pending edits on close.
  Open Markdown spec cards directly in fullscreen when double-clicking anywhere on the card.

## 0.4.0

### Minor Changes

- 43f8dd1: Highlight unread comments and smooth collaborator cursors while reducing pointer updates.
  Fix spotlight following between collaborators.

## 0.3.3

### Patch Changes

- 35eaf4c: Automatically allow WebSocket sync origins from authenticated cloud dev environments (Vite `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` / `server.allowedHosts`, GitHub Codespaces, Gitpod/Ona, Replit, and CodeSandbox) and log an actionable hint in the Storybook terminal whenever an untrusted tunnel origin is blocked.

## 0.3.2

### Patch Changes

- 71e2a8b: Add a **Read-only** indicator and info popover to static Storybook builds explaining that full editing and live collaboration are available when running Storybook locally.

## 0.3.1

### Patch Changes

- dcee281: Fix mobile pinch-to-zoom crash and jitter in the static canvas viewer by unifying touch pan/pinch under Pointer Events with `touch-action: none` and preventing double-zoom on iOS Safari.

## 0.3.0

### Minor Changes

- b7f7380: - Add **Link** (`⌘⇧K`) and **Task list** (checkboxes) controls to the text-shape toolbar.
  - Parse Markdown formatting (`**bold**`, `*italic*`, `` `code` ``, `==highlight==`, `[links](url)`, lists, and `- [ ]` / `- [x]` checkboxes) in agent-created text, sticky notes, shapes, and comments.
  - Automatically size agent-created sticky notes (`fontSizeAdjustment` and `growY`) to match tldraw's native layout, and wait for fonts before static SVG export.

## 0.2.0

### Minor Changes

- b981a65: Store pasted and uploaded board images as local files under `assets/` (`formatVersion: 3`) with clean content-addressed filenames instead of inline base64 strings, automatically migrating existing boards on startup and pruning unused asset files on server startup and shutdown. Adds a configurable `maxAssetBytes` option and `CANVAS_MAX_ASSET_BYTES` env variable (default 10 MB).

## 0.1.0

### Minor Changes

- Initial public release of **Infinite Canvas** for Storybook 11 (`@storybook/react-vite`):
  - Collaborative tldraw whiteboard powered by live Storybook story iframes with a bounded LRU/LOD iframe pool.
  - Per-page Git-friendly board storage (`board.json` + `pages/*.json`) with automatic forward-only startup migrations and host-less story URLs.
  - Collaborative Markdown spec cards backed by TipTap + Yjs and `.md` files in Git.
  - Anchored comment threads (including quoted Spec highlights), presence, spotlighting, and deep links (`?canvasPage=`, `?canvasNode=`, `?canvasThread=`).
  - Zero-tldraw static builds (`storybook build`) with Playwright light/dark SVG export (`playwright` | `fallback` | `skip`).
  - CLI (`infinite-canvas`), stdio MCP server (`infinite-canvas-mcp` with `canvas://reference`), and installable agent skill (`skills/infinite-canvas`).
