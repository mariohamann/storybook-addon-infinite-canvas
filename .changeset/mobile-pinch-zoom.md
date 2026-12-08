---
'storybook-addon-infinite-canvas': patch
---

Fix mobile pinch-to-zoom crash and jitter in the static canvas viewer by unifying touch pan/pinch under Pointer Events with `touch-action: none` and preventing double-zoom on iOS Safari.
