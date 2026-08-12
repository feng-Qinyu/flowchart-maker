import { expect, test } from '@playwright/test';

const themes = ['sketch', 'mono', 'glass', 'formal', 'blueprint', 'neon', 'editorial', 'pastel', 'brutal', 'dark'];

function contrastMetrics() {
  function rgba(value) {
    const numbers = value.match(/[\d.]+/g)?.map(Number) || [];
    return { r: numbers[0], g: numbers[1], b: numbers[2], a: numbers[3] ?? 1 };
  }
  function composite(front, back) {
    return {
      r: front.r * front.a + back.r * (1 - front.a),
      g: front.g * front.a + back.g * (1 - front.a),
      b: front.b * front.a + back.b * (1 - front.a),
      a: 1
    };
  }
  function luminance(color) {
    const channels = [color.r, color.g, color.b].map((value) => {
      const normalized = value / 255;
      return normalized <= .04045 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
    });
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  }
  function ratio(first, second) {
    const light = Math.max(luminance(first), luminance(second));
    const dark = Math.min(luminance(first), luminance(second));
    return (light + .05) / (dark + .05);
  }
  const canvasElement = document.querySelector('.canvas');
  const nodeElement = document.querySelector('.node');
  const titleElement = nodeElement.querySelector('.node-title');
  const descriptionElement = nodeElement.querySelector('.node-description');
  const canvas = rgba(getComputedStyle(canvasElement).backgroundColor);
  const rawNode = rgba(getComputedStyle(nodeElement).backgroundColor);
  const node = rawNode.a < 1 ? composite(rawNode, canvas) : rawNode;
  return {
    title: ratio(rgba(getComputedStyle(titleElement).color), node),
    description: ratio(rgba(getComputedStyle(descriptionElement).color), node),
    primaryEdge: ratio(rgba(getComputedStyle(document.querySelector('.edge:not(.edge-feedback)')).stroke), canvas),
    feedbackEdge: ratio(rgba(getComputedStyle(document.querySelector('.edge-feedback')).stroke), canvas)
  };
}

for (const theme of themes) {
  test(`${theme} meets text and important-graphic contrast thresholds`, async ({ page }) => {
    await page.goto(`/assets/${theme}-editable-flowchart-template.html?chartId=contrast-${theme}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const metrics = await page.evaluate(contrastMetrics);
    expect(metrics.title).toBeGreaterThanOrEqual(4.5);
    expect(metrics.description).toBeGreaterThanOrEqual(4.5);
    expect(metrics.primaryEdge).toBeGreaterThanOrEqual(3);
    expect(metrics.feedbackEdge).toBeGreaterThanOrEqual(3);
  });
}

test('toolbar, node selection and keyboard shortcuts expose usable keyboard semantics', async ({ page }) => {
  await page.goto('/assets/formal-editable-flowchart-template.html?chartId=keyboard-a11y');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.evaluate(() => document.querySelector('[data-action="add-node"]').focus());
  await expect(page.getByRole('button', { name: '新增节点' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.node')).toHaveCount(7);
  for (const button of await page.getByRole('button').all()) await expect(button).toHaveAccessibleName(/.+/);

  await page.locator('#input').focus();
  await page.locator('#input').press('Enter');
  await expect(page.locator('#input')).toHaveClass(/selected/);
  const outline = await page.locator('#input').evaluate((node) => getComputedStyle(node).outlineWidth);
  expect(Number.parseFloat(outline)).toBeGreaterThanOrEqual(3);
  await expect(page.locator('.edge-feedback')).toHaveAttribute('stroke-dasharray');
});
