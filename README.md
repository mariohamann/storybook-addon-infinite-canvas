# Infinite Canvas

Bring your Storybook components onto a shared whiteboard — **powered by real, live code**, not stale screenshots.

Infinite Canvas adds a collaborative [tldraw](https://tldraw.dev/) canvas right inside Storybook. Lay out interactive story variants side by side, sketch ideas, write Markdown specs that live in Git, and review everything together with teammates and AI agents.

[![Infinite Canvas running inside Storybook with live component stories, Markdown specs, sticky notes, and threaded comments](./assets/preview.png)](https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:start-here)

**[01 · Start Here →](https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:start-here)**
Explore the interactive demo board, try a live component right on the canvas, and jump between all 5 pages.

## Live Examples

Jump straight into any example workspace on the demo board — every screen is a live, interactive Storybook story:

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:compare-variants">
        <img src="./assets/demo-compare.png" alt="Compare live UI proposals side by side" />
      </a>
      <br />
      <strong><a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:compare-variants">02 · Compare Variants →</a></strong>
      <br />
      Test 3 live pricing proposals side by side and capture a team decision.
    </td>
    <td width="50%" valign="top">
      <a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:map-user-flows">
        <img src="./assets/demo-flows.png" alt="Map multi-step user flows with live edge states" />
      </a>
      <br />
      <strong><a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:map-user-flows">03 · Map User Flows →</a></strong>
      <br />
      Connect happy-path screens with live validation error and promo states.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:research-to-spec">
        <img src="./assets/demo-research.png" alt="Turn user research into a Git-backed Markdown spec" />
      </a>
      <br />
      <strong><a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:research-to-spec">04 · Research to Spec →</a></strong>
      <br />
      Cluster customer quotes and team ideas next to a living Markdown PRD.
    </td>
    <td width="50%" valign="top">
      <a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:design-system">
        <img src="./assets/demo-design-system.png" alt="Review a live component kit in one spatial view" />
      </a>
      <br />
      <strong><a href="https://storybook-infinite-canvas.mariohamann.com/?path=/story/demo--board&canvasPage=page:design-system">05 · Design System →</a></strong>
      <br />
      Inspect live UI building blocks, theme notes, and design feedback together.
    </td>
  </tr>
</table>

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

## MCP Server

With Storybook running, `infinite-canvas-mcp` lets AI agents inspect and edit your live board:

- **Read:** `canvas_list` (`pages`, `frames`, `comments`, or full `page` view), `canvas_link`, `canvas_validate` (works offline too), plus the `canvas://reference` resource for tldraw shapes & styles.
- **Write:** `canvas_page`, `canvas_frame`, `canvas_annotate` (`section`, `note`, `geo`, `arrow` with shape bindings, `text`, `spec`), `canvas_update_shape`, `canvas_delete_shape`, and `canvas_comment` (with optional `quote` highlights).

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

## FAQ

### How do I share a live board over tunnels or cloud dev environments?

Real-time multiplayer (live cursors, spotlighting, TipTap/Yjs Markdown specs, and live agent loops) runs on top of `storybook dev`.

Authenticated cloud dev environments whose hostnames are injected at runtime work **automatically**:

- **Amp** & Vite 6.1+ cloud portals (`__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` and explicit `server.allowedHosts`)
- **GitHub Codespaces** (`CODESPACE_NAME` / `GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN`)
- **Gitpod / Ona** (`GITPOD_WORKSPACE_URL`)
- **Replit** (`REPLIT_DEV_DOMAIN`) and **CodeSandbox** (`CODESANDBOX_HOST`)

Public tunnel services like [Expose](https://expose.dev/) or [ngrok](https://ngrok.com/) are intentionally **opt-in** so random third-party subdomains can't connect to your local Storybook WebSocket. Pass allowed origins via `CANVAS_ALLOWED_ORIGIN` (comma-separated) or `allowedOrigins` in `.storybook/main.ts` — if a tunnel origin is blocked, Storybook also logs the exact command to allow it:

```sh
CANVAS_ALLOWED_ORIGIN="https://*.sharedwithexpose.com,https://*.ngrok-free.dev,https://*.ngrok-free.app" pnpm storybook
```

Because the collaboration room doesn't handle authentication itself, always put exposed dev servers behind tunnel or platform auth (for example `expose share ... --auth`) — anyone with access can edit the board and linked Markdown specs. Keep sensitive data out of boards, and check the [tldraw license](https://tldraw.dev/community/license) before redistributing or deploying.

### How does `storybook build` work? (Static & read-only mode)

When you publish Storybook, Infinite Canvas swaps out the editor for a lightweight read-only viewer — **zero tldraw runtime code ends up in `storybook-static`**:

- Sections, drawings, arrows, notes, and shapes are exported to crisp light & dark SVGs at build time.
- Story frames stay live Storybook `<iframe>`s at their exact coordinates; Markdown specs open in a clean reader; comment threads stay clickable.
- Deep links (`?canvasPage=`, `?canvasNode=`, `?canvasThread=`) work identically in dev and static builds.

Pick how annotations are exported via `staticExport` (or `CANVAS_STATIC_EXPORT`):

- **`'playwright'` (default):** Uses tldraw's own SVG exporter in headless Chromium for pixel-accurate light & dark SVGs (no story iframes are loaded during export). Needs `playwright` (or `playwright-core`) installed.
- **`'fallback'`:** Pure-Node SVG renderer with no browser needed — handy for minimal CI environments (fonts and sketchy strokes are approximate).
- **`'skip'`:** Skips board export and shows a friendly read-only notice instead.

Install Playwright Chromium for the default `'playwright'` mode:

```sh
pnpm add -D playwright && pnpm exec playwright install chromium
```

### How do I put the Canvas anywhere in my sidebar?

Set `defaultStory: false` in addon options and export a story with `CanvasRoute` and `canvasStoryParameters`:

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

### How do I manage multiple boards?

By default, your board lives at `boards/infinite-canvas` (`board.json` + `pages/*.json` + `specs/*.md`). Point Storybook at another board anytime with `CANVAS_BOARD_PATH`:

```sh
CANVAS_BOARD_PATH="$PWD/boards/review" pnpm storybook
```

One Storybook dev server owns a board at a time (runtime `.lock` files live in `~/.cache/storybook-addon-infinite-canvas`, so they never clutter Git). While Storybook is running, let the live room handle writes — or stop Storybook first if you want to edit board JSON directly.

### How does typography work on the canvas?

Canvas UI and frame labels automatically inherit fonts from your Storybook preview stylesheet — or fall back to Storybook's manager font when none is set.

## Contributing

See [CONTRIBUTING.md](https://github.com/mariohamann/storybook-addon-infinite-canvas/blob/main/CONTRIBUTING.md) for local setup, test gates, and releases.
