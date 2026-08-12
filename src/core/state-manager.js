import { normalizeGraph } from './graph-model.js';

const clone = (value) => structuredClone(value);

export function storageKey(chartId, schemaVersion = 1) {
  return `flowchart:${chartId}:v${schemaVersion}`;
}

export function createMemoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); },
    clear() { values.clear(); }
  };
}

export function createStateManager({ storage, initialGraph, legacyKeys = [], onChange = () => {} }) {
  const defaults = normalizeGraph(initialGraph);
  const key = storageKey(defaults.chartId, defaults.schemaVersion);

  function readCandidate(raw, sourceKey) {
    try {
      return normalizeGraph(JSON.parse(raw));
    } catch {
      if (sourceKey === key) storage.setItem(`${key}:corrupt`, raw);
      return null;
    }
  }

  let current = null;
  const stored = storage.getItem(key);
  if (stored != null) current = readCandidate(stored, key);

  if (!current) {
    for (const legacyKey of legacyKeys) {
      const raw = storage.getItem(legacyKey);
      if (raw == null) continue;
      storage.setItem(`${legacyKey}:backup`, raw);
      const migrated = readCandidate(raw, legacyKey);
      storage.removeItem(legacyKey);
      if (migrated) {
        migrated.chartId = defaults.chartId;
        current = normalizeGraph(migrated);
        break;
      }
    }
  }

  current ||= defaults;
  storage.setItem(key, JSON.stringify(current));
  let history = [clone(current)];
  let historyIndex = 0;

  function persist(next, reason) {
    current = normalizeGraph(next);
    storage.setItem(key, JSON.stringify(current));
    onChange(clone(current), reason);
    return clone(current);
  }

  return {
    key,
    getState: () => clone(current),
    commit(next, reason = 'edit') {
      const committed = persist(next, reason);
      history = history.slice(0, historyIndex + 1);
      history.push(clone(committed));
      historyIndex = history.length - 1;
      return committed;
    },
    undo() {
      if (historyIndex > 0) historyIndex -= 1;
      return persist(history[historyIndex], 'undo');
    },
    redo() {
      if (historyIndex < history.length - 1) historyIndex += 1;
      return persist(history[historyIndex], 'redo');
    },
    canUndo: () => historyIndex > 0,
    canRedo: () => historyIndex < history.length - 1,
    reset(confirmReset = () => true) {
      if (!confirmReset()) return false;
      persist(defaults, 'reset');
      history = [clone(defaults)];
      historyIndex = 0;
      return true;
    },
    clear() {
      storage.removeItem(key);
    }
  };
}
