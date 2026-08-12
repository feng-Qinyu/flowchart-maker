import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const graph = JSON.parse(readFileSync(resolve('tests/fixtures/graphs/large.json'), 'utf8'));

async function fresh(page, id) {
  await page.goto(`/examples/large/flowchart.html?chartId=${id}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function downloadBuffer(page, buttonName) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: buttonName }).click();
  const download = await pending;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return { filename: download.suggestedFilename(), buffer: Buffer.concat(chunks) };
}

test('SVG download contains the complete large graph', async ({ page }) => {
  await fresh(page, `export-structure-${test.info().project.name}`);
  const svgDownload = await downloadBuffer(page, '导出 SVG');
  expect(svgDownload.filename).toMatch(/\.svg$/i);
  const svg = svgDownload.buffer.toString('utf8');
  expect((svg.match(/data-node-id=/g) || [])).toHaveLength(graph.nodes.length);
  expect((svg.match(/data-edge-id=/g) || [])).toHaveLength(graph.edges.length);
  expect(svg).not.toContain('新增节点');
  expect(svg).not.toContain('流程图编辑工具');
  expect(svg).not.toMatch(/<foreignObject|https?:\/\/(?!www\.w3\.org)/);
  const parsed = await page.evaluate((source) => {
    const document = new DOMParser().parseFromString(source, 'image/svg+xml');
    const root = document.documentElement;
    return {
      root: root.localName,
      parserErrors: document.querySelectorAll('parsererror').length,
      width: Number(root.getAttribute('width')),
      height: Number(root.getAttribute('height'))
    };
  }, svg);
  expect(parsed).toEqual(expect.objectContaining({ root: 'svg', parserErrors: 0 }));
  expect(parsed.width).toBeGreaterThan(0);
  expect(parsed.height).toBeGreaterThan(0);

});

test('PNG download is a decodable nonblank 2x image of the actual large graph bounds', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await fresh(page, `export-png-${test.info().project.name}`);
  const svgDownload = await downloadBuffer(page, '导出 SVG');
  const svg = svgDownload.buffer.toString('utf8');
  const svgWidth = Number(svg.match(/\bwidth="([\d.]+)"/)?.[1]);
  const svgHeight = Number(svg.match(/\bheight="([\d.]+)"/)?.[1]);

  const pngDownload = await downloadBuffer(page, '导出 PNG');
  expect(pngDownload.filename).toMatch(/\.png$/i);
  const png = PNG.sync.read(pngDownload.buffer);
  expect(png.width).toBe(svgWidth * 2);
  expect(png.height).toBe(svgHeight * 2);
  expect(png.width).toBeGreaterThan(1000);
  expect(png.height).toBeGreaterThan(1000);

  const background = [png.data[0], png.data[1], png.data[2]];
  let sampled = 0;
  let diagramPixels = 0;
  for (let y = 0; y < png.height; y += 5) {
    for (let x = 0; x < png.width; x += 5) {
      const offset = (y * png.width + x) * 4;
      const difference = Math.abs(png.data[offset] - background[0]) +
        Math.abs(png.data[offset + 1] - background[1]) +
        Math.abs(png.data[offset + 2] - background[2]);
      if (png.data[offset + 3] > 0 && difference > 18) diagramPixels += 1;
      sampled += 1;
    }
  }
  expect(diagramPixels / sampled).toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});
