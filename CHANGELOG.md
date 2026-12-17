# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses [Semantic Versioning](https://semver.org/).

## 1.0.1 — 2026-12-17

Documentation release; no runtime changes.

### Changed

- Rewrote [README.md](README.md) as a Chinese-first guide: what the plugin is for, a three-step quick start, feature and controls tables, install options, FAQ, limitations, privacy, and contribution pointers.
- Added [README.en.md](README.en.md) with the full English version.
- Added a three-step workflow illustration (`docs/workflow.svg`) and refreshed the preview illustration's alt text.
- Added [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): architecture, internal DSH dependencies, local development, manual acceptance checklist, release process, and known technical debt.
- Expanded the plugin's `meta.description` in `locale/zh.json` and `locale/en.json` to name the entry point and explain what Apply changes.

### Packaging

- `files` now ships `docs/`, `README.en.md`, and `CHANGELOG.md`.

## 1.0.0 — 2026-12-17

First public release.

### Added

- Draft-image preview markup: pen, arrow, rectangle, and ellipse; 8 colors and 3 stroke widths; per-image undo, redo, and clear.
- Pinch zoom (up to 8×) and two-finger pan; desktop mouse-wheel zoom and middle-button pan.
- Apply replaces the draft with `<name>-annotated.<ext>` (PNG → WebP → JPEG fallback, downscaled within attachment limits); Close, Esc, or a tap outside the image discards the marks.
- DSH lightbox geometry and design tokens; Chinese and English UI.
- Multi-image drafts with order-preserving apply, and a silent fallback to the normal preview when the internal Web-client surfaces are unavailable.

### Compatibility

- DSH Web GUI, `engines.dsh: ">=0.2.2-rc.5 <0.3.0"` (tested on `0.2.2-rc.5`).
- Published on GitHub and submitted to the dsh.so plugin market.
