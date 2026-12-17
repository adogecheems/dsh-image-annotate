# Image annotation

**Mark up images right inside the DeepSeek Harness composer: attach an image → click its thumbnail → draw on it → apply. The agent receives the annotated copy.**

[中文](README.md) | English

![Annotation preview illustration: red marks on a screenshot with the annotation toolbar below](docs/preview.svg)

A Codex-style image markup flow, built into the DSH image preview with DSH's own look and controls.

## Contents

- [Why use it](#why-use-it)
- [Three steps](#three-steps)
- [Features](#features)
- [Controls](#controls)
- [Install](#install)
- [FAQ](#faq)
- [Known limitations](#known-limitations)
- [Data and privacy](#data-and-privacy)
- [Development and contributing](#development-and-contributing)
- [Changelog](#changelog)
- [License](#license)

## Why use it

When the agent needs to see exactly what you mean, drawing on the image beats describing it. This plugin turns the draft-image preview into a markup surface:

- **Native entry point** — click an uploaded image's thumbnail in the composer to open annotation instead of a view-only lightbox.
- **Looks like DSH** — the mask, rounded image, close button, toolbar, and light/dark colors use DSH design tokens; there is no separate plugin look.
- **Enough tools, out of the way** — pen, arrow, rectangle, ellipse; 8 colors and 3 stroke widths; undo, redo, and clear stay on the toolbar in fixed positions.
- **Zoom into details** — pinch or mouse-wheel zoom up to 8×, two-finger or middle-button pan; the canvas re-rasterizes after the gesture so zoomed-in views stay crisp.
- **Multiple drafts** — switch images from the thumbnail row; each image keeps its own history; image order is preserved on apply.
- **Only annotated images change** — applying replaces marked-up images with `-annotated` copies; the original file, untouched images, and other draft attachments stay as they are.
- **Chinese and English UI** — follows the DSH language setting.

## Three steps

![Three-step flow: attach and click a thumbnail → annotate in the preview → apply and send](docs/workflow.svg)

1. **Attach an image** — drop an image into the composer or use the add-image button. It appears as a draft thumbnail.
2. **Click the thumbnail and draw** — the image opens in the preview with the toolbar at the bottom. Pick a tool, color, and width, then drag on the image; use the thumbnail row to switch drafts.
3. **Apply and send** — click **Apply** at the right of the toolbar. The draft image is replaced with `<name>-annotated.png`; send your message as usual.

> To abandon the marks, click **Close**, press **Esc**, or click outside the image. Nothing is applied, the draft stays as it was, and no confirmation dialog asks you to decide.

## Features

| Capability | Details |
|---|---|
| Tools | Pen, arrow, rectangle, ellipse |
| Colors and widths | 8 colors (red, orange, yellow, green, blue, purple, white, black); thin / medium / bold |
| History | Undo, redo, and clear always visible on the toolbar; per image; clear can be undone |
| Zoom and pan | Two-finger pinch 1×–8× and two-finger pan; mouse-wheel zoom and middle-button pan on desktop |
| Multiple drafts | Thumbnail row switches images; per-image annotation and history; relative order preserved |
| Closing | Close button, Esc, or click outside the image; no discard prompt |
| Output | `<name>-annotated.png` (falls back to WebP → JPEG under attachment limits, downscaled as needed; long edge at most 4096 px) |
| Language | Chinese / English, following DSH |
| Keyboard | The dialog is operable with Tab / Enter / Esc; drawing uses a pointer |

## Controls

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Draw a stroke or shape | Hold left button and drag | Drag with one finger |
| Zoom | Mouse wheel (around the pointer) | Two-finger pinch |
| Pan | Hold middle button and drag | Drag with two fingers |
| Apply to the draft | Click **Apply** | Tap **Apply** |
| Discard marks | Close / Esc / click outside the image | Close / tap outside the image |

Notes:

- A tap or click outside the image closes the preview. For pinch zoom, both fingers only need to be inside the preview area, not both on the image.
- Stroke thickness scales with the image because strokes are stored in image pixels; choose **Thin** if you plan to zoom in and draw fine lines.
- Zoom and pan reset when the preview closes or the image changes; they are never baked into the image.

## Install

### Requirements

- DSH **Web GUI** (`dsh web` or the desktop Web surface).
- DSH version `>=0.2.2-rc.5 <0.3.0` (tested on `0.2.2-rc.5`).
- Plain ESM: no build step, no install scripts, no third-party runtime dependencies.

### Option 1: Plugin market (recommended)

Open **Plugins → Discover**, search for **Image annotation** or **图片标注**, and install the listed version.

> The plugin has been submitted to the [dsh.so plugin market](https://www.dsh.so/zh/submit/) and is awaiting review and install verification. If it is not searchable yet, use the GitHub install below.

### Option 2: Install from GitHub

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate
```

Pin a release for reproducibility:

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate#v1.0.1
```

The same Git spec works from the **Plugins** page or through `plugin_manager`'s `install_bundle`. Repository: [github.com/adogecheems/dsh-image-annotate](https://github.com/adogecheems/dsh-image-annotate).

### Option 3: Local checkout or tarball

```sh
# Local directory
dsh plugin --profile web add /path/to/dsh-image-annotate

# Or pack first
npm pack
dsh plugin --profile web add ./adogecheems-dsh-image-annotate-1.0.1.tgz
```

### Enable, update, and remove

- The `image-annotate` row is enabled automatically after installation; no configuration is required.
- Update:

```sh
dsh plugin --profile web add github:adogecheems/dsh-image-annotate#v1.0.1
```

- Remove:

```sh
dsh plugin --profile web remove @adogecheems/dsh-image-annotate
```

You can also turn the plugin off or remove it from the **Plugins** page.

- After a first install or an update, refresh the page once (or restart DSH) if the new UI is not visible yet.

## FAQ

### Clicking a thumbnail still opens the normal preview

- Check that **Image annotation** is enabled on the **Plugins** page.
- Refresh the page after installing or updating; the client module loads with the page.
- Only **draft images in the composer** open annotation; images already sent in the conversation keep the ordinary preview.
- A failed upload keeps its retry thumbnail and does not open annotation.
- When the session is busy or a subagent session does not support attachments, the plugin stays idle and the normal preview is unaffected.

### Some images do not open annotation

- Only image attachments in the draft are supported; generic files and non-image attachments are out of scope.
- Wait for a draft image to finish uploading before clicking its thumbnail.

### Why does the filename gain `-annotated`? Is the original lost?

- Applying creates a new attachment named `<original name>-annotated.png` (or `.webp` / `.jpg` when needed) and swaps it into the draft.
- The original file is not deleted or modified, and images already sent are untouched. To start over, remove the annotated draft and attach the original again.

### The image got larger or smaller

- The annotated image follows the session's attachment limits: PNG first, then WebP and JPEG when the limits require it, with resolution reduced as needed (long edge at most 4096 px).
- If several annotated images together exceed the per-message limit, the toolbar reports that the annotated images exceed the limit; reduce the count or annotate in batches.

### Several images, or images mixed with files

- Only annotated images are replaced; other images stay as they are. When the order requires it, the plugin rebuilds the loaded drafts in order.
- If the draft also contains non-image files, replaced images are appended after the file attachments (see [Known limitations](#known-limitations)).

### On a phone: does it fight the page gestures?

- One finger drags to draw; two fingers pinch to zoom; two fingers drag to pan.
- Gestures can start anywhere in the preview area; tapping outside the image closes the preview.
- While the preview is open, page zoom and scroll gestures are blocked, while the toolbar and thumbnail row remain usable.

### Does a GIF stay animated?

- No. Annotation flattens an animated image to its first frame (see [Known limitations](#known-limitations)).

### Apply failed, or the image could not be read

- A failed image load shows a **Retry** button in the preview; an unsupported format reports that the image format is not supported.
- Apply failures report the specific reason (session busy, attachment service unavailable, size limit, and so on) so you can retry after fixing it.
- While the session is busy (for example, generating a reply) the draft cannot be replaced; try again when it is idle.

### It stopped working after a DSH upgrade

- The entry point reads the Web client's current draft-thumbnail markup and the Conversation draft-attachment interface; neither is a public plugin API. If a major DSH release changes them, the plugin falls back silently to the normal preview without errors or draft damage.
- Check the release notes or wait for an adapted release; please report it in [Issues](https://github.com/adogecheems/dsh-image-annotate/issues).

### Does it read or upload my images?

- Annotation happens entirely in the browser, with no third-party requests.
- Only the annotated copy created by **Apply** is uploaded as an ordinary draft attachment to your own DSH session, just like attaching an image directly.

## Known limitations

- Only **draft images in the current session** can be annotated; images already sent, file attachments, and non-image attachments are not supported.
- Animated images are flattened to their first frame.
- When images and generic files are mixed in one draft, replaced images are appended after the file attachments; the relative order among images is preserved.
- Gestures cover zoom and pan only; there is no rotation, cropping, or text tool.
- Drawing requires a pointer (mouse, touch, or pen); the keyboard operates the dialog but does not draw.
- The plugin relies on internal Web-client DOM and attachment interfaces; a major DSH upgrade may require adaptation.
- Images cannot be added while the annotation preview is open; attach them first, then annotate.

## Data and privacy

- The annotation canvas, undo history, and zoom state live only in the current page's memory and vanish when the preview closes or the page reloads.
- Original images are decoded locally; the annotated copy is generated and uploaded only when you click **Apply**.
- No telemetry, external requests, or cloud processing.

## Development and contributing

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the source layout, internal dependencies, local debugging, and release process.

```sh
# Syntax check
node --check client.js && node --check index.js
```

Issues and pull requests are welcome. If a DSH upgrade breaks the entry point, include the DSH version, browser, and page console errors.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
