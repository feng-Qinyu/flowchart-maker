import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GRAPH_SCHEMA_VERSION,
  GraphValidationError,
  normalizeGraph,
  validateGraph
} from '../../src/core/graph-model.js';

function graph(overrides = {}) {
  return {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    chartId: 'unit-graph',
    title: '测试流程',
    theme: 'formal',
    direction: 'LR',
    canvas: { width: 800, height: 500, padding: 48, minScale: 0.7 },
    nodes: [
      {
        id: 'start', type: 'start', title: '开始', description: '输入',
        position: { x: 48, y: 100 }, size: { width: 220, height: 96 },
        groupId: null, style: {}
      },
      {
        id: 'end', type: 'end', title: '结束', description: '输出',
        position: { x: 420, y: 100 }, size: { width: 220, height: 96 },
        groupId: null, style: {}
      }
    ],
    edges: [
      {
        id: 'start-end', from: 'start', to: 'end', fromPort: 'right', toPort: 'left',
        label: '继续', kind: 'primary', routing: 'orthogonal'
      }
    ],
    groups: [],
    metadata: { createdBy: 'test', overview: false, subflows: [] },
    ...overrides
  };
}

test('normalizes a complete graph without storing DOM HTML', () => {
  const normalized = normalizeGraph(graph());
  assert.equal(normalized.schemaVersion, 1);
  assert.equal(normalized.nodes[0].title, '开始');
  assert.equal('html' in normalized.nodes[0], false);
  assert.deepEqual(validateGraph(normalized), []);
});

test('fills safe defaults while preserving every required public field', () => {
  const normalized = normalizeGraph({
    chartId: 'defaults',
    nodes: [{ id: 'only', title: '唯一节点' }],
    edges: []
  });

  assert.deepEqual(Object.keys(normalized).sort(), [
    'canvas', 'chartId', 'direction', 'edges', 'groups', 'metadata',
    'nodes', 'schemaVersion', 'theme', 'title'
  ]);
  assert.deepEqual(Object.keys(normalized.nodes[0]).sort(), [
    'description', 'groupId', 'id', 'position', 'size', 'style', 'title', 'type'
  ]);
});

test('rejects duplicate node IDs', () => {
  const duplicate = graph({ nodes: [graph().nodes[0], graph().nodes[0]] });
  assert.throws(() => normalizeGraph(duplicate), GraphValidationError);
});

test('rejects edges whose endpoints do not exist', () => {
  const invalid = graph({
    edges: [{
      id: 'missing', from: 'start', to: 'missing', fromPort: 'right', toPort: 'left',
      label: '', kind: 'primary', routing: 'orthogonal'
    }]
  });
  assert.throws(() => normalizeGraph(invalid), /unknown node "missing"/);
});

test('rejects invalid ports and unknown groups', () => {
  const invalidPort = structuredClone(graph());
  invalidPort.edges[0].fromPort = 'middle';
  assert.throws(() => normalizeGraph(invalidPort), /invalid fromPort/);

  const invalidGroup = structuredClone(graph());
  invalidGroup.nodes[0].groupId = 'missing-group';
  assert.throws(() => normalizeGraph(invalidGroup), /unknown group/);
});

test('removes executable markup from user-provided text fields', () => {
  const unsafe = graph();
  unsafe.nodes[0].title = '<img src=x onerror=alert(1)>安全标题<script>alert(2)</script>';
  unsafe.nodes[0].description = '<b>说明</b> & 内容';
  const normalized = normalizeGraph(unsafe);

  assert.equal(normalized.nodes[0].title, '安全标题');
  assert.equal(normalized.nodes[0].description, '说明 & 内容');
});
