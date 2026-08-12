import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const sizes = ['small', 'medium', 'large', 'very-large'];
const viewports = [
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'desktop-1512', width: 1512, height: 982 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 }
];
const fixtures = Object.fromEntries(sizes.map((size) => [
  size,
  JSON.parse(readFileSync(resolve(`tests/fixtures/graphs/${size}.json`), 'utf8'))
]));

async function openFresh(page, chartId) {
  await page.goto(`/assets/formal-editable-flowchart-template.html?chartId=${chartId}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function graphMetrics(page) {
  return page.evaluate(() => {
    const graph = window.flowchartEditor.getGraph();
    const nodes = [...document.querySelectorAll('.node')].map((element) => ({
      id: element.id,
      left: element.offsetLeft,
      top: element.offsetTop,
      right: element.offsetLeft + element.offsetWidth,
      bottom: element.offsetTop + element.offsetHeight,
      textOverflow: element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1,
      bodyFont: Number.parseFloat(getComputedStyle(element.querySelector('.node-description')).fontSize)
    }));
    const overlaps = [];
    const crossingEdges = [];
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
          overlaps.push([a.id, b.id]);
        }
      }
    }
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
    const viewport = document.querySelector('.workspace-viewport');
    const stage = document.querySelector('.canvas-stage');
    return {
      graph,
      nodes,
      overlaps,
      crossingEdges,
      scroll: {
        width: viewport.scrollWidth,
        height: viewport.scrollHeight,
        stageWidth: stage.offsetWidth,
        stageHeight: stage.offsetHeight
      }
    };
  });
}

for (const size of sizes) {
  for (const viewport of viewports) {
    test(`${size} fixture passes at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(`/examples/${size}/flowchart.html?chartId=scale-${size}-${viewport.name}`);
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      const metrics = await graphMetrics(page);
      expect(metrics.nodes).toHaveLength(fixtures[size].nodes.length);
      expect(new Set(metrics.nodes.map((node) => `${node.left},${node.top}`)).size).toBe(fixtures[size].nodes.length);
      expect(metrics.overlaps).toEqual([]);
      expect(metrics.crossingEdges).toEqual([]);
      expect(metrics.nodes.filter((node) => node.textOverflow)).toEqual([]);
      expect(Math.min(...metrics.nodes.map((node) => node.bodyFont))).toBeGreaterThanOrEqual(14);
      expect(metrics.scroll.width).toBeGreaterThanOrEqual(metrics.scroll.stageWidth);
      expect(metrics.scroll.height).toBeGreaterThanOrEqual(metrics.scroll.stageHeight);

      const unreachable = await page.evaluate(() => {
        const viewportElement = document.querySelector('.workspace-viewport');
        return [...document.querySelectorAll('.node')].filter((node) => {
          node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const nodeRect = node.getBoundingClientRect();
          const viewportRect = viewportElement.getBoundingClientRect();
          return nodeRect.right <= viewportRect.left || nodeRect.left >= viewportRect.right ||
            nodeRect.bottom <= viewportRect.top || nodeRect.top >= viewportRect.bottom;
        }).map((node) => node.id);
      });
      expect(unreachable).toEqual([]);

      if (size === 'large') expect(metrics.graph.metadata.overview).toBe(true);
      if (size === 'very-large') {
        expect(metrics.graph.metadata.overview).toBe(true);
        expect(metrics.graph.metadata.subflows.length).toBeGreaterThanOrEqual(3);
        await expect(page.locator('.scale-navigation')).toBeVisible();
        await expect(page.locator('.scale-summary')).toContainText('总览');
        await expect(page.locator('.subflow-select option')).toHaveCount(metrics.graph.metadata.subflows.length + 1);
        await page.locator('.subflow-select').selectOption(metrics.graph.metadata.subflows.at(-1).id);
        await expect(page.locator(`#${metrics.graph.metadata.subflows.at(-1).nodeIds[0]}`)).toBeInViewport();
      }
    });
  }
}
