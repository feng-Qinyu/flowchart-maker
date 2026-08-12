---
name: flowchart-maker
description: Use when the user wants to create, revise, beautify, validate, or export a flowchart, workflow, system flow, Mermaid diagram, editable HTML flowchart, SVG/PNG diagram, PPT-ready diagram, or whiteboard-style diagram.
---

# Flowchart Maker

## Core workflow

1. Confirm only missing essentials: intended use, delivery mode, theme, and any fixed nodes or relationships.
2. Represent the flow as one canonical graph. Mermaid may be used to clarify uncertain logic, but HTML, JSON, SVG, and PNG must stay derived from the same nodes and edges.
3. Select one mode:
   - `mermaid`: logic source for docs and version control.
   - `editable`: standalone HTML with structural editing, persistence, pan/zoom, JSON import/export, and SVG/PNG export.
   - `static`: SVG or PNG generated from the accepted graph; no editing controls.
   - `interactive`: a purpose-built product/demo experience. The bundled editor is not automatically a domain-specific interactive app.
4. For editable delivery, start from `assets/<theme>-editable-flowchart-template.html`. `assets/editable-flowchart-template.html` is the compatibility alias for `sketch`.
5. Replace the embedded `#graph-data` JSON, not rendered `innerHTML`. Preserve all required graph fields and unique IDs.
6. Run the build if source runtime or theme files changed: `npm run build`.
7. Validate in a real browser. Static regex checks are supplemental and can miss overlap, clipping, unreachable nodes, low effective font size, and broken export.
8. Return local paths and state exactly which browser/viewport/export checks ran.

## Canonical graph contract

The graph must include:

- top level: `schemaVersion`, `chartId`, `title`, `theme`, `direction`, `canvas`, `nodes`, `edges`, `groups`, `metadata`
- node: `id`, `type`, `title`, `description`, `position`, `size`, `groupId`, `style`
- edge: `id`, `from`, `to`, `fromPort`, `toPort`, `label`, `kind`, `routing`

Never use saved DOM HTML as the source of truth. Use a distinct, stable `chartId` for each diagram so local state cannot collide.

## Scale policy

- 1–12 nodes: a single diagram is normally appropriate.
- 13–30 nodes: use phases, groups, or swimlanes; keep readable node dimensions.
- 31–60 nodes: provide overview navigation plus local scrolling/panning.
- Over 60 nodes: provide an explicit overview + subflow index. Do not shrink the entire graph to one screen.

The effective default body text must remain at least 14 px. Wide graphs scroll horizontally; tall graphs scroll vertically. Never “solve” density by reducing text below the readability floor.

## Layout and text rules

- Start at the start node or main path; the first view must not be blank.
- Keep every node reachable by scroll or pan.
- Use dynamic canvas bounds, boundary ports, and obstacle-aware orthogonal routing.
- Keep groups large enough to contain their children.
- Long Chinese, mixed-language text, manual line breaks, and long English tokens must wrap safely.
- Nodes grow with content, then collision repair and edge rerouting must run.
- Decision text stays centered inside the diamond.
- Plain paste only: HTML markup must not execute or become saved structure.
- Feedback/secondary edges need a non-color distinction such as dashes.

## Editable capability boundary

The bundled editable runtime supports:

- add/delete/move/resize nodes
- edit node title and description
- add/delete/relink edges and edit labels
- undo/redo
- horizontal grouped or vertical swimlane relayout
- chart-specific local persistence and safe corrupt-state fallback
- JSON import/export and SVG/PNG download
- pan, scroll, zoom, 100%, fit, overview, and subflow navigation

It does not provide real-time collaboration, cloud synchronization, freehand drawing, arbitrary Bézier editing, or automatic business-logic validation.

## Themes

Supported themes are `sketch`, `mono`, `glass`, `formal`, `blueprint`, `neon`, `editorial`, `pastel`, `brutal`, and `dark`. Use `sketch` by default unless the user’s context clearly points elsewhere.

Read [references/themes.md](references/themes.md) only when choosing or customizing a theme. Themes may change colors, typography, borders, radius, and shadows; they must not fork editor behavior or graph logic.

## Required browser QA

For any claimed-complete HTML flowchart, check at relevant desktop and mobile sizes:

- main/start node initially visible
- effective body text at least 14 px
- no node overlap or text overflow
- no unreachable or permanently clipped nodes
- arrows avoid unrelated nodes and connect at source/target boundaries
- toolbar remains usable without covering the chart
- save → reload → edit again → reload works
- exported JSON round-trips; SVG parses; PNG downloads and is nonblank
- no unhandled browser errors

Run:

```bash
python3 scripts/check_flowchart_html.py <flowchart.html>
node scripts/check_flowchart_layout.mjs <flowchart.html-or-url>
```

The first command is only a lightweight omission check. The browser checker, rendered preview, or Playwright suite is required before declaring layout complete.

For repository changes, use:

```bash
npm ci
npm run lint
npm run test:unit
npm run test:e2e
npm run test:visual
npm run test:all
```

## Output pattern

Use a task-specific directory when generating user artifacts:

```text
output/flowcharts/<slug>/
  <slug>.html
  <slug>.json
  <slug>.svg
  <slug>.png
  <slug>.mmd        # only when Mermaid is requested or useful
```

Create only requested or necessary files. Do not add a title, explanatory paragraph, decorative outer frame, or background ornament unless requested.
