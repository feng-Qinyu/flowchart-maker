import { expect, test } from '@playwright/test';

async function expectDownload(page, buttonName) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: buttonName }).click();
  const download = await pending;
  expect(await download.createReadStream()).toBeTruthy();
}

test('standalone template remains editable, persistent, draggable, and exportable offline', async ({ page, context }) => {
  const externalRequests = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') await route.continue();
    else {
      externalRequests.push(url.href);
      await route.abort('internetdisconnected');
    }
  });
  await page.goto('/assets/dark-editable-flowchart-template.html?chartId=offline-e2e');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await context.setOffline(true);

  const title = page.locator('#input .node-title');
  await title.fill('离线编辑成功');
  await title.blur();
  const node = page.locator('#input');
  const box = await node.boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 68, box.y + box.height / 2 + 35, { steps: 4 });
  await page.mouse.up();
  const movedPosition = await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((item) => item.id === 'input').position);
  expect(movedPosition.x).toBeGreaterThan(48);

  await expectDownload(page, '导出 JSON');
  await expectDownload(page, '导出 SVG');
  await expectDownload(page, '导出 PNG');
  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);

  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('#input .node-title')).toHaveText('离线编辑成功');
  const restoredPosition = await page.evaluate(() => window.flowchartEditor.getGraph().nodes.find((item) => item.id === 'input').position);
  expect(restoredPosition).toEqual(movedPosition);
});
