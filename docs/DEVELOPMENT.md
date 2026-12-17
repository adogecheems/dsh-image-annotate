# 开发文档

面向想改代码、适配新版 DSH 或参与发布的贡献者。用户向的安装与使用说明见 [README](../README.md) 和 [README.en.md](../README.en.md)。

## 项目结构

```text
dsh-image-annotate/
├── client.js           Web 客户端全部逻辑（约 1600 行，无构建步骤）
├── index.js            Host 占位行（空 apply，不访问文件系统）
├── cordis.patch.yml    向 profile 插入 image-annotate 行
├── package.json        bundle + client 清单、engines.dsh
├── locale/             en.json / zh.json（插件页标题与简介）
├── icon.svg            插件图标
├── docs/               预览图、流程图、本文件
├── README.md           中文用户文档
├── README.en.md        英文用户文档
├── CHANGELOG.md
└── LICENSE
```

`client.js` 是单文件，按小节组织：

1. 语言字典（`zh` / `en`）、颜色与粗细常量、样式字符串。
2. 图标（内联 SVG，16 px 线框）。
3. 绘制与导出：`paintStroke`、`paintCanvas`、`renderAnnotated`、`encodeAnnotatedFile`。
4. `CanvasStage`：指针输入、撤销/重做/清除对应的指针实时绘制、缩放与平移。
5. `AnnotateDialog`：多图状态、工具栏、应用、焦点与滚动锁、错误提示。
6. `createDraftPreviewEnhancer`：点击捕获、草稿替换、预览挂载。
7. 插件注册：`ctx.slots.inject('conversation.input.overlay', …)` 与 `ctx.locale.register`。

## 工作原理

### 1. 入口：捕获草稿缩略图点击

模块在 `document` 上挂一个捕获阶段的 `click` 监听（`createDraftPreviewEnhancer` 的 `useEffect`）：

1. 通过 `[data-composer-card] img` 找到被点击的缩略图，取其 `src`。
2. 从 `input`（`useInput`）读取 `phase` 与 `attachmentIds`；只有 `phase === 'plain'` 才处理。
3. 用 `ctx.get('conversation').resolveDraftAttachments(ids)` 解析草稿，筛选 `kind === 'image'`，按 `previewUrl` 匹配被点击的图。
4. 上传失败的草稿（`service.fileUploads.getSnapshot()[id].status === 'error'`）不拦截，保留缩略图的重试行为。
5. 命中后 `preventDefault()` + `stopPropagation()` 抑制官方灯箱，设置 `previewOwner` 防止重复打开，渲染 `AnnotateDialog`。

`preflight` 任一步不满足就直接返回，事件继续冒泡，官方预览行为不受影响——这是“失败即退化为普通预览”的实现方式。

### 2. 标注界面

- 通过 `createPortal` 把对话框挂到 `document.body`，避免被输入框的布局/裁剪影响。
- 视觉与官方 `ImageLightbox` 对齐：全屏遮罩（`--dsw-alias-bg-mask-1` + `--dsw-mask-blur`）、圆角图片与阴影、右上角关闭按钮、底部工具栏（`--dsw-specific-menu`、`--dsw-elevation-stroke-color`），按钮态使用 `--dsw-alias-interactive-bg-hover`，主按钮使用 `--dsw-alias-button-primary-fill`。
- 画布内容按**图片像素**存储笔迹；`CanvasStage` 负责把屏幕坐标映射回图片坐标（`item.width/height`），因此缩放、平移和不同 DPR 下不会错位。
- 每张图有独立的 `strokes` / `redo`；清除会把笔迹倒序压入 `redo`，所以清除也能重做。

### 3. 应用流程

`AnnotateDialog` 的 `apply()`：

1. 只处理“有笔迹的图片”以及必要时为保序而重建的图片（`changedCount` 控制按钮可用性）。
2. 对每张要替换的图调用 `encodeAnnotatedFile`（PNG → WebP → JPEG 回退、缩放），生成 `File`，文件名 `<base>-annotated.<ext>`。
3. 校验单条消息图片总量（`limits.maxMessageImageBytes`）。
4. `commit(entries)`：
   - `conversation.createDrafts(sessionId, files, uploadImages)` 创建新草稿；
   - `inputActions.addAttachments(newIds)` 追加；
   - 对旧草稿 `inputActions.removeAttachment(oldId)` + `conversation.releaseDraftAttachment(oldId)`；
   - 失败时回滚已创建的草稿并返回本地化错误。
5. 成功后关闭对话框，焦点回到输入框编辑器（`[data-composer-card] [contenteditable="true"]`）。

### 4. 缩放与渲染

- 视图状态在 `viewRef`：`zoom`（1×–8×）、`x/y` 平移；通过 CSS `transform: translate() scale()` 应用在 canvas 上。
- 指针映射从 `getBoundingClientRect()` 换算，缩放、平移后仍然准确。
- 手势：
  - 触屏：单指绘制；第二指按下时取消当前笔画并进入双指缩放/平移（`pointersRef` 记录所有触点）；手势可在 `canvas-wrap`（整个预览区域）任意位置开始。
  - 鼠标：滚轮缩放（`ctrl+wheel` 也覆盖触控板捏合）；中键拖动平移。
  - 双指/滚轮结束后 140 ms 再按倍率重采样背板（`syncBacking`，限制总像素 16 MP），避免拖动中卡顿。
- 缩放到 1× 时清空 `transform`；点击图片外空白/关闭按钮/Esc 均丢弃当前标注。
- `wrap.dataset.zoomed` 控制预览区域的 `overflow: hidden`，只在放大/平移时裁剪。

## 依赖的 DSH 内部接口

> 这些不是公开插件 API；升级 DSH 前请先核对。

| 层面 | 用到的接口 | 用途 | 失效时表现 |
|---|---|---|---|
| Slot | `conversation.input.overlay`，`ctx.slots.inject/register` | 挂载预览入口 | 入口不注册，无标注 |
| Slot props | `useInput`、`useSession`、`useProjection`、`inputActions`、`sessionId`、`t` | 读取草稿、会话、附件上限与语言 | 入口不工作或行为异常 |
| Conversation | `createDrafts`、`resolveDraftAttachments`、`releaseDraftAttachment(s)`、`fileUploads.getSnapshot()` | 建草稿、解析草稿图片、释放旧草稿、判断上传失败 | `serviceReady` 为假 → 静默退回普通预览 |
| Input state | `phase === 'plain'`、`attachmentIds` | 判断会话空闲与草稿列表 | 非 plain 时不拦截 |
| Projection | `useProjection('imageLimits')` → `mediaTypes`、`maxImageBytes`、`maxMessageImageBytes` | 导出编码与大小校验 | 缺省时退回 PNG + 不限制 |
| DOM | `[data-composer-card] img`、`[data-composer-card] [contenteditable="true"]`、`[data-composer-card]` | 定位缩略图与恢复焦点 | DOM 变化时点击不命中，静默退回普通预览 |
| Locale | `ctx.locale.register(NS, { zh, en })` | 中英文 UI | 回退为 key |

## 本地开发

```sh
# 语法检查（无构建步骤）
node --check client.js && node --check index.js

# 安装到当前 profile（开发时推荐 link 本地目录）
dsh plugin --profile web add /home/adogecheems/Projects/dsh-image-annotate
```

- 修改 `client.js` 后，Web 客户端需要重新加载模块：通常刷新页面即可；如果从 DSH 源码运行且 `pnpm run dev:web` 正在运行，客户端 HMR 可能自动生效。
- 调试：在浏览器 DevTools 中查看 `.dia-*` 节点与 canvas；检查控制台是否有报错。
- 修改 `locale/*.json`（插件页标题/简介）后需要刷新或重启 DSH；`client.js` 内的 `zh`/`en` 字典即时生效（刷新后）。
- 仓库不包含自动化测试；端到端验证使用过临时的 Host 上报路由 + 客户端脚本（探针），发布前已移除。需要时可按同样思路自建，但注意不要在用户草稿上自动操作。

## 手工验收清单

- [ ] 点击草稿缩略图打开标注（不弹官方灯箱）；已发送图片仍为普通预览；上传失败的缩略图仍为“重试”。
- [ ] 四种工具、8 种颜色、3 档粗细；鼠标/单指绘制；撤销、重做、清除按图片独立。
- [ ] 多图切换；应用后图片顺序正确；未标注图片保持原样。
- [ ] 双指捏合/拖动、滚轮、中键；缩回 1× 时 `transform` 清空；手势不产生笔迹。
- [ ] 应用生成 `-annotated` 草稿并移除旧草稿；关闭 / Esc / 点图片外空白不改草稿。
- [ ] 中文 / English；键盘可操作按钮；应用后焦点回到输入框。
- [ ] 无 console 报错；会话繁忙、附件超限、解码失败有明确提示。

## 适配 DSH 升级

1. 对照上表检查内部接口、Slot props 与 DOM 选择器是否变化（重点：`[data-composer-card] img`、`draftThumbnailUrl`、`samePreviewUrl`、`conversation.*` 方法）。
2. `serviceReady` 只检查 conversation 方法是否存在；DOM 变化不会触发它，表现为点击不响应，需要看控制台或手动测试。
3. 本地验证后更新 `package.json` 的 `engines.dsh`（当前 `>=0.2.2-rc.5 <0.3.0`），按下面的流程发版。

## 发布流程

1. 更新 `package.json` 的 `version` 与 `CHANGELOG.md`。
2. 提交、打 tag、推送：

   ```sh
   git add -A && git commit -m "…"
   git tag vX.Y.Z
   git push origin main --tags
   ```

3. 在 GitHub 创建对应 Release（说明本次变更）。
4. 更新仓库 About 描述（dsh.so 市场简介取自仓库描述）。
5. 重新提交 dsh.so：<https://www.dsh.so/zh/submit/> → 填 `github.com/adogecheems/dsh-image-annotate` → 检查通过后提交。服务端会按最新 commit 重新拉取、校验与扫描。
6. 本地 profile 是 link 安装时不需要重装；通过 GitHub 安装的用户需重新 `add` 指定 tag。
7. 核对 `npm pack --dry-run` 的文件清单（README / LICENSE / docs / locale / client / icon 等）。

## 已知技术债

- 图片与非图片文件混排时，替换后的图片排在文件附件之后：新草稿通过 `addAttachments` 追加，`removeAttachment` 无法把新图插回原位置。
- 入口依赖 Web 客户端内部 DOM 与附件接口，没有公开 API 可替代。
- 动图压成第一帧；无旋转、裁剪、文字工具。
- 缩放/平移状态不持久化，切换图片或关闭预览即重置。
- 单文件约 1600 行，按小节组织，未拆分打包；没有自动化测试。

## 贡献

- **Bug**：请附 DSH 版本、浏览器、复现步骤、实际/期望结果与控制台报错。
- **PR**：保持零运行时依赖、无构建步骤；沿用现有 DSH 视觉令牌，不引入独立视觉风格；同步更新 README、CHANGELOG；改到内部接口时更新本文件。
