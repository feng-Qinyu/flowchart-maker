import { normalizeGraph } from '../core/graph-model.js';

export function exportJsonString(graph) {
  return `${JSON.stringify(normalizeGraph(graph), null, 2)}\n`;
}

export function importJsonString(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`无法解析流程图 JSON：${error.message}`);
  }
  return normalizeGraph(parsed);
}
