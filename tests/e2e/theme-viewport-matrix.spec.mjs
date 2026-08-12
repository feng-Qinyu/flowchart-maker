import { expect, test } from '@playwright/test';

const themes = ['sketch', 'mono', 'glass', 'formal', 'blueprint', 'neon', 'editorial', 'pastel', 'brutal', 'dark'];
const viewports = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'desktop-1512', width: 1512, height: 982 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 }
];

async function inspect(page) {
  return page.evaluate(() => {
    const zoom = Number(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
    const viewport = document.querySelector('.workspace-viewport');
    const toolbar = document.querySelector('.toolbar');
    const nodes = [...document.querySelectorAll('.node')].map((element) => ({
      id: element.id,
      left: element.offsetLeft,
      top: element.offsetTop,
      right: element.offsetLeft + element.offsetWidth,
      bottom: element.offsetTop + element.offsetHeight,
      overflow: element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1,
      effectiveFont: Number.parseFloat(getComputedStyle(element.querySelector('.node-description')).fontSize) * zoom
    }));
    const overlaps = [];
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlaps.push([a.id, b.id]);
      }
    }
    const crossingEdges = [];
    const graph = window.flowchartEditor.getGraph();
    for (const path of document.querySelectorAll('.edge')) {
      const edge = graph.edges.find((candidate) => candidate.id === path.dataset.edgeId);
      const numbers = (path.getAttribute('d').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      const points = [];
      for (let index = 0; index < numbers.length; index += 2) points.push({ x: numbers[index], y: numbers[index + 1] });
      for (const node of nodes.filter((candidate) => candidate.id !== edge.from && candidate.id !== edge.to)) {
        for (let index = 1; index < points.length; index += 1) {
          const a = points[index - 1];
          const b = points[index];
          const verticalHit = a.x === b.x && a.x > node.left && a.x < node.right && Math.max(a.y, b.y) > node.top && Math.min(a.y, b.y) < node.bottom;
          const horizontalHit = a.y === b.y && a.y > node.top && a.y < node.bottom && Math.max(a.x, b.x) > node.left && Math.min(a.x, b.x) < node.right;
          if (verticalHit || horizontalHit) crossingEdges.push([edge.id, node.id]);
        }
      }
    }
    const toolbarRect = toolbar.getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    return {
      nodes,
      overlaps,
      crossingEdges,
      toolbar: { left: toolbarRect.left, right: toolbarRect.right, top: toolbarRect.top, bottom: toolbarRect.bottom },
      workspaceHeight: viewportRect.height,
      canvas: { scrollWidth: viewport.scrollWidth, scrollHeight: viewport.scrollHeight }
    };
  });
}

for (const theme of themes) {
  for (const viewport of viewports) {
    test(`${theme} passes ${viewport.name}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.setViewportSize(viewport);
      await page.goto(`/assets/${theme}-editable-flowchart-template.html?chartId=matrix-${theme}-${viewport.name}`);
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      await expect(page.locator('#input')).toBeInViewport();
      await expect(page.locator('.node')).toHaveCount(6);
      const metrics = await inspect(page);
      expect(metrics.nodes.filter((node) => node.overflow)).toEqual([]);
      expect(Math.min(...metrics.nodes.map((node) => node.effectiveFont))).toBeGreaterThanOrEqual(14);
      expect(metrics.overlaps).toEqual([]);
      expect(metrics.crossingEdges).toEqual([]);
      expect(metrics.toolbar.left).toBeGreaterThanOrEqual(0);
      expect(metrics.toolbar.right).toBeLessThanOrEqual(viewport.width + 1);
      expect(metrics.toolbar.top).toBeGreaterThanOrEqual(0);
      expect(metrics.toolbar.bottom).toBeLessThan(viewport.height);
      expect(metrics.workspaceHeight).toBeGreaterThan(240);
      expect(metrics.canvas.scrollWidth).toBeGreaterThan(0);
      expect(metrics.canvas.scrollHeight).toBeGreaterThan(0);

      const lastButton = page.getByRole('button', { name: '导出 PNG' });
      await lastButton.scrollIntoViewIfNeeded();
      await expect(lastButton).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}
