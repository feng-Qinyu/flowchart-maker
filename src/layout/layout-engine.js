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

function estimatedHeight(node) {
  const textLength = node.title.length + node.description.length;
  const lineCount = Math.max(1, Math.ceil(textLength / 18));
  return Math.max(node.size.height, 62 + lineCount * 26);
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
    const cellHeight = Math.max(...bucket.nodes.map(estimatedHeight)) + GAP_Y;
    const originX = padding + (bucket.groupId ? GROUP_PADDING : 0);
    const originY = groupCursorY + (bucket.groupId ? GROUP_PADDING + GROUP_TITLE_HEIGHT : 0);

    bucket.nodes.forEach((node, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const displayColumn = graph.direction === 'RL' ? columns - column - 1 : column;
      const displayRow = graph.direction === 'BT' ? rows - row - 1 : row;
      positioned.set(node.id, {
        ...node,
        position: {
          x: originX + displayColumn * cellWidth,
          y: originY + displayRow * cellHeight
        },
        size: { ...node.size, height: estimatedHeight(node) }
      });
    });

    const width = columns * cellWidth - GAP_X + (bucket.groupId ? GROUP_PADDING * 2 : 0);
    const height = rows * cellHeight - GAP_Y + (bucket.groupId ? GROUP_PADDING * 2 + GROUP_TITLE_HEIGHT : 0);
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
