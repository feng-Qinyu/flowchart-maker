import { expect, test } from '@playwright/test';

async function fresh(page, id) {
  await page.goto(`/assets/formal-editable-flowchart-template.html?chartId=${id}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('reset cancellation preserves presentation edits and confirmation restores defaults', async ({ page }) => {
  await fresh(page, `reset-${test.info().project.name}`);
  await page.locator('#input .node-title').fill('不能误删的修改');
  await page.locator('#input .node-title').blur();

  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: '重置' }).click();
  await expect(page.locator('#input .node-title')).toHaveText('不能误删的修改');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '重置' }).click();
  await expect(page.locator('#input .node-title')).toHaveText('用户输入');
  await page.reload();
  await expect(page.locator('#input .node-title')).toHaveText('用户输入');
});

test('text and drag edits auto-save without a manual save button', async ({ page }) => {
  await fresh(page, `autosave-${test.info().project.name}`);
  await expect(page.getByRole('button', { name: '保存', exact: true })).toHaveCount(0);

  await page.locator('#input .node-title').fill('自动保存文字');
  await page.locator('#input .node-title').blur();
  const node = page.locator('#input');
  const box = await node.boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 64, box.y + box.height / 2 + 42, { steps: 4 });
  await page.mouse.up();
  const moved = await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((item) => item.id === 'input').position);

  await page.reload();
  await expect(page.locator('#input .node-title')).toHaveText('自动保存文字');
  expect(await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((item) => item.id === 'input').position)).toEqual(moved);
});
