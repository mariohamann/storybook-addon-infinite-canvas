import { chmodSync, copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

mkdirSync('dist/ui', { recursive: true });
for (const file of readdirSync('src/ui')) {
  if (file.endsWith('.css')) {
    copyFileSync(join('src/ui', file), join('dist/ui', file));
  }
}

chmodSync('dist/canvas-cli.js', 0o755);
chmodSync('dist/canvas-mcp.js', 0o755);
