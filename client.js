/**
 * Browser half of the image annotation bundle.
 *
 * Turns the composer's draft-image preview into an annotatable one: clicking an
 * image thumbnail opens a preview of the image with a pen, arrow, rectangle,
 * and ellipse over it. Apply exports the marked-up image as a PNG file,
 * registers it as a fresh draft attachment, and releases the annotated draft.
 * The conversation service owns draft registration and upload, so this module
 * never touches the Host filesystem or the model request directly.
 */
window.__ModuleLoader__.load({
  id: '@adogecheems/dsh-image-annotate',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const {
      createElement: h,
      useCallback,
      useEffect,
      useRef,
      useState,
    } = React

    /** Locale namespace owned by this plugin. */
    const NS = 'imageAnnotate'
    /** Suffix appended to exported file names, before the extension. */
    const ANNOTATED_SUFFIX = '-annotated'
    /** Longest exported side, so a huge screenshot cannot exhaust canvas memory. */
    const MAX_EXPORT_SIDE = 4096
    /** Backing pixels per CSS pixel for the on-screen canvas. */
    const MAX_CANVAS_DPR = 4

    /* -------------------------------------------------------------- locale -- */

    const zh = {
      'action.close': '关闭',
      'action.apply': '应用',
      'action.retry': '重试',
      'action.applying': '正在应用…',
      'dialog.aria': '图片标注',
      'dialog.images': '图片列表',
      'tool.pen': '画笔',
      'tool.arrow': '箭头',
      'tool.rect': '矩形',
      'tool.ellipse': '椭圆',
      'tool.undo': '撤销',
      'tool.redo': '重做',
      'tool.clear': '清除标注',
      'color.red': '红色',
      'color.orange': '橙色',
      'color.yellow': '黄色',
      'color.green': '绿色',
      'color.blue': '蓝色',
      'color.purple': '紫色',
      'color.white': '白色',
      'color.black': '黑色',
      'width.thin': '细',
      'width.medium': '中',
      'width.bold': '粗',
      'canvas.aria': '标注画布',
      'state.loading': '正在载入图片…',
      'state.empty': '没有可标注的图片。',
      'error.apply': '应用失败，请重试。',
      'error.busy': '会话繁忙，请稍后重试。',
      'error.unavailable': '附件服务不可用。',
      'error.unsupported': '不支持该图片格式。',
      'error.decode': '无法读取该图片。',
      'error.tooLarge': '图片超出附件大小限制。',
      'error.tooLargeTotal': '标注后的图片超出单条消息上限。',
      'error.encode': '无法生成标注图片。',
      'error.subagent': '子智能体会话不支持标注。',
    }

    const en = {
      'action.close': 'Close',
      'action.apply': 'Apply',
      'action.retry': 'Retry',
      'action.applying': 'Applying…',
      'dialog.aria': 'Image annotation',
      'dialog.images': 'Images',
      'tool.pen': 'Pen',
      'tool.arrow': 'Arrow',
      'tool.rect': 'Rectangle',
      'tool.ellipse': 'Ellipse',
      'tool.undo': 'Undo',
      'tool.redo': 'Redo',
      'tool.clear': 'Clear marks',
      'color.red': 'Red',
      'color.orange': 'Orange',
      'color.yellow': 'Yellow',
      'color.green': 'Green',
      'color.blue': 'Blue',
      'color.purple': 'Purple',
      'color.white': 'White',
      'color.black': 'Black',
      'width.thin': 'Thin',
      'width.medium': 'Medium',
      'width.bold': 'Bold',
      'canvas.aria': 'Annotation canvas',
      'state.loading': 'Loading image…',
      'state.empty': 'No image to annotate.',
      'error.apply': 'Apply failed. Try again.',
      'error.busy': 'The session is busy. Try again later.',
      'error.unavailable': 'The attachment service is unavailable.',
      'error.unsupported': 'This image format is not supported.',
      'error.decode': 'This image could not be read.',
      'error.tooLarge': 'The image exceeds the attachment size limit.',
      'error.tooLargeTotal': 'The annotated images exceed the per-message limit.',
      'error.encode': 'The annotated image could not be created.',
      'error.subagent': 'Subagent sessions do not support annotation.',
    }

    /* ----------------------------------------------------------- constants -- */

    const COLORS = [
      { id: 'red', value: '#E5484D' },
      { id: 'orange', value: '#F76B15' },
      { id: 'yellow', value: '#F5B700' },
      { id: 'green', value: '#30A46C' },
      { id: 'blue', value: '#0090FF' },
      { id: 'purple', value: '#8E4EC6' },
      { id: 'white', value: '#FFFFFF' },
      { id: 'black', value: '#16181D' },
    ]

    const WIDTHS = [
      { id: 'thin', px: 2, dot: 5 },
      { id: 'medium', px: 4, dot: 8 },
      { id: 'bold', px: 7, dot: 11 },
    ]

    /* -------------------------------------------------------------- styles -- */

    const STYLES = `
.dia-backdrop{position:fixed;inset:0;z-index:1000;user-select:none;-webkit-touch-callout:none}
.dia-stage{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box;padding:40px;gap:16px;color:var(--dsw-alias-label-primary)}
.dia-mask{position:absolute;inset:0;background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur,blur(8px));touch-action:none}
.dia-close{position:absolute;top:20px;right:20px;z-index:1;display:grid;place-items:center;width:36px;height:36px;padding:0;color:var(--dsw-alias-label-primary);background:var(--dsw-specific-input-major);border:.5px solid var(--dsw-alias-border-l2-darkmode-thin,var(--dsw-alias-border-l2));border-radius:999px;corner-shape:round;cursor:pointer}
.dia-close:disabled{cursor:default;opacity:.5}
.dia-close:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:3px}
.dia-canvas-area{position:relative;z-index:1;display:flex;flex:1;align-items:center;justify-content:center;width:100%;min-width:0;min-height:0;pointer-events:none}
.dia-canvas-wrap{display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-width:0;min-height:0;touch-action:none}
.dia-canvas{display:block;max-width:min(100%,1600px);max-height:100%;background:var(--dsw-specific-input-major);border-radius:var(--dsw-radius-lg);box-shadow:var(--dsw-elevation-prominent);touch-action:none;cursor:crosshair;pointer-events:auto;transform-origin:center;will-change:transform}
.dia-canvas-wrap[data-zoomed=true]{overflow:hidden}
.dia-dock{position:relative;z-index:1;display:flex;flex:none;flex-direction:column;align-items:center;gap:8px;max-width:100%;min-width:0}
.dia-strip{display:flex;align-items:center;gap:4px;max-width:100%;padding:4px;overflow-x:auto;touch-action:pan-x;background:var(--dsw-specific-menu);border-radius:var(--dsw-radius-lg);box-shadow:var(--dsw-elevation-prominent);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);backdrop-filter:var(--dsw-menu-backdrop-filter,blur(12px));scrollbar-width:none}
.dia-strip::-webkit-scrollbar{display:none}
.dia-strip-thumb{position:relative;flex:none;width:36px;height:36px;padding:0;overflow:hidden;background:var(--dsw-specific-input-major);border:none;border-radius:var(--dsw-radius-sm);cursor:pointer}
.dia-strip-thumb img{display:block;width:100%;height:100%;object-fit:cover}
.dia-strip-thumb[aria-current=true]{box-shadow:0 0 0 2px var(--dsw-alias-label-primary)}
.dia-strip-thumb:disabled{cursor:default;opacity:.5}
.dia-strip-thumb:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dia-strip-dirty{position:absolute;top:2px;right:2px;width:6px;height:6px;background:var(--dsw-alias-state-warn-primary);border-radius:999px}
.dia-bar{display:flex;align-items:center;justify-content:center;gap:2px;max-width:100%;padding:6px;background:var(--dsw-specific-menu);border-radius:var(--dsw-radius-lg);box-shadow:var(--dsw-elevation-prominent);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);backdrop-filter:var(--dsw-menu-backdrop-filter,blur(12px));flex-wrap:wrap}
.dia-btn{display:inline-flex;flex:none;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 10px;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12px;line-height:20px;white-space:nowrap;background:transparent;border:none;border-radius:var(--dsw-radius-sm);cursor:pointer}
.dia-btn svg{flex:none;width:16px;height:16px}
.dia-btn:disabled{cursor:default;opacity:.4}
.dia-btn[aria-pressed=true]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.dia-btn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
@media (hover:hover){.dia-btn:not(:disabled):not([aria-pressed=true]):hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}}
.dia-btn-icon{width:32px;padding:0}
.dia-btn-primary{padding:0 14px;font-weight:500;color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-button-primary-fill)}
@media (hover:hover){.dia-btn-primary:not(:disabled):hover{background:var(--dsw-alias-button-primary-fill);filter:brightness(1.06)}}
.dia-divider{flex:none;width:1px;height:16px;margin:0 4px;background:var(--dsw-alias-border-l2-darkmode-thin)}
.dia-swatch{display:inline-grid;flex:none;place-items:center;width:24px;height:24px;padding:0;background:transparent;border:none;border-radius:999px;cursor:pointer}
.dia-swatch span{display:block;width:16px;height:16px;border-radius:999px;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.2)}
.dia-swatch[aria-pressed=true] span{box-shadow:0 0 0 2px var(--dsw-specific-menu),0 0 0 3.5px var(--dsw-alias-label-primary)}
.dia-swatch:disabled{cursor:default;opacity:.4}
.dia-swatch:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:0}
.dia-width{display:inline-grid;flex:none;place-items:center;width:24px;height:24px;padding:0;background:transparent;border:none;border-radius:var(--dsw-radius-sm);cursor:pointer}
.dia-width span{display:block;background:var(--dsw-alias-label-secondary);border-radius:999px}
.dia-width[data-width=thin] span{width:4px;height:4px}
.dia-width[data-width=medium] span{width:6px;height:6px}
.dia-width[data-width=bold] span{width:9px;height:9px}
.dia-width[aria-pressed=true]{background:var(--dsw-alias-interactive-bg-hover)}
.dia-width[aria-pressed=true] span{background:var(--dsw-alias-label-primary)}
.dia-width:disabled{cursor:default;opacity:.4}
.dia-width:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dia-toast{position:absolute;top:64px;left:50%;z-index:2;max-width:calc(100% - 32px);margin:0;padding:6px 12px;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:20px;text-align:center;background:var(--dsw-specific-menu);border-radius:999px;box-shadow:var(--dsw-elevation-prominent);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);backdrop-filter:var(--dsw-menu-backdrop-filter,blur(12px));transform:translateX(-50%)}
.dia-state{display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;text-align:center}
@media (max-width:640px){.dia-stage{padding:56px 10px max(14px,env(safe-area-inset-bottom));gap:10px}.dia-close{top:12px;right:12px;width:40px;height:40px}.dia-btn{height:34px;padding:0 8px}.dia-btn-icon{width:34px}.dia-btn-label{display:none}.dia-bar{gap:2px;padding:4px}.dia-swatch{width:22px;height:22px}.dia-swatch span{width:16px;height:16px}.dia-width{width:24px;height:24px}.dia-strip-thumb{width:32px;height:32px}.dia-divider{margin:0 2px}}
`

    /* ------------------------------------------------------------- icons -- */

    /**
     * Build one 16px stroke icon component matching the product icon set's
     * geometry (16 viewBox, 1px stroke, rounded caps).
     * @param {Array<object>} children - React elements forming the glyph.
     * @returns {function({size?: number}): object} icon component.
     */
    function iconOf(children) {
      return function Icon(props) {
        const size = props !== null && props !== undefined && typeof props.size === 'number' ? props.size : 16
        return h('svg', {
          viewBox: '0 0 16 16',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        }, children)
      }
    }

    const IconPen = iconOf([
      h('path', { key: 'body', d: 'M2.7 13.3l.6-2.7 7.3-7.3a1.5 1.5 0 0 1 2.1 0l.3.3a1.5 1.5 0 0 1 0 2.1l-7.3 7.3-3 .3z' }),
      h('path', { key: 'tip', d: 'M9.8 4.1l2.1 2.1' }),
    ])

    const IconArrow = iconOf([
      h('path', { key: 'shaft', d: 'M2.8 13.2L13.2 2.8' }),
      h('path', { key: 'head', d: 'M8.4 2.8h4.8v4.8' }),
    ])

    const IconRect = iconOf([
      h('rect', { key: 'box', x: 2.6, y: 4, width: 10.8, height: 8, rx: 1.2 }),
    ])

    const IconEllipse = iconOf([
      h('ellipse', { key: 'ring', cx: 8, cy: 8, rx: 5.4, ry: 3.9 }),
    ])

    const IconUndo = iconOf([
      h('path', { key: 'arrow', d: 'M5.2 9.4L2.6 6.8l2.6-2.6' }),
      h('path', { key: 'hook', d: 'M2.6 6.8h6a3.9 3.9 0 0 1 0 7.8H6.3' }),
    ])

    const IconClear = iconOf([
      h('path', { key: 'top', d: 'M1.3 3.9h13.4' }),
      h('path', { key: 'lid', d: 'M5.4 3.9V2.5c0-.2.1-.4.3-.5.2-.1.4-.2.7-.2h3.2c.3 0 .5.1.7.2.2.1.3.3.3.5v1.4' }),
      h('path', { key: 'body', d: 'M2.6 3.9l.6 9.4c0 .3.1.5.3.7.2.2.4.3.7.3h6.6c.3 0 .5-.1.7-.3.2-.2.3-.4.3-.7l.6-9.4' }),
      h('path', { key: 'line1', d: 'M6.4 7v4.1' }),
      h('path', { key: 'line2', d: 'M9.6 7v4.1' }),
    ])

    const IconClose = iconOf([
      h('path', { key: 'a', d: 'M2.5 2.5l11 11' }),
      h('path', { key: 'b', d: 'M13.5 2.5l-11 11' }),
    ])

    const IconRedo = iconOf([
      h('path', { key: 'arrow', d: 'M10.8 9.4l2.6-2.6-2.6-2.6' }),
      h('path', { key: 'hook', d: 'M13.4 6.8h-6a3.9 3.9 0 0 0 0 7.8h2.3' }),
    ])

    const TOOLS = [
      { id: 'pen', labelKey: 'tool.pen', icon: IconPen },
      { id: 'arrow', labelKey: 'tool.arrow', icon: IconArrow },
      { id: 'rect', labelKey: 'tool.rect', icon: IconRect },
      { id: 'ellipse', labelKey: 'tool.ellipse', icon: IconEllipse },
    ]

    /**
     * The plugin's panel styles, rendered next to the component that uses them
     * so unmounting the component removes them from the document.
     * @returns {object} style element.
     */
    function Styles() {
      return h('style', null, STYLES)
    }

    /* ------------------------------------------------------------ helpers -- */

    /**
     * Bind a number into an inclusive range.
     * @param {number} value - candidate value.
     * @param {number} min - lower bound.
     * @param {number} max - upper bound.
     * @returns {number} clamped value.
     */
    function clamp(value, min, max) {
      return Math.min(Math.max(value, min), max)
    }

    /**
     * Drop the final extension from a file name.
     * @param {string} name - file name.
     * @returns {string} name without its extension.
     */
    function stripExtension(name) {
      if (typeof name !== 'string') return ''
      const dot = name.lastIndexOf('.')
      return dot > 0 ? name.slice(0, dot) : name
    }

    /**
     * Snapshot a rectangle-ish fill of the style table for the canvas: strokes
     * are stored in image pixels, so every paint call scales them explicitly.
     * @param {CanvasRenderingContext2D} context - target context.
     * @param {object} stroke - one stroke record.
     * @param {number} scale - destination pixels per image pixel.
     * @returns {void}
     */
    function paintStroke(context, stroke, scale) {
      const points = stroke.points
      if (!Array.isArray(points) || points.length === 0) return
      const width = Math.max(1, stroke.width * scale)
      context.save()
      context.strokeStyle = stroke.color
      context.fillStyle = stroke.color
      context.lineWidth = width
      context.lineCap = 'round'
      context.lineJoin = 'round'
      if (stroke.tool === 'pen') {
        if (points.length === 1 || (points.length === 2 && samePoint(points[0], points[1]))) {
          const point = points[0]
          context.beginPath()
          context.arc(point.x * scale, point.y * scale, width / 2, 0, Math.PI * 2)
          context.fill()
        } else {
          context.beginPath()
          context.moveTo(points[0].x * scale, points[0].y * scale)
          if (points.length === 2) {
            context.lineTo(points[1].x * scale, points[1].y * scale)
          } else {
            for (let index = 1; index < points.length - 1; index += 1) {
              const current = points[index]
              const next = points[index + 1]
              context.quadraticCurveTo(
                current.x * scale,
                current.y * scale,
                ((current.x + next.x) / 2) * scale,
                ((current.y + next.y) / 2) * scale,
              )
            }
            const last = points[points.length - 1]
            context.lineTo(last.x * scale, last.y * scale)
          }
          context.stroke()
        }
      } else if (stroke.tool === 'arrow') {
        if (points.length < 2) {
          context.restore()
          return
        }
        const from = points[0]
        const to = points[points.length - 1]
        const ax = from.x * scale
        const ay = from.y * scale
        const bx = to.x * scale
        const by = to.y * scale
        const angle = Math.atan2(by - ay, bx - ax)
        const head = Math.max(width * 3.2, 6)
        context.beginPath()
        context.moveTo(ax, ay)
        context.lineTo(bx, by)
        context.stroke()
        context.beginPath()
        context.moveTo(bx, by)
        context.lineTo(bx - head * Math.cos(angle - Math.PI / 7), by - head * Math.sin(angle - Math.PI / 7))
        context.moveTo(bx, by)
        context.lineTo(bx - head * Math.cos(angle + Math.PI / 7), by - head * Math.sin(angle + Math.PI / 7))
        context.stroke()
      } else if (stroke.tool === 'rect') {
        if (points.length < 2) {
          context.restore()
          return
        }
        const from = points[0]
        const to = points[points.length - 1]
        const x = Math.min(from.x, to.x) * scale
        const y = Math.min(from.y, to.y) * scale
        const boxWidth = Math.abs(to.x - from.x) * scale
        const boxHeight = Math.abs(to.y - from.y) * scale
        if (boxWidth >= 1 && boxHeight >= 1) context.strokeRect(x, y, boxWidth, boxHeight)
      } else if (stroke.tool === 'ellipse') {
        if (points.length < 2) {
          context.restore()
          return
        }
        const from = points[0]
        const to = points[points.length - 1]
        const cx = ((from.x + to.x) / 2) * scale
        const cy = ((from.y + to.y) / 2) * scale
        const rx = (Math.abs(to.x - from.x) * scale) / 2
        const ry = (Math.abs(to.y - from.y) * scale) / 2
        if (rx >= 1 && ry >= 1) {
          context.beginPath()
          context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
          context.stroke()
        }
      }
      context.restore()
    }

    /**
     * Whether two image-space points are the same to sub-pixel precision.
     * @param {{x: number, y: number}} a - first point.
     * @param {{x: number, y: number}} b - second point.
     * @returns {boolean} whether they coincide.
     */
    function samePoint(a, b) {
      return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01
    }

    /**
     * Draw the source image and every committed stroke onto a canvas whose
     * backing pixels are already allocated.
     * @param {HTMLCanvasElement} canvas - destination canvas.
     * @param {object} item - editor image item.
     * @param {ReadonlyArray<object>} strokes - committed strokes.
     * @param {number} scale - CSS pixels per image pixel.
     * @returns {void}
     */
    function paintCanvas(canvas, item, strokes, scale, logicalWidth, logicalHeight) {
      if (item.image === null) return
      const context = canvas.getContext('2d')
      if (context === null || logicalWidth < 1 || logicalHeight < 1) return
      const pixelRatioX = canvas.width / logicalWidth
      const pixelRatioY = canvas.height / logicalHeight
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.setTransform(pixelRatioX, 0, 0, pixelRatioY, 0, 0)
      context.drawImage(item.image, 0, 0, logicalWidth, logicalHeight)
      for (const stroke of strokes) paintStroke(context, stroke, scale)
    }

    /**
     * Render one item at an export scale into a detached canvas.
     * @param {object} item - editor image item.
     * @param {number} scale - output pixels per image pixel.
     * @returns {HTMLCanvasElement} rendered canvas.
     */
    function renderAnnotated(item, scale) {
      const width = Math.max(1, Math.round(item.width * scale))
      const height = Math.max(1, Math.round(item.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (context === null) throw new Error('encode')
      context.drawImage(item.image, 0, 0, width, height)
      for (const stroke of item.strokes) paintStroke(context, stroke, scale)
      return canvas
    }

    /**
     * Encode one canvas, resolving null when the browser refuses the type.
     * @param {HTMLCanvasElement} canvas - source canvas.
     * @param {string} type - MIME type.
     * @param {number|undefined} quality - encoder quality for lossy types.
     * @returns {Promise<Blob|null>} encoded blob.
     */
    function canvasBlob(canvas, type, quality) {
      return new Promise((resolve) => {
        try {
          canvas.toBlob((blob) => resolve(blob), type, quality)
        } catch {
          resolve(null)
        }
      })
    }

    /**
     * Encode one annotated item as a File that stays within the attachment
     * size limits, degrading type and then resolution when necessary.
     * @param {object} item - editor image item.
     * @param {object|undefined} limits - composer image limits projection.
     * @returns {Promise<File>} annotated image file.
     */
    async function encodeAnnotatedFile(item, limits) {
      const mediaTypes = limits !== undefined && Array.isArray(limits.mediaTypes) && limits.mediaTypes.length > 0
        ? limits.mediaTypes
        : ['image/png']
      const candidates = []
      for (const type of ['image/png', 'image/webp', 'image/jpeg']) {
        if (mediaTypes.includes(type)) candidates.push({ type, quality: type === 'image/png' ? undefined : 0.92 })
      }
      if (candidates.length === 0) candidates.push({ type: 'image/png', quality: undefined })
      const maxBytes = limits !== undefined && typeof limits.maxImageBytes === 'number' && limits.maxImageBytes > 0
        ? limits.maxImageBytes
        : 0
      let scale = Math.min(1, MAX_EXPORT_SIDE / Math.max(item.width, item.height))
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const canvas = renderAnnotated(item, scale)
        for (const candidate of candidates) {
          const blob = await canvasBlob(canvas, candidate.type, candidate.quality)
          if (blob === null || blob.size === 0) continue
          if (maxBytes === 0 || blob.size <= maxBytes) {
            const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png'
            const base = stripExtension(item.file.name).trim() || 'image'
            return new File([blob], base + ANNOTATED_SUFFIX + '.' + extension, {
              type: blob.type,
              lastModified: Date.now(),
            })
          }
        }
        scale *= 0.7
      }
      throw new Error('too-large')
    }

    /**
     * Map a thrown value to a localized editor message.
     * @param {unknown} error - thrown value.
     * @param {function(string, object=): string} t - translator.
     * @returns {string} display message.
     */
    function describeError(error, t) {
      const message = error instanceof Error ? error.message : String(error)
      const name = error instanceof Error ? error.name : ''
      if (name === 'UnsupportedImageMediaTypeError' || message === 'unsupported') return t('error.unsupported')
      if (message === 'decode') return t('error.decode')
      if (message === 'too-large') return t('error.tooLarge')
      if (message === 'encode') return t('error.encode')
      return t('error.apply')
    }

    /* --------------------------------------------------------- button data -- */

    let itemSequence = 0
    /** Owner token of the single open preview, shared by every enhancer instance. */
    let previewOwner = null

    /**
     * Allocate one editor item key.
     * @returns {string} unique key.
     */
    function nextItemKey() {
      itemSequence += 1
      return 'annotate-item-' + itemSequence
    }

    /**
     * Create the empty editor item for one browser file.
     * @param {File} file - source image file.
     * @param {string|null} draftId - draft attachment id, or null for a file added in the editor.
     * @returns {object} editor item.
     */
    function createItem(file, draftId) {
      return {
        key: nextItemKey(),
        file,
        draftId,
        url: null,
        image: null,
        width: 0,
        height: 0,
        strokes: [],
        redo: [],
        loading: true,
        error: null,
      }
    }

    /* -------------------------------------------------------------- canvas -- */

    /**
     * Fit-to-stage annotation canvas. It owns the transient in-progress stroke
     * and reports committed strokes upward; committed marks live in the editor
     * item so switching images and Undo stay a pure state operation.
     * @param {object} props - item, strokes, tool, color, width, commit callback.
     * @returns {object} canvas stage element.
     */
    function CanvasStage(props) {
      const { item, strokes, tool, color, widthPx, interactive, onStrokesChange, onDismiss, t } = props
      const wrapRef = useRef(null)
      const canvasRef = useRef(null)
      const logicalRef = useRef({ width: 0, height: 0, fit: 1 })
      const viewRef = useRef({ zoom: 1, x: 0, y: 0 })
      const strokesRef = useRef(strokes)
      const liveRef = useRef(null)
      const itemRef = useRef(item)
      const pointersRef = useRef(new Map())
      const gestureRef = useRef(null)
      const panDragRef = useRef(null)
      const backgroundRef = useRef(null)
      const frameRef = useRef(0)
      strokesRef.current = strokes
      itemRef.current = item
      const maxZoom = 8

      const draw = useCallback(() => {
        const canvas = canvasRef.current
        const currentItem = itemRef.current
        if (canvas === null || currentItem.image === null) return
        const logical = logicalRef.current
        if (logical.width < 1 || logical.height < 1) return
        const live = liveRef.current
        paintCanvas(
          canvas,
          currentItem,
          live === null ? strokesRef.current : [...strokesRef.current, live],
          logical.fit,
          logical.width,
          logical.height,
        )
      }, [])

      const syncBacking = useCallback(() => {
        const canvas = canvasRef.current
        const logical = logicalRef.current
        if (canvas === null || logical.width < 1 || logical.height < 1) return
        const zoom = viewRef.current.zoom
        const density = Math.min(
          MAX_CANVAS_DPR,
          Math.max(1, (window.devicePixelRatio || 1) * Math.min(zoom, 3)),
        )
        let width = Math.max(1, Math.round(logical.width * density))
        let height = Math.max(1, Math.round(logical.height * density))
        const maxPixels = 16 * 1024 * 1024
        if (width * height > maxPixels) {
          const factor = Math.sqrt(maxPixels / (width * height))
          width = Math.max(1, Math.round(width * factor))
          height = Math.max(1, Math.round(height * factor))
        }
        if (canvas.width !== width) canvas.width = width
        if (canvas.height !== height) canvas.height = height
      }, [])

      const clampPan = useCallback(() => {
        const wrap = wrapRef.current
        if (wrap === null) return
        const view = viewRef.current
        const logical = logicalRef.current
        const maxX = Math.max(0, (logical.width * view.zoom - wrap.clientWidth) / 2)
        const maxY = Math.max(0, (logical.height * view.zoom - wrap.clientHeight) / 2)
        view.x = clamp(view.x, -maxX, maxX)
        view.y = clamp(view.y, -maxY, maxY)
      }, [])

      const applyView = useCallback(() => {
        const canvas = canvasRef.current
        const wrap = wrapRef.current
        if (canvas === null) return
        clampPan()
        const view = viewRef.current
        const transformed = view.zoom !== 1 || view.x !== 0 || view.y !== 0
        canvas.style.transform = transformed
          ? `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`
          : ''
        if (wrap !== null) wrap.dataset.zoomed = transformed ? 'true' : 'false'
      }, [clampPan])

      const refreshView = useCallback(() => {
        applyView()
        if (frameRef.current !== 0) window.clearTimeout(frameRef.current)
        frameRef.current = window.setTimeout(() => {
          frameRef.current = 0
          syncBacking()
          draw()
          applyView()
        }, 140)
      }, [applyView, draw, syncBacking])

      const viewCenter = useCallback(() => {
        const wrap = wrapRef.current
        if (wrap === null) return { x: 0, y: 0 }
        const rect = wrap.getBoundingClientRect()
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      }, [])

      const zoomAt = useCallback((clientX, clientY, nextZoom) => {
        const view = viewRef.current
        const zoom = clamp(nextZoom, 1, maxZoom)
        const center = viewCenter()
        const relativeX = clientX - center.x
        const relativeY = clientY - center.y
        const unitX = (relativeX - view.x) / view.zoom
        const unitY = (relativeY - view.y) / view.zoom
        view.zoom = zoom
        view.x = zoom === 1 ? 0 : relativeX - zoom * unitX
        view.y = zoom === 1 ? 0 : relativeY - zoom * unitY
        refreshView()
      }, [refreshView, viewCenter])

      const beginPinch = useCallback(() => {
        const pointers = [...pointersRef.current.values()]
        if (pointers.length < 2) return
        const first = pointers[0]
        const second = pointers[1]
        const center = viewCenter()
        gestureRef.current = {
          startDistance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
          startZoom: viewRef.current.zoom,
          startX: viewRef.current.x,
          startY: viewRef.current.y,
          startMidX: (first.x + second.x) / 2 - center.x,
          startMidY: (first.y + second.y) / 2 - center.y,
          center,
        }
      }, [viewCenter])

      const updatePinch = useCallback(() => {
        const gesture = gestureRef.current
        const pointers = [...pointersRef.current.values()]
        if (gesture === null || pointers.length < 2) return
        const first = pointers[0]
        const second = pointers[1]
        const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y))
        const zoom = clamp(gesture.startZoom * (distance / gesture.startDistance), 1, maxZoom)
        const midX = (first.x + second.x) / 2 - gesture.center.x
        const midY = (first.y + second.y) / 2 - gesture.center.y
        const ratio = zoom / gesture.startZoom
        const view = viewRef.current
        view.zoom = zoom
        if (zoom === 1) {
          view.x = 0
          view.y = 0
        } else {
          view.x = gesture.startMidX - (gesture.startMidX - gesture.startX) * ratio + (midX - gesture.startMidX)
          view.y = gesture.startMidY - (gesture.startMidY - gesture.startY) * ratio + (midY - gesture.startMidY)
        }
        refreshView()
      }, [refreshView])

      useEffect(() => {
        const canvas = canvasRef.current
        const wrap = wrapRef.current !== null
          ? wrapRef.current
          : (canvas === null ? null : canvas.parentElement)
        if (wrap === null || canvas === null || item.image === null) return undefined
        let disposed = false
        let frame = 0
        let settleTimer = 0

        const measure = () => {
          if (disposed) return
          const stage = wrap.parentElement
          const wrapRect = wrap.getBoundingClientRect()
          let availableWidth = wrapRect.width
          let availableHeight = wrapRect.height
          if (!(availableWidth >= 80) || !(availableHeight >= 80)) {
            const stageRect = stage === null ? null : stage.getBoundingClientRect()
            const stageWidth = stageRect !== null && stageRect.width >= 80 ? stageRect.width : window.innerWidth - 64
            const stageHeight = stageRect !== null && stageRect.height >= 80 ? stageRect.height : window.innerHeight - 200
            availableWidth = Math.max(availableWidth, stageWidth)
            availableHeight = Math.max(availableHeight, stageHeight)
          }
          const maxWidth = Math.min(availableWidth, 1600)
          const fit = Math.min(maxWidth / item.width, availableHeight / item.height, 1)
          const scale = Number.isFinite(fit) && fit > 0 ? fit : 1
          const cssWidth = Math.max(1, Math.floor(item.width * scale))
          const cssHeight = Math.max(1, Math.floor(item.height * scale))
          logicalRef.current = { width: cssWidth, height: cssHeight, fit: scale }
          canvas.style.width = cssWidth + 'px'
          canvas.style.height = cssHeight + 'px'
          syncBacking()
          applyView()
          draw()
        }

        const schedule = () => {
          if (disposed) return
          if (frame !== 0) cancelAnimationFrame(frame)
          frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(() => {
              frame = 0
              measure()
            })
          })
        }

        measure()
        schedule()
        settleTimer = window.setTimeout(schedule, 320)
        const observer = new ResizeObserver(schedule)
        observer.observe(wrap)
        const stage = wrap.parentElement
        if (stage !== null) observer.observe(stage)
        window.addEventListener('resize', schedule)
        return () => {
          disposed = true
          if (frame !== 0) cancelAnimationFrame(frame)
          if (settleTimer !== 0) window.clearTimeout(settleTimer)
          observer.disconnect()
          window.removeEventListener('resize', schedule)
        }
      }, [applyView, draw, item.image, item.width, item.height, syncBacking])

      useEffect(() => {
        draw()
      }, [draw, strokes])

      useEffect(() => () => {
        if (frameRef.current !== 0) window.clearTimeout(frameRef.current)
      }, [])

      // Wheel zooms around the pointer; trackpad pinch arrives as ctrl+wheel.
      useEffect(() => {
        const wrap = wrapRef.current
        if (wrap === null) return undefined
        const onWheel = (event) => {
          event.preventDefault()
          const intensity = event.ctrlKey ? 0.01 : 0.0015
          const factor = clamp(Math.exp(-event.deltaY * intensity), 0.5, 2)
          zoomAt(event.clientX, event.clientY, viewRef.current.zoom * factor)
        }
        wrap.addEventListener('wheel', onWheel, { passive: false })
        return () => wrap.removeEventListener('wheel', onWheel)
      }, [zoomAt])

      const pointOf = (event) => {
        const canvas = canvasRef.current
        if (canvas === null) return null
        const rect = canvas.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) return null
        const x = ((event.clientX - rect.left) / rect.width) * item.width
        const y = ((event.clientY - rect.top) / rect.height) * item.height
        if (x < 0 || x > item.width || y < 0 || y > item.height) return null
        return { x, y }
      }

      const releaseCapture = (event) => {
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        } catch {
          // Releasing an already-lost capture is harmless.
        }
      }

      const begin = (event) => {
        if (event.pointerType === 'touch') {
          pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
          try {
            event.currentTarget.setPointerCapture(event.pointerId)
          } catch {
            // Pointer capture is an enhancement.
          }
          if (pointersRef.current.size === 2) {
            backgroundRef.current = null
            liveRef.current = null
            draw()
            beginPinch()
            event.preventDefault()
            return
          }
          if (pointersRef.current.size > 2) return
          if (gestureRef.current !== null) return
        }
        if (event.pointerType === 'mouse' && event.button === 1) {
          panDragRef.current = {
            startX: event.clientX,
            startY: event.clientY,
            startPanX: viewRef.current.x,
            startPanY: viewRef.current.y,
          }
          try {
            event.currentTarget.setPointerCapture(event.pointerId)
          } catch {
            // Pointer capture is an enhancement.
          }
          event.preventDefault()
          return
        }
        if (gestureRef.current !== null || panDragRef.current !== null) return
        if (event.pointerType === 'mouse' && event.button !== 0) return
        const point = pointOf(event)
        if (point === null) {
          backgroundRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
          event.preventDefault()
          return
        }
        if (interactive !== true) return
        if (liveRef.current !== null) return
        const fit = logicalRef.current.fit > 0 ? logicalRef.current.fit : 1
        liveRef.current = {
          tool,
          color,
          width: Math.max(1, widthPx / fit),
          points: [point, { x: point.x, y: point.y }],
        }
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // Pointer capture is an enhancement; drawing still works without it.
        }
        event.preventDefault()
        draw()
      }

      const move = (event) => {
        if (event.pointerType === 'touch') {
          const tracked = pointersRef.current.get(event.pointerId)
          if (tracked !== undefined) {
            tracked.x = event.clientX
            tracked.y = event.clientY
            if (gestureRef.current !== null) {
              updatePinch()
              event.preventDefault()
              return
            }
          }
        }
        if (panDragRef.current !== null) {
          const drag = panDragRef.current
          viewRef.current.x = drag.startPanX + (event.clientX - drag.startX)
          viewRef.current.y = drag.startPanY + (event.clientY - drag.startY)
          applyView()
          event.preventDefault()
          return
        }
        const background = backgroundRef.current
        if (background !== null && background.pointerId === event.pointerId) {
          if (Math.hypot(event.clientX - background.x, event.clientY - background.y) > 6) {
            background.moved = true
          }
          return
        }
        const live = liveRef.current
        if (live === null) return
        const point = pointOf(event)
        if (point === null) return
        if (live.tool === 'pen') {
          const last = live.points[live.points.length - 1]
          const fit = logicalRef.current.fit > 0 ? logicalRef.current.fit : 1
          if (Math.hypot(point.x - last.x, point.y - last.y) < 0.75 / fit) return
          if (live.points.length >= 4000) return
          live.points.push(point)
        } else {
          live.points[1] = point
        }
        draw()
      }

      const finish = (event) => {
        const background = backgroundRef.current
        if (background !== null && background.pointerId === event.pointerId) {
          backgroundRef.current = null
          if (event.pointerType === 'touch') {
            pointersRef.current.delete(event.pointerId)
            releaseCapture(event)
          }
          if (!background.moved && typeof onDismiss === 'function') onDismiss()
          return
        }
        if (event.pointerType === 'touch') {
          pointersRef.current.delete(event.pointerId)
          releaseCapture(event)
          if (gestureRef.current !== null) {
            if (pointersRef.current.size < 2) gestureRef.current = null
            return
          }
          if (pointersRef.current.size > 0) return
        }
        if (panDragRef.current !== null) {
          panDragRef.current = null
          return
        }
        const live = liveRef.current
        if (live === null) return
        liveRef.current = null
        releaseCapture(event)
        const points = live.tool === 'pen'
          ? live.points
          : [live.points[0], live.points[live.points.length - 1]]
        const first = points[0]
        const last = points[points.length - 1]
        const fit = logicalRef.current.fit > 0 ? logicalRef.current.fit : 1
        const moved = Math.hypot(last.x - first.x, last.y - first.y) * fit
        if (live.tool !== 'pen' && moved < 3) {
          draw()
          return
        }
        onStrokesChange({
          tool: live.tool,
          color: live.color,
          width: live.width,
          points,
        })
      }

      const cancel = (event) => {
        if (backgroundRef.current !== null && backgroundRef.current.pointerId === event.pointerId) {
          backgroundRef.current = null
        }
        if (event.pointerType === 'touch') {
          pointersRef.current.delete(event.pointerId)
          releaseCapture(event)
          if (gestureRef.current !== null && pointersRef.current.size < 2) gestureRef.current = null
        }
        if (panDragRef.current !== null) panDragRef.current = null
        if (liveRef.current === null) {
          draw()
          return
        }
        liveRef.current = null
        draw()
      }

      return h('div', {
        className: 'dia-canvas-wrap',
        ref: wrapRef,
        onContextMenu: (event) => event.preventDefault(),
        onPointerDown: begin,
        onPointerMove: move,
        onPointerUp: finish,
        onPointerCancel: cancel,
      },
      h('canvas', {
        ref: canvasRef,
        className: 'dia-canvas',
        role: 'img',
        'aria-label': t('canvas.aria'),
        'data-annotating': interactive === true ? 'true' : 'false',
      }),
      )
    }


    /* -------------------------------------------------------------- dialog -- */

    /**
     * Full-viewport annotatable preview. It owns the image list, the selected
     * tool, and the export; replacing draft attachments is delegated to the
     * parent enhancer through `commit`.
     * @param {object} props - translator, sources, limits, initial index, commit, close.
     * @returns {object} dialog element.
     */
    function AnnotateDialog(props) {
      const { t, sources, limits, commit, onClose, initialIndex } = props
      const [items, setItems] = useState(() => sources.map((source) => createItem(source.file, source.draftId)))
      const [index, setIndex] = useState(() => (sources.length === 0 ? 0 : clamp(initialIndex || 0, 0, sources.length - 1)))
      const [tool, setTool] = useState('pen')
      const [color, setColor] = useState(COLORS[0].value)
      const [widthPx, setWidthPx] = useState(WIDTHS[1].px)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const itemsRef = useRef(items)
      itemsRef.current = items
      const busyRef = useRef(false)
      const urlsRef = useRef(new Set())
      const backdropRef = useRef(null)
      const closeRef = useRef(null)
      const requestCloseRef = useRef(null)
      const mountedRef = useRef(true)

      useEffect(() => () => {
        mountedRef.current = false
      }, [])

      const patchItem = useCallback((key, patch) => {
        setItems((previous) => previous.map((item) => (item.key === key ? { ...item, ...patch } : item)))
      }, [])

      /**
       * Decode one item's file into an object URL and intrinsic dimensions.
       * @param {object} item - editor item to load.
       * @returns {void}
       */
      const loadItem = useCallback((item) => {
        const url = URL.createObjectURL(item.file)
        urlsRef.current.add(url)
        let settled = false
        const fail = () => {
          if (settled) return
          settled = true
          URL.revokeObjectURL(url)
          urlsRef.current.delete(url)
          patchItem(item.key, { loading: false, url: null, image: null, error: 'decode' })
        }
        const accept = (image, width, height) => {
          if (settled) return
          settled = true
          if (!mountedRef.current) {
            URL.revokeObjectURL(url)
            urlsRef.current.delete(url)
            if (typeof image.close === 'function') image.close()
            return
          }
          if (!(width > 0) || !(height > 0)) {
            URL.revokeObjectURL(url)
            urlsRef.current.delete(url)
            patchItem(item.key, { loading: false, url: null, image: null, error: 'decode' })
            return
          }
          patchItem(item.key, { loading: false, image, url, width, height, error: null })
        }
        const loadWithElement = () => {
          const image = new Image()
          image.onload = () => accept(image, image.naturalWidth || image.width || 0, image.naturalHeight || image.height || 0)
          image.onerror = fail
          image.src = url
        }
        // Decode through createImageBitmap so EXIF orientation is applied and the
        // measured size matches what the browser shows; <img> is the fallback.
        if (typeof createImageBitmap === 'function') {
          createImageBitmap(item.file, { imageOrientation: 'from-image' })
            .then((bitmap) => accept(bitmap, bitmap.width, bitmap.height))
            .catch(loadWithElement)
        } else {
          loadWithElement()
        }
      }, [patchItem])

      useEffect(() => {
        for (const item of itemsRef.current) loadItem(item)
        return () => {
          for (const url of urlsRef.current) URL.revokeObjectURL(url)
          urlsRef.current.clear()
          for (const item of itemsRef.current) {
            const image = item.image
            if (image !== null && typeof image.close === 'function') {
              try {
                image.close()
              } catch {
                // Decoded bitmaps are released best effort.
              }
            }
          }
        }
        // Items load exactly once per preview mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      useEffect(() => {
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        const closeButton = closeRef.current
        if (closeButton !== null) {
          try {
            closeButton.focus()
          } catch {
            // Focus is an enhancement; the preview still works without it.
          }
        }
        return () => {
          document.body.style.overflow = previousOverflow
        }
      }, [])

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (busyRef.current) return
            if (requestCloseRef.current !== null) requestCloseRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const backdrop = backdropRef.current
          if (backdrop === null) return
          const focusable = Array.from(backdrop.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'))
            .filter((element) => element instanceof HTMLElement && element.offsetParent !== null)
          if (focusable.length === 0) return
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          const active = document.activeElement
          if (!backdrop.contains(active)) {
            event.preventDefault()
            first.focus()
            return
          }
          if (event.shiftKey && active === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [])

      const commitStroke = useCallback((key, stroke) => {
        setItems((previous) => previous.map((item) => (item.key === key
          ? { ...item, strokes: [...item.strokes, stroke], redo: [] }
          : item)))
      }, [])

      const undo = useCallback((key) => {
        setItems((previous) => previous.map((item) => {
          if (item.key !== key || item.strokes.length === 0) return item
          const last = item.strokes[item.strokes.length - 1]
          return { ...item, strokes: item.strokes.slice(0, -1), redo: [...item.redo, last] }
        }))
      }, [])

      const redo = useCallback((key) => {
        setItems((previous) => previous.map((item) => {
          if (item.key !== key || item.redo.length === 0) return item
          const last = item.redo[item.redo.length - 1]
          return { ...item, strokes: [...item.strokes, last], redo: item.redo.slice(0, -1) }
        }))
      }, [])

      const clearMarks = useCallback((key) => {
        setItems((previous) => previous.map((item) => (item.key === key && item.strokes.length > 0
          ? { ...item, strokes: [], redo: [...item.redo, ...item.strokes.slice().reverse()] }
          : item)))
      }, [])

      /**
       * Export changed images, then swap them into the composer draft.
       * @returns {Promise<void>} completion.
       */
      const apply = useCallback(async () => {
        if (busyRef.current) return
        const list = itemsRef.current
        const changed = list.filter((item) => item.image !== null && (item.draftId === null || item.strokes.length > 0))
        if (changed.length === 0) return
        busyRef.current = true
        setBusy(true)
        setError(null)
        try {
          const ordered = list.filter((item) => item.image !== null)
          const changedItems = new Set(changed)
          // Replacing a suffix of the images keeps their order, so only those
          // files are re-created; if an earlier image changed, every loaded image
          // is re-created in order so nothing appears to jump position.
          const needsFullRebuild = ordered.some((item, position) => !changedItems.has(item)
            && ordered.slice(0, position).some((earlier) => changedItems.has(earlier)))
          const source = needsFullRebuild ? ordered : changed
          const entries = []
          let totalBytes = 0
          const maxImageBytes = limits !== undefined && typeof limits.maxImageBytes === 'number' ? limits.maxImageBytes : 0
          const allowedTypes = limits !== undefined && Array.isArray(limits.mediaTypes) && limits.mediaTypes.length > 0
            ? limits.mediaTypes
            : null
          for (const item of source) {
            const reusable = item.strokes.length === 0
              && (maxImageBytes === 0 || item.file.size <= maxImageBytes)
              && (allowedTypes === null || allowedTypes.includes(item.file.type))
            const file = reusable ? item.file : await encodeAnnotatedFile(item, limits)
            totalBytes += file.size
            entries.push({ file, draftId: item.draftId })
          }
          const maxTotal = limits !== undefined && typeof limits.maxMessageImageBytes === 'number'
            ? limits.maxMessageImageBytes
            : 0
          const untouchedBytes = needsFullRebuild
            ? 0
            : ordered
              .filter((item) => !changedItems.has(item))
              .reduce((sum, item) => sum + (item.file.size || 0), 0)
          if (maxTotal > 0 && totalBytes + untouchedBytes > maxTotal) {
            setError(t('error.tooLargeTotal'))
            return
          }
          const outcome = await commit(entries)
          if (!outcome.ok) {
            setError(outcome.message || t('error.apply'))
            return
          }
          onClose()
        } catch (cause) {
          setError(describeError(cause, t))
        } finally {
          busyRef.current = false
          setBusy(false)
        }
      }, [commit, limits, onClose, t])

      const clampedIndex = items.length === 0 ? 0 : Math.min(index, items.length - 1)
      const current = items.length === 0 ? null : items[clampedIndex]
      const changedCount = items.filter((item) => item.image !== null && (item.draftId === null || item.strokes.length > 0)).length
      const loadingAny = items.some((item) => item.loading)
      const canUndo = current !== null && current.strokes.length > 0
      const canRedo = current !== null && current.redo.length > 0

      const requestClose = useCallback(() => {
        if (busyRef.current) return
        onClose()
      }, [onClose])
      requestCloseRef.current = requestClose

      let stageContent
      if (current === null) {
        stageContent = h('div', { className: 'dia-state' }, t('state.empty'))
      } else if (current.loading) {
        stageContent = h('div', { className: 'dia-state' }, t('state.loading'))
      } else if (current.error !== null) {
        stageContent = h('div', { className: 'dia-state' },
          h('span', { className: 'dia-state-text' }, describeError(new Error(current.error), t)),
          h('button', {
            type: 'button',
            className: 'dia-btn',
            onClick: () => {
              patchItem(current.key, { loading: true, error: null, image: null, url: null })
              loadItem(current)
            },
          }, t('action.retry')),
        )
      } else {
        stageContent = h(CanvasStage, {
          key: current.key,
          item: current,
          strokes: current.strokes,
          tool,
          color,
          widthPx,
          interactive: !busy,
          onStrokesChange: (stroke) => commitStroke(current.key, stroke),
          onDismiss: requestClose,
          t,
        })
      }

      const strip = items.length > 1
        ? h('div', { className: 'dia-strip', role: 'group', 'aria-label': t('dialog.images') },
          items.map((item, itemIndex) => h('button', {
            key: item.key,
            type: 'button',
            className: 'dia-strip-thumb',
            'aria-current': itemIndex === clampedIndex ? 'true' : 'false',
            'aria-label': item.file.name,
            title: item.file.name,
            disabled: busy,
            onClick: () => setIndex(itemIndex),
          },
          item.url !== null ? h('img', { src: item.url, alt: '' }) : null,
          item.strokes.length > 0
            ? h('span', { className: 'dia-strip-dirty', 'aria-hidden': true })
            : null,
          )),
        )
        : null

      return h('div', {
        ref: backdropRef,
        className: 'dia-backdrop',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t('dialog.aria'),
        tabIndex: -1,
      },
      h(Styles),
      h('div', { className: 'dia-stage' },
        h('div', { className: 'dia-mask', 'aria-hidden': true, onMouseDown: requestClose }),
        error !== null ? h('p', { className: 'dia-toast', role: 'alert' }, error) : null,
        h('div', { className: 'dia-canvas-area' }, stageContent),
        h('div', { className: 'dia-dock' },
          strip,
          h('div', { className: 'dia-bar', role: 'toolbar', 'aria-label': t('dialog.aria') },
            ...TOOLS.map((definition) => h('button', {
              key: definition.id,
              type: 'button',
              className: 'dia-btn',
              title: t(definition.labelKey),
              'aria-label': t(definition.labelKey),
              'aria-pressed': tool === definition.id ? 'true' : 'false',
              disabled: !current || current.image === null || busy,
              onClick: () => setTool(definition.id),
            }, h(definition.icon, { size: 16 }), h('span', { className: 'dia-btn-label' }, t(definition.labelKey)))),
            h('span', { className: 'dia-divider', 'aria-hidden': true }),
            ...COLORS.map((entry) => h('button', {
              key: entry.id,
              type: 'button',
              className: 'dia-swatch',
              title: t('color.' + entry.id),
              'aria-label': t('color.' + entry.id),
              'aria-pressed': color === entry.value ? 'true' : 'false',
              disabled: !current || current.image === null || busy,
              onClick: () => setColor(entry.value),
            }, h('span', { style: { background: entry.value } }))),
            h('span', { className: 'dia-divider', 'aria-hidden': true }),
            ...WIDTHS.map((entry) => h('button', {
              key: entry.id,
              type: 'button',
              className: 'dia-width',
              'data-width': entry.id,
              title: t('width.' + entry.id),
              'aria-label': t('width.' + entry.id),
              'aria-pressed': widthPx === entry.px ? 'true' : 'false',
              disabled: !current || current.image === null || busy,
              onClick: () => setWidthPx(entry.px),
            }, h('span', null))),
            h('span', { className: 'dia-divider', 'aria-hidden': true }),
            h('button', {
              type: 'button',
              className: 'dia-btn dia-btn-icon',
              title: t('tool.undo'),
              'aria-label': t('tool.undo'),
              disabled: !canUndo || busy,
              onClick: () => undo(current.key),
            }, h(IconUndo, { size: 16 })),
            h('button', {
              type: 'button',
              className: 'dia-btn dia-btn-icon',
              title: t('tool.redo'),
              'aria-label': t('tool.redo'),
              disabled: !canRedo || busy,
              onClick: () => redo(current.key),
            }, h(IconRedo, { size: 16 })),
            h('button', {
              type: 'button',
              className: 'dia-btn dia-btn-icon',
              title: t('tool.clear'),
              'aria-label': t('tool.clear'),
              disabled: !canUndo || busy,
              onClick: () => clearMarks(current.key),
            }, h(IconClear, { size: 16 })),
            h('span', { className: 'dia-divider', 'aria-hidden': true }),
            h('button', {
              type: 'button',
              className: 'dia-btn dia-btn-primary',
              'aria-busy': busy ? 'true' : 'false',
              disabled: busy || loadingAny || changedCount === 0,
              onClick: apply,
            }, busy ? t('action.applying') : t('action.apply')),
          ),
        ),
        h('button', {
          ref: closeRef,
          type: 'button',
          className: 'dia-close',
          title: t('action.close'),
          'aria-label': t('action.close'),
          disabled: busy,
          onClick: requestClose,
        }, h(IconClose, { size: 16 })),
      ),
      )
    }

    /* ---------------------------------------------------------- preview hook -- */

    /**
     * Read the draft-thumbnail image URL from a click target. The shipped
     * attachment rail renders each draft image as a button wrapping the image;
     * a click may land on the image, on the button itself (keyboard
     * activation), or on a descendant chrome span.
     * @param {EventTarget|null} target - click target.
     * @returns {string|null} image URL when the click is inside a draft thumbnail.
     */
    function draftThumbnailUrl(target) {
      if (!(target instanceof Element)) return null
      let anchor = target.closest('img')
      if (anchor === null) {
        const button = target.closest('button')
        if (button === null) return null
        anchor = button.querySelector('img')
        if (anchor === null) return null
      }
      if (anchor.closest('[data-composer-card]') === null) return null
      const url = anchor.currentSrc || anchor.src || anchor.getAttribute('src')
      return typeof url === 'string' && url !== '' ? url : null
    }

    /**
     * Compare one rendered thumbnail URL with a draft attachment preview URL.
     * @param {string} rendered - URL read from the thumbnail image.
     * @param {string} previewUrl - draft attachment preview URL.
     * @returns {boolean} whether they name the same object URL.
     */
    function samePreviewUrl(rendered, previewUrl) {
      if (typeof rendered !== 'string' || typeof previewUrl !== 'string' || previewUrl === '') return false
      if (rendered === previewUrl) return true
      try {
        return rendered === new URL(previewUrl, window.location.href).href
      } catch {
        return false
      }
    }

    /**
     * Session-scoped preview enhancer: clicking a draft image thumbnail opens
     * the annotation preview instead of the plain lightbox. It renders nothing
     * in the composer; only the portaled preview is visible.
     * @param {object} ctx - root plugin context.
     * @returns {function(object): object|null} slot component.
     */
    function createDraftPreviewEnhancer(ctx) {
      return function DraftPreviewEnhancer(props) {
        const { t, useInput, useSession, useProjection, inputActions, sessionId } = props
        const translate = typeof t === 'function' ? t : (key) => key
        const input = useInput((state) => state)
        const subagentSnapshot = useSession((session) => session.subagent)
        const subagent = subagentSnapshot === undefined ? null : subagentSnapshot
        const limits = useProjection('imageLimits')
        const [open, setOpen] = useState(false)
        const [sources, setSources] = useState([])
        const [initialIndex, setInitialIndex] = useState(0)
        const inputRef = useRef(input)
        inputRef.current = input
        const openRef = useRef(false)
        openRef.current = open
        const subagentRef = useRef(subagent)
        subagentRef.current = subagent
        const previousFocusRef = useRef(null)
        const instanceRef = useRef({})
        const ownsPreview = () => previewOwner === instanceRef.current
        const releasePreview = () => {
          if (ownsPreview()) previewOwner = null
        }
        useEffect(() => releasePreview, [])

        const conversation = ctx.get('conversation')
        const serviceReady = conversation !== undefined
          && typeof conversation.createDrafts === 'function'
          && typeof conversation.resolveDraftAttachments === 'function'
          && typeof conversation.releaseDraftAttachments === 'function'

        const commit = useCallback(async (entries) => {
          const current = ctx.get('conversation')
          if (current === undefined || typeof current.createDrafts !== 'function') {
            return { ok: false, message: translate('error.unavailable') }
          }
          const active = subagentRef.current
          if (active !== null && (active.address === undefined || active.address.mode !== 'continuable')) {
            return { ok: false, message: translate('error.subagent') }
          }
          const state = inputRef.current
          if (state === undefined || state.phase !== 'plain') {
            return { ok: false, message: translate('error.busy') }
          }
          let created
          try {
            created = current.createDrafts(sessionId, entries.map((entry) => entry.file), active === null)
          } catch (error) {
            return { ok: false, message: describeError(error, translate) }
          }
          const ids = created.map((draft) => draft.id)
          if (ids.length !== entries.length || !inputActions.addAttachments(ids)) {
            current.releaseDraftAttachments(created)
            return { ok: false, message: translate('error.busy') }
          }
          // Re-add the images in their original order, then drop the old drafts:
          // annotating an earlier image does not move it relative to other
          // images. Attachments of other kinds keep their own position.
          for (const entry of entries) {
            if (entry.draftId === null || entry.draftId === undefined) continue
            inputActions.removeAttachment(entry.draftId)
            try {
              current.releaseDraftAttachment(entry.draftId)
            } catch {
              // The draft may already have been released with the removal.
            }
          }
          return { ok: true }
        }, [inputActions, sessionId, translate])

        const closeEditor = useCallback(() => {
          releasePreview()
          setOpen(false)
          setSources([])
          setInitialIndex(0)
          const previous = previousFocusRef.current
          previousFocusRef.current = null
          if (previous !== null && previous.isConnected && typeof previous.focus === 'function') {
            try {
              previous.focus()
              return
            } catch {
              // Fall through to the composer.
            }
          }
          const editor = document.querySelector('[data-composer-card] [contenteditable="true"]')
          const fallback = editor instanceof HTMLElement
            ? editor
            : document.querySelector('[data-composer-card]')
          if (fallback instanceof HTMLElement) {
            try {
              fallback.focus()
            } catch {
              // Focus restoration is best effort.
            }
          }
        }, [])

        useEffect(() => {
          if (!serviceReady) return undefined
          const onClick = (event) => {
            if (openRef.current) return
            if (previewOwner !== null) return
            if (event.defaultPrevented) return
            if (event.button !== 0) return
            const renderedUrl = draftThumbnailUrl(event.target)
            if (renderedUrl === null) return
            const state = inputRef.current
            if (state === undefined || state.phase !== 'plain') return
            const active = subagentRef.current
            if (active !== null && (active.address === undefined || active.address.mode !== 'continuable')) return
            const service = ctx.get('conversation')
            if (service === undefined) return
            const attachmentIds = state.attachmentIds
            let drafts = []
            try {
              drafts = service.resolveDraftAttachments(attachmentIds)
            } catch {
              return
            }
            const images = drafts.filter((draft) => draft.kind === 'image')
            const matchedIndex = images.findIndex((draft) => samePreviewUrl(renderedUrl, draft.previewUrl))
            if (matchedIndex < 0) return
            const uploads = service.fileUploads !== undefined && typeof service.fileUploads.getSnapshot === 'function'
              ? service.fileUploads.getSnapshot()
              : {}
            const upload = uploads[images[matchedIndex].id]
            // A failed upload's thumbnail is its retry control, not a preview.
            if (upload !== undefined && upload.status === 'error') return
            event.preventDefault()
            event.stopPropagation()
            const activeElement = document.activeElement
            previousFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null
            previewOwner = instanceRef.current
            setSources(images.map((draft) => ({ file: draft.file, draftId: draft.id })))
            setInitialIndex(matchedIndex)
            setOpen(true)
          }
          document.addEventListener('click', onClick, true)
          return () => document.removeEventListener('click', onClick, true)
        }, [ctx, serviceReady])

        if (!open) return null
        return createPortal(h(AnnotateDialog, {
          key: 'annotate-dialog',
          t: translate,
          sources,
          limits,
          initialIndex,
          commit,
          onClose: closeEditor,
        }), document.body)
      }
    }

    /* ---------------------------------------------------------------- plugin -- */

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'image-annotate: dictionaries')
        ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay',
          id: 'image-annotate',
          order: 50,
          locale: NS,
        }, createDraftPreviewEnhancer(ctx))), 'image-annotate: draft image preview')
      },
    }
  },
})
