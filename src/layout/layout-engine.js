import { normalizeGraph } from '../core/graph-model.js';

const GROUP_PADDING = 40;
const GROUP_TITLE_HEIGHT = 44;
const GAP_X = 90;
const GAP_Y = 70;

export function nodeBoxesOverlap(a, b, gap = 1) {
  return !(
    a.position.x + a.size.width + gap <= b.position.x ||
    b.position.x + b.size.width + gap <= a.position.x ||
    a.position.y + a.size.height + gap <= b.position.y ||
    b.position.y + b.size.height + gap <= a.position.y
  );
}

export function resolveCollisions(input, gap = 40) {
  const graph = normalizeGraph(input);
  const nodes = graph.nodes.map((node) => ({ ...node, position: { ...node.position }, size: { ...node.size } }));
  const ordered = [...nodes].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x || a.id.localeCompare(b.id));

  for (let pass = 0; pass < ordered.length * 2; pass += 1) {
    let changed = false;
    for (let i = 0; i < ordered.length; i += 1) {
      for (let j = i + 1; j < ordered.length; j += 1) {
        const anchor = ordered[i];
        const moving = ordered[j];
        if (!nodeBoxesOverlap(anchor, moving, 0)) continue;
        const roughlySameRow = Math.abs(anchor.position.y - moving.position.y) < Math.min(anchor.size.height, moving.size.height) / 2;
        if (roughlySameRow) moving.position.x = anchor.position.x + anchor.size.width + gap;
        else moving.position.y = anchor.position.y + anchor.size.height + gap;
        changed = true;
      }
    }
    if (!changed) break;
    ordered.sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x || a.id.localeCompare(b.id));
  }

  const groups = graph.groups.map((group) => {
    const children = nodes.filter((node) => node.groupId === group.id);
    if (!children.length) return group;
    const left = Math.min(...children.map((node) => node.position.x)) - GROUP_PADDING;
    const top = Math.min(...children.map((node) => node.position.y)) - GROUP_PADDING - GROUP_TITLE_HEIGHT;
    const right = Math.max(...children.map((node) => node.position.x + node.size.width)) + GROUP_PADDING;
    const bottom = Math.max(...children.map((node) => node.position.y + node.size.height)) + GROUP_PADDING;
    return { ...group, bounds: { x: left, y: top, width: right - left, height: bottom - top } };
  });
  const padding = graph.canvas.padding;
  const width = Math.max(graph.canvas.width, ...nodes.map((node) => node.position.x + node.size.width + padding));
  const height = Math.max(graph.canvas.height, ...nodes.map((node) => node.position.y + node.size.height + padding));
  return { ...graph, nodes, groups, canvas: { ...graph.canvas, width, height } };
}

function visualUnits(text) {
  return [...text].reduce((total, character) => total + (/^[\x00-\xff]$/.test(character) ? 0.68 : 1), 0);
}

function estimatedLines(text, capacity) {
  if (!text) return 0;
  return text.split('\n').reduce((total, line) => total + Math.max(1, Math.ceil(visualUnits(line) / capacity)), 0);
}

function estimatedHeight(node) {
  const decision = node.type === 'decision';
  const contentWidth = Math.max(80, node.size.width - (decision ? 52 : 40));
  // CJK glyph advance, editable caret metrics and theme font fallbacks make
  // browser wrapping slightly wider than a simple font-size division. The
  // conservative capacity avoids a later row growing into the row below.
  const titleLines = Math.max(1, estimatedLines(node.title, contentWidth / 27));
  const descriptionLines = estimatedLines(node.description, contentWidth / 23);
  const paddingAndBorder = decision ? 72 : 40;
  const contentHeight = paddingAndBorder + titleLines * 30 + (descriptionLines ? 8 + descriptionLines * 28 : 0);
  return Math.max(node.size.height, contentHeight);
}

function makeSubflows(nodes, chunkSize = 30) {
  const subflows = [];
  for (let index = 0; index < nodes.length; index += chunkSize) {
    subflows.push({
      id: `subflow-${subflows.length + 1}`,
      title: `子流程 ${subflows.length + 1}`,
      nodeIds: nodes.slice(index, index + chunkSize).map((node) => node.id)
    });
  }
  return subflows;
}

export function layoutGraph(input) {
  const graph = normalizeGraph(input);
  const isVertical = graph.direction === 'TB' || graph.direction === 'BT';
  const padding = graph.canvas.padding;
  const groupOrder = graph.groups.map((group) => group.id);
  const ungrouped = graph.nodes.some((node) => !node.groupId) ? [null] : [];
  const buckets = [...groupOrder, ...ungrouped].map((groupId) => ({
    groupId,
    nodes: graph.nodes.filter((node) => node.groupId === groupId)
  })).filter((bucket) => bucket.nodes.length);

  let groupCursorY = padding;
  const positioned = new Map();
  const laidOutGroups = graph.groups.map((group) => ({ ...group }));

  for (const bucket of buckets) {
    const count = bucket.nodes.length;
    const columns = isVertical ? Math.min(4, Math.max(1, Math.ceil(Math.sqrt(count)))) : Math.min(5, count);
    const rows = Math.ceil(count / columns);
    const cellWidth = Math.max(...bucket.nodes.map((node) => node.size.width)) + GAP_X;
    const measuredHeights = bucket.nodes.map(estimatedHeight);
    const rowHeights = Array.from({ length: rows }, (_, row) => Math.max(
      ...measuredHeights.slice(row * columns, Math.min((row + 1) * columns, count))
    ));
    const rowOffsets = rowHeights.map((_, row) => rowHeights.slice(0, row).reduce((sum, height) => sum + height + GAP_Y, 0));
    const originX = padding + (bucket.groupId ? GROUP_PADDING : 0);
    const originY = groupCursorY + (bucket.groupId ? GROUP_PADDING + GROUP_TITLE_HEIGHT : 0);

    bucket.nodes.forEach((node, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const displayColumn = graph.direction === 'RL' ? columns - column - 1 : column;
      const displayRow = graph.direction === 'BT' ? rows - row - 1 : row;
      const nodeHeight = measuredHeights[index];
      const rowHeight = rowHeights[displayRow];
      positioned.set(node.id, {
        ...node,
        position: {
          x: originX + displayColumn * cellWidth,
          y: originY + rowOffsets[displayRow] + (rowHeight - nodeHeight) / 2
        },
        size: { ...node.size, height: nodeHeight }
      });
    });

    const width = columns * cellWidth - GAP_X + (bucket.groupId ? GROUP_PADDING * 2 : 0);
    const height = rowHeights.reduce((sum, rowHeight) => sum + rowHeight, 0) + (rows - 1) * GAP_Y + (bucket.groupId ? GROUP_PADDING * 2 + GROUP_TITLE_HEIGHT : 0);
    if (bucket.groupId) {
      const group = laidOutGroups.find((item) => item.id === bucket.groupId);
      group.bounds = { x: padding, y: groupCursorY, width, height };
    }
    groupCursorY += height + GAP_Y;
  }

  const nodes = graph.nodes.map((node) => positioned.get(node.id));
  const maxRight = Math.max(padding + 320, ...nodes.map((node) => node.position.x + node.size.width + padding));
  const maxBottom = Math.max(padding + 240, ...nodes.map((node) => node.position.y + node.size.height + padding));
  const metadata = {
    ...graph.metadata,
    overview: nodes.length > 30,
    subflows: nodes.length > 60 ? makeSubflows(nodes) : graph.metadata.subflows
  };

  return {
    ...graph,
    canvas: {
      ...graph.canvas,
      width: Math.max(graph.canvas.width, maxRight),
      height: Math.max(graph.canvas.height, maxBottom),
      minScale: Math.max(0.7, graph.canvas.minScale)
    },
    nodes,
    groups: laidOutGroups,
    metadata
  };
}
