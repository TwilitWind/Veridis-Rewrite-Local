# 设计红线索引（Veridis）

> 仅开发协作，不随插件发布。只记本插件被纠正过的取舍，不重复 `E:\Plugin Development\docs\design\design.md` 的通用条款。

改界面前按主题查对应分册，六册合并即原全文：

| 分册 | 内容 |
|---|---|
| [docs/design/01-overlay.md](docs/design/01-overlay.md) | 浮层 / 弹窗：配色、字段、顶栏、滚动、层级、绑定 |
| [docs/design/02-menu.md](docs/design/02-menu.md) | 菜单 / 下拉：形态尺寸、portal、各页特定菜单 |
| [docs/design/03-text-icon.md](docs/design/03-text-icon.md) | 文案、字号字重、图标、术语 |
| [docs/design/04-deep-clean.md](docs/design/04-deep-clean.md) | 深度清理：统计顶栏、预览、改写标记、运行确认 |
| [docs/design/05-interaction.md](docs/design/05-interaction.md) | 交互 / 反馈：控件、焦点高亮、改写反馈、切页 |
| [docs/design/06-form.md](docs/design/06-form.md) | 形态归类、刻度例外 |

## 手机端双端布局（2026-12-10 确认）

- **日志页**：手机端整页容器色，四个标签整行等分（中心在 12.5% / 37.5% / 62.5% / 87.5%），每项只呈现一个模块，模块外不再套背景色；「提交反馈」是正经第 4 个标签（不是覆盖层开关），与左侧三项共用一套互斥高亮 / 指示条 / 字号字重 / 垂直对齐，点进去只亮它一个，表单作为正文单栏显示且已填内容保留；桌面端保持画布底 + 正文栏 / 右侧反馈栏两列，提交反馈仍是覆盖层开关。
- **净化页**：手机端只有「标签范围」「净化设置」两个标签，整行等分（中心在 25% / 75%），顶栏与标签栏共用容器色，内容区保留画布底 + 模块容器；桌面端保持左右两栏并行，不显示手机标签栏。
- **标签行反馈**：手机端点击态、桌面端悬停 / 点击高亮背景一律直角；选中指示条与顶栏最下沿重合，不停在线上方。
- **编辑规则弹窗**：处理方式「程序改写 / AI 改写」字重固定 400，不用粗体抢层级。
- **防瞎改**：手机端差异只落在 `styles/pages/99-mobile-split.css` 的 `@media (max-width: 600px)` 内，桌面关键声明由 `styles/split-layout-baseline.json` 固定，提交前跑 `mobile-layout-guard.mjs`。

令牌取值与实现坑见 `docs/architecture/style-tokens.md`；双端实测口径见 `AGENTS.md`。
