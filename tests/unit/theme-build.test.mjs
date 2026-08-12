import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const themes = ['sketch', 'mono', 'glass', 'formal', 'blueprint', 'neon', 'editorial', 'pastel', 'brutal', 'dark'];

function template(theme) {
  return readFileSync(resolve(`assets/${theme}-editable-flowchart-template.html`), 'utf8');
}

function runtimeDigest(html) {
  const script = html.match(/<script>([\s\S]+)<\/script>\s*<\/body>/)?.[1] || '';
  return createHash('sha256').update(script).digest('hex');
}

test('all ten themes are standalone files generated from one runtime', () => {
  const files = themes.map(template);
  assert.equal(new Set(files.map(runtimeDigest)).size, 1);
  for (const html of files) {
    assert.match(html, /window\.flowchartEditor/);
    assert.match(html, /data-action="zoom-fit"/);
    assert.match(html, /data-action="export-svg"/);
    assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=|https?:\/\/(?!www\.w3\.org)/);
  }
});

test('all themes embed the same canonical graph structure', () => {
  const structures = themes.map((theme) => {
    const json = template(theme).match(/<script id="graph-data" type="application\/json">([\s\S]+?)<\/script>/)?.[1];
    const graph = JSON.parse(json);
    return { nodes: graph.nodes.map((node) => node.id), edges: graph.edges.map((edge) => [edge.from, edge.to, edge.label]) };
  });
  for (const structure of structures.slice(1)) assert.deepEqual(structure, structures[0]);
});

test('the compatibility editable template is the sketch build', () => {
  assert.equal(
    readFileSync(resolve('assets/editable-flowchart-template.html'), 'utf8'),
    template('sketch')
  );
});
