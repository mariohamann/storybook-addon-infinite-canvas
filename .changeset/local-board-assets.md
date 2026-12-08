---
'storybook-addon-infinite-canvas': minor
---

Store pasted and uploaded board images as local files under `assets/` (`formatVersion: 3`) with clean content-addressed filenames instead of inline base64 strings, automatically migrating existing boards on startup and pruning unused asset files on server startup and shutdown. Adds a configurable `maxAssetBytes` option and `CANVAS_MAX_ASSET_BYTES` env variable (default 10 MB).
