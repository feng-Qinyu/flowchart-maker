import test from 'node:test';
import assert from 'node:assert/strict';

import { pathIntersectsNode, routeEdge } from '../../src/layout/edge-router.js';

const nodes = [
  { id: 'a', type: 'process', position: { x: 20, y: 100 }, size: { width: 200, height: 100 } },
  { id: 'blocker', type: 'process', position: { x: 300, y: 80 }, size: { width: 220, height: 140 } },
  { id: 'b', type: 'process', position: { x: 620, y: 100 }, size: { width: 200, height: 100 } }
];

test('uses node-boundary ports and routes around unrelated nodes', () => {
  const edge = {
    id: 'a-b', from: 'a', to: 'b', fromPort: 'right', toPort: 'left',
    label: '', kind: 'primary', routing: 'orthogonal'
  };
  const route = routeEdge(edge, nodes);

  assert.deepEqual(route.points[0], { x: 220, y: 150 });
  assert.deepEqual(route.points.at(-1), { x: 620, y: 150 });
  assert.equal(pathIntersectsNode(route.points, nodes[1]), false);
});

test('uses visible diamond corners as decision ports', () => {
  const decisionNodes = [
    { id: 'd', type: 'decision', position: { x: 100, y: 100 }, size: { width: 180, height: 180 } },
    { id: 'b', type: 'process', position: { x: 500, y: 130 }, size: { width: 220, height: 100 } }
  ];
  const route = routeEdge({
    id: 'd-b', from: 'd', to: 'b', fromPort: 'right', toPort: 'left',
    label: '是', kind: 'primary', routing: 'orthogonal'
  }, decisionNodes);

  assert.deepEqual(route.points[0], { x: 280, y: 190 });
});

test('returns a clear validation error for missing endpoints', () => {
  assert.throws(() => routeEdge({
    id: 'bad', from: 'missing', to: 'b', fromPort: 'right', toPort: 'left',
    label: '', kind: 'primary', routing: 'orthogonal'
  }, nodes), /missing source node/);
});
