import {
  Matrix,
  Paint,
  Shader,
  parseColor,
  rgba,
  unpack,
  type BlendMode,
  type Image,
  type Sampling,
} from "skia-typescript"
import { matrix, type MatrixInit } from "./path.js"

export type CanvasStyle = string | CanvasGradient | CanvasPattern

// The rasterizer understands CSS named colors, hexadecimal colors and RGB.
export function color(value: string) {
  const hsl =
    /^hsla?\(\s*([-+.\d]+)(deg|rad|grad|turn)?[,\s]+([-+.\d]+)%[,\s]+([-+.\d]+)%(?:\s*[,/]\s*([-+.\d]+)(%)?)?\s*\)$/i.exec(
      value.trim(),
    )
  if (!hsl) return parseColor(value)
  const unit = hsl[2]?.toLowerCase()
  const h =
    Number(hsl[1]) * (unit === "turn" ? 360 : unit === "rad" ? 180 / Math.PI : unit === "grad" ? 0.9 : 1)
  const s = Math.min(1, Math.max(0, Number(hsl[3]) / 100)),
    l = Math.min(1, Math.max(0, Number(hsl[4]) / 100))
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (((n + h / 30) % 12) + 12) % 12
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return rgba(channel(0), channel(8), channel(4), (255 * Number(hsl[5] ?? 1)) / (hsl[6] ? 100 : 1))
}

export function normalize(value: unknown): CanvasStyle | undefined {
  if (value instanceof CanvasGradient || value instanceof CanvasPattern) return value
  if (typeof value !== "string") return
  try {
    const c = color(value)
    if (c >>> 24 === 255) return "#" + (c & 0xffffff).toString(16).padStart(6, "0")
    const [r, g, b, a] = unpack(c)
    return "rgba(" + [r, g, b, Number((a / 255).toFixed(3))].join(", ") + ")"
  } catch {
    return undefined
  }
}

type Stop = { offset: number; value: number }
const empty = new Shader(() => 0)
export class CanvasGradient {
  readonly #stops: Stop[] = []
  #cache?: Shader
  readonly #factory: (colors: number[], positions: number[]) => Shader
  constructor(factory: (colors: number[], positions: number[]) => Shader) {
    this.#factory = factory
  }
  addColorStop(offset: number, value: string) {
    if (!(offset >= 0 && offset <= 1)) throw new RangeError("Gradient offset outside [0, 1]")
    this.#stops.push({ offset, value: color(value) })
    this.#cache = undefined
  }
  get [Symbol.toStringTag]() {
    return "CanvasGradient"
  }
  shader() {
    if (this.#cache) return this.#cache
    const stops = this.#stops.sort((a, b) => a.offset - b.offset)
    if (!stops.length) return empty
    if (stops.length === 1) return (this.#cache = this.#factory([stops[0].value, stops[0].value], [0, 1]))
    return (this.#cache = this.#factory(
      stops.map((s) => s.value),
      stops.map((s) => s.offset),
    ))
  }
}
export function linear(x0: number, y0: number, x1: number, y1: number) {
  return new CanvasGradient((colors, positions) =>
    x0 === x1 && y0 === y1 ? empty : Shader.linearGradient([x0, y0], [x1, y1], colors, { positions }),
  )
}
export function radial(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
  if (r0 < 0 || r1 < 0) throw new RangeError("Negative gradient radius")
  return new CanvasGradient((colors, positions) => {
    const dx = x1 - x0,
      dy = y1 - y0,
      dr = r1 - r0
    if (!dx && !dy && !dr) return empty
    if (!dx && !dy && r0 === 0 && r1 > 0) return Shader.radialGradient([x0, y0], r1, colors, { positions })
    // Intersect the pixel with the moving circle. The last positive-radius
    // intersection paints over earlier ones for a two-center gradient.
    const ramp = Shader.linearGradient([0, 0], [1, 0], colors, { positions })
    const a = dx * dx + dy * dy - dr * dr
    return new Shader((x, y) => {
      x -= x0
      y -= y0
      const b = x * dx + y * dy + r0 * dr,
        c = x * x + y * y - r0 * r0
      const root = Math.sqrt(b * b - a * c)
      let t = a ? (b + Math.sign(a) * root) / a : c / (2 * b)
      if (r0 + t * dr < 0 && a) t = (b - Math.sign(a) * root) / a
      return Number.isFinite(t) && r0 + t * dr >= 0 ? ramp.sample(t, 0) : 0
    })
  })
}
export function conic(angle: number, x: number, y: number) {
  return new CanvasGradient((colors, positions) => {
    const startAngle = ((angle % (2 * Math.PI)) * 180) / Math.PI
    return Shader.sweepGradient([x, y], colors, {
      positions,
      startAngle,
      endAngle: startAngle + 360,
      tileMode: "repeat",
    })
  })
}

export class CanvasPattern {
  readonly #image: Image
  readonly #repeat: string
  #transform = Matrix.identity
  constructor(image: Image, repeat: string | null = "repeat") {
    this.#image = image
    this.#repeat = repeat || "repeat"
    if (!["repeat", "repeat-x", "repeat-y", "no-repeat"].includes(this.#repeat))
      throw new SyntaxError("Unknown pattern repetition")
  }
  get [Symbol.toStringTag]() {
    return "CanvasPattern"
  }
  setTransform(value?: MatrixInit) {
    this.#transform = matrix(value)
  }
  shader(sampling: Sampling) {
    const mode = (axis: string) =>
      this.#repeat === "repeat" || this.#repeat === "repeat-" + axis ? "repeat" : "decal"
    if (!this.#transform.invert()) return empty
    return this.#image.makeShader(mode("x"), mode("y"), sampling).withLocalMatrix(this.#transform)
  }
}
export const blends = {
  "source-over": "srcOver",
  "source-in": "srcIn",
  "source-out": "srcOut",
  "source-atop": "srcATop",
  "destination-over": "dstOver",
  "destination-in": "dstIn",
  "destination-out": "dstOut",
  "destination-atop": "dstATop",
  lighter: "plus",
  copy: "src",
  xor: "xor",
  multiply: "multiply",
  screen: "screen",
  overlay: "overlay",
  darken: "darken",
  lighten: "lighten",
  "color-dodge": "colorDodge",
  "color-burn": "colorBurn",
  "hard-light": "hardLight",
  "soft-light": "softLight",
  difference: "difference",
  exclusion: "exclusion",
  hue: "hue",
  saturation: "saturation",
  color: "color",
  luminosity: "luminosity",
} as const satisfies Record<string, BlendMode>

export function makePaint(ink: CanvasStyle, alpha: number, sampling: Sampling) {
  const paint = new Paint({ antiAlias: true })
  if (typeof ink === "string") paint.setColor(color(ink))
  else paint.setShader(ink.shader(sampling))
  return paint.setAlphaf(alpha * paint.getAlphaf())
}
