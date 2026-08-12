import { expect, test } from '@playwright/test';
import { inspectFlowchartPage } from '../../scripts/check_flowchart_layout.mjs';

const broken = [
  ['blank.html', 'BLANK_PAGE'],
  ['hidden-nodes.html', 'ALL_NODES_HIDDEN'],
  ['overlap.html', 'NODE_OVERLAP'],
  ['text-overflow.html', 'TEXT_OVERFLOW'],
  ['invalid-edge.html', 'INVALID_EDGE_TARGET'],
  ['unreachable-node.html', 'UNREACHABLE_NODE'],
  ['mobile-start-hidden.html', 'MOBILE_START_NOT_VISIBLE'],
  ['small-font.html', 'FONT_TOO_SMALL']
];

test('browser checker accepts a correct standalone template including PNG export', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/assets/formal-editable-flowchart-template.html?chartId=checker-good');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  expect(await inspectFlowchartPage(page, { testPng: true })).toEqual([]);
});

for (const [fixture, expectedCode] of broken) {
  test(`browser checker rejects ${fixture} with ${expectedCode}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/tests/fixtures/broken/${fixture}`);
    const issues = await inspectFlowchartPage(page);
    expect(issues.map((issue) => issue.code)).toContain(expectedCode);
  });
}

test('browser checker reports an intentional PNG export failure', async ({ page }) => {
  await page.goto('/tests/fixtures/broken/png-export-failure.html');
  const issues = await inspectFlowchartPage(page, { testPng: true });
  expect(issues.map((issue) => issue.code)).toContain('PNG_EXPORT_FAILED');
});
