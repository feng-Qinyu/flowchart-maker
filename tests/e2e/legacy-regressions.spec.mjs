import { expect, test } from '@playwright/test';

const legacyUrl = '/assets/formal-editable-flowchart-template.html';
const storageKey = 'selected-flow-formal-editable-v1';

async function openFresh(page, suffix = '') {
  await page.goto(`${legacyUrl}${suffix}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('mobile viewport keeps the start node visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFresh(page);

  const visible = await page.locator('#input').evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight;
  });

  expect(visible).toBe(true);
});

test('fit view never renders editable text below 14 visual pixels', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFresh(page);

  const visualFontSize = await page.locator('#input p').evaluate((paragraph) => {
    const canvas = document.querySelector('#canvas');
    const scale = canvas.getBoundingClientRect().width / canvas.offsetWidth;
    return Number.parseFloat(getComputedStyle(paragraph).fontSize) * scale;
  });

  expect(visualFontSize).toBeGreaterThanOrEqual(14);
});

test('long Chinese titles wrap inside their node', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await openFresh(page);
  const title = '这是一个非常长的流程节点标题用于验证中文长文本能否在固定宽度节点中正确换行而不是溢出到相邻节点';

  await page.locator('#input h2').fill(title);
  const metrics = await page.locator('#input h2').evaluate((heading) => ({
    clientWidth: heading.clientWidth,
    scrollWidth: heading.scrollWidth,
    whiteSpace: getComputedStyle(heading).whiteSpace
  }));

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.whiteSpace).not.toBe('nowrap');
});

test('restored content remains autosavable after a second edit', async ({ page }) => {
  await openFresh(page);
  await page.locator('#input h2').fill('第一次修改');
  await page.getByRole('button', { name: '保存' }).click();
  await page.reload();
  await expect(page.locator('#input h2')).toHaveText('第一次修改');

  await page.locator('#input h2').fill('第二次修改');
  await page.locator('#input p').click();
  await page.reload();

  await expect(page.locator('#input h2')).toHaveText('第二次修改');
});

test('dragging a node persists without pressing Save', async ({ page }) => {
  await openFresh(page);
  const node = page.locator('#input');
  const before = await node.evaluate((element) => ({ left: element.style.left, top: element.style.top }));
  const box = await node.boundingBox();
  // Use the node's left padding rather than its rounded transparent corner.
  await page.mouse.move(box.x + 6, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 84, box.y + box.height + 46, { steps: 5 });
  await page.mouse.up();
  const moved = await node.evaluate((element) => ({ left: element.style.left, top: element.style.top }));
  expect(moved).not.toEqual(before);

  await page.reload();
  const restored = await node.evaluate((element) => ({ left: element.style.left, top: element.style.top }));
  expect(restored).toEqual(moved);
});

test('corrupt local state falls back without crashing the editor', async ({ page }) => {
  await page.goto(legacyUrl);
  await page.evaluate(([key]) => localStorage.setItem(key, '{broken-json'), [storageKey]);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.reload();

  await expect(page.locator('#input')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('two charts using the same theme keep separate persisted state', async ({ page }) => {
  await openFresh(page, '?chartId=chart-a');
  await page.locator('#input h2').fill('仅属于图A');
  await page.getByRole('button', { name: '保存' }).click();

  await page.goto(`${legacyUrl}?chartId=chart-b`);
  await expect(page.locator('#input h2')).toHaveText('用户输入');
});

test('PNG export downloads a usable image instead of raising a canvas error', async ({ page }) => {
  await openFresh(page);
  page.on('dialog', (dialog) => dialog.dismiss());

  const download = page.waitForEvent('download', { timeout: 5_000 });
  await page.getByRole('button', { name: '导出 PNG' }).click();
  const result = await download;

  expect(result.suggestedFilename()).toMatch(/\.png$/i);
  expect(await result.createReadStream()).toBeTruthy();
});
