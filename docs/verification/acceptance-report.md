# Flowchart Maker 可靠性重构验收报告

验收日期：2026-08-12

基线提交：`5490953dc80b9d183f022f2a91f0bd09879af931`

开发分支：`codex/reliability-rewrite`

## 结论

最终强制命令 `npm run test:all` 返回 0：

| 检查 | 通过 | 失败 | 跳过 |
|---|---:|---:|---:|
| 构建与 lint | 2 | 0 | 0 |
| Node 单元测试 | 31 | 0 | 0 |
| Chromium + WebKit E2E | 226 | 0 | 0 |
| Chromium 视觉回归 | 13 | 0 | 0 |
| 测试用例合计 | 270 | 0 | 0 |

`npm audit --audit-level=high` 另行返回 0，报告 `found 0 vulnerabilities`。

## 旧版失败证据与修复闭环

旧提交的 8 项红测结果保存在 `tests/fixtures/legacy-red-results.md`，覆盖：

1. 手机端开始节点不可见。
2. 适应窗口后有效字号只有 4.0625px。
3. 长中文标题横向溢出。
4. 保存恢复后第二次编辑不再自动保存。
5. 拖动后刷新丢失位置。
6. 损坏状态导致页面脚本异常。
7. 同主题两张图共用固定存储 Key。
8. PNG 没有产生下载。

同一回归文件在重构后 Chromium、WebKit 均通过。测试没有删除或降低上述断言。

## 架构变化

- 以 `src/core/graph-model.js` 作为规范图模型，不再以 DOM HTML 为保存源。
- 状态按 `chartId + schemaVersion` 隔离，损坏和旧版数据均备份后安全回退或迁移。
- 10 种主题只保留 CSS 视觉差异；构建脚本将同一编辑器运行时内联到 10 个独立离线 HTML，并保留 sketch 兼容入口。
- 动态画布支持滚动、平移、缩放、100%、适应窗口、横向分组/纵向泳道布局。
- 31–60 节点进入总览模式；超过 60 节点生成总览和每 30 节点一个的子流程导航。
- 内容增长后执行碰撞修复；正交边路由从节点真实边界出发，并按障碍选择外部安全通道。
- JSON、SVG、PNG 均由同一图模型导出；PNG 默认 2 倍像素并按真实边界计算尺寸。

## 覆盖范围

- 10 主题 × 5 视口：1920×1080、1512×982、1024×768、768×1024、390×844。
- 4 规模 × 5 视口：6、20、40、80 节点。
- 两个浏览器内核：Chromium、WebKit。
- 文本极限：60+ 汉字标题、200+ 汉字说明、120 连续英文字符、中英文混排、手动换行、列表、空标题、HTML 特殊字符与恶意粘贴。
- 完整状态链路、单击文字编辑、拖动吸附对齐、自动保存、SVG/PNG 下载、2 倍 PNG 像素解析和离线编辑/拖动/导出。
- 10 主题正文 WCAG AA 4.5:1、重要边线 3:1、按钮名称、节点焦点和非颜色反馈线型。
- 故障注入：空白、全部隐藏、重叠、文字溢出、坏边、不可达、手机首节点不可见、字号过小、PNG 失败。

## 证据路径

桌面、平板、手机截图：

- `docs/verification/screenshots/formal-desktop.png`
- `docs/verification/screenshots/formal-tablet.png`
- `docs/verification/screenshots/formal-mobile.png`

规模截图：

- `docs/verification/screenshots/small.png`
- `docs/verification/screenshots/medium.png`
- `docs/verification/screenshots/large.png`
- `docs/verification/screenshots/very-large.png`

每种规模的 HTML、JSON、SVG、PNG 样例位于：

- `examples/small/`
- `examples/medium/`
- `examples/large/`
- `examples/very-large/`

## 已知限制和风险

- 超过 60 节点时，默认按固定 30 节点建立导航分段，不会推断业务语义；正式图的子流程边界仍需用户确认。
- 正交路由保证测试数据中不穿过非目标节点，但不承诺消除所有边与边的交叉。
- 本地状态不跨设备同步；没有实时协作、云同步、自由手绘或 Bézier 控制点。
- 视觉基准使用 macOS 字体渲染，跨操作系统更新截图基准前需要人工复核。
- 安装 Playwright 1.62.1 浏览器包曾因 CDN `ECONNRESET` 失败；最终使用安全且审计为 0 的 Playwright 1.60.0，并成功安装匹配的 Chromium/WebKit。该网络失败不是未执行测试，最终双内核测试均已实际运行。

## 未执行或需人工确认

- 未推送、未创建 PR、未合并、未发布版本。
- 未添加许可证；需仓库所有者决定许可证类型。
- 未删除原有模板或用户文件。
