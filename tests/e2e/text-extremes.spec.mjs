import { expect, test } from '@playwright/test';

const texts = [
  { title: '这是用于验证长中文标题自然换行且不会形成无意义单字竖排的测试内容'.repeat(2), description: '短说明' },
  { title: '二百字说明', description: '这是用于验证超长说明文字可以自动换行并推动节点增高的业务说明。'.repeat(8) },
  { title: 'A'.repeat(120), description: '连续英文字符也必须安全断行' },
  { title: 'AI Agent 与人工协作流程 Mixed 中文 English 2026', description: '中英文混排' },
  { title: '人工\n换行标题', description: '第一行\n第二行\n第三行' },
  { title: '列表内容', description: '1. 输入检查\n2. 权限确认\n- 记录结果' },
  { title: '', description: '空标题仍应保留可编辑占位提示' },
  { title: '<>&"\' 特殊字符', description: 'HTML 字符必须作为文字处理' }
];

function extremeGraph() {
  const nodes = texts.map((text, index) => ({
    id: `text-${index + 1}`,
    type: index === 3 ? 'decision' : index === 0 ? 'start' : index === texts.length - 1 ? 'end' : 'process',
    ...text,
    position: { x: 0, y: 0 },
    size: { width: index === 3 ? 200 : 240, height: index === 3 ? 180 : 96 },
    groupId: null,
    style: {}
  }));
  return {
    schemaVersion: 1,
    chartId: 'text-extremes',
    title: '文本极限验收',
    theme: 'formal',
    direction: 'LR',
    canvas: { width: 960, height: 640, padding: 48, minScale: 0.7 },
    nodes,
    edges: nodes.slice(1).map((node, index) => ({
      id: `text-edge-${index + 1}`,
      from: nodes[index].id,
      to: node.id,
      fromPort: 'right',
      toPort: 'left',
      label: index === 2 ? '中英文 mixed label '.repeat(4) : '',
      kind: index === 5 ? 'feedback' : 'primary',
      routing: 'orthogonal'
    })),
    groups: [],
    metadata: { overview: false, subflows: [] }
  };
}

async function overlapAndOverflow(page) {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.node')].map((element) => ({
      id: element.id,
      x: element.offsetLeft,
      y: element.offsetTop,
      width: element.offsetWidth,
      height: element.offsetHeight,
      overflow: element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1
    }));
    const overlaps = [];
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        if (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y) overlaps.push([a.id, b.id]);
      }
    }
    return { nodes, overlaps };
  });
}

test('all required text extremes wrap, grow, persist, and export as safe text', async ({ page }) => {
  await page.goto(`/assets/formal-editable-flowchart-template.html?chartId=text-extremes-${test.info().project.name}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.evaluate((graph) => window.flowchartEditor.importGraph(graph), extremeGraph());

  let metrics = await overlapAndOverflow(page);
  expect(metrics.nodes.filter((node) => node.overflow)).toEqual([]);
  expect(metrics.overlaps).toEqual([]);
  expect(metrics.nodes[0].height).toBeGreaterThan(96);
  expect(metrics.nodes[1].height).toBeGreaterThan(200);
  expect(metrics.nodes[2].height).toBeGreaterThan(96);
  await expect(page.locator('#text-5 .node-title')).toHaveText('人工\n换行标题');
  await expect(page.locator('#text-7 .node-title')).toBeEmpty();

  const edgeBefore = await page.locator('[data-edge-id="text-edge-1"]').getAttribute('d');
  await page.locator('#text-1 .node-description').fill('内容变化后节点继续增长并重新计算箭头端口。'.repeat(10));
  await page.locator('#text-1 .node-description').blur();
  const edgeAfter = await page.locator('[data-edge-id="text-edge-1"]').getAttribute('d');
  expect(edgeAfter).not.toBe(edgeBefore);
  metrics = await overlapAndOverflow(page);
  expect(metrics.nodes.filter((node) => node.overflow)).toEqual([]);
  expect(metrics.overlaps).toEqual([]);

  await page.evaluate(() => { window.__pasteExecuted = false; });
  await page.locator('#text-7 .node-title').evaluate((element) => {
    element.focus();
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: () => '<img src=x onerror="window.__pasteExecuted=true">安全标题<script>window.__pasteExecuted=true</script>' }
    });
    element.dispatchEvent(event);
    element.blur();
  });
  expect(await page.evaluate(() => window.__pasteExecuted)).toBe(false);
  await expect(page.locator('#text-7 img, #text-7 script')).toHaveCount(0);
  await expect(page.locator('#text-7 .node-title')).toHaveText('安全标题');

  await page.reload();
  await expect(page.locator('#text-1 .node-description')).toContainText('内容变化后节点继续增长');
  await expect(page.locator('#text-7 .node-title')).toHaveText('安全标题');

  const jsonPending = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 JSON' }).click();
  const jsonStream = await (await jsonPending).createReadStream();
  const jsonChunks = [];
  for await (const chunk of jsonStream) jsonChunks.push(chunk);
  const exportedGraph = JSON.parse(Buffer.concat(jsonChunks).toString('utf8'));
  expect(exportedGraph.nodes.find((node) => node.id === 'text-7').title).toBe('安全标题');
  expect(exportedGraph.nodes.find((node) => node.id === 'text-1').description).toContain('内容变化后节点继续增长');

  const svgPending = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 SVG' }).click();
  const svgStream = await (await svgPending).createReadStream();
  const svgChunks = [];
  for await (const chunk of svgStream) svgChunks.push(chunk);
  const svg = Buffer.concat(svgChunks).toString('utf8');
  expect(svg).toContain('安全标题');
  expect(svg).toContain('内容变化后节点继续增长');
  expect(svg).not.toContain('<script>');
});
