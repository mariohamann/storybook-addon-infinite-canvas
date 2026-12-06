# Contributing

## Setup

Use Node 22.20+ and pnpm 10.28.2, then run:

```sh
pnpm install --frozen-lockfile
pnpm storybook
```

Open the printed local Storybook URL and select **Workspace → Canvas → Board**. The example stories are in `stories/`. Run `pnpm build` after changing addon source before restarting Storybook; `pnpm dev` builds in watch mode.

## Verify changes

```sh
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

Use `pnpm check` for all four checks and a build. Exercise changed Canvas interactions in Storybook, including keyboard use and narrow layouts where relevant. Use a separate `CANVAS_BOARD_PATH` for each test server; the active room owns its board. Do not use real or sensitive data in examples or test boards.

The collaboration room, CLI and MCP tests run locally with temporary boards. For package or preset changes, run `pnpm pack --dry-run` and check the archive and installation instructions. Static Storybook does not provide a collaboration server.

## Changes and releases

Keep changes focused, add tests for durable behavior, and update the README when setup or usage changes. Describe the change and checks run in the pull request. Before publishing, verify the npm package name, repository and icon URLs, licensing and redistribution permissions; publishing is a separate maintainer action.
