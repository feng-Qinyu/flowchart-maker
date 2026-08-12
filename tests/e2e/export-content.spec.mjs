import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const graph = JSON.parse(readFileSync(resolve('tests/fixtures/graphs/large.json'), 'utf8'));

async function fresh(page, id) {
  await page.goto(`/assets/formal-editable-flowchart-template.html?chartId=${id}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.evaluate((fixture) => window.flowchartEditor.importGraph(fixture), graph);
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

test('JSON and SVG downloads contain the complete large graph and round-trip safely', async ({ page }) => {
  await fresh(page, `export-structure-${test.info().project.name}`);
  const jsonDownload = await downloadBuffer(page, '导出 JSON');
  expect(jsonDownload.filename).toMatch(/\.json$/i);
  const json = JSON.parse(jsonDownload.buffer.toString('utf8'));
  expect(json.schemaVersion).toBe(1);
  expect(json.chartId).toContain('export-structure');
  expect(json.theme).toBe(graph.theme);
  expect(json.nodes).toHaveLength(graph.nodes.length);
  expect(json.edges).toHaveLength(graph.edges.length);
  expect(json.groups).toHaveLength(graph.groups.length);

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

  await page.evaluate((source) => window.flowchartEditor.importGraph(source), jsonDownload.buffer.toString('utf8'));
  const restored = await page.evaluate(() => window.flowchartEditor.getGraph());
  expect(restored.nodes).toEqual(json.nodes);
  expect(restored.edges).toEqual(json.edges);
  expect(restored.groups).toEqual(json.groups);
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
