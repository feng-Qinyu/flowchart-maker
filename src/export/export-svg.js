import { normalizeGraph } from '../core/graph-model.js';
import { layoutGraph } from '../layout/layout-engine.js';
import { routeEdge } from '../layout/edge-router.js';

const PALETTES = {
  sketch: { background: '#fffdf8', node: '#ffffff', text: '#161616', muted: '#4b5563', border: '#1687d9', edge: '#334155', feedback: '#2b9f88', group: '#eaf5ff' },
  mono: { background: '#fafafa', node: '#ffffff', text: '#151515', muted: '#4e4e4e', border: '#151515', edge: '#151515', feedback: '#555555', group: '#f4f4f4' },
  glass: { background: '#101826', node: '#233148', text: '#f5fbff', muted: '#d5e0ec', border: '#9be8ff', edge: '#d8eeff', feedback: '#89f6d7', group: '#18243a' },
  formal: { background: '#eef3f8', node: '#ffffff', text: '#18202b', muted: '#667085', border: '#2e90fa', edge: '#1f5eff', feedback: '#078a50', group: '#e2ebf5' },
  blueprint: { background: '#071b35', node: '#0b294b', text: '#e8fbff', muted: '#9be9f9', border: '#66e2ff', edge: '#66e2ff', feedback: '#7df7d8', group: '#092542' },
  neon: { background: '#080b16', node: '#12182a', text: '#ecfeff', muted: '#baf5ff', border: '#00ffcc', edge: '#ff2bd6', feedback: '#00ffcc', group: '#10162b' },
  editorial: { background: '#f3eee2', node: '#fffaf0', text: '#181512', muted: '#655b51', border: '#1d1712', edge: '#1d1712', feedback: '#c63e23', group: '#e7ddce' },
  pastel: { background: '#f4edf5', node: '#fffdfd', text: '#253042', muted: '#5d697b', border: '#667eea', edge: '#5b6fd8', feedback: '#247d78', group: '#ebe8f8' },
  brutal: { background: '#ffef3d', node: '#ffffff', text: '#0b0b0b', muted: '#101010', border: '#0b0b0b', edge: '#0b0b0b', feedback: '#b00020', group: '#ffe31a' },
  dark: { background: '#202020', node: '#2b2b2b', text: '#f6f3ec', muted: '#d2ccc3', border: '#d4a574', edge: '#d4a574', feedback: '#8fb8ff', group: '#272727' }
};

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text, maxChars = 18) {
  const lines = [];
  for (const manualLine of String(text || '').split('\n')) {
    if (!manualLine) {
      lines.push('');
      continue;
    }
    let remainder = manualLine;
    while (remainder.length > maxChars) {
      lines.push(remainder.slice(0, maxChars));
      remainder = remainder.slice(maxChars);
    }
    lines.push(remainder);
  }
  return lines;
}

function textBlock(text, x, y, options = {}) {
  const { size = 18, weight = 400, color = '#111', maxChars = 18, lineHeight = 1.35, anchor = 'middle' } = options;
  const lines = wrapText(text, maxChars);
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}">${lines.map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : size * lineHeight}">${escapeXml(line)}</tspan>`).join('')}</text>`;
}

function pathData(points) {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
}

export function graphToSvg(input, { scale = 1, padding = 40 } = {}) {
  const normalized = normalizeGraph(input);
  const graph = normalized.nodes.every((node) => node.position.x === 0 && node.position.y === 0)
    ? layoutGraph(normalized)
    : normalized;
  const colors = PALETTES[graph.theme] || PALETTES.sketch;
  const minX = Math.min(0, ...graph.nodes.map((node) => node.position.x), ...graph.groups.map((group) => group.bounds?.x ?? 0));
  const minY = Math.min(0, ...graph.nodes.map((node) => node.position.y), ...graph.groups.map((group) => group.bounds?.y ?? 0));
  const maxX = Math.max(...graph.nodes.map((node) => node.position.x + node.size.width), ...graph.groups.map((group) => (group.bounds?.x ?? 0) + (group.bounds?.width ?? 0)));
  const maxY = Math.max(...graph.nodes.map((node) => node.position.y + node.size.height), ...graph.groups.map((group) => (group.bounds?.y ?? 0) + (group.bounds?.height ?? 0)));
  const width = Math.ceil((maxX - minX + padding * 2) * scale);
  const height = Math.ceil((maxY - minY + padding * 2) * scale);
  const offsetX = padding - minX;
  const offsetY = padding - minY;
  const translate = `translate(${offsetX} ${offsetY})`;

  const groups = graph.groups.filter((group) => group.bounds).map((group) => {
    const bounds = group.bounds;
    return `<g data-group-id="${escapeXml(group.id)}"><rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" rx="8" class="group"/>${textBlock(group.title, bounds.x + 18, bounds.y + 28, { size: 16, weight: 700, color: colors.text, anchor: 'start' })}</g>`;
  }).join('');

  const edges = graph.edges.map((edge) => {
    const routed = routeEdge(edge, graph.nodes);
    const className = edge.kind === 'feedback' || edge.kind === 'secondary' ? 'edge feedback' : 'edge';
    const middle = routed.points[Math.floor(routed.points.length / 2)];
    return `<g data-edge-id="${escapeXml(edge.id)}"><path d="${pathData(routed.points)}" class="${className}" marker-end="url(#arrow)"/>${edge.label ? textBlock(edge.label, middle.x, middle.y - 8, { size: 14, weight: 700, color: colors.text, maxChars: 16 }) : ''}</g>`;
  }).join('');

  const nodes = graph.nodes.map((node) => {
    const { x, y } = node.position;
    const { width: nodeWidth, height: nodeHeight } = node.size;
    const shape = node.type === 'decision'
      ? `<polygon points="${x + nodeWidth / 2},${y} ${x + nodeWidth},${y + nodeHeight / 2} ${x + nodeWidth / 2},${y + nodeHeight} ${x},${y + nodeHeight / 2}" class="node-shape"/>`
      : `<rect x="${x}" y="${y}" width="${nodeWidth}" height="${nodeHeight}" rx="${node.type === 'start' || node.type === 'end' ? nodeHeight / 2 : 8}" class="node-shape"/>`;
    const centerX = x + nodeWidth / 2;
    const titleY = y + Math.max(32, nodeHeight / 2 - (node.description ? 10 : 0));
    return `<g data-node-id="${escapeXml(node.id)}">${shape}${textBlock(node.title, centerX, titleY, { size: 20, weight: 700, color: colors.text, maxChars: node.type === 'decision' ? 10 : 18 })}${node.description ? textBlock(node.description, centerX, titleY + 30, { size: 15, color: colors.muted, maxChars: node.type === 'decision' ? 11 : 20 }) : ''}</g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width / scale} ${height / scale}"><style>.background{fill:${colors.background}}.group{fill:${colors.group};stroke:${colors.border};stroke-width:1.5;stroke-dasharray:7 6}.node-shape{fill:${colors.node};stroke:${colors.border};stroke-width:2}.edge{fill:none;stroke:${colors.edge};stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}.feedback{stroke:${colors.feedback};stroke-dasharray:8 7}text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}</style><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${colors.edge}"/></marker></defs><rect width="100%" height="100%" class="background"/><g transform="${translate}">${groups}${edges}${nodes}</g></svg>`;
}

export function svgDimensions(svg) {
  const width = Number(svg.match(/\bwidth="([\d.]+)"/)?.[1]);
  const height = Number(svg.match(/\bheight="([\d.]+)"/)?.[1]);
  if (!width || !height) throw new Error('SVG dimensions are missing');
  return { width, height };
}
