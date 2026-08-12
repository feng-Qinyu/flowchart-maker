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
  if (port === 'left') return { x: node.position.x, y: centerY, port };
  if (port === 'right') return { x: node.position.x + node.size.width, y: centerY, port };
  if (port === 'top') return { x: centerX, y: node.position.y, port };
  return { x: centerX, y: node.position.y + node.size.height, port };
}

function outsidePort(point, clearance) {
  if (point.port === 'left') return { x: point.x - clearance, y: point.y };
  if (point.port === 'right') return { x: point.x + clearance, y: point.y };
  if (point.port === 'top') return { x: point.x, y: point.y - clearance };
  return { x: point.x, y: point.y + clearance };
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
  const unique = points.map(({ x, y }) => ({ x, y })).filter((point, index) => {
    if (index === 0) return true;
    const previous = points[index - 1];
    return point.x !== previous.x || point.y !== previous.y;
  });
  return unique.filter((point, index) => {
    if (index === 0 || index === unique.length - 1) return true;
    const before = unique[index - 1];
    const after = unique[index + 1];
    return !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y));
  });
}

function chooseVerticalChannel(origin, corridorY, obstacles, globalLeft, globalRight, clearance) {
  const candidates = new Set([origin.x, globalLeft, globalRight]);
  for (const node of obstacles) {
    candidates.add(node.position.x - clearance);
    candidates.add(node.position.x + node.size.width + clearance);
  }
  return [...candidates]
    .sort((first, second) => Math.abs(first - origin.x) - Math.abs(second - origin.x))
    .find((x) => {
      const points = compact([origin, { x, y: origin.y }, { x, y: corridorY }]);
      return obstacles.every((node) => !pathIntersectsNode(points, node));
    }) ?? (Math.abs(origin.x - globalLeft) <= Math.abs(globalRight - origin.x) ? globalLeft : globalRight);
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

  const startOutside = outsidePort(start, clearance);
  const endOutside = outsidePort(end, clearance);
  const useBottomCorridor = start.port === 'bottom' && end.port === 'bottom';
  const globalLeft = Math.min(source.position.x, target.position.x, ...unrelated.map((node) => node.position.x)) - clearance;
  const globalRight = Math.max(
    source.position.x + source.size.width,
    target.position.x + target.size.width,
    ...unrelated.map((node) => node.position.x + node.size.width)
  ) + clearance;
  const corridorY = useBottomCorridor
    ? Math.max(startOutside.y, endOutside.y, ...unrelated.map((node) => node.position.y + node.size.height)) + clearance
    : Math.min(startOutside.y, endOutside.y, ...unrelated.map((node) => node.position.y)) - clearance;
  const startSide = chooseVerticalChannel(
    startOutside,
    corridorY,
    nodes.filter((node) => node.id !== source.id),
    globalLeft,
    globalRight,
    clearance
  );
  const endSide = chooseVerticalChannel(
    endOutside,
    corridorY,
    nodes.filter((node) => node.id !== target.id),
    globalLeft,
    globalRight,
    clearance
  );
  return {
    ...edge,
    points: compact([
      start,
      startOutside,
      { x: startSide, y: startOutside.y },
      { x: startSide, y: corridorY },
      { x: endSide, y: corridorY },
      { x: endSide, y: endOutside.y },
      endOutside,
      end
    ])
  };
}
