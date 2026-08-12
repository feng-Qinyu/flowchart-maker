import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const medium = JSON.parse(readFileSync(resolve('tests/fixtures/graphs/medium.json'), 'utf8'));

async function fresh(page, id) {
  await page.goto(`/assets/formal-editable-flowchart-template.html?chartId=${id}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

test('reset cancellation preserves edits and confirmation restores defaults', async ({ page }) => {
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

test('layout selector provides persistent horizontal-group and vertical-swimlane choices', async ({ page }) => {
  await fresh(page, `layout-${test.info().project.name}`);
  await page.evaluate((fixture) => window.flowchartEditor.importGraph(fixture), medium);
  const before = await page.evaluate(() => window.flowchartEditor.getGraph().nodes.map((node) => node.position));
  await page.locator('.layout-select').selectOption('TB');
  const after = await page.evaluate(() => window.flowchartEditor.getGraph());
  expect(after.direction).toBe('TB');
  expect(after.nodes.map((node) => node.position)).not.toEqual(before);
  await page.reload();
  await expect(page.locator('.layout-select')).toHaveValue('TB');
  expect((await page.evaluate(() => window.flowchartEditor.getGraph())).direction).toBe('TB');
});

test('selected edges can be relinked and relabelled from visible controls', async ({ page }) => {
  await fresh(page, `relink-${test.info().project.name}`);
  await page.locator('[data-edge-id="input-context"]').click({ force: true });
  const answers = ['input', 'runtime', '跳过上下文'];
  page.on('dialog', async (dialog) => dialog.accept(answers.shift()));
  await page.getByRole('button', { name: '修改连线' }).click();
  await expect.poll(async () => (await page.evaluate(() => window.flowchartEditor.getGraph())).edges.find((edge) => edge.id === 'input-context')).toEqual(expect.objectContaining({
    from: 'input', to: 'runtime', label: '跳过上下文'
  }));
});

test('hidden file input imports valid JSON and reports invalid JSON without crashing', async ({ page }) => {
  await fresh(page, `file-import-${test.info().project.name}`);
  const imported = structuredClone(medium);
  imported.nodes[0].title = '文件导入成功';
  await page.locator('.json-file-input').setInputFiles({
    name: 'valid-flowchart.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(imported))
  });
  await expect(page.locator('#n1 .node-title')).toHaveText('文件导入成功');

  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.locator('.json-file-input').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{broken')
  });
  await expect(page.locator('.status-toast')).toContainText('无法解析流程图 JSON');
  await expect(page.locator('#n1')).toBeVisible();
  expect(errors).toEqual([]);
});
