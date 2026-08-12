#!/usr/bin/env node
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const baseUrl = 'http://127.0.0.1:4173';
const server = spawn(process.execPath, ['tests/support/server.mjs'], { cwd: resolve('.'), stdio: ['ignore', 'pipe', 'inherit'] });

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/__health`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  throw new Error('Verification server did not start');
}

await waitForServer();
const browser = await chromium.launch();
try {
  const screenshotDirectory = resolve('docs/verification/screenshots');
  await mkdir(screenshotDirectory, { recursive: true });
  const page = await browser.newPage({ acceptDownloads: true });
  const viewports = [
    ['desktop', 1920, 1080],
    ['tablet', 768, 1024],
    ['mobile', 390, 844]
  ];
  for (const [name, width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseUrl}/assets/formal-editable-flowchart-template.html?chartId=evidence-${name}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.screenshot({ path: resolve(screenshotDirectory, `formal-${name}.png`) });
  }

  for (const size of ['small', 'medium', 'large', 'very-large']) {
    const fixture = JSON.parse(await readFile(resolve(`tests/fixtures/graphs/${size}.json`), 'utf8'));
    await page.setViewportSize({ width: 1512, height: 982 });
    await page.goto(`${baseUrl}/assets/formal-editable-flowchart-template.html?chartId=${size}-evidence`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.evaluate((graph) => window.flowchartEditor.importGraph(graph), fixture);
    const laidOut = await page.evaluate(() => window.flowchartEditor.getGraph());
    await writeFile(resolve(`examples/${size}/flowchart.json`), `${JSON.stringify(laidOut, null, 2)}\n`);
    await page.screenshot({ path: resolve(screenshotDirectory, `${size}.png`) });
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出 PNG' }).click();
    const download = await pending;
    await download.saveAs(resolve(`examples/${size}/flowchart.png`));
  }
} finally {
  await browser.close();
  server.kill('SIGTERM');
}

process.stdout.write('Generated desktop/tablet/mobile screenshots and 4 PNG examples.\n');
