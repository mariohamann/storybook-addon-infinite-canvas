# Contributing

## Setup

Use Node 22.20+ and pnpm 10.28.2, then run:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm storybook
```

Open the printed local Storybook URL and select **Demo → Board** (the example stories live in `stories/` and the demo board lives in `demo/board/`). Run `pnpm build` after changing addon source before restarting Storybook; `pnpm dev` builds in watch mode.

## Verify changes

```sh
pnpm run check
node dist/canvas-cli.js validate demo/board
pnpm run build-storybook
```

`pnpm run check` runs `typecheck`, `lint`, `format:check`, `build`, and both Node (`c8`) and UI (`vitest`) test suites with a **95% line-coverage threshold**. Use a separate `CANVAS_BOARD_PATH` for each test server; the active room owns its board. Do not use real or sensitive data in examples or test boards.

For package or preset changes, run `pnpm pack --dry-run` and check the archive contents and installation instructions.

## Changes and releases

Keep changes focused, add tests for durable behavior, and update `README.md` when setup or usage changes (`stories/GettingStarted.mdx` renders `README.md` directly). For user-facing changes, add a changeset with `pnpm changeset`. Releases are automated via Changesets on `main`.
