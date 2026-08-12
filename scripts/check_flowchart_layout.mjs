#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export async function inspectFlowchartPage(page, { minimumFontSize = 14, testPng = false } = {}) {
  const issues = await page.evaluate(({ minimumFontSize }) => {
    const found = [];
    const add = (code, detail = '') => {
      if (!found.some((issue) => issue.code === code && issue.detail === detail)) found.push({ code, detail });
    };
    const visible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
    };
    const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const nodeElements = [...document.querySelectorAll('.node')];
    const visibleNodes = nodeElements.filter(visible);
    if (!nodeElements.length) add('BLANK_PAGE', 'No .node elements were rendered');
    else if (!visibleNodes.length) add('ALL_NODES_HIDDEN', `${nodeElements.length} nodes exist but none is visible`);

    for (let i = 0; i < visibleNodes.length; i += 1) {
      for (let j = i + 1; j < visibleNodes.length; j += 1) {
        const first = visibleNodes[i].getBoundingClientRect();
        const second = visibleNodes[j].getBoundingClientRect();
        if (intersects(first, second)) add('NODE_OVERLAP', `${visibleNodes[i].id || i} overlaps ${visibleNodes[j].id || j}`);
      }
    }

    for (const node of visibleNodes) {
      const textBoxes = node.querySelectorAll('.node-title, .node-description, [contenteditable="true"]');
      for (const textBox of textBoxes) {
        if (textBox.scrollWidth > textBox.clientWidth + 1 || textBox.scrollHeight > textBox.clientHeight + 1) {
          add('TEXT_OVERFLOW', node.id || node.dataset.nodeId || 'unknown node');
        }
      }
      const text = node.querySelector('.node-description, .node-title') || node;
      const zoom = Number(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
      const effective = Number.parseFloat(getComputedStyle(text).fontSize) * zoom;
      if (effective < minimumFontSize) add('FONT_TOO_SMALL', `${node.id || 'node'}: ${effective.toFixed(2)}px`);
    }

    let graph = null;
    try {
      graph = window.flowchartEditor?.getGraph?.();
      if (!graph) {
        const embedded = document.querySelector('#graph-data');
        if (embedded) graph = JSON.parse(embedded.textContent);
      }
    } catch (error) {
      add('INVALID_GRAPH', error.message);
    }
    if (graph) {
      const ids = new Set((graph.nodes || []).map((node) => node.id));
      for (const edge of graph.edges || []) {
        if (!ids.has(edge.from) || !ids.has(edge.to)) add('INVALID_EDGE_TARGET', edge.id || 'unnamed edge');
      }
      if (innerWidth <= 400) {
        const start = (graph.nodes || []).find((node) => node.type === 'start') || graph.nodes?.[0];
        const startElement = start && document.getElementById(start.id);
        const workspace = document.querySelector('.workspace-viewport') || document.documentElement;
        if (startElement && visible(startElement) && !intersects(startElement.getBoundingClientRect(), workspace.getBoundingClientRect())) {
          add('MOBILE_START_NOT_VISIBLE', start.id);
        }
      }
    }

    const workspace = document.querySelector('.workspace-viewport');
    if (workspace) {
      const style = getComputedStyle(workspace);
      for (const node of visibleNodes) {
        const left = node.offsetLeft;
        const top = node.offsetTop;
        const outsideScrollableBounds = left < 0 || top < 0 || left + node.offsetWidth > workspace.scrollWidth + 1 || top + node.offsetHeight > workspace.scrollHeight + 1;
        const cannotScroll = ['hidden', 'clip'].includes(style.overflowX) || ['hidden', 'clip'].includes(style.overflowY);
        const initiallyOutside = !intersects(node.getBoundingClientRect(), workspace.getBoundingClientRect());
        if (outsideScrollableBounds || (cannotScroll && initiallyOutside)) add('UNREACHABLE_NODE', node.id || 'unknown node');
      }
    }

    const toolbar = document.querySelector('.toolbar');
    if (toolbar) {
      const rect = toolbar.getBoundingClientRect();
      if (rect.left < 0 || rect.right > innerWidth + 1 || rect.top < 0 || rect.bottom >= innerHeight) add('TOOLBAR_OVERFLOW');
    }
    return found;
  }, { minimumFontSize });

  if (testPng) {
    try {
      if (!await page.evaluate(() => typeof window.flowchartEditor?.exportPng === 'function')) throw new Error('PNG exporter is unavailable');
      const pending = page.waitForEvent('download', { timeout: 5_000 });
      const [, download] = await Promise.all([
        page.evaluate(() => window.flowchartEditor.exportPng()),
        pending
      ]);
      const stream = await download.createReadStream();
      let bytes = 0;
      for await (const chunk of stream) bytes += chunk.length;
      if (!bytes) throw new Error('PNG download is empty');
    } catch (error) {
      issues.push({ code: 'PNG_EXPORT_FAILED', detail: error.message });
    }
  }
  return issues;
}

async function main() {
  const target = process.argv[2];
  if (!target) {
    process.stderr.write('usage: check_flowchart_layout.mjs <url-or-html-path>\n');
    return 2;
  }
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    const url = /^https?:|^file:/.test(target) ? target : pathToFileURL(resolve(target)).href;
    await page.goto(url);
    const issues = await inspectFlowchartPage(page, { testPng: true });
    if (issues.length) {
      process.stderr.write(`${JSON.stringify(issues, null, 2)}\n`);
      return 1;
    }
    process.stdout.write('Browser layout checks passed.\n');
    return 0;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = await main();
