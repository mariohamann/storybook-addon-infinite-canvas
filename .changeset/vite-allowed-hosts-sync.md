---
'storybook-addon-infinite-canvas': patch
---

Automatically allow WebSocket sync origins from authenticated cloud dev environments (Vite `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` / `server.allowedHosts`, GitHub Codespaces, Gitpod/Ona, Replit, and CodeSandbox) and log an actionable hint in the Storybook terminal whenever an untrusted tunnel origin is blocked.
