---
name: infinite-canvas
description: 'Inspect, arrange, annotate, and review Storybook Infinite Canvas boards via MCP or CLI — including pages, story frames, Markdown specs, sticky notes/sections/arrows, anchored comment threads, deep links, and offline board schema validation.'
---

# Infinite Canvas

1. **Inspect a board or full page:** Use `canvas_list` (`view`: `pages`, `frames`, `comments`, or `page` with `pageId` to inspect every shape and comment on a page in one call), `canvas_page`, or `pnpm exec infinite-canvas pages | page get <page-id> | frames | comments`.
2. **Mutate safely while Storybook is running:** When a Storybook dev server is running, always mutate through MCP/CLI (`canvas_page`, `canvas_frame`, `canvas_annotate`, `canvas_comment`, `canvas_link`) — never edit board files on disk while the live room owns them.
3. **Reading & offline edits:** Boards use 1 JSON file per page (`board.json` + `pages/*.json` + `specs/*.md`). Reading `pages/<slug>.json` directly is great for full layout context, and offline JSON edits when Storybook is stopped are fine **as long as you run `pnpm exec infinite-canvas validate` (or `canvas_validate`) afterwards** so invalid tldraw records are caught before opening Storybook.
4. **Comments & specs:** Read the actual Storybook preview before attributing feedback to a control. Use `canvas_comment` (supports `add` with optional `quote` for linked Spec highlights, `reply`, `resolve`, `reopen`, `delete`) and `canvas_annotate` (`section`, `geo`, `note`, `arrow`, `text`, `spec`). For a shape anchor, use `x` and `y` normalized from `0` to `1`. Agent actions are attributed to `Agent`.
5. **Clean diagrams & connected arrows:** Avoid putting text labels directly on short arrows (they wrap mid-word). Instead, create an `autoSize: true` `text` shape and connect it to target shapes with an unlabeled `arrow` using `fromShapeId` / `toShapeId`.
6. **Story frames & deep links:** Use `canvas_frame` to insert or move/resize story frames (duplicate `storyId` on the same page requires `allowDuplicate: true`). Use `canvas_link` to generate shareable deep links (`?canvasPage=`, `?canvasNode=`, `?canvasThread=`).
7. **tldraw shapes, styles & schema reference:** Read [references/tldraw-reference.md](references/tldraw-reference.md) (or the `canvas://reference` MCP resource) for all 13 default tldraw shape types, exact style enums, arrow `binding` structure, and official `tldraw.dev/llms-docs.txt` links.

Use the same `CANVAS_BOARD_PATH` for Storybook and the MCP/CLI client, and keep the collaboration server local or behind authenticated tunnels/cloud dev platforms.
