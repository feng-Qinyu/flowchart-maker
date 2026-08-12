import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { exportJsonString, importJsonString } from '../../src/export/export-json.js';
import { graphToMermaid } from '../../src/export/export-mermaid.js';
import { graphToSvg } from '../../src/export/export-svg.js';

const graph = JSON.parse(readFileSync(new URL('../fixtures/graphs/small.json', import.meta.url), 'utf8'));

test('JSON export and import preserve the complete canonical graph', () => {
  const text = exportJsonString(graph);
  const restored = importJsonString(text);
  assert.deepEqual(restored, graph);
  assert.match(text, /"schemaVersion": 1/);
  assert.match(text, /"chartId": "small-acceptance"/);
  assert.match(text, /"edges"/);
  assert.match(text, /"groups"/);
});

test('SVG export contains every node and edge with embedded styles and no external resource', () => {
  const svg = graphToSvg(graph, { scale: 1, padding: 32 });
  assert.match(svg, /^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.equal((svg.match(/data-node-id=/g) || []).length, graph.nodes.length);
  assert.equal((svg.match(/data-edge-id=/g) || []).length, graph.edges.length);
  assert.match(svg, /<style>/);
  assert.doesNotMatch(svg, /<foreignObject|\b(?:href|src)="https?:/);
  assert.doesNotMatch(svg, /undefined|NaN/);
});

test('Mermaid is generated from the same graph including labels and decisions', () => {
  const mermaid = graphToMermaid(graph);
  assert.match(mermaid, /^flowchart LR/m);
  assert.match(mermaid, /n1\(\[/);
  assert.match(mermaid, /feedback-loop/);
  assert.match(mermaid, /检查完成并满足全部业务条件后继续/);
});
