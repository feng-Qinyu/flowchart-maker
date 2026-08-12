import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const destination = resolve('tests/fixtures/graphs');
mkdirSync(destination, { recursive: true });

function makeGraph(name, count) {
  const nodes = Array.from({ length: count }, (_, index) => {
    const last = index === count - 1;
    const secondEnd = count >= 20 && index === count - 2;
    const type = index === 0 ? 'start' : last || secondEnd ? 'end' : index % 7 === 0 ? 'decision' : 'process';
    return {
      id: `n${index + 1}`,
      type,
      title: index === 0 ? 'Start 开始' : index % 6 === 0 ? `Review 审核 ${index + 1}` : `业务节点 ${index + 1}`,
      description: index % 5 === 0
        ? '处理来自上游的业务数据，完成检查、记录和结果反馈。'
        : `第 ${index + 1} 步说明`,
      position: { x: 0, y: 0 },
      size: { width: type === 'decision' ? 180 : 220, height: type === 'decision' ? 180 : 96 },
      groupId: index < Math.ceil(count / 2) ? 'lane-request' : 'lane-delivery',
      style: {}
    };
  });

  const edges = nodes.slice(1).map((node, index) => ({
    id: `e${index + 1}`,
    from: nodes[index].id,
    to: node.id,
    fromPort: 'right',
    toPort: 'left',
    label: index === 2 ? '检查完成并满足全部业务条件后继续' : index % 7 === 6 ? '是 / Yes' : '',
    kind: 'primary',
    routing: 'orthogonal'
  }));
  if (count >= 6) {
    edges.push({
      id: 'feedback-loop', from: nodes.at(-1).id, to: nodes[Math.min(2, count - 1)].id,
      fromPort: 'bottom', toPort: 'bottom', label: '反馈后重新处理', kind: 'feedback', routing: 'orthogonal'
    });
  }

  return {
    schemaVersion: 1,
    chartId: `${name}-acceptance`,
    title: `${name} 验收流程`,
    theme: 'formal',
    direction: 'LR',
    canvas: { width: 960, height: 640, padding: 48, minScale: 0.7 },
    nodes,
    edges,
    groups: [
      { id: 'lane-request', title: '受理泳道', type: 'swimlane', style: {} },
      { id: 'lane-delivery', title: '交付泳道', type: 'swimlane', style: {} }
    ],
    metadata: { createdBy: 'flowchart-maker acceptance fixtures', overview: false, subflows: [] }
  };
}

for (const [name, count] of [['small', 6], ['medium', 20], ['large', 40], ['very-large', 80]]) {
  writeFileSync(resolve(destination, `${name}.json`), `${JSON.stringify(makeGraph(name, count), null, 2)}\n`);
}
