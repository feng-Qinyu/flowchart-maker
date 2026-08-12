import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const roots = ['src', 'scripts', 'tests'];
const files = [];
function walk(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(path);
  }
}
for (const root of roots) walk(resolve(root));

for (const file of files.filter((path) => ['.js', '.mjs'].includes(extname(path)))) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
}

const forbidden = [];
for (const name of readdirSync(resolve('assets')).filter((item) => item.endsWith('-editable-flowchart-template.html'))) {
  const html = readFileSync(resolve('assets', name), 'utf8');
  if (/<script[^>]+src=|<link[^>]+href=|\b(?:src|href)=["']https?:/i.test(html)) forbidden.push(name);
}
if (forbidden.length) throw new Error(`Generated templates depend on external resources: ${forbidden.join(', ')}`);

const readme = readFileSync(resolve('README.md'), 'utf8');
const skill = readFileSync(resolve('SKILL.md'), 'utf8');
for (const command of ['npm run lint', 'npm run test:unit', 'npm run test:e2e', 'npm run test:visual', 'npm run test:all']) {
  if (!readme.includes(command)) throw new Error(`README is missing required test command: ${command}`);
}
if (!skill.includes('scripts/check_flowchart_layout.mjs')) throw new Error('SKILL must require the browser layout checker');
if (!skill.includes('over 60 nodes') && !skill.includes('Over 60 nodes')) throw new Error('SKILL must document the over-60-node split policy');

process.stdout.write(`Syntax checked ${files.length} source/test files; generated templates are offline-safe.\n`);
