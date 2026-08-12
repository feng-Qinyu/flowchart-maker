# Flowchart Maker Reliability Rewrite Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task and `test-driven-development` for every behavior change.

**Goal:** Rebuild Flowchart Maker around one structured graph model and one offline editor runtime so every bundled theme can create, edit, persist, lay out, validate, and export readable flowcharts from 6 to 80 nodes across desktop and mobile viewports.

**Architecture:** A canonical JSON graph drives Mermaid, editable HTML, SVG, and PNG output. Shared source modules implement validation, state, layout, routing, editing, viewport control, and export; a build script inlines those modules and one selected theme into standalone HTML templates. Browser tests exercise generated artifacts rather than trusting static pattern checks.

**Tech Stack:** Browser-native ES modules, Node.js 22+, Playwright (Chromium and WebKit), Node test runner, SVG, Canvas, CSS custom properties.

---

### Task 1: Establish the test harness and preserve red evidence

**Files:**
- Create: `package.json`
- Create: `playwright.config.mjs`
- Create: `tests/support/server.mjs`
- Create: `tests/e2e/legacy-regressions.spec.mjs`
- Create: `tests/fixtures/legacy-red-results.md`

**Steps:**
1. Add npm scripts for `lint`, `test:unit`, `test:e2e`, `test:visual`, and `test:all`.
2. Write tests for mobile visibility, minimum visual font size, long Chinese wrapping, second-edit persistence, drag persistence, corrupt-state recovery, chart storage isolation, and PNG download.
3. Run the tests against the current templates and record each expected failure without weakening assertions.
4. Commit the red tests separately from production changes.

### Task 2: Define and validate the canonical graph model

**Files:**
- Create: `src/core/graph-model.js`
- Create: `src/core/graph-schema.js`
- Create: `tests/unit/graph-model.test.mjs`
- Create: `tests/fixtures/graphs/small.json`
- Create: `tests/fixtures/graphs/medium.json`
- Create: `tests/fixtures/graphs/large.json`
- Create: `tests/fixtures/graphs/very-large.json`

**Steps:**
1. Write failing unit tests for required graph, node, edge, group, and metadata fields.
2. Test duplicate IDs, missing endpoints, invalid ports, unknown groups, and safe normalization.
3. Implement schema version 1 and immutable normalization helpers.
4. Build 6-, 20-, 40-, and 80-node fixtures covering branches, decisions, feedback, lanes, multiple endpoints, long labels, and mixed Chinese/English text.
5. Verify tests pass and commit.

### Task 3: Implement state management and edit history

**Files:**
- Create: `src/core/state-manager.js`
- Create: `tests/unit/state-manager.test.mjs`

**Steps:**
1. Write failing tests for chart-specific storage keys, autosave, corrupt JSON fallback, migration backup, undo, redo, and reset cancellation.
2. Implement versioned state serialization without storing `innerHTML`.
3. Preserve malformed and legacy data under backup keys before fallback.
4. Verify tests pass and commit.

### Task 4: Implement layout, large-flow policy, and edge routing

**Files:**
- Create: `src/layout/layout-engine.js`
- Create: `src/layout/edge-router.js`
- Create: `tests/unit/layout-engine.test.mjs`
- Create: `tests/unit/edge-router.test.mjs`

**Steps:**
1. Write failing tests for horizontal, vertical, grouped, and swimlane layouts.
2. Test no node overlap, group containment, dynamic canvas bounds, and minimum node sizes.
3. Test scale policies for 6, 20, 40, and 80 nodes; over 60 nodes must expose overview and subflow metadata.
4. Write failing routing tests proving endpoints use shape-aware ports and paths do not intersect unrelated node boxes.
5. Implement deterministic layout and orthogonal obstacle-aware routing.
6. Verify tests pass and commit.

### Task 5: Build the shared editor runtime

**Files:**
- Create: `src/core/editor-runtime.js`
- Create: `src/core/editor-shell.html`
- Create: `src/core/editor.css`
- Create: `tests/e2e/editor-behavior.spec.mjs`

**Steps:**
1. Write browser tests for dynamic scrollable workspace, pan, zoom in/out, 100%, fit, minimum scale, initial focus, responsive toolbar, and keyboard access.
2. Write tests for adding, deleting, resizing, and dragging nodes; adding, deleting, relinking, and labeling edges; undo and redo.
3. Test long Chinese, long English tokens, manual line breaks, empty content, lists, mixed text, and safe pasted HTML.
4. Implement DOM rendering from graph data with event delegation and autosave after every committed edit.
5. Ensure editable elements use ARIA labels and strong focus states.
6. Verify tests pass and commit.

### Task 6: Implement JSON, SVG, PNG, and Mermaid exports

**Files:**
- Create: `src/export/export-json.js`
- Create: `src/export/export-svg.js`
- Create: `src/export/export-png.js`
- Create: `src/export/export-mermaid.js`
- Create: `tests/unit/exporters.test.mjs`
- Create: `tests/e2e/export-downloads.spec.mjs`

**Steps:**
1. Write round-trip JSON tests preserving all graph fields.
2. Write SVG parsing tests for node and edge counts, valid endpoints, embedded styles, and offline opening.
3. Write Chromium and WebKit PNG tests for successful download, nonzero dimensions, nonblank pixels, 2x resolution, actual graph bounds, and absence of editor chrome.
4. Write Mermaid generation tests from the canonical graph.
5. Implement exporters without `foreignObject`-tainted canvas behavior.
6. Verify tests pass and commit.

### Task 7: Generate all themes from shared sources

**Files:**
- Create: `src/themes/*.css`
- Create: `src/themes/index.js`
- Create: `scripts/build-templates.mjs`
- Modify: `assets/*-editable-flowchart-template.html`
- Modify: `assets/editable-flowchart-template.html`
- Create: `tests/unit/theme-build.test.mjs`
- Create: `tests/e2e/theme-consistency.spec.mjs`

**Steps:**
1. Write tests proving all ten themes render identical graph structure and expose identical controls.
2. Move visual-only differences into theme CSS.
3. Build ten standalone offline HTML files plus the sketch compatibility alias.
4. Assert generated files contain no external HTTP dependencies and do not duplicate handwritten runtime implementations.
5. Verify tests pass and commit.

### Task 8: Add viewport, scale, offline, accessibility, and visual matrices

**Files:**
- Create: `tests/e2e/viewport-matrix.spec.mjs`
- Create: `tests/e2e/scale-matrix.spec.mjs`
- Create: `tests/e2e/offline.spec.mjs`
- Create: `tests/e2e/accessibility.spec.mjs`
- Create: `tests/visual/themes.visual.spec.mjs`

**Steps:**
1. Cover 1920x1080, 1512x982, 1024x768, 768x1024, and 390x844 for all themes.
2. Assert visible start node, effective text size of at least 14px, reachable nodes, no overflow, no overlaps, and non-obstructing edges.
3. Cover small, medium, large, and very-large fixtures.
4. Block all external requests and verify rendering, editing, saving, and every export still works.
5. Check keyboard navigation, labels, focus, non-color-only feedback distinctions, and WCAG contrast thresholds.
6. Capture stable visual snapshots and commit.

### Task 9: Replace weak validation with runtime QA

**Files:**
- Modify: `scripts/check_flowchart_html.py`
- Create: `scripts/check_flowchart_layout.mjs`
- Create: `tests/fixtures/broken/*.html`
- Create: `tests/unit/static-checker.test.mjs`
- Create: `tests/e2e/layout-checker.spec.mjs`

**Steps:**
1. Add deliberately broken blank, hidden, overlapping, overflowing, invalid-edge, unreachable, small-font, mobile-invisible, and export-failing fixtures.
2. Prove old static checks miss these cases.
3. Keep static checks as fast structural checks and add browser-backed layout/export QA.
4. Require every broken fixture to fail and every generated template to pass.
5. Verify tests pass and commit.

### Task 10: Update the Skill, documentation, examples, and final evidence

**Files:**
- Modify: `SKILL.md`
- Modify: `README.md`
- Create: `references/themes.md`
- Create: `examples/`
- Create: `docs/verification/final-report.md`

**Steps:**
1. Reduce `SKILL.md` to core routing, scale policy, artifact workflow, and mandatory browser QA.
2. Move detailed theme guidance to `references/themes.md`.
3. Document installation, invocation, exact editor capabilities, import/export, large-flow behavior, browser support, limits, and test commands.
4. Do not add a license without owner confirmation.
5. Build fresh templates and example artifacts for all four graph sizes.
6. Run `npm ci`, `npm run lint`, `npm run test:unit`, `npm run test:e2e`, `npm run test:visual`, and `npm run test:all` from a clean checkout.
7. Record exact pass/fail/skip counts, screenshots, JSON/SVG/PNG samples, branch, commit, limitations, and unperformed actions.
8. Audit every requirement in the Goal against direct evidence before declaring completion.
