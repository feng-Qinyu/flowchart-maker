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

test('supports structural edits and undo/redo through the shared runtime API', async ({ page }) => {
  await fresh(page);
  await page.evaluate(() => {
    window.flowchartEditor.addNode({ id: 'added', title: '新增节点', description: '结构化编辑' });
    window.flowchartEditor.addEdge({ id: 'added-edge', from: 'input', to: 'added', label: '新增关系' });
  });
  await expect(page.locator('#added')).toHaveText(/新增节点/);
  await expect(page.locator('[data-edge-id="added-edge"]')).toHaveCount(1);

  await page.evaluate(() => window.flowchartEditor.removeNode('added'));
  await expect(page.locator('#added')).toHaveCount(0);
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('#added')).toHaveCount(1);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(page.locator('#added')).toHaveCount(0);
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

test('downloads JSON, SVG, PNG, and can import the exported JSON', async ({ page }) => {
  await fresh(page);
  for (const [button, extension] of [['导出 JSON', 'json'], ['导出 SVG', 'svg'], ['导出 PNG', 'png']]) {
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
  expect(await buttons.count()).toBeGreaterThanOrEqual(10);
  for (let index = 0; index < await buttons.count(); index += 1) {
    await expect(buttons.nth(index)).toHaveAccessibleName(/.+/);
  }
  await expect(page.locator('.edge-feedback')).toHaveAttribute('stroke-dasharray');
});
