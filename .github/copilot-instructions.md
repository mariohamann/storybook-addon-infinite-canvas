# Repository Instructions

## Architecture & Conventions

- **Naming:** Use `infinite-canvas` / `storybook-addon-infinite-canvas`, `.ic-*` CSS classes, `--ic-*` CSS custom properties, and `Ic*` UI primitives.
- **Host-less Story URLs:** Story embed shapes must use host-less relative URLs (`/iframe.html?id=<storyId>&viewMode=story`) via `storyEmbedUrl()` and `parseStoryIdFromUrl()` in `src/story-catalog.ts` so boards work across ports, tunnels, and static hosts.
- **Per-Page Board Format (`formatVersion: 3`):** Boards live as a manifest (`board.json`) plus one file per page (`pages/<slug>.json`), local image/video files (`assets/`), and Markdown specs (`specs/*.md`). Any schema bump must add a sequential step to `BOARD_MIGRATIONS` in `src/board-storage.ts`.
- **Single-Source Docs:** `stories/GettingStarted.mdx` renders `README.md` directly — edit `README.md` only.
- **Zero-tldraw Static Build:** `storybook build` swaps `Canvas.tsx` to `StaticCanvas.tsx`; never import `tldraw` into `StaticCanvas.tsx` or `src/shell/*`.

## Verification Gates

- Run `pnpm run check` before committing (`typecheck`, `lint`, `format:check`, `build`, Node `c8` coverage >= 95% lines, Vitest UI coverage >= 95% lines).
- After any change to `demo/board/`, run `node dist/canvas-cli.js validate demo/board` and `pnpm run build-storybook`.
- For user-facing changes, record a changeset with `pnpm changeset`.
