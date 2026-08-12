import { expect, test } from '@playwright/test';

const themes = ['sketch', 'mono', 'glass', 'formal', 'blueprint', 'neon', 'editorial', 'pastel', 'brutal', 'dark'];

for (const theme of themes) {
  test(`${theme} desktop appearance`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/assets/${theme}-editable-flowchart-template.html?chartId=visual-${theme}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page).toHaveScreenshot(`${theme}-desktop.png`, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002 });
  });
}

for (const theme of ['sketch', 'formal', 'dark']) {
  test(`${theme} mobile appearance`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/assets/${theme}-editable-flowchart-template.html?chartId=visual-${theme}-mobile`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page).toHaveScreenshot(`${theme}-mobile.png`, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.002 });
  });
}
