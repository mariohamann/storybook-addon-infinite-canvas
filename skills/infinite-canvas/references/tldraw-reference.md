# tldraw 5.7 & Infinite Canvas Reference

Compact reference for AI agents working on Storybook Infinite Canvas boards via MCP (`infinite-canvas-mcp`), CLI (`infinite-canvas`), or offline JSON edits (`pages/*.json`).

For deep SDK questions, fetch tldraw's official LLM-ready docs:

- Docs bundle: https://tldraw.dev/llms-docs.txt
- Default shapes: https://tldraw.dev/sdk-features/default-shapes
- Bindings (arrow connections): https://tldraw.dev/sdk-features/bindings
- Styles: https://tldraw.dev/sdk-features/styles
- Commenting: https://tldraw.dev/sdk-features/commenting

## Board File Layout (`formatVersion: 2`)

```
<boardDir>/
  board.json          # Manifest: formatVersion, schema, document, assets, pages[]
  pages/<slug>.json   # One deterministic JSON file per page: { page, records }
  specs/<slug>.md     # Git-backed Markdown files linked by Spec cards
```

- While Storybook is running, always mutate through MCP or CLI (the live room owns the files).
- When Storybook is stopped, editing `pages/<slug>.json` is safe as long as you run `pnpm exec infinite-canvas validate` (or `canvas_validate`) afterwards.

## Shape Types

### Infinite Canvas Custom / Storybook Shapes

- **Story frame (`embed`)**: Live Storybook iframe. Always use host-less relative URLs: `/iframe.html?id=<storyId>&viewMode=story`. Minimum dimensions: `320×320`.
- **Spec card (`spec`)**: Git-backed Markdown document rendered with TipTap + Yjs. Props: `{ w, h, title, markdown, docId, file }`.

### tldraw Default Shapes (13)

| Category   | `type`                                | Notes                                                                                                                                     |
| ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Text       | `text`, `note`                        | `text` supports `autoSize: true` (fits content) or fixed `w`. `note` is a sticky note; set `fontSizeAdjustment: 1` for consistent sizing. |
| Drawing    | `geo`, `draw`, `line`, `highlight`    | `geo` renders 20 geometric primitives with optional labels (`rectangle`, `ellipse`, `diamond`, `triangle`, `cloud`, `star`, etc.).        |
| Media      | `image`, `video`, `bookmark`, `embed` | `image`/`video` reference `asset:*` records in `board.json`.                                                                              |
| Structural | `frame`, `group`                      | `frame` acts as a named section container (`parentId` of child shapes points to the frame ID).                                            |
| Connector  | `arrow`                               | Connects shapes via `binding` records (`kind: 'arc'                                                                                       | 'elbow'`). |

## Exact tldraw 5.7 Style Enums

- **`color` / `labelColor`**: `black`, `grey`, `light-violet`, `violet`, `blue`, `light-blue`, `yellow`, `orange`, `green`, `light-green`, `light-red`, `red`, `white`
- **`size`**: `s`, `m`, `l`, `xl`
- **`font`**: `draw`, `sans`, `serif`, `mono`
- **`fill`**: `none`, `semi`, `solid`, `pattern`, `fill`, `lined-fill`
- **`dash`**: `draw`, `solid`, `dashed`, `dotted`, `none`
- **`geo`**: `rectangle`, `ellipse`, `triangle`, `diamond`, `pentagon`, `hexagon`, `octagon`, `star`, `rhombus`, `rhombus-2`, `oval`, `trapezoid`, `arrow-right`, `arrow-left`, `arrow-up`, `arrow-down`, `x-box`, `check-box`, `cloud`, `heart`
- **`arrowKind`**: `arc`, `elbow`
- **`arrowheadStart` / `arrowheadEnd`**: `none`, `arrow`, `triangle`, `square`, `dot`, `pipe`, `diamond`, `inverted`, `bar`

## Arrow Bindings (`typeName: 'binding'`)

To connect an arrow to shapes so it stays attached when shapes move, attach `start` and/or `end` bindings (or pass `fromShapeId` / `toShapeId` to `canvas_annotate` with `kind: 'arrow'`):

```json
{
  "id": "binding:<id>",
  "typeName": "binding",
  "type": "arrow",
  "fromId": "shape:<arrowId>",
  "toId": "shape:<targetShapeId>",
  "props": {
    "terminal": "end",
    "normalizedAnchor": { "x": 0.5, "y": 0.5 },
    "isExact": false,
    "isPrecise": true,
    "snap": "none"
  },
  "meta": {}
}
```

## Commenting Records (`@tldraw/commenting`)

- Thread IDs **must** start with `comment-thread:` (never `comment_thread:`).
- Comment IDs **must** start with `comment:`.
- `resolved` is either `null` or `{ "at": <epochMs>, "by": "<userId>" }` (never `resolvedAt`).
- Shape anchors use normalized `x` and `y` in `[0, 1]`.

## Layout Best Practices

- **Avoid labeled short arrows:** tldraw clamps built-in arrow labels to the arrow's span, causing mid-word wraps and broken shafts. Instead, create an `autoSize: true` `text` shape (`font: 'draw'`, `size: 's'`) and connect it to the target shape with an **unlabeled** arrow (`fromShapeId` + `toShapeId`).
- **Keep fallback `start`/`end` coordinates accurate on bound arrows:** Static Playwright SVG exports strip embed/spec bindings during annotation export, so accurate `start`/`end` coordinates ensure crisp curves in both live and static views.
- **Give boxed text breathing room:** For multi-line `geo` cards, size `h` generously (e.g. `136px+` for a title + 3 lines at `size: 's'`).
