import {
  Canvas as Raster,
  ColorFilter,
  Image,
  Matrix,
  Paint,
  Path,
  rect,
  type ImageDataLike,
  type Sampling,
  type StrokeCap,
  type StrokeJoin,
} from "skia-typescript"
import { asImage, Bitmap, ImageData, type CanvasOwner, type ImageSource } from "./bitmap.js"
import { parseFilter, type Filter } from "./filter.js"
import { finite, matrix, Path2D, PathBuilder, unwrap, type FillRule, type MatrixInit } from "./path.js"
import {
  blends,
  CanvasPattern,
  color,
  conic,
  linear,
  makePaint,
  normalize,
  radial,
  type CanvasStyle,
} from "./styles.js"
import { fontSpec, metrics, textPath, type TextState } from "./text.js"
export type { TextMetrics } from "./text.js"

type CompositeOperation = keyof typeof blends
type Draw = (canvas: Raster, paint: Paint) => void
interface State extends TextState {
  fillStyle: CanvasStyle
  strokeStyle: CanvasStyle
  lineWidth: number
  lineCap: StrokeCap
  lineJoin: StrokeJoin
  miterLimit: number
  dash: number[]
  lineDashOffset: number
  globalAlpha: number
  globalCompositeOperation: CompositeOperation
  imageSmoothingEnabled: boolean
  imageSmoothingQuality: "low" | "medium" | "high"
  shadowBlur: number
  shadowColor: string
  shadowOffsetX: number
  shadowOffsetY: number
  filter: string
  effects?: Filter
}
function defaults(): State {
  return {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    miterLimit: 10,
    dash: [],
    lineDashOffset: 0,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "low",
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    direction: "inherit",
    fontKerning: "auto",
    letterSpacing: "0px",
    wordSpacing: "0px",
    shadowBlur: 0,
    shadowColor: "rgba(0, 0, 0, 0)",
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    filter: "none",
  }
}
// In these modes transparent source pixels outside a shape affect the destination.
const isolated = new Set(["src", "srcIn", "srcOut", "dstIn", "dstATop"])
function bounds(x: number, y: number, w: number, h: number) {
  return rect(Math.min(x, x + w), Math.min(y, y + h), Math.abs(w), Math.abs(h))
}

export class CanvasRenderingContext2D extends PathBuilder {
  readonly #bitmap: Bitmap
  readonly #stack: State[] = []
  #state = defaults()
  constructor(bitmap: Bitmap) {
    super()
    this.#bitmap = bitmap
    bitmap.onResize = () => this.#resetState()
  }
  get canvas(): CanvasOwner {
    return this.#bitmap.owner
  }
  get #drawing() {
    return this.#bitmap.drawing
  }
  get #sampling(): Sampling {
    return this.imageSmoothingEnabled ? "linear" : "nearest"
  }
  #resetState() {
    this.#stack.length = 0
    this.#state = defaults()
    this.beginPath()
    this.transformMatrix = Matrix.identity
  }
  reset() {
    const b = this.#bitmap
    b.resize(b.width, b.height)
    b.changed()
  }
  save() {
    this.#drawing.save()
    this.#stack.push({ ...this.#state })
  }
  restore() {
    const state = this.#stack.pop()
    if (!state) return
    this.#state = state
    this.#drawing.restore()
    this.transformMatrix = this.#drawing.getTotalMatrix()
  }
  getTransform() {
    const { a, b, c, d, tx: e, ty: f } = this.transformMatrix
    return {
      a,
      b,
      c,
      d,
      e,
      f,
      is2D: true,
      isIdentity: a === 1 && b === 0 && c === 0 && d === 1 && e === 0 && f === 0,
    }
  }
  #set(value: Matrix) {
    this.transformMatrix = value
    this.#drawing.setMatrix(value)
  }
  setTransform(value?: MatrixInit): void
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void
  setTransform(a: MatrixInit | number = {}, b = 0, c = 0, d = 1, e = 0, f = 0) {
    const value = typeof a === "number" ? { a, b, c, d, e, f } : a
    if (
      ![value.a, value.b, value.c, value.d, value.e, value.f].every(
        (v) => v === undefined || Number.isFinite(v),
      )
    )
      return
    this.#set(matrix(value))
  }
  resetTransform() {
    this.#set(Matrix.identity)
  }
  transform(a: number, b: number, c: number, d: number, e: number, f: number) {
    if (finite(a, b, c, d, e, f)) this.#set(this.transformMatrix.concat(new Matrix(a, b, c, d, e, f)))
  }
  translate(x: number, y: number) {
    this.transform(1, 0, 0, 1, x, y)
  }
  scale(x: number, y: number) {
    this.transform(x, 0, 0, y, 0, 0)
  }
  rotate(angle: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    this.transform(c, s, -s, c, 0, 0)
  }
  setLineDash(segments: readonly number[]) {
    if (segments.some((v) => !Number.isFinite(v) || v < 0)) return
    this.#state.dash = segments.length % 2 ? [...segments, ...segments] : [...segments]
  }
  getLineDash() {
    return this.#state.dash.slice()
  }

  get fillStyle() {
    return this.#state.fillStyle
  }
  set fillStyle(value: CanvasStyle) {
    this.#state.fillStyle = normalize(value) ?? this.#state.fillStyle
  }
  get strokeStyle() {
    return this.#state.strokeStyle
  }
  set strokeStyle(value: CanvasStyle) {
    this.#state.strokeStyle = normalize(value) ?? this.#state.strokeStyle
  }
  get shadowColor() {
    return this.#state.shadowColor
  }
  set shadowColor(value: string) {
    const ink = normalize(value)
    if (typeof ink === "string") this.#state.shadowColor = ink
  }
  get globalCompositeOperation() {
    return this.#state.globalCompositeOperation
  }
  set globalCompositeOperation(value: CompositeOperation) {
    if (Object.hasOwn(blends, value)) this.#state.globalCompositeOperation = value
  }
  get font() {
    return this.#state.font
  }
  set font(value: string) {
    if (typeof value === "string" && fontSpec(value)) this.#state.font = value.trim()
  }
  get filter() {
    return this.#state.filter
  }
  set filter(value: string) {
    if (typeof value !== "string") return
    value = value.trim()
    try {
      const effects =
        value.toLowerCase() === "none" ? undefined : parseFilter(value, fontSpec(this.font)!.fontSize)
      if (effects || /^(none|blur\((\d*\.?\d+)px\))$/i.test(value)) {
        this.#state.filter = value
        this.#state.effects = effects
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
  }
  get lineWidth() {
    return this.#state.lineWidth
  }
  set lineWidth(value: State["lineWidth"]) {
    if (value > 0 && Number.isFinite(value)) this.#state.lineWidth = value
  }
  get lineCap() {
    return this.#state.lineCap
  }
  set lineCap(value: State["lineCap"]) {
    if (["butt", "square", "round"].includes(value)) this.#state.lineCap = value
  }
  get lineJoin() {
    return this.#state.lineJoin
  }
  set lineJoin(value: State["lineJoin"]) {
    if (["miter", "round", "bevel"].includes(value)) this.#state.lineJoin = value
  }
  get miterLimit() {
    return this.#state.miterLimit
  }
  set miterLimit(value: State["miterLimit"]) {
    if (value > 0 && Number.isFinite(value)) this.#state.miterLimit = value
  }
  get lineDashOffset() {
    return this.#state.lineDashOffset
  }
  set lineDashOffset(value: State["lineDashOffset"]) {
    if (Number.isFinite(value)) this.#state.lineDashOffset = value
  }
  get globalAlpha() {
    return this.#state.globalAlpha
  }
  set globalAlpha(value: State["globalAlpha"]) {
    if (Number.isFinite(value) && value >= 0 && value <= 1) this.#state.globalAlpha = value
  }
  get imageSmoothingEnabled() {
    return this.#state.imageSmoothingEnabled
  }
  set imageSmoothingEnabled(value: State["imageSmoothingEnabled"]) {
    this.#state.imageSmoothingEnabled = !!value
  }
  get imageSmoothingQuality() {
    return this.#state.imageSmoothingQuality
  }
  set imageSmoothingQuality(value: State["imageSmoothingQuality"]) {
    if (["low", "medium", "high"].includes(value)) this.#state.imageSmoothingQuality = value
  }
  get textAlign() {
    return this.#state.textAlign
  }
  set textAlign(value: State["textAlign"]) {
    if (["start", "end", "left", "right", "center"].includes(value)) this.#state.textAlign = value
  }
  get textBaseline() {
    return this.#state.textBaseline
  }
  set textBaseline(value: State["textBaseline"]) {
    if (["top", "middle", "bottom", "alphabetic", "hanging", "ideographic"].includes(value))
      this.#state.textBaseline = value
  }
  get direction() {
    return this.#state.direction
  }
  set direction(value: State["direction"]) {
    if (["inherit", "ltr", "rtl"].includes(value)) this.#state.direction = value
  }
  get fontKerning() {
    return this.#state.fontKerning
  }
  set fontKerning(value: State["fontKerning"]) {
    if (["auto", "normal", "none"].includes(value)) this.#state.fontKerning = value
  }
  get letterSpacing() {
    return this.#state.letterSpacing
  }
  set letterSpacing(value: State["letterSpacing"]) {
    if (/^-?(\d*\.?\d+)(px|em)$/.test(value)) this.#state.letterSpacing = value
  }
  get wordSpacing() {
    return this.#state.wordSpacing
  }
  set wordSpacing(value: State["wordSpacing"]) {
    if (/^-?(\d*\.?\d+)(px|em)$/.test(value)) this.#state.wordSpacing = value
  }
  get shadowBlur() {
    return this.#state.shadowBlur
  }
  set shadowBlur(value: State["shadowBlur"]) {
    if (Number.isFinite(value) && value >= 0) this.#state.shadowBlur = value
  }
  get shadowOffsetX() {
    return this.#state.shadowOffsetX
  }
  set shadowOffsetX(value: State["shadowOffsetX"]) {
    if (Number.isFinite(value)) this.#state.shadowOffsetX = value
  }
  get shadowOffsetY() {
    return this.#state.shadowOffsetY
  }
  set shadowOffsetY(value: State["shadowOffsetY"]) {
    if (Number.isFinite(value)) this.#state.shadowOffsetY = value
  }

  createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
    if (!finite(x0, y0, x1, y1)) throw new RangeError("Expected finite gradient coordinates")
    return linear(x0, y0, x1, y1)
  }
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
    if (!finite(x0, y0, r0, x1, y1, r1)) throw new RangeError("Expected finite gradient coordinates")
    return radial(x0, y0, r0, x1, y1, r1)
  }
  createConicGradient(angle: number, x: number, y: number) {
    if (!finite(angle, x, y)) throw new RangeError("Expected finite gradient coordinates")
    return conic(angle, x, y)
  }
  createPattern(source: ImageSource, repeat?: string | null) {
    return new CanvasPattern(asImage(source), repeat)
  }
  #paint(stroke: boolean) {
    const paint = makePaint(stroke ? this.strokeStyle : this.fillStyle, this.globalAlpha, this.#sampling)
    if (stroke) {
      paint
        .setStyle("stroke")
        .setStrokeWidth(this.lineWidth)
        .setStrokeJoin(this.lineJoin)
        .setStrokeCap(this.lineCap)
        .setStrokeMiter(this.miterLimit)
      const dash = this.#state.dash
      if (dash.some((v) => v > 0))
        paint.setDash(
          dash.map((v) => Math.max(1e-6, v)),
          this.lineDashOffset,
        )
    }
    return paint
  }
  #render(draw: Draw, paint: Paint, blur: number, dx = 0, dy = 0, sigma = 0) {
    // Move the source window to the pixels that can reach the destination.
    // Even a distant shadow only needs a canvas-sized window plus filter margins.
    const shiftX = Math.trunc(dx),
      shiftY = Math.trunc(dy)
    const effects = this.#state.effects,
      pad = effects?.outsets
    const radius = Math.ceil(3 * blur) + Math.ceil(3 * sigma)
    // Sample fractional offsets after filtering, with a neighbor on each side.
    const mx = radius + Number(dx !== shiftX),
      my = radius + Number(dy !== shiftY)
    const left = mx + Math.ceil(pad?.right ?? 0),
      top = my + Math.ceil(pad?.bottom ?? 0)
    const width = this.#bitmap.width + left + mx + Math.ceil(pad?.left ?? 0),
      height = this.#bitmap.height + top + my + Math.ceil(pad?.top ?? 0)
    const limit = effects ? 32 : 64
    if (width * height > limit * 1024 * 1024)
      throw new RangeError(`Filtered canvas exceeds ${limit} Mi pixels`)
    const data = new Uint8ClampedArray(width * height * 4)
    const temp = new Raster(width, height, data)
    temp.setMatrix(Matrix.translate(left + shiftX, top + shiftY).concat(this.transformMatrix))
    draw(temp, paint)
    effects?.applyInPlace({ width, height, data })
    let image = Image.fromRGBA(width, height, data)
    if (blur) image = image.blur(blur)
    if (sigma) image = image.blur(sigma)
    return { image, x: dx - shiftX - left, y: dy - shiftY - top }
  }
  #draw(paint: Paint, draw: Draw) {
    const b = this.#bitmap,
      canvas = b.drawing
    if (!b.pixels.length || !this.transformMatrix.invert()) return
    const mode = blends[this.globalCompositeOperation]
    const layer = isolated.has(mode)
    const blend = layer ? "srcOver" : mode
    const shadow = color(this.shadowColor)
    const hasShadow = shadow >>> 24 > 0 && !!(this.shadowBlur || this.shadowOffsetX || this.shadowOffsetY)
    const effects = this.#state.effects
    const blur = effects ? 0 : parseFloat(this.filter.slice(5)) || 0
    // Finish all temporary renders before opening a layer that could clear the destination.
    const mask = hasShadow
      ? this.#render(draw, paint, blur, this.shadowOffsetX, this.shadowOffsetY, this.shadowBlur / 2)
      : undefined
    const source = effects || blur ? this.#render(draw, paint, blur) : undefined
    if (layer) canvas.saveLayer({ blendMode: mode })
    try {
      if (mask || source) {
        canvas.withSave((c) => {
          c.resetMatrix()
          if (mask) {
            const tint = new ColorFilter(
              (argb) =>
                ((Math.round(((argb >>> 24) * (shadow >>> 24)) / 255) << 24) | (shadow & 0xffffff)) >>> 0,
            )
            c.drawImage(mask.image, mask.x, mask.y, { colorFilter: tint, blendMode: blend }, "linear")
          }
          if (source) c.drawImage(source.image, source.x, source.y, { blendMode: blend })
        })
      }
      if (!source) draw(canvas, paint.setBlendMode(blend))
    } finally {
      if (layer) canvas.restore()
    }
    b.changed()
  }
  beginPath() {
    this.path = new Path()
  }
  #local(input?: Path2D, rule?: FillRule) {
    const inverse = this.transformMatrix.invert()
    if (!inverse) return new Path()
    const path = input ? unwrap(input).copy() : new Path().addPath(this.path, inverse)
    return path.setFillType(rule === "evenodd" ? "evenOdd" : "winding")
  }
  fill(input?: Path2D | FillRule, rule?: FillRule) {
    const path = typeof input === "string" ? this.#local(undefined, input) : this.#local(input, rule)
    if (path.isEmpty()) return
    this.#draw(this.#paint(false), (c, p) => c.drawPath(path, p))
  }
  stroke(input?: Path2D) {
    const path = this.#local(input)
    if (path.isEmpty()) return
    this.#draw(this.#paint(true), (c, p) => c.drawPath(path, p))
  }
  clip(input?: Path2D | FillRule, rule?: FillRule) {
    const path = typeof input === "string" ? this.#local(undefined, input) : this.#local(input, rule)
    this.#drawing.clipPath(path, "intersect", true)
  }
  isPointInPath(x: number, y: number, rule?: FillRule): boolean
  isPointInPath(path: Path2D, x: number, y: number, rule?: FillRule): boolean
  isPointInPath(first: number | Path2D, b: number, c?: number | FillRule, d?: FillRule) {
    const explicit = first instanceof Path2D
    const x = explicit ? b : first,
      y = explicit ? (c as number) : b
    const inverse = this.transformMatrix.invert()
    if (!finite(x, y) || !inverse) return false
    return this.#local(explicit ? first : undefined, explicit ? d : (c as FillRule)).contains(
      ...inverse.mapPoint([x, y]),
    )
  }
  isPointInStroke(x: number, y: number): boolean
  isPointInStroke(path: Path2D, x: number, y: number): boolean
  isPointInStroke(first: number | Path2D, b: number, c?: number) {
    const explicit = first instanceof Path2D
    const x = explicit ? b : first,
      y = explicit ? c! : b
    if (!finite(x, y)) return false
    const sample = new Raster(1, 1)
    sample.setMatrix(Matrix.translate(0.5 - x, 0.5 - y).concat(this.transformMatrix))
    const paint = this.#paint(true).setColor("black").setShader(null).setAntiAlias(false)
    sample.drawPath(this.#local(explicit ? first : undefined), paint)
    return sample.getPixel(0, 0)[3] > 0
  }
  fillRect(x: number, y: number, w: number, h: number) {
    if (!finite(x, y, w, h) || !w || !h) return
    this.#draw(this.#paint(false), (c, p) => c.drawRect(bounds(x, y, w, h), p))
  }
  strokeRect(x: number, y: number, w: number, h: number) {
    if (!finite(x, y, w, h) || (!w && !h)) return
    this.#draw(this.#paint(true), (c, p) => c.drawRect(bounds(x, y, w, h), p))
  }
  clearRect(x: number, y: number, w: number, h: number) {
    if (!finite(x, y, w, h) || !w || !h || !this.#bitmap.pixels.length) return
    this.#drawing.drawRect(bounds(x, y, w, h), { blendMode: "clear", antiAlias: true })
    this.#bitmap.changed()
  }
  drawImage(source: ImageSource, x: number, y: number): void
  drawImage(source: ImageSource, x: number, y: number, w: number, h: number): void
  drawImage(
    source: ImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void
  drawImage(source: ImageSource, ...args: number[]) {
    if (![2, 4, 8].includes(args.length)) throw new TypeError("Expected 3, 5 or 9 drawImage arguments")
    if (!finite(...args)) return
    const image = asImage(source)
    const src =
      args.length === 8 ? bounds(args[0], args[1], args[2], args[3]) : rect(0, 0, image.width, image.height)
    const [x, y, w = image.width, h = image.height] = args.length === 8 ? args.slice(4) : args
    if (!w || !h || src.left === src.right || src.top === src.bottom) return
    if (src.right <= 0 || src.bottom <= 0 || src.left >= image.width || src.top >= image.height) return
    this.#draw(new Paint({ antiAlias: true }).setAlphaf(this.globalAlpha), (canvas, paint) =>
      canvas.drawImageRect(image, src, bounds(x, y, w, h), paint, this.#sampling),
    )
  }
  createImageData(width: number, height: number): ImageData
  createImageData(data: ImageDataLike): ImageData
  createImageData(input: number | ImageDataLike, height?: number) {
    return typeof input === "number"
      ? new ImageData(Math.abs(Math.trunc(input)), Math.abs(Math.trunc(height!)))
      : new ImageData(input.width, input.height)
  }
  getImageData(x: number, y: number, w: number, h: number) {
    return this.#bitmap.read(x, y, w, h)
  }
  putImageData(
    image: ImageDataLike,
    x: number,
    y: number,
    dx?: number,
    dy?: number,
    dw?: number,
    dh?: number,
  ) {
    this.#bitmap.write(image, x, y, dx, dy, dw, dh)
  }
  measureText(text: string) {
    return metrics(text, this.#state)
  }
  fillText(text: string, x: number, y: number, maxWidth = Infinity) {
    this.#text(false, text, x, y, maxWidth)
  }
  strokeText(text: string, x: number, y: number, maxWidth = Infinity) {
    this.#text(true, text, x, y, maxWidth)
  }
  #text(stroke: boolean, text: string, x: number, y: number, maxWidth: number) {
    if (!finite(x, y) || !(maxWidth > 0)) return
    const path = textPath(text, this.#state, x, y, maxWidth)
    if (!path.isEmpty()) this.#draw(this.#paint(stroke), (c, p) => c.drawPath(path, p))
  }
}
