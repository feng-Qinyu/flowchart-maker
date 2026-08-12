import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { graphToSvg } from '../src/export/export-svg.js';

export const THEME_NAMES = ['sketch', 'mono', 'glass', 'formal', 'blueprint', 'neon', 'editorial', 'pastel', 'brutal', 'dark'];

const [shell, baseCss, defaultGraph, bundleResult] = await Promise.all([
  readFile(resolve('src/core/editor-shell.html'), 'utf8'),
  readFile(resolve('src/core/editor.css'), 'utf8'),
  readFile(resolve('src/default-graph.json'), 'utf8').then(JSON.parse),
  build({
    entryPoints: [resolve('src/core/editor-runtime.js')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome109', 'safari16'],
    minify: false,
    write: false,
    legalComments: 'none'
  })
]);

const runtime = bundleResult.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

async function buildTheme(theme, sourceGraph = defaultGraph, chartId = null) {
  const themeCss = await readFile(resolve(`src/themes/${theme}.css`), 'utf8');
  const graph = structuredClone(sourceGraph);
  graph.theme = theme;
  graph.chartId = chartId || `${theme}-flowchart-template`;
  const graphJson = JSON.stringify(graph).replace(/</g, '\\u003c');
  const editorCss = baseCss.replace('__THEME_CSS__', themeCss);
  return shell
    .replaceAll('__THEME_NAME__', theme)
    .replace('__EDITOR_CSS__', editorCss)
    .replace('__GRAPH_JSON__', graphJson)
    .replace('__RUNTIME_JS__', runtime);
}

for (const theme of THEME_NAMES) {
  const html = await buildTheme(theme);
  await writeFile(resolve(`assets/${theme}-editable-flowchart-template.html`), html);
  if (theme === 'sketch') await writeFile(resolve('assets/editable-flowchart-template.html'), html);
}

for (const size of ['small', 'medium', 'large', 'very-large']) {
  const graph = JSON.parse(await readFile(resolve(`tests/fixtures/graphs/${size}.json`), 'utf8'));
  const directory = resolve(`examples/${size}`);
  await mkdir(directory, { recursive: true });
  await Promise.all([
    writeFile(resolve(directory, 'flowchart.html'), await buildTheme('formal', graph, `${size}-example`)),
    writeFile(resolve(directory, 'flowchart.json'), `${JSON.stringify(graph, null, 2)}\n`),
    writeFile(resolve(directory, 'flowchart.svg'), graphToSvg(graph))
  ]);
}

process.stdout.write(`Built ${THEME_NAMES.length} themes, compatibility template, and 4 scale examples.\n`);
