# Image annotation for DeepSeek Harness

![Annotated image preview with pen marks and toolbar](docs/preview.svg)

A DSH Web client plugin that turns the draft-image preview in the composer into a markup surface. Click an attached image thumbnail, draw on it with a pen, arrow, rectangle, or ellipse, and apply the annotated copy back to the draft so the agent receives exactly what you marked.

## Features

- **Native entry point** — clicking a draft thumbnail opens the annotation preview in place of the shipped lightbox, with the same geometry, mask, close button, and toolbar surfaces as DSH.
- **Four tools** — pen, arrow, rectangle, ellipse; eight colors; three stroke widths.
- **Per-image history** — undo, redo, and clear stay on the toolbar; with several drafts, the thumbnail row switches between images.
- **Zoom and pan** — two-finger pinch (up to 8×) and two-finger drag; desktop mouse-wheel zoom and middle-button drag; starts fitted to the window.
- **Apply** — replaces the draft with an annotated PNG (WebP, then JPEG fallback) named `<name>-annotated.<ext>`, downscaled to the composer's attachment limits. Close, Escape, or a tap outside the image discards the marks.
- **Bilingual UI** — 中文 / English from the DSH locale.

## Install

Requires the DSH Web GUI. Tested on **0.2.2-rc.5**; the package declares `engines.dsh` `>=0.2.2-rc.5 <0.3.0`. Plain ESM, no build step, no install scripts.

### Plugin market

Open **Plugins → Discover**, search for **Image annotation** (or **图片标注**), and install the listed version.

### From GitHub

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate
```

Pinned to a release:

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate#v1.0.0
```

The same Git spec also works from the Plugins page and through `plugin_manager` (`install_bundle`).

### From a local checkout

```sh
dsh plugin --profile web add /path/to/dsh-image-annotate
```

After install, the `image-annotate` row is enabled automatically. No configuration is required.

## Usage

1. Attach an image to the composer. It appears as a thumbnail in the composer.
2. Click the thumbnail. The image opens in the preview surface with a toolbar.
3. Pick a pen, arrow, rectangle, or ellipse, choose a color and stroke width, then drag on the image. Undo, redo, and clear act on the current image; with several drafts, the thumbnail row switches between them.
4. Zoom when marking dense screenshots: pinch with two fingers to zoom, drag with two fingers to pan. On desktop, the mouse wheel zooms around the pointer and dragging with the middle button pans. A tap outside the image closes the preview.
5. Click **Apply** to write the marked-up image back to the draft. **Close** or Escape closes the preview without applying the marks.

## Behavior and limits

- Markup is browser-local: nothing is uploaded except the annotated image that replaces the draft, and it counts against the session's normal attachment limits.
- The original file is untouched; the annotated copy is a new attachment with `-annotated` in its filename.
- Annotating an animated GIF flattens it to one frame.
- Only draft images of the current session can be annotated. Images already sent in the conversation keep the ordinary preview.
- Clicking a thumbnail whose upload failed keeps its retry behaviour instead of opening the preview.
- Annotation is pointer-only; the dialog itself is keyboard-operable (Tab, Enter, Escape).
- Requires the Web GUI's composer attachment preview; on pages where the draft-attachment registry is unavailable the plugin stays idle.
- The preview reads the composer's draft-thumbnail markup and the Conversation client's draft-attachment registry. Both are internal Web-client surfaces rather than a public plugin API, so a future DSH change can disable annotation; in that case the shipped image preview simply opens as before.
- With several drafts, image order is preserved when applying. If images are mixed with generic file attachments, the replaced image is appended after the file attachments.
- The preview starts fitted to the window; zoom and pan are limited to the preview area and reset when the preview closes.

## How it works

- `index.js` is a no-op Host row; the bundle's `cordis.patch.yml` inserts it under the `image-annotate` id.
- `client.js` is a Web client module that registers into `conversation.input.overlay` and captures clicks on draft thumbnails whose `src` matches a draft attachment's `previewUrl`.
- Applying rebuilds the draft through `conversation.createDrafts`, `inputActions.addAttachments`, and `inputActions.removeAttachment`, releasing the replaced draft.
- Strokes are stored in image pixels and re-rendered at the current zoom; exporting re-rasterises at up to 4096 px on the long edge before encoding.

## Compatibility

- DSH `>=0.2.2-rc.5 <0.3.0`, Web GUI profile.
- The Web client surfaces it relies on (composer draft thumbnails and the Conversation draft-attachment registry) are not a documented plugin API. A DSH release that changes them can make annotation inert; the plugin then fails closed and the normal image preview opens. Check the release notes before upgrading DSH across minor versions.

## Development

- Syntax check: `node --check client.js && node --check index.js`.
- Install the checkout with `dsh plugin --profile web add /path/to/dsh-image-annotate` (or link it as a dependency and enable it in the profile).
- The client module registers one overlay entry and reads the composer's draft-thumbnail markup; there is no build step and no third-party runtime dependency.

## 中文说明

在 DSH Web 输入框里上传图片后，点击草稿缩略图即可进入标注预览（替代原图预览）；支持画笔、箭头、矩形、椭圆与撤销/重做/清除，双指捏合缩放（最高 8×）、双指平移，桌面端滚轮缩放、中键拖动平移；点「应用」把标注后的副本替换回草稿，关闭 / Esc / 点图片外空白则放弃标注。

安装：**插件 → 发现（Discover）** 搜索“图片标注”；或执行 `dsh plugin --profile web add github:adogecheems/dsh-image-annotate`。需要 DSH Web 版 `0.2.2-rc.5`（`>=0.2.2-rc.5 <0.3.0`）。

限制：仅当前会话草稿中的图片可标注；依赖 Web 客户端内部 DOM 与附件接口，DSH 大版本升级后可能失效；图片与普通文件混排时，替换后的图片会排在文件附件之后。

## License

[MIT](LICENSE)
