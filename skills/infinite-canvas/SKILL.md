---
name: infinite-canvas
description: 'Inspect and edit Infinite Canvas pages, story frames, and anchored comment threads in Storybook via MCP or CLI.'
---

# Infinite Canvas

1. Identify the story, page, or feedback the user means. List pages, frames, and comments with the `canvas_list` MCP tool (`view`: `pages`, `frames`, or `comments`) or `pnpm exec infinite-canvas pages | frames | comments`. Start Storybook if needed. If the room is unavailable, report it; do not edit the board JSON file directly.
2. Read the actual Storybook preview before attributing a comment to a control. An `anchored` frame is an exact match; `containing` and `nearest` are inferred. Report the page, author, non-deleted messages, and whether the thread is resolved.
3. Use `canvas_comment` or the CLI (`pnpm exec infinite-canvas help`) to add or reply to a comment. For a shape anchor, use `x` and `y` normalized from `0` to `1` within the shape. Agent actions are attributed to `Agent`. Resolve or reopen threads only when requested.
4. Use `canvas_frame` or the CLI to insert a registered story or move and resize its frame. Frame coordinates are relative to its parent. Keep existing frames, story IDs, and comments intact.
5. Re-list the affected records and inspect the Infinite Canvas in Storybook to verify the result. Use an isolated `CANVAS_BOARD_PATH` for trials or automated tests.

The live Storybook room owns the board snapshot. Use the same `CANVAS_BOARD_PATH` for Storybook and the MCP/CLI client, and keep the collaboration server local.
