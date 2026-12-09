import { execFileSync } from 'node:child_process';
import { copyFileSync, createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const STORYBOOK_STATIC_DIR = resolve('storybook-static');
const ASSETS_DIR = resolve('assets');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const EXAMPLES = [
  { pageId: 'page:compare-variants', file: 'demo-compare.png', extraZoom: 1.15 },
  { pageId: 'page:map-user-flows', file: 'demo-flows.png', extraZoom: 1.12 },
  { pageId: 'page:research-to-spec', file: 'demo-research.png', extraZoom: 1.14 },
  { pageId: 'page:design-system', file: 'demo-design-system.png', extraZoom: 1.14 },
];

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function optimizePng(inputPath, outputPath, useFfmpeg, width, height = -1) {
  if (!useFfmpeg) {
    copyFileSync(inputPath, outputPath);
    return;
  }
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-vf',
      `scale=${width}:${height}:flags=lanczos,setsar=1,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3`,
      outputPath,
      '-loglevel',
      'error',
    ],
    { stdio: 'inherit' },
  );
}

async function zoomStaticCanvas(frameOrPage, factor) {
  await frameOrPage.evaluate((zoomFactor) => {
    const vp = document.querySelector('.static-canvas-viewport');
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const deltaY = -Math.log(zoomFactor) / 0.01;
    vp.dispatchEvent(
      new WheelEvent('wheel', {
        clientX: cx,
        clientY: cy,
        deltaY,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, factor);
}

async function main() {
  if (!existsSync(STORYBOOK_STATIC_DIR)) {
    throw new Error('storybook-static/ not found. Run `pnpm run build-storybook` first.');
  }

  const server = createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    let filePath = join(STORYBOOK_STATIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      filePath = join(STORYBOOK_STATIC_DIR, 'index.html');
    }
    res.writeHead(200, {
      'content-type': MIME_TYPES[extname(filePath)] || 'application/octet-stream',
    });
    createReadStream(filePath).pipe(res);
  });

  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to start local static server.');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const tempDir = mkdtempSync(join(tmpdir(), 'ic-demo-screenshots-'));
  const useFfmpeg = hasFfmpeg();
  const browser = await chromium.launch();

  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 760 },
      deviceScaleFactor: 2,
    });

    await page.addInitScript(() => {
      try {
        localStorage.setItem('infinite-canvas:left-open', 'false');
        localStorage.setItem('infinite-canvas:right-open', 'false');
      } catch {
        // Ignore storage errors in restricted contexts.
      }
    });

    for (const example of EXAMPLES) {
      const url = `${baseUrl}/iframe.html?id=demo--board&viewMode=story&canvasPage=${encodeURIComponent(example.pageId)}`;
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1600);

      const closeLeft = page.locator('.ic-sidebar-left .ic-panel-header button').last();
      if (await closeLeft.isVisible().catch(() => false)) {
        await closeLeft.click();
        await page.waitForTimeout(200);
      }

      await page.keyboard.press('Shift+1');
      await page.waitForTimeout(250);

      await zoomStaticCanvas(page, example.extraZoom);
      await page.waitForTimeout(250);

      await page.addStyleTag({ content: '.ic-overlay { display: none !important; }' });
      await page.waitForTimeout(150);

      const rawPath = join(tempDir, example.file);
      const outPath = join(ASSETS_DIR, example.file);
      await page.screenshot({ path: rawPath });
      optimizePng(rawPath, outPath, useFfmpeg, 1200, -1);

      const kb = Math.round(statSync(outPath).size / 1024);
      console.log(`Captured assets/${example.file} (${kb} KB)`);
    }

    // Full-Storybook hero screenshot for preview.png (1600x840) and og-image.png (1200x630).
    // Uses a 1080x567 viewport (exact 1200:630 aspect ratio, ~1.33x zoomed browser) at 2x DPR
    // so Storybook's sidebar and 01 · Start Here canvas text are large and legible in social cards.
    const heroPage = await browser.newPage({
      viewport: { width: 1080, height: 567 },
      deviceScaleFactor: 2,
    });
    await heroPage.addInitScript(() => {
      try {
        localStorage.setItem('infinite-canvas:left-open', 'false');
        localStorage.setItem('infinite-canvas:right-open', 'false');
      } catch {
        // Ignore storage errors in restricted contexts.
      }
    });
    await heroPage.goto(`${baseUrl}/?path=/story/demo--board&canvasPage=page:start-here`, {
      waitUntil: 'networkidle',
    });
    await heroPage.waitForTimeout(2000);

    const previewFrame = heroPage.frame({ url: /iframe\.html/ });
    if (previewFrame) {
      const closeLeft = previewFrame.locator('.ic-sidebar-left .ic-panel-header button').last();
      if (await closeLeft.isVisible().catch(() => false)) {
        await closeLeft.click();
        await heroPage.waitForTimeout(200);
      }
      await previewFrame.locator('.static-canvas-viewport').click({ position: { x: 400, y: 20 } });
      await heroPage.keyboard.press('Shift+1');
      await heroPage.waitForTimeout(250);
      await zoomStaticCanvas(previewFrame, 1.08);
      await previewFrame.addStyleTag({
        content: '[aria-label="Read-only notice"] { display: none !important; }',
      });
      await heroPage.waitForTimeout(300);
    }

    const heroRaw = join(tempDir, 'hero-raw.png');
    await heroPage.screenshot({ path: heroRaw });

    const previewOut = join(ASSETS_DIR, 'preview.png');
    const ogOut = join(ASSETS_DIR, 'og-image.png');
    optimizePng(heroRaw, previewOut, useFfmpeg, 1600, 840);
    optimizePng(heroRaw, ogOut, useFfmpeg, 1200, 630);
    console.log(
      `Captured assets/preview.png (${Math.round(statSync(previewOut).size / 1024)} KB) & assets/og-image.png (${Math.round(statSync(ogOut).size / 1024)} KB)`,
    );
  } finally {
    await browser.close();
    server.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
