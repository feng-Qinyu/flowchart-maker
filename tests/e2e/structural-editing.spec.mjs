import { expect, test } from '@playwright/test';

test('full structural edit, persistence, deletion, history, and JSON round-trip chain works', async ({ page }) => {
  const url = `/assets/sketch-editable-flowchart-template.html?chartId=structure-chain-${test.info().project.name}`;
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.evaluate(() => {
    window.flowchartEditor.addNode({ id: 'review', title: '人工复核', description: '新增结构节点' });
    window.flowchartEditor.addEdge({ id: 'review-edge', from: 'decision', to: 'review', label: '需复核' });
    window.flowchartEditor.setEdgeLabel('review-edge', '进入人工复核');
    window.flowchartEditor.relinkEdge('review-edge', { from: 'context', to: 'review' });
    window.flowchartEditor.save();
  });
  await page.reload();
  await expect(page.locator('#review')).toHaveText(/人工复核/);
  await expect(page.locator('[data-edge-id="review-edge"]')).toHaveCount(1);
  let graph = await page.evaluate(() => window.flowchartEditor.getGraph());
  expect(graph.edges.find((edge) => edge.id === 'review-edge')).toEqual(expect.objectContaining({
    from: 'context', to: 'review', label: '进入人工复核'
  }));

  await page.evaluate(() => window.flowchartEditor.removeEdge('review-edge'));
  await expect(page.locator('[data-edge-id="review-edge"]')).toHaveCount(0);
  await page.evaluate(() => window.flowchartEditor.removeNode('review'));
  await expect(page.locator('#review')).toHaveCount(0);
  await page.evaluate(() => window.flowchartEditor.undo());
  await expect(page.locator('#review')).toHaveCount(1);
  await page.evaluate(() => window.flowchartEditor.redo());
  await expect(page.locator('#review')).toHaveCount(0);
  await page.evaluate(() => window.flowchartEditor.undo());

  const exported = await page.evaluate(() => JSON.stringify(window.flowchartEditor.getGraph()));
  await page.evaluate(() => window.flowchartEditor.addNode({ id: 'temporary', title: '临时节点' }));
  await page.evaluate((source) => window.flowchartEditor.importGraph(source), exported);
  graph = await page.evaluate(() => window.flowchartEditor.getGraph());
  expect(graph.nodes.some((node) => node.id === 'review')).toBe(true);
  expect(graph.nodes.some((node) => node.id === 'temporary')).toBe(false);
  expect(graph.edges.some((edge) => edge.id === 'review-edge')).toBe(false);
});
