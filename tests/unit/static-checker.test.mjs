import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

function check(path) {
  return spawnSync('python3', ['scripts/check_flowchart_html.py', path], { cwd: resolve('.'), encoding: 'utf8' });
}

test('lightweight static checker accepts a built standalone template', () => {
  const result = check('assets/formal-editable-flowchart-template.html');
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('static checker demonstrably misses a real overlap that browser checking catches', () => {
  const result = check('tests/fixtures/broken/overlap.html');
  assert.equal(result.status, 0, 'This fixture intentionally proves regex checks cannot validate geometry');
});
