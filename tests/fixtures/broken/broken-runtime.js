const issue = document.body.dataset.issue;
const workspace = document.querySelector('.workspace-viewport');
const graph = {
  schemaVersion: 1,
  chartId: `broken-${issue}`,
  title: '', theme: 'formal', direction: 'LR',
  canvas: { width: 1200, height: 600, padding: 48, minScale: 0.7 },
  nodes: [
    { id: 'start', type: 'start', title: '开始', description: '说明', position: { x: 30, y: 40 }, size: { width: 220, height: 96 }, groupId: null, style: {} },
    { id: 'next', type: 'process', title: '处理', description: '说明', position: { x: 340, y: 40 }, size: { width: 220, height: 96 }, groupId: null, style: {} }
  ],
  edges: [{ id: 'edge', from: 'start', to: issue === 'invalid-edge' ? 'missing' : 'next', fromPort: 'right', toPort: 'left', label: '', kind: 'primary', routing: 'orthogonal' }],
  groups: [], metadata: { overview: false, subflows: [] }
};

if (issue !== 'blank') {
  for (const node of graph.nodes) {
    const element = document.createElement('article');
    element.id = node.id;
    element.className = 'node';
    element.style.left = `${node.position.x}px`;
    element.style.top = `${node.position.y}px`;
    element.innerHTML = `<h2 class="node-title">${node.title}</h2><p class="node-description">${node.description}</p>`;
    workspace.append(element);
  }
}
if (issue === 'hidden') document.querySelectorAll('.node').forEach((node) => { node.style.display = 'none'; });
if (issue === 'overlap') document.querySelector('#next').style.left = '80px';
if (issue === 'overflow') {
  const title = document.querySelector('#start .node-title');
  title.textContent = '这是绝对不允许被节点裁切的超长中文标题'.repeat(5);
  Object.assign(title.style, { width: '90px', height: '24px', whiteSpace: 'nowrap', overflow: 'hidden' });
}
if (issue === 'unreachable') {
  workspace.style.overflow = 'hidden';
  workspace.style.width = '240px';
  document.querySelector('#next').style.left = '1000px';
}
if (issue === 'mobile-start') document.querySelector('#start').style.left = '900px';
if (issue === 'small-font') document.querySelectorAll('.node-title,.node-description').forEach((text) => { text.style.fontSize = '8px'; });
window.flowchartEditor = {
  getGraph: () => structuredClone(graph),
  exportPng: issue === 'png-export' ? async () => { throw new Error('intentional PNG failure'); } : undefined
};
