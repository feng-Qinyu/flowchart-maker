import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { normalizeGraph } from '../../src/core/graph-model.js';

function fixture(name) {
  return normalizeGraph(JSON.parse(readFileSync(new URL(`../fixtures/graphs/${name}.json`, import.meta.url), 'utf8')));
}

test('ships fixed 6, 20, 40, and 80 node acceptance graphs', () => {
  assert.equal(fixture('small').nodes.length, 6);
  assert.equal(fixture('medium').nodes.length, 20);
  assert.equal(fixture('large').nodes.length, 40);
  assert.equal(fixture('very-large').nodes.length, 80);
});

test('fixtures jointly cover decisions, feedback, lanes, mixed text, and multiple ends', () => {
  const graphs = ['small', 'medium', 'large', 'very-large'].map(fixture);
  const nodes = graphs.flatMap((graph) => graph.nodes);
  const edges = graphs.flatMap((graph) => graph.edges);

  assert.ok(nodes.some((node) => node.type === 'decision'));
  assert.ok(edges.some((edge) => edge.kind === 'feedback'));
  assert.ok(graphs.some((graph) => graph.groups.some((group) => group.type === 'swimlane')));
  assert.ok(nodes.some((node) => /[\u4e00-\u9fff]/.test(node.title) && /[A-Za-z]/.test(node.title)));
  assert.ok(graphs.some((graph) => graph.nodes.filter((node) => node.type === 'end').length > 1));
  assert.ok(edges.some((edge) => edge.label.length >= 12));
});
