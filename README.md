# Infinite Canvas

Storybook addon for visually comparing variants of apps, components, and pages on a collaborative [tldraw](https://tldraw.dev/) whiteboard powered by **real, live code**—with a local JSON board, Git-backed Markdown specs, CLI, stdio MCP server, and installable agent skill.

Place and resize interactive story frames, organize them in sections, sketch ideas, and collaborate live with teammates and AI agents in anchored comment threads.

The canvas opens with floating navigation and collaboration controls (press `⌘\` / `Ctrl+\` to toggle the Pages sidebar and Comments drawer), and inherits Storybook's active theme tokens and typography automatically.

## Requirements

- Node 22.20+
- React 19.2+
- Storybook 11 with `@storybook/react-vite` (Vite 8)

## Install

```sh
pnpm add -D storybook-addon-infinite-canvas
```

## Configure Storybook

Register the addon in `.storybook/main.ts`. The preset wires the local collaboration room in dev mode, a static SVG + live-iframe viewer in `storybook build`, embedded pinch-zoom handling, and a default **Workspace → Canvas → Board** story with Controls/Actions/Docs panels hidden:

```ts
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['storybook-addon-infinite-canvas'],
};

export default config;
```

### Addon Options

Configure the board path, excluded story IDs, or disable the built-in story directly in `.storybook/main.ts`:

```ts
addons: [
  {
    name: 'storybook-addon-infinite-canvas',
    options: {
      boardPath: 'boards/infinite-canvas.json', // overridden by CANVAS_BOARD_PATH
      specsDir: 'boards/specs', // Markdown spec files; defaults to <boardDir>/specs, overridden by CANVAS_SPECS_DIR
      defaultStory: true, // set false when placing CanvasRoute in your own story
      excludeStoryIds: [], // optional extra story IDs to omit from seeding
      staticExport: 'playwright', // 'playwright' (default) | 'fallback' | 'skip'; overridden by CANVAS_STATIC_EXPORT
    },
  },
],
```

You can also pass `{ boardPath, excludeStoryIds }` when using `canvasCollaboration(...)` directly in `viteFinal`.

### Placing Canvas Anywhere in Storybook

To place Canvas under your own sidebar location, set `defaultStory: false` in addon options and export a story using `CanvasRoute`, `canvasStoryParameters`, and `canvasStoryTags`:

```tsx
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CanvasRoute, canvasStoryParameters } from 'storybook-addon-infinite-canvas/canvas';

const meta = {
  title: 'Overview/Canvas',
  component: CanvasRoute,
  tags: ['infinite-canvas'],
  parameters: canvasStoryParameters,
} satisfies Meta<typeof CanvasRoute>;

export default meta;
export const Board: StoryObj<typeof meta> = {};
```

Tagging the story with `'infinite-canvas'` automatically prevents Canvas from embedding itself regardless of its title or ID, and `canvasStoryParameters` disables the Controls, Actions, and Docs panels.

Start Storybook on `127.0.0.1` and open your Canvas story. A new board is seeded from the story catalog. The JSON board stores the arrangement, drawings and comments; your story source files stay where they are.

The default board is `boards/infinite-canvas.json`. Paths are relative to the Storybook process's working directory, unless absolute. `CANVAS_BOARD_PATH` overrides `boardPath` and the default. For example:

```sh
CANVAS_BOARD_PATH="$PWD/boards/review.json" pnpm storybook
```

Only one Storybook server may own a board. Do not edit or replace the JSON while its room is running. Use a separate path for tests or parallel Storybook instances. A save error is shown on the canvas; on shutdown, a recovery snapshot is written alongside the board when possible.

## Static Builds (`storybook build`)

`storybook build` automatically replaces the tldraw editor with a lightweight read-only viewer—**zero tldraw runtime code is bundled into `storybook-static`**:

- Non-embed annotations (sections, drawings, arrows, lines, text, notes, shapes) are exported to crisp light & dark SVGs at build time.
- Story embeds render as live Storybook `<iframe>`s at their exact board coordinates; Markdown specs render as expandable cards; comment threads appear as clickable read-only pins.
- Deep links (`?canvasPage=`, `?canvasNode=`, `?canvasThread=`) work in both dev and static builds.

### Static Export Modes (`staticExport` / `CANVAS_STATIC_EXPORT`)

- **`'playwright'` (default)**: Uses tldraw's own SVG exporter via headless Chromium for exact fidelity in light & dark mode (zero iframes loaded during export). Requires `playwright` (or `playwright-core`) installed in your project:
  ```sh
  pnpm add -D playwright && pnpm exec playwright install chromium
  ```
- **`'fallback'`**: Pure-Node SVG renderer with no browser required. Fast for CI without Chromium, but fonts, sketchy strokes, and text wrapping are approximate.
- **`'skip'`**: Skips board export and displays a clean "Infinite Canvas is not available in this static build" message.

## Typography

Canvas UI and story labels inherit the font from your Storybook preview stylesheet. When the preview defines no custom font, Canvas inherits the Storybook manager font automatically.

## MCP Server

With Storybook running, the included stdio MCP server (`infinite-canvas-mcp`) exposes `canvas_list` (including full-page `view: 'page'`), `canvas_page`, `canvas_frame`, `canvas_annotate` (sections, notes, arrows, text, specs), `canvas_comment` (add with optional `quote`, reply, resolve, reopen, delete), `canvas_link`, and `canvas_validate` (works offline).

The MCP server is a separate process and does not read Storybook addon options. Set `CANVAS_BOARD_PATH` to the **absolute** path of the board used by Storybook, including when `boardPath` is configured there. Example `.vscode/mcp.json`:

```json
{
  "servers": {
    "infinite-canvas": {
      "type": "stdio",
      "command": "node",
      "args": [
        "${workspaceFolder}/node_modules/storybook-addon-infinite-canvas/dist/canvas-mcp.js"
      ],
      "env": {
        "CANVAS_BOARD_PATH": "${workspaceFolder}/boards/infinite-canvas.json"
      }
    }
  }
}
```

## Agent Skill

Install the included `infinite-canvas` skill using the [Vercel Skills CLI](https://github.com/vercel-labs/skills):

```sh
# From GitHub
pnpm dlx skills add mariohamann/storybook-addon-infinite-canvas

# Or directly from your installed package
pnpm dlx skills add ./node_modules/storybook-addon-infinite-canvas
```

## CLI

```sh
pnpm exec infinite-canvas help
pnpm exec infinite-canvas validate [board-path]
pnpm exec infinite-canvas pages
pnpm exec infinite-canvas page get <page-id>
pnpm exec infinite-canvas frames
pnpm exec infinite-canvas comments
```

Boards are stored as a manifest (`board.json`) plus one deterministic JSON file per page (`pages/*.json`) and Markdown specs (`specs/*.md`). Legacy single-file v1 boards are migrated forward automatically on first dev-server start. Runtime `.lock` files are stored in `~/.cache/storybook-addon-infinite-canvas` and never pollute Git.

For a custom board, set `CANVAS_BOARD_PATH` to the same path used by Storybook. The CLI provides commands to insert or resize frames and add, reply to, resolve, or reopen comments; run `help` for arguments. MCP and CLI edits go through the running room and are attributed to `Agent`.

## Live Collaboration, Tunnels & Cloud Dev Environments

Real-time multiplayer features (live editing, cursors, spotlighting, TipTap/Yjs specs, and live agent review via CLI/MCP) require a running Storybook dev server (`storybook dev`); static builds are read-only.

To collaborate live with teammates and an AI agent together, run Storybook in a cloud dev environment where dev mode stays reachable (such as [Ona](https://ona.com/) or [Amp](https://ampcode.com/)), or expose your local dev server through an authenticated tunnel such as [Expose](https://expose.dev/) or [ngrok](https://ngrok.com/). Pass wildcard origins via `CANVAS_ALLOWED_ORIGIN` (comma-separated) or `allowedOrigins` in addon options to configure Storybook's `core.allowedHosts`, Vite's `server.allowedHosts`, and the Canvas WebSocket origin check:

```sh
CANVAS_ALLOWED_ORIGIN="https://*.sharedwithexpose.com,https://*.ngrok-free.dev,https://*.ngrok-free.app" pnpm storybook
```

Because the collaboration room does not authenticate users itself, always protect exposed dev sessions with tunnel or platform authentication (for example `expose share ... --auth`)—anyone with access can edit the board and linked Markdown spec files. Keep sensitive data out of boards, and review the [tldraw license](https://tldraw.dev/community/license) before redistribution or deployment.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development, verification and release preparation.
