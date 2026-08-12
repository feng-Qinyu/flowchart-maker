import test from 'node:test';
import assert from 'node:assert/strict';

import { layoutGraph, nodeBoxesOverlap, resolveCollisions } from '../../src/layout/layout-engine.js';

function graphOfSize(count, direction = 'LR') {
  const nodes = Array.from({ length: count }, (_, index) => ({
    id: `n${index + 1}`,
    type: index === 0 ? 'start' : index === count - 1 ? 'end' : index % 7 === 0 ? 'decision' : 'process',
    title: `节点 ${index + 1}`,
    description: index % 5 === 0 ? '包含较长的中文说明文字，用于验证节点能够增长' : '',
    position: { x: 0, y: 0 },
    size: { width: 220, height: 96 },
    groupId: index < Math.ceil(count / 2) ? 'phase-a' : 'phase-b',
    style: {}
  }));
  const edges = nodes.slice(1).map((node, index) => ({
    id: `e${index + 1}`,
    from: nodes[index].id,
    to: node.id,
    fromPort: direction === 'TB' ? 'bottom' : 'right',
    toPort: direction === 'TB' ? 'top' : 'left',
    label: '', kind: 'primary', routing: 'orthogonal'
  }));
  return {
    schemaVersion: 1, chartId: `graph-${count}`, title: '', theme: 'formal', direction,
    canvas: { width: 800, height: 500, padding: 48, minScale: 0.7 },
    nodes, edges,
    groups: [
      { id: 'phase-a', title: '阶段A', type: 'phase', style: {} },
      { id: 'phase-b', title: '阶段B', type: 'phase', style: {} }
    ],
    metadata: { overview: false, subflows: [] }
  };
}

test('lays out horizontal graphs without node overlap', () => {
  const result = layoutGraph(graphOfSize(20));
  for (let i = 0; i < result.nodes.length; i += 1) {
    for (let j = i + 1; j < result.nodes.length; j += 1) {
      assert.equal(nodeBoxesOverlap(result.nodes[i], result.nodes[j]), false);
    }
  }
  assert.ok(result.canvas.width > 800);
  assert.ok(result.canvas.height > 500);
});

test('centers mixed-height nodes on the same horizontal row', () => {
  const input = graphOfSize(4);
  input.groups = [];
  input.nodes.forEach((node) => { node.groupId = null; });
  input.nodes[1].type = 'decision';
  input.nodes[1].size.height = 220;
  input.nodes[3].description = '额外说明文字'.repeat(10);

  const result = layoutGraph(input);
  const centers = result.nodes.map((node) => node.position.y + node.size.height / 2);
  assert.equal(new Set(centers).size, 1);
});

test('supports vertical layout and group bounds contain their nodes', () => {
  const result = layoutGraph(graphOfSize(20, 'TB'));
  assert.ok(result.nodes[1].position.y >= result.nodes[0].position.y);
  for (const group of result.groups) {
    const children = result.nodes.filter((node) => node.groupId === group.id);
    for (const child of children) {
      assert.ok(child.position.x >= group.bounds.x);
      assert.ok(child.position.y >= group.bounds.y);
      assert.ok(child.position.x + child.size.width <= group.bounds.x + group.bounds.width);
      assert.ok(child.position.y + child.size.height <= group.bounds.y + group.bounds.height);
    }
  }
});

test('marks 40-node graphs as overview-capable without shrinking text', () => {
  const result = layoutGraph(graphOfSize(40));
  assert.equal(result.metadata.overview, true);
  assert.equal(result.canvas.minScale >= 0.7, true);
  assert.equal(result.nodes.every((node) => node.size.width >= 220), true);
});

test('splits graphs over 60 nodes into overview subflows', () => {
  const result = layoutGraph(graphOfSize(80));
  assert.equal(result.metadata.overview, true);
  assert.ok(result.metadata.subflows.length >= 2);
  assert.equal(result.metadata.subflows.flatMap((subflow) => subflow.nodeIds).length, 80);
});

test('repairs a collision after content or manual size changes and expands the canvas', () => {
  const input = layoutGraph(graphOfSize(8));
  const first = input.nodes[0];
  const below = input.nodes.find((node) => node.position.x === first.position.x && node.position.y > first.position.y);
  first.size.height = below.position.y - first.position.y + 80;
  assert.equal(nodeBoxesOverlap(first, below, 0), true);
  const repaired = resolveCollisions(input);
  const repairedFirst = repaired.nodes.find((node) => node.id === first.id);
  const repairedBelow = repaired.nodes.find((node) => node.id === below.id);
  assert.equal(nodeBoxesOverlap(repairedFirst, repairedBelow, 0), false);
  assert.ok(repaired.canvas.height >= repairedBelow.position.y + repairedBelow.size.height + repaired.canvas.padding);
});
