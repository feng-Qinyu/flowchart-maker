import { expect, test } from '@playwright/test';

const editorUrl = '/assets/formal-editable-flowchart-template.html?chartId=e2e-editor';

async function fresh(page) {
  await page.goto(editorUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('provides scrollable pan and bounded zoom controls without shrinking body text below 14px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fresh(page);
  await expect(page.locator('#input')).toBeInViewport();
  await expect(page.getByRole('button', { name: '放大' })).toBeVisible();
  await expect(page.getByRole('button', { name: '缩小' })).toBeVisible();
  await expect(page.getByRole('button', { name: '100%' })).toBeVisible();
  await expect(page.getByRole('button', { name: '适应窗口' })).toBeVisible();

  await page.getByRole('button', { name: '适应窗口' }).click();
  const metrics = await page.locator('.node-description').first().evaluate((element) => {
    const zoom = Number(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
    return { effectiveFont: Number.parseFloat(getComputedStyle(element).fontSize) * zoom };
  });
  expect(metrics.effectiveFont).toBeGreaterThanOrEqual(14);
  await expect(page.locator('.workspace-viewport')).toHaveCSS('overflow', 'auto');
});

test('supports drag edits and undo/redo through the shared runtime', async ({ page }) => {
  await fresh(page);
  const before = await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((node) => node.id === 'input').position);
  const box = await page.locator('#input').boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 68, box.y + box.height / 2 + 42, { steps: 4 });
  await page.mouse.up();
  const moved = await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((node) => node.id === 'input').position);
  expect(moved).not.toEqual(before);
  await page.getByRole('button', { name: '撤销' }).click();
  expect(await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((node) => node.id === 'input').position)).toEqual(before);
  await page.getByRole('button', { name: '重做' }).click();
  expect(await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((node) => node.id === 'input').position)).toEqual(moved);
});

test('sanitizes pasted HTML and grows nodes for long text', async ({ page }) => {
  await fresh(page);
  const title = page.locator('#input .node-title');
  const before = await page.locator('#input').evaluate((node) => node.getBoundingClientRect().height);
  await title.fill('<img src=x onerror=alert(1)>这是一个很长的中文标题'.repeat(8));
  await title.blur();
  const after = await page.locator('#input').evaluate((node) => ({
    height: node.getBoundingClientRect().height,
    overflow: node.scrollWidth > node.clientWidth + 1,
    html: node.innerHTML
  }));
  expect(after.height).toBeGreaterThan(before);
  expect(after.overflow).toBe(false);
  expect(after.html).not.toContain('<img');
});

test('downloads SVG and PNG presentation assets', async ({ page }) => {
  await fresh(page);
  for (const [button, extension] of [['导出 SVG', 'svg'], ['导出 PNG', 'png']]) {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${extension}$`, 'i'));
    expect(await download.createReadStream()).toBeTruthy();
  }
});

test('uses keyboard-accessible labelled controls and non-color-only feedback edges', async ({ page }) => {
  await fresh(page);
  const buttons = page.getByRole('button');
  expect(await buttons.count()).toBe(9);
  for (let index = 0; index < await buttons.count(); index += 1) {
    await expect(buttons.nth(index)).toHaveAccessibleName(/.+/);
  }
  await expect(page.locator('.edge-feedback')).toHaveAttribute('stroke-dasharray');
});
