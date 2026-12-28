import { Matrix, Path } from "skia-typescript"

export type FillRule = "evenodd" | "nonzero"
export type Radius = number | { x: number; y: number }
export interface MatrixInit {
  a?: number
  b?: number
  c?: number
  d?: number
  e?: number
  f?: number
}
export function matrix({ a = 1, b = 0, c = 0, d = 1, e = 0, f = 0 }: MatrixInit = {}) {
  return new Matrix(a, b, c, d, e, f)
}
const tau = 2 * Math.PI
export const finite = (...args: number[]) => args.every(Number.isFinite)
const angle = (a: number) => ((a % tau) + tau) % tau

// The default path records transformed coordinates when commands are issued.
// An independent Path2D stays in local coordinates until a draw or clip.
export class PathBuilder {
  protected path = new Path()
  protected transformMatrix = Matrix.identity
  moveTo(x: number, y: number) {
    if (finite(x, y)) this.path.moveTo(...this.transformMatrix.mapPoint([x, y]))
  }
  lineTo(x: number, y: number) {
    if (!finite(x, y)) return
    if (this.path.isEmpty()) this.moveTo(x, y)
    else this.path.lineTo(...this.transformMatrix.mapPoint([x, y]))
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    if (!finite(cx, cy, x, y)) return
    if (this.path.isEmpty()) this.moveTo(cx, cy)
    const m = this.transformMatrix
    this.path.quadTo(...m.mapPoint([cx, cy]), ...m.mapPoint([x, y]))
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number) {
    if (!finite(a, b, c, d, x, y)) return
    if (this.path.isEmpty()) this.moveTo(a, b)
    const m = this.transformMatrix
    this.path.cubicTo(...m.mapPoint([a, b]), ...m.mapPoint([c, d]), ...m.mapPoint([x, y]))
  }
  closePath() {
    this.path.close()
  }
  rect(x: number, y: number, w: number, h: number) {
    if (!finite(x, y, w, h)) return
    this.moveTo(x, y)
    this.lineTo(x + w, y)
    this.lineTo(x + w, y + h)
    this.lineTo(x, y + h)
    this.closePath()
  }
  roundRect(x: number, y: number, w: number, h: number, radii: Radius | readonly Radius[] = 0) {
    if (!finite(x, y, w, h)) return
    const r: readonly Radius[] = Array.isArray(radii) ? radii : [radii as Radius]
    if (!r.length || r.length > 4) throw new RangeError("Expected one through four radii")
    const radiiXY = r.map((value) => (typeof value === "number" ? { x: value, y: value } : value))
    if (radiiXY.some((v) => !finite(v.x, v.y))) return
    if (radiiXY.some((v) => v.x < 0 || v.y < 0)) throw new RangeError("Negative corner radius")
    const [a, b = a, c = a, d = b] = radiiXY
    const ratio = (space: number, total: number) => (total ? Math.abs(space) / total : 1)
    const k = Math.min(1, ratio(w, a.x + b.x), ratio(w, d.x + c.x), ratio(h, a.y + d.y), ratio(h, b.y + c.y))
    const rx = k * Math.sign(w),
      ry = k * Math.sign(h)
    const m = this.transformMatrix
    const corner = (cx: number, cy: number, ex: number, ey: number) => {
      this.path.conicTo(...m.mapPoint([cx, cy]), ...m.mapPoint([ex, ey]), Math.SQRT1_2)
    }
    this.moveTo(x + rx * a.x, y)
    this.lineTo(x + w - rx * b.x, y)
    corner(x + w, y, x + w, y + ry * b.y)
    this.lineTo(x + w, y + h - ry * c.y)
    corner(x + w, y + h, x + w - rx * c.x, y + h)
    this.lineTo(x + rx * d.x, y + h)
    corner(x, y + h, x, y + h - ry * d.y)
    this.lineTo(x, y + ry * a.y)
    corner(x, y, x + rx * a.x, y)
    this.closePath()
    this.moveTo(x, y)
  }
  arc(x: number, y: number, radius: number, start: number, end: number, ccw = false) {
    this.ellipse(x, y, radius, radius, 0, start, end, ccw)
  }
  ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    rotation: number,
    start: number,
    end: number,
    ccw = false,
  ) {
    if (!finite(x, y, rx, ry, rotation, start, end)) return
    if (rx < 0 || ry < 0) throw new RangeError("Negative arc radius")
    const delta = end - start
    // An exact full revolution still closes the ellipse in the opposite direction.
    const directed = ccw ? -delta : delta
    const full = directed >= tau || (directed !== 0 && directed % tau === 0)
    const sweep = (ccw ? -1 : 1) * (full ? tau : angle(directed))
    const m = this.transformMatrix
      .concat(Matrix.translate(x, y))
      .concat(Matrix.rotate((rotation * 180) / Math.PI))
      .concat(Matrix.scale(rx, ry))
    const point = (a: number, w = 1) => m.mapPoint([Math.cos(a) / w, Math.sin(a) / w])
    const first = point(start)
    const current = this.path.getLastPoint()
    if (!current) this.path.moveTo(...first)
    else if (Math.hypot(first[0] - current[0], first[1] - current[1]) > 1e-10) this.path.lineTo(...first)
    if (!sweep) return
    // Rational quadratics represent elliptical arcs exactly, including after skew.
    const steps = Math.ceil(Math.abs(sweep) / (Math.PI / 2)),
      step = sweep / steps,
      weight = Math.cos(step / 2)
    for (let i = 0; i < steps; i++)
      this.path.conicTo(...point(start + (i + 0.5) * step, weight), ...point(start + (i + 1) * step), weight)
  }
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
    if (!finite(x1, y1, x2, y2, r)) return
    if (r < 0) throw new RangeError("Negative arc radius")
    const last = this.path.getLastPoint(),
      inv = this.transformMatrix.invert()
    if (!last || !inv) return this.moveTo(x1, y1)
    const [x0, y0] = inv.mapPoint(last)
    const u = Math.hypot(x0 - x1, y0 - y1),
      v = Math.hypot(x2 - x1, y2 - y1)
    if (!u || !v || !r) return this.lineTo(x1, y1)
    const a = (x0 - x1) / u,
      b = (y0 - y1) / u,
      c = (x2 - x1) / v,
      d = (y2 - y1) / v
    const cross = a * d - b * c
    if (Math.abs(cross) < 1e-12) return this.lineTo(x1, y1)
    const half = Math.acos(Math.min(1, Math.max(-1, a * c + b * d))) / 2
    const k = r / Math.tan(half)
    this.lineTo(x1 + a * k, y1 + b * k)
    const m = this.transformMatrix
    this.path.conicTo(...m.mapPoint([x1, y1]), ...m.mapPoint([x1 + c * k, y1 + d * k]), Math.sin(half))
  }
}

const paths = new WeakMap<Path2D, Path>()
export const unwrap = (source: Path2D) => paths.get(source)!
export class Path2D extends PathBuilder {
  constructor(source?: Path2D | string) {
    super()
    if (source !== undefined)
      this.path = typeof source === "string" ? Path.fromSVGString(source) : unwrap(source).copy()
    paths.set(this, this.path)
  }
  addPath(source: Path2D, transform?: MatrixInit) {
    this.path.addPath(unwrap(source), matrix(transform))
  }
}
