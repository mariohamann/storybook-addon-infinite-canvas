# Infinite Canvas

Bring your Storybook components onto a shared whiteboard — **powered by real, live code**, not stale screenshots.

Infinite Canvas adds a collaborative [tldraw](https://tldraw.dev/) canvas right inside Storybook. Lay out interactive story variants side by side, sketch ideas, write Markdown specs that live in Git, and review everything together with teammates and AI agents.

**[Try the live demo →](https://storybook-infinite-canvas.mariohamann.com/)**

![Infinite Canvas running inside Storybook with live component stories, Markdown specs, sticky notes, and threaded comments](./assets/preview.png)

## Why Infinite Canvas?

- **Real, interactive code on the board** — click buttons, type into inputs, resize frames, and compare responsive states side by side.
- **Whiteboard meets Git** — boards save as clean, per-page JSON (`board.json` + `pages/*.json`), local image files (`assets/`), and Markdown specs (`specs/*.md`), so diffs stay readable and AI agents can inspect images directly.
- **Built for humans and AI agents** — pin comments directly on stories or highlight text in a spec, then let agents read, reply, resolve, or arrange layouts through the built-in CLI, stdio MCP server, and installable skill.
- **Fast static builds, zero tldraw bundle** — `storybook build` swaps the editor for a lightweight read-only viewer with crisp build-time SVGs, live story iframes, and working deep links.

Press `⌘\` (`Ctrl+\`) anytime to toggle the Pages sidebar and Comments drawer. Everything automatically picks up your Storybook theme tokens and typography.

## Requirements

- Node 22.20+
- React 19.2+
- Storybook 11 with `@storybook/react-vite` (Vite 8)

## Quick Start

Install the addon:

```sh
pnpm add -D storybook-addon-infinite-canvas
```

Add it to `.storybook/main.ts`:

```ts
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['storybook-addon-infinite-canvas'],
};

export default config;
```

Start Storybook (`pnpm storybook`) and open **Workspace → Canvas → Board**. Your first board is seeded automatically from your story catalog, while your story files stay untouched.

### Addon Options

Customize where boards and specs live, exclude specific stories, or pick your static export mode:

```ts
addons: [
  {
    name: 'storybook-addon-infinite-canvas',
    options: {
      boardPath: 'boards/infinite-canvas', // folder with board.json + pages/*.json (env: CANVAS_BOARD_PATH)
      specsDir: 'boards/infinite-canvas/specs', // Markdown specs folder (env: CANVAS_SPECS_DIR)
      defaultStory: true, // set false if you render CanvasRoute in your own story
      excludeStoryIds: [], // extra story IDs to skip when seeding
      maxAssetBytes: 10 * 1024 * 1024, // max image/video upload size in bytes (default 10 MB; env: CANVAS_MAX_ASSET_BYTES)
      staticExport: 'playwright', // 'playwright' (default) | 'fallback' | 'skip' (env: CANVAS_STATIC_EXPORT)
    },
  },
],
```

Using `canvasCollaboration(...)` directly in `viteFinal`? You can pass `{ boardPath, excludeStoryIds }` there too.

### Put the Canvas Anywhere in Your Sidebar

Prefer your own sidebar path (like **Overview → Canvas**)? Set `defaultStory: false` and export a story with `CanvasRoute` and `canvasStoryParameters`:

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

The `'infinite-canvas'` tag stops the board from embedding itself, and `canvasStoryParameters` hides the Controls, Actions, and Docs panels so the canvas gets the full stage.

### Managing Multiple Boards

By default, your board lives at `boards/infinite-canvas` (`board.json` + `pages/*.json` + `specs/*.md`). Point Storybook at another board anytime with `CANVAS_BOARD_PATH`:

```sh
CANVAS_BOARD_PATH="$PWD/boards/review" pnpm storybook
```

One Storybook dev server owns a board at a time (runtime `.lock` files live in `~/.cache/storybook-addon-infinite-canvas`, so they never clutter Git). While Storybook is running, let the live room handle writes — or stop Storybook first if you want to edit board JSON directly.

## Static Builds (`storybook build`)

When you publish Storybook, Infinite Canvas swaps out the editor for a lightweight read-only viewer — **zero tldraw runtime code ends up in `storybook-static`**:

- Sections, drawings, arrows, notes, and shapes are exported to crisp light & dark SVGs at build time.
- Story frames stay live Storybook `<iframe>`s at their exact coordinates; Markdown specs open in a clean reader; comment threads stay clickable.
- Deep links (`?canvasPage=`, `?canvasNode=`, `?canvasThread=`) work identically in dev and static builds.

Pick how annotations are exported via `staticExport` (or `CANVAS_STATIC_EXPORT`):

- **`'playwright'` (default):** Uses tldraw's own SVG exporter in headless Chromium for pixel-accurate light & dark SVGs (no story iframes are loaded during export). Needs `playwright` (or `playwright-core`) installed:
  ```sh
  pnpm add -D playwright && pnpm exec playwright install chromium
  ```
- **`'fallback'`:** Pure-Node SVG renderer with no browser needed — handy for minimal CI environments (fonts and sketchy strokes are approximate).
- **`'skip'`:** Skips board export and shows a friendly read-only notice instead.

## Typography

Canvas UI and frame labels automatically inherit fonts from your Storybook preview stylesheet — or fall back to Storybook's manager font when none is set.

## MCP Server

With Storybook running, `infinite-canvas-mcp` lets AI agents inspect and edit your live board:

- **Read:** `canvas_list` (`pages`, `frames`, `comments`, or full `page` view), `canvas_link`, `canvas_validate` (works offline too), plus the `canvas://reference` resource for tldraw shapes & styles.
- **Write:** `canvas_page`, `canvas_frame`, `canvas_annotate` (`section`, `note`, `geo`, `arrow` with shape bindings, `text`, `spec`), and `canvas_comment` (with optional `quote` highlights).

Because the MCP server runs as its own process, point `CANVAS_BOARD_PATH` at the **absolute** path of your board whenever it differs from `boards/infinite-canvas`. Example `.vscode/mcp.json`:

```json
{
  "servers": {
    "infinite-canvas": {
      "type": "stdio",
      "command": "pnpm",
      "args": ["exec", "infinite-canvas-mcp"],
      "env": {
        "CANVAS_BOARD_PATH": "${workspaceFolder}/boards/infinite-canvas"
      }
    }
  }
}
```

Or add it in Claude Code:

```sh
claude mcp add infinite-canvas -e CANVAS_BOARD_PATH="$PWD/boards/infinite-canvas" -- pnpm exec infinite-canvas-mcp
```

## Agent Skill

Teach your coding agent how to work with Infinite Canvas boards using the [Vercel Skills CLI](https://github.com/vercel-labs/skills):

```sh
# From GitHub
pnpm dlx skills add mariohamann/storybook-addon-infinite-canvas

# Or directly from your installed package
pnpm dlx skills add ./node_modules/storybook-addon-infinite-canvas
```

## CLI

Prefer the terminal? Every core action is available through `infinite-canvas`:

```sh
pnpm exec infinite-canvas help
pnpm exec infinite-canvas validate [board-path]
pnpm exec infinite-canvas pages
pnpm exec infinite-canvas page get <page-id>
pnpm exec infinite-canvas frames
pnpm exec infinite-canvas comments
```

Set `CANVAS_BOARD_PATH` to match your Storybook board. Legacy single-file v1 boards migrate forward automatically on first dev-server start. All MCP and CLI edits flow through the running room and show up as `Agent`.

## Live Collaboration, Tunnels & Cloud Dev

Real-time multiplayer (live cursors, spotlighting, TipTap/Yjs Markdown specs, and live agent loops) runs on top of `storybook dev`, while `storybook build` is read-only.

Want to jam on a board with teammates and an AI agent at the same time? Share your local server through an authenticated tunnel like [Expose](https://expose.dev/), [ngrok](https://ngrok.com/), or [VS Code Live Share](https://visualstudio.microsoft.com/services/live-share/) (shared server), or run Storybook in a cloud dev environment like [Amp](https://ampcode.com/) or [Ona](https://ona.com/). Pass allowed tunnel origins via `CANVAS_ALLOWED_ORIGIN` (comma-separated) or `allowedOrigins` in addon options:

```sh
CANVAS_ALLOWED_ORIGIN="https://*.sharedwithexpose.com,https://*.ngrok-free.dev,https://*.ngrok-free.app" pnpm storybook
```

Because the collaboration room doesn't handle authentication itself, always put exposed dev servers behind tunnel or platform auth (for example `expose share ... --auth`) — anyone with access can edit the board and linked Markdown specs. Keep sensitive data out of boards, and check the [tldraw license](https://tldraw.dev/community/license) before redistributing or deploying.

## Contributing

See [CONTRIBUTING.md](https://github.com/mariohamann/storybook-addon-infinite-canvas/blob/main/CONTRIBUTING.md) for local setup, test gates, and releases.
