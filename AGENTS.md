# 协作规则（极简）

> 仅开发协作，不随插件发布。通用纪律（待办流转、样式拆分、改完即装机、提交闸门、9224 防护与看图方法）统一见工作区 `E:\Plugin Development\AGENTS.md`，一处定义、其余引用。本文件只记本插件特有的入口、本机路径与文档边界。

## 插件入口与启动（9224 实测必读）

- 酒馆刷新后齿轮 UI（`#blai-wand-btn`）要几秒才挂载，过早找 DOM 会拿到空节点或 0×0 几何；按它 `attached` 判定就绪（走 `createProbe().reload()`），不要固定 sleep、不要把 timeout 缩到 2 秒内。
- 打开插件的路径：**点酒馆魔法棒 `#extensionsMenuButton` 展开菜单 → 点列表项 `#blai-wand-btn`（文案「词汇映射」）**。
- 菜单状态会被记住：再次打开前先判断 `#extensionsMenu` 是否可见，可见就别再点魔法棒（会关掉）。菜单项可能在滚动区外，用事件派发点击更稳。
- 面板 `#blai-purifier-popup` 打开后，内部 `.rail-btn[data-page-target]` 切页；桌面端部分 rail 不可见，用事件派发 click 切首页。
- 连 9224 一律从 `probe-template.mjs` 的 `createProbe()` 起手（内部含写回拦截、禁缓存、UA/视口、开面板、切页）；用它的 `read` / `shot` / checker 的 `eq` / `style` / `rect` 写断言，不重复手搓 evaluate。脚本只碰插件自身 DOM。细则见工作区 AGENTS.md「调试与看图硬规则」。

## 双端布局不变量（禁瞎改）

- 手机端差异只落在 `styles/pages/99-mobile-split.css` 的 `@media (max-width: 600px)` 内；桌面关键声明以 `styles/split-layout-baseline.json` 为准。
- 净化页手机端固定「标签范围 / 净化设置」两标签，顶栏与标签共用容器色；日志页手机端固定四项整行等分标签、整页容器色、每项一个模块，「提交反馈」是第 4 个标签（与左侧三项同字号字重 / 颜色 / 垂直对齐、互斥高亮、表单作正文且内容保留）。桌面端两页保持原画布分区 / 左右两栏，提交反馈仍是覆盖层开关。
- 标签行高亮一律直角（手机点击、桌面悬停 / 点击），选中指示条压住顶栏最下沿；编辑规则弹窗「处理方式」两项字重 400。
- 提交前跑 `node mobile-layout-guard.mjs`；双端实测按工作区 `docs/testing/testing.md` §3 执行。

## 本机装机副本路径（工作区硬规则 6 指路到这里）

- 浏览器实际加载：`D:\Games\SillyTavern\SillyTavern\public\scripts\extensions\third-party\Veridis-Rewrite`（9224 实测 URL 是 `/scripts/extensions/third-party/Veridis-Rewrite/index.js`；只同步 `data/default-user` 不生效）。
- 用户插件目录副本：`D:\Games\SillyTavern\SillyTavern\data\default-user\extensions\Veridis-Rewrite`。
- 两处都要同步；每改一个运行时文件当次全量 `sync.mjs <源> <装机副本>`，CSS 先 build 再同步。时机 / 顺序 / 校验见工作区 AGENTS.md 硬规则 6；命令与镜像删除边界见工作区 `docs/engineering.md`。
- 本文件是协作文档，`sync.mjs` 的 `SKIP_NAME` 会跳过，装机副本里那份是旧副本属正常，别拿它的 hash 判断同步结果。

## 本机设置键（收尾核对）

- `D:\Games\SillyTavern\SillyTavern\data\default-user\settings.json` 里有两份字典缓存：`ultimate_purifier`（上游键）与 `ultimate_purifier_ai_rewrite`（本插件实际键）。9224 收尾窗口可能把后者写成 `failed`；收尾要核对后者为 `verified / 60962`。

## 随包文档边界

- 随包文档只有 `README.md`、`ARCHITECTURE.md`、`CHANGELOG.md`、`LICENSE`、`docs/architecture/*.md`；禁止写插件目录外的脚本路径、工具名、本机绝对路径、调试端口 / profile。
- 「怎么做、用什么工具」写进 `DEVELOPMENT.md`（源码文档，不随包），知识只分层不删除。`build-release.mjs` 会机械扫描随包 md，命中外部路径就按提示搬内容，不绕过闸门。
