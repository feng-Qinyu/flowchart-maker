import { normalizeGraph } from '../core/graph-model.js';

function quote(text) {
  return String(text).replace(/"/g, '&quot;').replace(/\n/g, '<br/>');
}

function nodeSyntax(node) {
  const label = quote([node.title, node.description].filter(Boolean).join('<br/>'));
  if (node.type === 'decision') return `${node.id}{"${label}"}`;
  if (node.type === 'start' || node.type === 'end') return `${node.id}(["${label}"])`;
  if (node.type === 'data') return `${node.id}[("${label}")]`;
  return `${node.id}["${label}"]`;
}

export function graphToMermaid(input) {
  const graph = normalizeGraph(input);
  const lines = [`flowchart ${graph.direction}`];
  for (const node of graph.nodes) lines.push(`  ${nodeSyntax(node)}`);
  for (const edge of graph.edges) {
    const connector = edge.kind === 'feedback' || edge.kind === 'secondary' ? '-.->' : '-->';
    const label = edge.label ? `|${quote(edge.label)}|` : '';
    lines.push(`  %% edge:${edge.id}`);
    lines.push(`  ${edge.from} ${connector}${label} ${edge.to}`);
  }
  return `${lines.join('\n')}\n`;
}
