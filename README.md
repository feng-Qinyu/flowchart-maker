# Flowchart Maker

Flowchart Maker 是一个离线优先的流程图 Skill：用同一份结构化图数据生成和维护 10 种主题的可编辑 HTML，并导出 JSON、SVG、PNG。它重点解决大图被压缩到看不清、手机端首节点不可见、长文本溢出、保存恢复失效、箭头穿节点和 PNG 导出失败等问题。

## 安装

作为 Codex/Agent Skill 使用时，将仓库放入技能目录并保持目录名为 `flowchart-maker`。开发或运行测试需要 Node.js 20+：

```bash
npm ci
npx playwright install chromium webkit
npm run build
```

本仓库尚未添加开源许可证；许可证类型需由仓库所有者确认。

## 快速使用

对 Agent 可以直接说：

```text
请用 flowchart-maker 把下面的审批流程做成 formal + editable，
同时导出 JSON、SVG 和 2 倍 PNG；手机端正文不得低于 14px。
```

直接打开模板也可以离线编辑：

```text
assets/formal-editable-flowchart-template.html
assets/sketch-editable-flowchart-template.html
```

`assets/editable-flowchart-template.html` 是 `sketch` 的兼容入口。

## 实际能力

`editable` 模式支持：

- 新增、删除、拖动、缩放节点
- 编辑标题、说明和边标签
- 新增、删除、修改连线起点和终点
- 撤销、重做、重置确认
- 横向分组或纵向泳道重新布局
- 滚动、平移、缩放、100%、适应窗口
- 每张图独立保存；刷新恢复后可继续编辑和自动保存
- JSON 导入/下载，SVG/PNG 下载
- 31–60 节点总览提示；超过 60 节点生成总览与子流程索引
- 离线单文件运行，无 CDN、远程字体或外部脚本

`static` 指由同一图模型导出的 SVG/PNG，不含编辑工具栏。`interactive` 是需要按业务另做的演示或产品交互，不等同于基础编辑器。

当前不支持实时多人协作、云同步、自由曲线控制点、自由手绘和自动判断业务逻辑是否正确。

## 统一图模型

编辑器不保存 DOM `innerHTML`，而是保存可重建流程图的结构化 JSON：

```json
{
  "schemaVersion": 1,
  "chartId": "expense-approval",
  "title": "费用审批",
  "theme": "formal",
  "direction": "LR",
  "canvas": {},
  "nodes": [],
  "edges": [],
  "groups": [],
  "metadata": {}
}
```

每个节点包含 ID、类型、文字、位置、尺寸、分组和样式；每条边包含起终点、端口、标签、类别和路由方式。`chartId` 同时作为本地状态隔离键，避免同主题多张图互相覆盖。

## 大流程规则

| 规模 | 默认处理 |
|---|---|
| 1–12 节点 | 单图展示 |
| 13–30 节点 | 分组、阶段或泳道布局 |
| 31–60 节点 | 总览模式，并通过滚动、平移浏览局部 |
| 60 节点以上 | 总览 + 子流程索引，可直接跳到各子流程区域 |

默认有效正文视觉字号不低于 14px。宽图使用横向滚动，高图使用纵向滚动，不通过无限缩小字体把所有内容硬塞进一屏。

## 导入导出

- JSON：真实文件下载；包含主题、布局、节点、边和分组，可等价重新导入。
- SVG：纯 SVG/XML，无 `foreignObject` 和外部网页资源，包含完整节点、边、标签和内联样式。
- PNG：按照实际图边界加安全边距，默认 2 倍像素，长图和宽图不固定裁成 1920×1056；不含工具栏、焦点框和光标。

粘贴到节点的 HTML 会按纯文本处理，脚本和标签不会成为保存结构。

## 主题

支持 `sketch`、`mono`、`glass`、`formal`、`blueprint`、`neon`、`editorial`、`pastel`、`brutal`、`dark`。主题只改变颜色、字体、边框、圆角和阴影；布局、保存、编辑和导出使用同一运行时。

## 浏览器范围

构建目标为 Chrome/Chromium 109+ 与 Safari/WebKit 16+。自动化验收覆盖 Chromium 和 WebKit；生成文件为单 HTML，可在断网环境使用。

## 示例

四组固定示例都包含 HTML、JSON、SVG、PNG：

- `examples/small/`：6 节点
- `examples/medium/`：20 节点
- `examples/large/`：40 节点
- `examples/very-large/`：80 节点

测试数据覆盖直线流程、多分支、判断、反馈循环、跨组连线、泳道、多个终点、长边标签和中英文混排。

## 开发结构

```text
src/
  core/       graph-model、state-manager、editor-runtime
  layout/     layout-engine、edge-router
  export/     JSON、Mermaid、SVG、PNG
  themes/     10 个纯视觉主题
scripts/
  build-templates.mjs
  check_flowchart_html.py
  check_flowchart_layout.mjs
tests/
  unit/ e2e/ visual/ fixtures/
```

修改 `src/` 后运行 `npm run build`，由公共运行时生成 10 个离线单文件模板。不要直接复制维护 11 份 JavaScript。

## 测试

```bash
npm run lint
npm run test:unit
npm run test:e2e
npm run test:visual
npm run test:all
```

`test:e2e` 在 Chromium 和 WebKit 中运行。视口矩阵覆盖 1920×1080、1512×982、1024×768、768×1024、390×844；规模矩阵覆盖 6、20、40、80 节点。

单独检查一个 HTML：

```bash
python3 scripts/check_flowchart_html.py path/to/flowchart.html
node scripts/check_flowchart_layout.mjs path/to/flowchart.html
```

Python 脚本只检查常见静态遗漏，不能证明布局正确；Node 脚本会打开真实 Chromium，检查空白、隐藏节点、重叠、文本溢出、无效边、不可达节点、手机首节点、字号和 PNG 导出。

## 已知限制

- 浏览器本地状态不会跨设备同步。
- 超过 60 节点的子流程导航是在同一画布内跳转，不会自动推断业务边界；默认每 30 个节点形成一个可导航子流程，正式交付前应由用户确认拆分语义。
- 自动正交路由优先避开节点，但不承诺减少所有“边与边之间”的交叉；复杂图仍建议浏览器预览后人工微调。
- 视觉回归基准与操作系统字体渲染相关；跨平台更新基准前应人工核对差异。
