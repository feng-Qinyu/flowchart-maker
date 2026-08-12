import { normalizeGraph, sanitizeText } from './graph-model.js';
import { createStateManager } from './state-manager.js';
import { layoutGraph, resolveCollisions } from '../layout/layout-engine.js';
import { routeEdge } from '../layout/edge-router.js';
import { exportJsonString, importJsonString } from '../export/export-json.js';
import { graphToSvg } from '../export/export-svg.js';
import { graphToPngBlob } from '../export/export-png.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LEGACY_KEYS = {
  sketch: ['agent-runtime-context-editable-v4'],
  mono: ['agent-flow-mono-editable-v1'],
  glass: ['agent-flow-glass-editable-v1'],
  formal: ['selected-flow-formal-editable-v1'],
  blueprint: ['simple-flow-blueprint-editable-v1'],
  neon: ['simple-flow-neon-editable-v1'],
  editorial: ['simple-flow-editorial-editable-v1'],
  pastel: ['simple-flow-pastel-editable-v1'],
  brutal: ['simple-flow-brutal-editable-v1'],
  dark: ['simple-flow-dark-editable-v1']
};

function readInitialGraph() {
  const element = document.querySelector('#graph-data');
  if (!element) throw new Error('Missing embedded graph data');
  const parsed = JSON.parse(element.textContent);
  const chartId = new URLSearchParams(location.search).get('chartId');
  if (chartId) parsed.chartId = sanitizeText(chartId);
  if (parsed.nodes.every((node) => node.position?.x === 0 && node.position?.y === 0)) {
    return layoutGraph(parsed);
  }
  return normalizeGraph(parsed);
}

function pathData(points) {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
}

function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function safeFilename(value) {
  return sanitizeText(value || 'flowchart').replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'flowchart';
}

function nextId(prefix, collection) {
  const used = new Set(collection.map((item) => item.id));
  let index = collection.length + 1;
  while (used.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

function createEditor() {
  const viewport = document.querySelector('.workspace-viewport');
  const stage = document.querySelector('.canvas-stage');
  const canvas = document.querySelector('#canvas');
  const nodeLayer = document.querySelector('.node-layer');
  const groupLayer = document.querySelector('.group-layer');
  const edgeLayer = document.querySelector('.edge-layer');
  const toast = document.querySelector('.status-toast');
  const fileInput = document.querySelector('.json-file-input');
  const zoomOutput = document.querySelector('.zoom-value');
  const layoutSelect = document.querySelector('.layout-select');
  const scaleNavigation = document.querySelector('.scale-navigation');
  const scaleSummary = document.querySelector('.scale-summary');
  const subflowSelect = document.querySelector('.subflow-select');
  const defaults = readInitialGraph();
  let graph;
  let selectedNodeId = null;
  let selectedEdgeId = null;
  let zoom = 1;
  let toastTimer = null;
  let drag = null;
  let resize = null;
  let pan = null;

  const manager = createStateManager({
    storage: localStorage,
    initialGraph: defaults,
    legacyKeys: LEGACY_KEYS[defaults.theme] || []
  });
  graph = manager.getState();

  function showStatus(message) {
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 1_800);
  }

  function measuredNodes() {
    return graph.nodes.map((node) => {
      const element = document.getElementById(node.id);
      return element ? {
        ...node,
        size: { width: element.offsetWidth, height: element.offsetHeight }
      } : node;
    });
  }

  function renderEdges() {
    edgeLayer.replaceChildren();
    edgeLayer.setAttribute('viewBox', `0 0 ${graph.canvas.width} ${graph.canvas.height}`);
    edgeLayer.setAttribute('width', graph.canvas.width);
    edgeLayer.setAttribute('height', graph.canvas.height);

    const defs = document.createElementNS(SVG_NS, 'defs');
    const marker = document.createElementNS(SVG_NS, 'marker');
    marker.setAttribute('id', 'arrow-head');
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '7');
    marker.setAttribute('markerHeight', '7');
    marker.setAttribute('orient', 'auto-start-reverse');
    const arrow = document.createElementNS(SVG_NS, 'path');
    arrow.setAttribute('d', 'M0 0 L10 5 L0 10 z');
    arrow.setAttribute('class', 'arrow-head');
    marker.append(arrow);
    defs.append(marker);
    edgeLayer.append(defs);

    const nodes = measuredNodes();
    for (const edge of graph.edges) {
      let routed;
      try {
        routed = routeEdge(edge, nodes);
      } catch (error) {
        showStatus(error.message);
        continue;
      }
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', pathData(routed.points));
      path.setAttribute('data-edge-id', edge.id);
      path.setAttribute('marker-end', 'url(#arrow-head)');
      path.setAttribute('class', `edge edge-${edge.kind}${edge.id === selectedEdgeId ? ' selected' : ''}`);
      if (edge.kind === 'feedback' || edge.kind === 'secondary') path.setAttribute('stroke-dasharray', '9 8');
      edgeLayer.append(path);
      if (edge.label) {
        const point = routed.points[Math.floor(routed.points.length / 2)];
        const label = document.createElementNS(SVG_NS, 'text');
        label.setAttribute('x', point.x);
        label.setAttribute('y', point.y - 9);
        label.setAttribute('class', 'edge-label');
        label.setAttribute('data-edge-label-id', edge.id);
        label.textContent = edge.label;
        edgeLayer.append(label);
      }
    }
  }

  function renderGroups() {
    groupLayer.replaceChildren();
    for (const group of graph.groups) {
      if (!group.bounds) continue;
      const element = document.createElement('section');
      element.className = 'flow-group';
      element.dataset.groupId = group.id;
      element.textContent = group.title;
      Object.assign(element.style, {
        left: `${group.bounds.x}px`, top: `${group.bounds.y}px`,
        width: `${group.bounds.width}px`, height: `${group.bounds.height}px`
      });
      groupLayer.append(element);
    }
  }

  function renderNodes() {
    nodeLayer.replaceChildren();
    for (const node of graph.nodes) {
      const element = document.createElement('article');
      element.className = `node${node.id === selectedNodeId ? ' selected' : ''}`;
      element.id = node.id;
      element.dataset.nodeId = node.id;
      element.dataset.type = node.type;
      element.tabIndex = 0;
      element.setAttribute('aria-label', `${node.title || '未命名节点'}，可拖动和编辑`);
      Object.assign(element.style, {
        left: `${node.position.x}px`,
        top: `${node.position.y}px`,
        width: `${node.size.width}px`,
        minHeight: `${node.size.height}px`
      });

      const title = document.createElement('h2');
      title.className = 'node-title';
      title.contentEditable = 'true';
      title.setAttribute('role', 'textbox');
      title.setAttribute('aria-label', `${node.id} 节点标题`);
      title.setAttribute('aria-multiline', 'true');
      title.textContent = node.title;

      const description = document.createElement('p');
      description.className = 'node-description';
      description.contentEditable = 'true';
      description.setAttribute('role', 'textbox');
      description.setAttribute('aria-label', `${node.id} 节点说明`);
      description.setAttribute('aria-multiline', 'true');
      description.textContent = node.description;

      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'resize-handle';
      handle.setAttribute('aria-label', `调整 ${node.title || node.id} 节点大小`);
      element.append(title, description, handle);
      nodeLayer.append(element);
    }
  }

  function updateStage() {
    canvas.style.width = `${graph.canvas.width}px`;
    canvas.style.height = `${graph.canvas.height}px`;
    stage.style.width = `${Math.max(viewport.clientWidth, graph.canvas.width * zoom)}px`;
    stage.style.height = `${Math.max(viewport.clientHeight, graph.canvas.height * zoom)}px`;
    document.documentElement.style.setProperty('--zoom', String(zoom));
    zoomOutput.textContent = `${Math.round(zoom * 100)}%`;
  }

  function updateHistoryButtons() {
    document.querySelector('[data-action="undo"]').disabled = !manager.canUndo();
    document.querySelector('[data-action="redo"]').disabled = !manager.canRedo();
  }

  function updateScaleNavigation() {
    layoutSelect.value = graph.direction === 'TB' || graph.direction === 'BT' ? 'TB' : 'LR';
    const subflows = graph.metadata.subflows || [];
    scaleNavigation.hidden = !graph.metadata.overview;
    if (!graph.metadata.overview) return;
    scaleSummary.textContent = subflows.length
      ? `${graph.nodes.length} 个节点：总览 + ${subflows.length} 个子流程`
      : `${graph.nodes.length} 个节点：总览模式`;
    subflowSelect.hidden = !subflows.length;
    const previous = subflowSelect.value || 'overview';
    subflowSelect.replaceChildren(new Option('总览', 'overview'));
    for (const subflow of subflows) subflowSelect.add(new Option(`${subflow.title}（${subflow.nodeIds.length}）`, subflow.id));
    subflowSelect.value = [...subflowSelect.options].some((option) => option.value === previous) ? previous : 'overview';
  }

  function render({ preserveScroll = true } = {}) {
    const previous = { left: viewport.scrollLeft, top: viewport.scrollTop };
    updateStage();
    renderGroups();
    renderNodes();
    renderEdges();
    updateHistoryButtons();
    updateScaleNavigation();
    if (preserveScroll) {
      viewport.scrollLeft = previous.left;
      viewport.scrollTop = previous.top;
    }
  }

  function commit(next, reason, message = '') {
    graph = manager.commit(next, reason);
    render();
    if (message) showStatus(message);
    return structuredClone(graph);
  }

  function nodeFromTarget(target) {
    const element = target.closest?.('.node');
    return element ? graph.nodes.find((node) => node.id === element.dataset.nodeId) : null;
  }

  function setZoom(nextZoom, anchor = null) {
    const oldZoom = zoom;
    zoom = Math.min(2, Math.max(graph.canvas.minScale, Number(nextZoom.toFixed(2))));
    updateStage();
    if (anchor) {
      const graphX = (viewport.scrollLeft + anchor.x) / oldZoom;
      const graphY = (viewport.scrollTop + anchor.y) / oldZoom;
      viewport.scrollLeft = graphX * zoom - anchor.x;
      viewport.scrollTop = graphY * zoom - anchor.y;
    }
  }

  function fitView() {
    const availableWidth = Math.max(1, viewport.clientWidth - 32);
    const availableHeight = Math.max(1, viewport.clientHeight - 32);
    setZoom(Math.min(1, Math.max(graph.canvas.minScale, Math.min(availableWidth / graph.canvas.width, availableHeight / graph.canvas.height))));
    focusStart();
  }

  function focusNode(id) {
    const node = graph.nodes.find((candidate) => candidate.id === id);
    if (!node) return;
    viewport.scrollLeft = Math.max(0, node.position.x * zoom - 20);
    viewport.scrollTop = Math.max(0, node.position.y * zoom - 20);
  }

  function focusStart() {
    const start = graph.nodes.find((node) => node.type === 'start') || graph.nodes[0];
    if (start) focusNode(start.id);
  }

  function addNode(partial = {}) {
    const id = sanitizeText(partial.id || nextId('node', graph.nodes));
    if (graph.nodes.some((node) => node.id === id)) throw new Error(`节点 "${id}" 已存在`);
    const next = structuredClone(graph);
    next.nodes.push({
      id,
      type: partial.type || 'process',
      title: sanitizeText(partial.title || '新增节点'),
      description: sanitizeText(partial.description || ''),
      position: partial.position || {
        x: Math.round((viewport.scrollLeft + 100) / zoom),
        y: Math.round((viewport.scrollTop + 100) / zoom)
      },
      size: partial.size || { width: 220, height: 96 },
      groupId: partial.groupId ?? null,
      style: partial.style || {}
    });
    selectedNodeId = id;
    selectedEdgeId = null;
    return commit(next, 'add-node', '已新增节点');
  }

  function removeNode(id = selectedNodeId) {
    if (!id || !graph.nodes.some((node) => node.id === id)) return false;
    const next = structuredClone(graph);
    next.nodes = next.nodes.filter((node) => node.id !== id);
    next.edges = next.edges.filter((edge) => edge.from !== id && edge.to !== id);
    selectedNodeId = null;
    return commit(next, 'remove-node', '已删除节点');
  }

  function addEdge(partial) {
    const next = structuredClone(graph);
    const edge = {
      id: sanitizeText(partial?.id || nextId('edge', graph.edges)),
      from: sanitizeText(partial?.from),
      to: sanitizeText(partial?.to),
      fromPort: partial?.fromPort || 'auto',
      toPort: partial?.toPort || 'auto',
      label: sanitizeText(partial?.label || ''),
      kind: partial?.kind || 'primary',
      routing: partial?.routing || 'orthogonal'
    };
    next.edges.push(edge);
    selectedEdgeId = edge.id;
    selectedNodeId = null;
    return commit(next, 'add-edge', '已新增连线');
  }

  function removeEdge(id = selectedEdgeId) {
    if (!id || !graph.edges.some((edge) => edge.id === id)) return false;
    const next = structuredClone(graph);
    next.edges = next.edges.filter((edge) => edge.id !== id);
    selectedEdgeId = null;
    return commit(next, 'remove-edge', '已删除连线');
  }

  function relinkEdge(id, changes) {
    const next = structuredClone(graph);
    const edge = next.edges.find((item) => item.id === id);
    if (!edge) throw new Error(`连线 "${id}" 不存在`);
    Object.assign(edge, changes);
    return commit(next, 'relink-edge', '已更新连线');
  }

  function setEdgeLabel(id, label) {
    return relinkEdge(id, { label: sanitizeText(label) });
  }

  function importGraph(input) {
    let imported = typeof input === 'string' ? importJsonString(input) : normalizeGraph(input);
    imported.chartId = graph.chartId;
    if (imported.nodes.length > 1 && imported.nodes.every((node) => node.position.x === 0 && node.position.y === 0)) {
      imported = layoutGraph(imported);
    }
    selectedNodeId = null;
    selectedEdgeId = null;
    return commit(imported, 'import', '已导入流程图');
  }

  function save() {
    graph = manager.commit(graph, 'save');
    updateHistoryButtons();
    showStatus('已保存');
  }

  async function exportPng() {
    showStatus('正在生成 PNG…');
    const blob = await graphToPngBlob(graph, { pixelRatio: 2, padding: 40 });
    downloadBlob(blob, `${safeFilename(graph.chartId)}.png`);
    showStatus('PNG 已导出');
  }

  function exportJson() {
    downloadBlob(new Blob([exportJsonString(graph)], { type: 'application/json;charset=utf-8' }), `${safeFilename(graph.chartId)}.json`);
    showStatus('JSON 已导出');
  }

  function exportSvg() {
    downloadBlob(new Blob([graphToSvg(graph)], { type: 'image/svg+xml;charset=utf-8' }), `${safeFilename(graph.chartId)}.svg`);
    showStatus('SVG 已导出');
  }

  nodeLayer.addEventListener('click', (event) => {
    const node = nodeFromTarget(event.target);
    if (!node) return;
    selectedNodeId = node.id;
    selectedEdgeId = null;
    render();
  });

  nodeLayer.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target.matches('[contenteditable="true"], button')) return;
    const node = nodeFromTarget(event.target);
    if (!node) return;
    event.preventDefault();
    selectedNodeId = node.id;
    selectedEdgeId = null;
    render();
    document.getElementById(node.id)?.focus();
  });

  nodeLayer.addEventListener('input', (event) => {
    const node = nodeFromTarget(event.target);
    if (!node) return;
    if (event.target.matches('.node-title')) node.title = sanitizeText(event.target.textContent);
    if (event.target.matches('.node-description')) node.description = sanitizeText(event.target.textContent);
    renderEdges();
  });

  nodeLayer.addEventListener('focusout', (event) => {
    if (!event.target.matches('.node-title, .node-description')) return;
    const nodeElement = event.target.closest('.node');
    const next = structuredClone(graph);
    const node = next.nodes.find((item) => item.id === nodeElement.dataset.nodeId);
    node.title = sanitizeText(nodeElement.querySelector('.node-title').textContent);
    node.description = sanitizeText(nodeElement.querySelector('.node-description').textContent);
    node.size.height = Math.max(node.size.height, Math.ceil(nodeElement.offsetHeight));
    commit(resolveCollisions(next), 'text-edit');
  }, true);

  nodeLayer.addEventListener('paste', (event) => {
    if (!event.target.matches('[contenteditable="true"]')) return;
    event.preventDefault();
    const plainText = event.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, plainText);
  });

  nodeLayer.addEventListener('pointerdown', (event) => {
    const nodeElement = event.target.closest('.node');
    if (!nodeElement) return;
    const node = graph.nodes.find((item) => item.id === nodeElement.dataset.nodeId);
    if (event.target.closest('[contenteditable="true"]')) return;
    if (event.target.closest('.resize-handle')) {
      resize = { pointerId: event.pointerId, element: nodeElement, nodeId: node.id, x: event.clientX, y: event.clientY, width: nodeElement.offsetWidth, height: nodeElement.offsetHeight };
      nodeElement.setPointerCapture(event.pointerId);
      event.stopPropagation();
      return;
    }
    drag = { pointerId: event.pointerId, element: nodeElement, nodeId: node.id, x: event.clientX, y: event.clientY, left: node.position.x, top: node.position.y };
    nodeElement.classList.add('dragging');
    nodeElement.setPointerCapture(event.pointerId);
    event.stopPropagation();
  });

  nodeLayer.addEventListener('pointermove', (event) => {
    if (drag?.pointerId === event.pointerId) {
      const left = Math.max(0, drag.left + (event.clientX - drag.x) / zoom);
      const top = Math.max(0, drag.top + (event.clientY - drag.y) / zoom);
      drag.element.style.left = `${left}px`;
      drag.element.style.top = `${top}px`;
      const node = graph.nodes.find((item) => item.id === drag.nodeId);
      node.position = { x: left, y: top };
      renderEdges();
    }
    if (resize?.pointerId === event.pointerId) {
      const width = Math.max(160, resize.width + (event.clientX - resize.x) / zoom);
      const height = Math.max(72, resize.height + (event.clientY - resize.y) / zoom);
      resize.element.style.width = `${width}px`;
      resize.element.style.minHeight = `${height}px`;
      const node = graph.nodes.find((item) => item.id === resize.nodeId);
      node.size = { width, height };
      renderEdges();
    }
  });

  nodeLayer.addEventListener('pointerup', (event) => {
    if (drag?.pointerId === event.pointerId) {
      drag.element.classList.remove('dragging');
      drag = null;
      commit(resolveCollisions(graph), 'drag', '位置已自动保存');
    }
    if (resize?.pointerId === event.pointerId) {
      resize = null;
      commit(resolveCollisions(graph), 'resize', '尺寸已自动保存');
    }
  });

  edgeLayer.addEventListener('click', (event) => {
    const id = event.target.dataset.edgeId || event.target.dataset.edgeLabelId;
    if (!id) return;
    selectedEdgeId = id;
    selectedNodeId = null;
    render();
  });

  edgeLayer.addEventListener('dblclick', (event) => {
    const id = event.target.dataset.edgeId || event.target.dataset.edgeLabelId;
    if (!id) return;
    const edge = graph.edges.find((item) => item.id === id);
    const label = prompt('连线标签', edge.label);
    if (label != null) setEdgeLabel(id, label);
  });

  viewport.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.node') || event.target.closest('.edge, .edge-label')) return;
    pan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.classList.add('panning');
    viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener('pointermove', (event) => {
    if (pan?.pointerId !== event.pointerId) return;
    viewport.scrollLeft = pan.left - (event.clientX - pan.x);
    viewport.scrollTop = pan.top - (event.clientY - pan.y);
  });

  viewport.addEventListener('pointerup', (event) => {
    if (pan?.pointerId !== event.pointerId) return;
    pan = null;
    viewport.classList.remove('panning');
  });

  viewport.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoom(zoom + (event.deltaY < 0 ? .1 : -.1), { x: event.clientX, y: event.clientY });
  }, { passive: false });

  document.querySelector('.toolbar').addEventListener('click', async (event) => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action) return;
    try {
      if (action === 'add-node') addNode();
      if (action === 'delete-node') removeNode();
      if (action === 'add-edge') {
        const from = prompt('起点节点 ID', selectedNodeId || graph.nodes[0]?.id || '');
        if (from == null) return;
        const to = prompt('终点节点 ID', graph.nodes.find((node) => node.id !== from)?.id || '');
        if (to == null) return;
        const label = prompt('连线标签（可为空）', '') ?? '';
        addEdge({ from, to, label });
      }
      if (action === 'delete-edge') removeEdge();
      if (action === 'relink-edge') {
        if (!selectedEdgeId) { showStatus('请先选择一条连线'); return; }
        const edge = graph.edges.find((item) => item.id === selectedEdgeId);
        const from = prompt('新的起点节点 ID', edge.from);
        if (from == null) return;
        const to = prompt('新的终点节点 ID', edge.to);
        if (to == null) return;
        const label = prompt('连线标签', edge.label);
        if (label == null) return;
        relinkEdge(edge.id, { from, to, label: sanitizeText(label) });
      }
      if (action === 'undo') { graph = manager.undo(); render(); showStatus('已撤销'); }
      if (action === 'redo') { graph = manager.redo(); render(); showStatus('已重做'); }
      if (action === 'save') save();
      if (action === 'reset' && manager.reset(() => confirm('确定重置为初始流程图吗？此操作可通过撤销前的导出文件恢复。'))) {
        graph = manager.getState(); selectedNodeId = null; selectedEdgeId = null; render(); showStatus('已重置');
      }
      if (action === 'zoom-out') setZoom(zoom - .1, { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 });
      if (action === 'zoom-in') setZoom(zoom + .1, { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 });
      if (action === 'zoom-100') setZoom(1);
      if (action === 'zoom-fit') fitView();
      if (action === 'import-json') fileInput.click();
      if (action === 'export-json') exportJson();
      if (action === 'export-svg') exportSvg();
      if (action === 'export-png') await exportPng();
    } catch (error) {
      console.error(error);
      showStatus(`操作失败：${error.message}`);
    }
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      importGraph(await file.text());
    } catch (error) {
      showStatus(error.message);
    } finally {
      fileInput.value = '';
    }
  });

  layoutSelect.addEventListener('change', () => {
    const next = structuredClone(graph);
    next.direction = layoutSelect.value;
    commit(layoutGraph(next), 'layout-change', '已重新布局');
    focusStart();
  });

  subflowSelect.addEventListener('change', () => {
    if (subflowSelect.value === 'overview') { fitView(); return; }
    const subflow = graph.metadata.subflows.find((item) => item.id === subflowSelect.value);
    if (subflow?.nodeIds[0]) focusNode(subflow.nodeIds[0]);
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      graph = event.shiftKey ? manager.redo() : manager.undo();
      render();
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault(); graph = manager.redo(); render();
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && document.activeElement === viewport) {
      if (selectedNodeId) removeNode();
      else if (selectedEdgeId) removeEdge();
    }
  });

  addEventListener('resize', updateStage);
  render({ preserveScroll: false });
  requestAnimationFrame(focusStart);

  return Object.freeze({
    getGraph: () => structuredClone(graph),
    addNode, removeNode, addEdge, removeEdge, relinkEdge, setEdgeLabel,
    importGraph, exportJson, exportSvg, exportPng, save,
    undo() { graph = manager.undo(); render(); return structuredClone(graph); },
    redo() { graph = manager.redo(); render(); return structuredClone(graph); },
    setZoom, fitView, focusStart, focusNode
  });
}

try {
  window.flowchartEditor = createEditor();
  window.dispatchEvent(new CustomEvent('flowchart-ready'));
} catch (error) {
  console.error(error);
  const status = document.querySelector('.status-toast');
  if (status) {
    status.textContent = `流程图初始化失败：${error.message}`;
    status.classList.add('visible');
  }
}
