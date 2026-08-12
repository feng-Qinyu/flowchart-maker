import test from 'node:test';
import assert from 'node:assert/strict';

import { createMemoryStorage, createStateManager, storageKey } from '../../src/core/state-manager.js';

function initialGraph(chartId = 'chart-a') {
  return {
    schemaVersion: 1,
    chartId,
    title: '', theme: 'sketch', direction: 'LR',
    canvas: { width: 800, height: 500, padding: 48, minScale: 0.7 },
    nodes: [{
      id: 'a', type: 'process', title: '初始', description: '',
      position: { x: 50, y: 50 }, size: { width: 220, height: 96 },
      groupId: null, style: {}
    }],
    edges: [], groups: [], metadata: { overview: false, subflows: [] }
  };
}

test('uses chart-specific versioned storage keys', () => {
  assert.equal(storageKey('one'), 'flowchart:one:v1');
  assert.notEqual(storageKey('one'), storageKey('two'));
});

test('commits and reloads structured graph state', () => {
  const storage = createMemoryStorage();
  const manager = createStateManager({ storage, initialGraph: initialGraph() });
  const next = structuredClone(manager.getState());
  next.nodes[0].title = '第一次修改';
  manager.commit(next);

  const restored = createStateManager({ storage, initialGraph: initialGraph() });
  assert.equal(restored.getState().nodes[0].title, '第一次修改');
  assert.equal(JSON.stringify(restored.getState()).includes('innerHTML'), false);
});

test('backs up corrupt state and safely restores defaults', () => {
  const storage = createMemoryStorage();
  storage.setItem(storageKey('chart-a'), '{broken');
  const manager = createStateManager({ storage, initialGraph: initialGraph() });

  assert.equal(manager.getState().nodes[0].title, '初始');
  assert.equal(storage.getItem(`${storageKey('chart-a')}:corrupt`), '{broken');
});

test('backs up a legacy key before migrating its compatible graph', () => {
  const storage = createMemoryStorage();
  const legacy = initialGraph();
  legacy.nodes[0].title = '旧版内容';
  storage.setItem('old-flowchart-key', JSON.stringify(legacy));

  const manager = createStateManager({
    storage,
    initialGraph: initialGraph(),
    legacyKeys: ['old-flowchart-key']
  });

  assert.equal(manager.getState().nodes[0].title, '旧版内容');
  assert.equal(storage.getItem('old-flowchart-key:backup'), JSON.stringify(legacy));
  assert.equal(storage.getItem('old-flowchart-key'), null);
});

test('supports undo and redo for committed graph edits', () => {
  const manager = createStateManager({ storage: createMemoryStorage(), initialGraph: initialGraph() });
  const second = structuredClone(manager.getState());
  second.nodes[0].title = '第二版';
  manager.commit(second);
  const third = structuredClone(manager.getState());
  third.nodes[0].title = '第三版';
  manager.commit(third);

  assert.equal(manager.undo().nodes[0].title, '第二版');
  assert.equal(manager.redo().nodes[0].title, '第三版');
});

test('reset is a no-op when confirmation is declined', () => {
  const manager = createStateManager({ storage: createMemoryStorage(), initialGraph: initialGraph() });
  const modified = structuredClone(manager.getState());
  modified.nodes[0].title = '保留我';
  manager.commit(modified);

  assert.equal(manager.reset(() => false), false);
  assert.equal(manager.getState().nodes[0].title, '保留我');
  assert.equal(manager.reset(() => true), true);
  assert.equal(manager.getState().nodes[0].title, '初始');
});
