import { expect, test } from '@playwright/test';

const editorUrl = '/assets/blueprint-editable-flowchart-template.html?chartId=presentation-editing';

async function fresh(page) {
  await page.goto(editorUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('shows only lightweight presentation controls', async ({ page }) => {
  await fresh(page);

  for (const label of ['新增节点', '删除节点', '新增连线', '修改连线', '删除连线', '保存', '导入 JSON', '导出 JSON']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
  }
  await expect(page.locator('.layout-select')).toHaveCount(0);
  await expect(page.locator('.json-file-input')).toHaveCount(0);
  await expect(page.locator('.resize-handle')).toHaveCount(0);

  for (const label of ['撤销', '重做', '重置', '缩小', '放大', '100%', '适应窗口', '导出 SVG', '导出 PNG']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
});

test('a single click enters text editing without a node rerender stealing focus', async ({ page }) => {
  await fresh(page);
  const title = page.locator('#input .node-title');

  await title.click();
  await expect(title).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('点击即可编辑');
  await title.blur();

  await expect(page.locator('#input .node-title')).toHaveText('点击即可编辑');
  await page.reload();
  await expect(page.locator('#input .node-title')).toHaveText('点击即可编辑');
});

test('dragging near another node centerline snaps into alignment and keeps a straight edge', async ({ page }) => {
  await fresh(page);
  const source = page.locator('#input');
  const target = page.locator('#context');
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();

  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2 + 36,
    targetBox.y + targetBox.height / 2 + 7,
    { steps: 4 }
  );
  await page.mouse.up();

  const result = await page.evaluate(() => {
    const sourceElement = document.querySelector('#input');
    const targetElement = document.querySelector('#context');
    const sourceCenter = sourceElement.offsetTop + sourceElement.offsetHeight / 2;
    const targetCenter = targetElement.offsetTop + targetElement.offsetHeight / 2;
    const path = document.querySelector('[data-edge-id="input-context"]').getAttribute('d');
    const points = (path.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    return { sourceCenter, targetCenter, pointCount: points.length / 2 };
  });

  expect(result.sourceCenter).toBe(result.targetCenter);
  expect(result.pointCount).toBe(2);
});

test('public runtime stays focused on presentation edits rather than graph construction', async ({ page }) => {
  await fresh(page);
  const api = await page.evaluate(() => ({
    addNode: typeof window.flowchartEditor.addNode,
    removeNode: typeof window.flowchartEditor.removeNode,
    addEdge: typeof window.flowchartEditor.addEdge,
    removeEdge: typeof window.flowchartEditor.removeEdge,
    relinkEdge: typeof window.flowchartEditor.relinkEdge,
    importGraph: typeof window.flowchartEditor.importGraph,
    exportJson: typeof window.flowchartEditor.exportJson,
    getGraph: typeof window.flowchartEditor.getGraph,
    exportSvg: typeof window.flowchartEditor.exportSvg,
    exportPng: typeof window.flowchartEditor.exportPng
  }));

  expect(api).toEqual({
    addNode: 'undefined', removeNode: 'undefined', addEdge: 'undefined', removeEdge: 'undefined',
    relinkEdge: 'undefined', importGraph: 'undefined', exportJson: 'undefined',
    getGraph: 'function', exportSvg: 'function', exportPng: 'function'
  });
});
