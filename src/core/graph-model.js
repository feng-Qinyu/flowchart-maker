export const GRAPH_SCHEMA_VERSION = 1;

const PORTS = new Set(['top', 'right', 'bottom', 'left', 'auto']);
const DIRECTIONS = new Set(['LR', 'RL', 'TB', 'BT']);
const NODE_TYPES = new Set(['start', 'end', 'process', 'decision', 'data', 'note']);

export class GraphValidationError extends Error {
  constructor(errors) {
    super(errors.join('; '));
    this.name = 'GraphValidationError';
    this.errors = errors;
  }
}

function finiteNumber(value, fallback) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

export function sanitizeText(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

function normalizeNode(node, index) {
  const type = NODE_TYPES.has(node?.type) ? node.type : 'process';
  const defaultHeight = type === 'decision' ? 180 : 96;
  const defaultWidth = type === 'decision' ? 180 : 220;
  return {
    id: sanitizeText(node?.id || `node-${index + 1}`),
    type,
    title: sanitizeText(node?.title),
    description: sanitizeText(node?.description),
    position: {
      x: finiteNumber(node?.position?.x, 0),
      y: finiteNumber(node?.position?.y, 0)
    },
    size: {
      width: Math.max(160, finiteNumber(node?.size?.width, defaultWidth)),
      height: Math.max(72, finiteNumber(node?.size?.height, defaultHeight))
    },
    groupId: node?.groupId == null ? null : sanitizeText(node.groupId),
    style: node?.style && typeof node.style === 'object' ? structuredClone(node.style) : {}
  };
}

function normalizeEdge(edge, index) {
  return {
    id: sanitizeText(edge?.id || `edge-${index + 1}`),
    from: sanitizeText(edge?.from),
    to: sanitizeText(edge?.to),
    fromPort: PORTS.has(edge?.fromPort) ? edge.fromPort : sanitizeText(edge?.fromPort || 'auto'),
    toPort: PORTS.has(edge?.toPort) ? edge.toPort : sanitizeText(edge?.toPort || 'auto'),
    label: sanitizeText(edge?.label),
    kind: sanitizeText(edge?.kind || 'primary'),
    routing: sanitizeText(edge?.routing || 'orthogonal')
  };
}

function normalizeGroup(group, index) {
  const normalized = {
    id: sanitizeText(group?.id || `group-${index + 1}`),
    title: sanitizeText(group?.title),
    type: sanitizeText(group?.type || 'phase'),
    style: group?.style && typeof group.style === 'object' ? structuredClone(group.style) : {}
  };
  if (group?.bounds) {
    normalized.bounds = {
      x: finiteNumber(group.bounds.x, 0),
      y: finiteNumber(group.bounds.y, 0),
      width: Math.max(0, finiteNumber(group.bounds.width, 0)),
      height: Math.max(0, finiteNumber(group.bounds.height, 0))
    };
  }
  return normalized;
}

export function validateGraph(graph) {
  const errors = [];
  if (!graph || typeof graph !== 'object') return ['graph must be an object'];
  if (graph.schemaVersion !== GRAPH_SCHEMA_VERSION) errors.push(`unsupported schemaVersion "${graph.schemaVersion}"`);
  if (!graph.chartId) errors.push('chartId is required');
  if (!Array.isArray(graph.nodes)) errors.push('nodes must be an array');
  if (!Array.isArray(graph.edges)) errors.push('edges must be an array');
  if (!Array.isArray(graph.groups)) errors.push('groups must be an array');
  if (errors.length) return errors;

  const nodeIds = new Set();
  for (const node of graph.nodes) {
    if (!node.id) errors.push('node id is required');
    else if (nodeIds.has(node.id)) errors.push(`duplicate node id "${node.id}"`);
    nodeIds.add(node.id);
  }

  const groupIds = new Set();
  for (const group of graph.groups) {
    if (!group.id) errors.push('group id is required');
    else if (groupIds.has(group.id)) errors.push(`duplicate group id "${group.id}"`);
    groupIds.add(group.id);
  }

  for (const node of graph.nodes) {
    if (node.groupId && !groupIds.has(node.groupId)) {
      errors.push(`node "${node.id}" references unknown group "${node.groupId}"`);
    }
  }

  const edgeIds = new Set();
  for (const edge of graph.edges) {
    if (!edge.id) errors.push('edge id is required');
    else if (edgeIds.has(edge.id)) errors.push(`duplicate edge id "${edge.id}"`);
    edgeIds.add(edge.id);
    if (!nodeIds.has(edge.from)) errors.push(`edge "${edge.id}" references unknown node "${edge.from}"`);
    if (!nodeIds.has(edge.to)) errors.push(`edge "${edge.id}" references unknown node "${edge.to}"`);
    if (!PORTS.has(edge.fromPort)) errors.push(`edge "${edge.id}" has invalid fromPort "${edge.fromPort}"`);
    if (!PORTS.has(edge.toPort)) errors.push(`edge "${edge.id}" has invalid toPort "${edge.toPort}"`);
  }
  return errors;
}

export function normalizeGraph(input) {
  const chartId = sanitizeText(input?.chartId || `flowchart-${Date.now()}`);
  const normalized = {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    chartId,
    title: sanitizeText(input?.title),
    theme: sanitizeText(input?.theme || 'sketch'),
    direction: DIRECTIONS.has(input?.direction) ? input.direction : 'LR',
    canvas: {
      width: Math.max(320, finiteNumber(input?.canvas?.width, 960)),
      height: Math.max(240, finiteNumber(input?.canvas?.height, 640)),
      padding: Math.max(24, finiteNumber(input?.canvas?.padding, 48)),
      minScale: Math.min(1, Math.max(0.7, finiteNumber(input?.canvas?.minScale, 0.7)))
    },
    nodes: Array.isArray(input?.nodes) ? input.nodes.map(normalizeNode) : [],
    edges: Array.isArray(input?.edges) ? input.edges.map(normalizeEdge) : [],
    groups: Array.isArray(input?.groups) ? input.groups.map(normalizeGroup) : [],
    metadata: {
      ...(input?.metadata && typeof input.metadata === 'object' ? structuredClone(input.metadata) : {}),
      overview: Boolean(input?.metadata?.overview),
      subflows: Array.isArray(input?.metadata?.subflows) ? structuredClone(input.metadata.subflows) : []
    }
  };

  const errors = validateGraph(normalized);
  if (errors.length) throw new GraphValidationError(errors);
  return normalized;
}
