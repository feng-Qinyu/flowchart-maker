const DEFAULT_CLEARANCE = 24;

function nodePort(node, requested, other) {
  const centerX = node.position.x + node.size.width / 2;
  const centerY = node.position.y + node.size.height / 2;
  let port = requested;
  if (!port || port === 'auto') {
    const otherX = other.position.x + other.size.width / 2;
    const otherY = other.position.y + other.size.height / 2;
    const dx = otherX - centerX;
    const dy = otherY - centerY;
    port = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'bottom' : 'top');
  }
  if (port === 'left') return { x: node.position.x, y: centerY };
  if (port === 'right') return { x: node.position.x + node.size.width, y: centerY };
  if (port === 'top') return { x: centerX, y: node.position.y };
  return { x: centerX, y: node.position.y + node.size.height };
}

function segmentIntersectsBox(a, b, node, clearance = 0) {
  const left = node.position.x - clearance;
  const right = node.position.x + node.size.width + clearance;
  const top = node.position.y - clearance;
  const bottom = node.position.y + node.size.height + clearance;
  if (a.x === b.x) {
    return a.x > left && a.x < right && Math.max(a.y, b.y) > top && Math.min(a.y, b.y) < bottom;
  }
  if (a.y === b.y) {
    return a.y > top && a.y < bottom && Math.max(a.x, b.x) > left && Math.min(a.x, b.x) < right;
  }
  return false;
}

export function pathIntersectsNode(points, node, clearance = 0) {
  for (let index = 1; index < points.length; index += 1) {
    if (segmentIntersectsBox(points[index - 1], points[index], node, clearance)) return true;
  }
  return false;
}

function compact(points) {
  return points.filter((point, index) => {
    if (index === 0) return true;
    const previous = points[index - 1];
    return point.x !== previous.x || point.y !== previous.y;
  });
}

export function routeEdge(edge, nodes, clearance = DEFAULT_CLEARANCE) {
  const source = nodes.find((node) => node.id === edge.from);
  const target = nodes.find((node) => node.id === edge.to);
  if (!source) throw new Error(`edge "${edge.id}" has missing source node "${edge.from}"`);
  if (!target) throw new Error(`edge "${edge.id}" has missing target node "${edge.to}"`);

  const start = nodePort(source, edge.fromPort, target);
  const end = nodePort(target, edge.toPort, source);
  const unrelated = nodes.filter((node) => node.id !== source.id && node.id !== target.id);
  const direct = start.y === end.y
    ? [start, end]
    : [start, { x: (start.x + end.x) / 2, y: start.y }, { x: (start.x + end.x) / 2, y: end.y }, end];
  const blocked = unrelated.some((node) => pathIntersectsNode(direct, node, clearance));

  if (!blocked) return { ...edge, points: compact(direct) };

  const top = Math.min(start.y, end.y, ...unrelated.map((node) => node.position.y)) - clearance;
  const startOffset = start.x <= end.x ? start.x + clearance : start.x - clearance;
  const endOffset = start.x <= end.x ? end.x - clearance : end.x + clearance;
  return {
    ...edge,
    points: compact([
      start,
      { x: startOffset, y: start.y },
      { x: startOffset, y: top },
      { x: endOffset, y: top },
      { x: endOffset, y: end.y },
      end
    ])
  };
}
