## Overview

**Infinite Canvas** turns any Storybook into an infinite, multiplayer whiteboard where live stories, Markdown specs, sections, sticky notes, and threaded comments live side by side.

## Key Architecture Decisions

- **Bounded LRU + LOD iframe pool** — keeps recently viewed story frames warm across pans (zero reload) while capping total mounted iframes on 100-frame boards.
- **Zero-tldraw static export** — `storybook build` compiles annotations into crisp SVG and replaces the editor with a lightweight read-only viewer (`StaticCanvas`).
- **Deep linking everywhere** — share links to pages (`?canvasPage=`), frames (`?canvasNode=`), or comment threads (`?canvasThread=`).

## Acceptance Criteria

- [x] Theme tokens sync automatically with Storybook 11 light & dark modes
- [x] Double-click title bar expands Stories & Specs; double-click body interacts inline
- [x] Static builds support pan/zoom, multi-page navigation, comments, and deep links

> "Everything on this Demo board is dogfooding the addon's own React + Radix UI kit."

```ts
// .storybook/main.ts
addons: ['storybook-addon-infinite-canvas'];
```
