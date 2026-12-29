import test from "node:test"
import assert from "node:assert/strict"
import {
  Canvas,
  CanvasRenderingContext2D,
  createCanvas,
  Image,
  ImageData,
  loadImage,
  Path2D,
} from "canvas-typescript"

const pixel = (ctx, x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data)
const transparent = [0, 0, 0, 0],
  red = [255, 0, 0, 255],
  blue = [0, 0, 255, 255]
const context = (width = 32, height = 32) => createCanvas(width, height).getContext("2d")

test("a resize clears the bitmap, path, clip, stack and style while retaining the context", () => {
  let changes = 0
  const canvas = new Canvas(8, 4, { onChange: () => changes++ })
  const ctx = canvas.getContext("2d")
  assert.ok(ctx instanceof CanvasRenderingContext2D)
  assert.equal(canvas.getContext("webgl"), null)
  assert.equal(ctx.canvas, canvas)
  ctx.save()
  ctx.fillStyle = "red"
  ctx.translate(1, 1)
  ctx.rect(0, 0, 2, 2)
  ctx.clip()
  ctx.fill()
  assert.deepEqual(pixel(ctx, 2, 2), red)
  assert.deepEqual(pixel(ctx, 4, 2), transparent)
  canvas.width = canvas.width
  assert.equal(canvas.getContext("2d"), ctx)
  assert.equal(canvas.version, 2)
  assert.equal(changes, 2)
  ctx.restore()
  assert.equal(ctx.fillStyle, "#000000")
  assert.equal(ctx.getTransform().isIdentity, true)
  ctx.fill()
  assert.ok(canvas.readPixels().every((x) => x === 0))
  ctx.fillRect(0, 0, 8, 4)
  assert.deepEqual(pixel(ctx, 7, 3), [0, 0, 0, 255])
  ctx.reset()
  assert.ok(canvas.readPixels().every((x) => x === 0))
})

test("zero-area canvases remain usable and oversized resizes preserve the original bitmap", () => {
  const canvas = createCanvas(0, 100)
  const ctx = canvas.getContext("2d")
  ctx.fillRect(0, 0, 1, 1)
  assert.equal(canvas.toDataURL(), "data:,")
  assert.equal(canvas.readPixels().length, 0)
  assert.deepEqual(pixel(ctx, 0, 0), transparent)
  assert.throws(() => canvas.snapshot(), RangeError)
  canvas.resize(3, 2)
  ctx.fillStyle = "blue"
  ctx.fillRect(0, 0, 3, 2)
  assert.throws(() => canvas.resize(1e6, 1e6), RangeError)
  assert.throws(() => createCanvas(-2, 5), RangeError)
  assert.deepEqual(pixel(ctx, 2, 1), blue)
  assert.deepEqual([canvas.width, canvas.height], [3, 2])
})

test("paths retain the transform active at each command and ignore later state changes", () => {
  const ctx = context()
  ctx.fillStyle = "red"
  ctx.save()
  ctx.translate(10, 6)
  ctx.scale(2, 3)
  ctx.rect(0, 0, 4, 2)
  const transform = ctx.getTransform()
  ctx.restore()
  ctx.fill()
  assert.deepEqual(pixel(ctx, 17, 11), red)
  assert.deepEqual(pixel(ctx, 9, 6), transparent)
  ctx.setTransform(transform)
  ctx.beginPath()
  ctx.fillStyle = "blue"
  const external = new Path2D("M0 0 H2 V1 H0 Z")
  ctx.fill(external)
  assert.deepEqual(pixel(ctx, 11, 7), blue)
  assert.equal(ctx.isPointInPath(external, 11, 7), true)
  assert.equal(ctx.isPointInPath(external, 1, 1), false)
  ctx.resetTransform()
  const copy = new Path2D(external)
  copy.addPath(external, { e: 4, f: 2 })
  assert.equal(ctx.isPointInPath(copy, 5, 2.5), true)
  assert.equal(ctx.isPointInPath(external, 5, 2.5), false)
  ctx.transform(1, 0, 0, 1, 26, 1)
  ctx.rotate(Math.PI / 2)
  ctx.fillRect(0, 0, 4, 3)
  assert.deepEqual(pixel(ctx, 24, 3), blue)
})

test("ellipses, arcs, Béziers and rounded corners share one reusable path", () => {
  const ctx = context(80, 50)
  const ring = new Path2D()
  ring.arc(18, 18, 14, 0, Math.PI * 2)
  ring.moveTo(24, 18)
  ring.arc(18, 18, 6, 0, -Math.PI * 2, true)
  ctx.fillStyle = "red"
  ctx.fill(ring)
  assert.deepEqual(pixel(ctx, 18, 18), transparent)
  assert.deepEqual(pixel(ctx, 29, 18), red)
  ctx.beginPath()
  ctx.ellipse(50, 20, 15, 4, Math.PI / 2, 0, Math.PI * 2)
  ctx.fill()
  assert.deepEqual(pixel(ctx, 50, 9), red)
  assert.deepEqual(pixel(ctx, 57, 20), transparent)
  ctx.beginPath()
  ctx.roundRect(78, 46, -22, -18, [8, 3, 4, 0])
  ctx.fill()
  assert.deepEqual(pixel(ctx, 66, 35), red)
  assert.deepEqual(pixel(ctx, 77, 45), transparent)
  ctx.beginPath()
  ctx.moveTo(0, 40)
  ctx.arcTo(8, 40, 8, 48, 4)
  ctx.quadraticCurveTo(16, 36, 24, 44)
  ctx.bezierCurveTo(26, 40, 30, 40, 36, 44)
  ctx.lineWidth = 2
  assert.ok(ctx.isPointInStroke(2, 40))
  assert.ok(!ctx.isPointInStroke(2, 35))
  ctx.stroke()
  assert.throws(() => ctx.arc(0, 0, -1, 0, 1), RangeError)
  assert.throws(() => ctx.roundRect(4, 4, 3, 4, []), RangeError)
})

test("state validation, even-odd clips and dashes respect save and restore", () => {
  const ctx = context()
  ctx.fillStyle = "hsl(0 100% 50%)"
  ctx.fillStyle = "invalid"
  assert.equal(ctx.fillStyle, "#ff0000")
  ctx.lineWidth = -1
  assert.equal(ctx.lineWidth, 1)
  ctx.setLineDash([3, 2, 1])
  assert.deepEqual(ctx.getLineDash(), [3, 2, 1, 3, 2, 1])
  ctx.save()
  ctx.setLineDash([1, 1])
  ctx.rect(0, 0, 30, 30)
  ctx.rect(4, 4, 20, 20)
  ctx.clip("evenodd")
  ctx.fillRect(0, 0, 32, 32)
  assert.deepEqual(pixel(ctx, 2, 2), red)
  assert.deepEqual(pixel(ctx, 8, 8), transparent)
  ctx.restore()
  assert.deepEqual(ctx.getLineDash(), [3, 2, 1, 3, 2, 1])
  ctx.setLineDash([3, 3])
  ctx.strokeStyle = "blue"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(5, 11)
  ctx.lineTo(25, 11)
  ctx.stroke()
  assert.deepEqual(pixel(ctx, 6, 11), blue)
  assert.deepEqual(pixel(ctx, 9, 11), transparent)
})

test("linear, radial and conic gradients support unsorted stops, later edits and alpha", () => {
  const ctx = context(20, 20)
  const gradient = ctx.createLinearGradient(0, 0, 20, 0)
  gradient.addColorStop(1, "blue")
  gradient.addColorStop(0, "red")
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 20, 4)
  assert.deepEqual(pixel(ctx, 0, 0), [249, 0, 6, 255])
  assert.deepEqual(pixel(ctx, 19, 0), [6, 0, 249, 255])
  gradient.addColorStop(0.5, "#fff")
  ctx.fillRect(0, 4, 20, 4)
  assert.ok(pixel(ctx, 10, 5)[1] > 230)
  assert.throws(() => gradient.addColorStop(1.2, "red"), RangeError)
  const radial = ctx.createRadialGradient(10, 10, 1, 10, 10, 10)
  radial.addColorStop(0, "red")
  radial.addColorStop(1, "blue")
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, 20, 20)
  assert.deepEqual(pixel(ctx, 10, 10), red)
  assert.deepEqual(pixel(ctx, 0, 0), blue)
  const conic = ctx.createConicGradient(0, 10, 10)
  conic.addColorStop(0, "red")
  conic.addColorStop(1, "blue")
  ctx.fillStyle = conic
  ctx.fillRect(0, 0, 20, 20)
  assert.ok(pixel(ctx, 19, 10)[0] > 240)
  assert.ok(pixel(ctx, 19, 9)[2] > 240)
  ctx.clearRect(0, 0, 20, 20)
  ctx.globalAlpha = 0.5
  ctx.fillStyle = "rgba(255,0,0,0.5)"
  ctx.fillRect(0, 0, 10, 10)
  assert.deepEqual(pixel(ctx, 4, 4), [255, 0, 0, 64])
})

test("full-canvas composite operations preserve the clip, and clearRect bypasses alpha", () => {
  const ctx = context(10, 10)
  ctx.fillStyle = "red"
  ctx.fillRect(0, 0, 10, 10)
  ctx.save()
  ctx.rect(1, 1, 8, 8)
  ctx.clip()
  ctx.globalCompositeOperation = "destination-in"
  ctx.fillRect(0, 0, 5, 5)
  assert.deepEqual(pixel(ctx, 8, 8), transparent)
  assert.deepEqual(pixel(ctx, 3, 3), red)
  assert.deepEqual(pixel(ctx, 9, 9), red)
  ctx.restore()
  ctx.globalAlpha = 0
  ctx.clearRect(2, 2, 2, 2)
  assert.deepEqual(pixel(ctx, 3, 3), transparent)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = "copy"
  ctx.fillStyle = "blue"
  ctx.fillRect(0, 0, 2, 2)
  assert.deepEqual(pixel(ctx, 8, 0), transparent)
  assert.deepEqual(pixel(ctx, 1, 1), blue)
})

test("pixel reads pad outside the canvas and dirty writes ignore transforms, alpha and clipping", () => {
  const ctx = context(4, 4)
  const data = new ImageData(Uint8ClampedArray.from([...red, ...blue, ...blue, ...red]), 2)
  ctx.translate(2, 2)
  ctx.globalAlpha = 0
  ctx.beginPath()
  ctx.clip()
  ctx.putImageData(data, 0, 0, 1, 0, 1, 2)
  assert.deepEqual(pixel(ctx, 0, 0), transparent)
  assert.deepEqual(pixel(ctx, 1, 0), blue)
  assert.deepEqual(pixel(ctx, 1, 1), red)
  assert.deepEqual(Array.from(ctx.getImageData(2, 1, -3, -1).data), [...transparent, ...transparent, ...blue])
  const read = ctx.getImageData(1, 1, 1, 1)
  read.data.fill(0)
  assert.deepEqual(pixel(ctx, 1, 1), red)
  assert.equal(ctx.createImageData(data).data.length, 16)
  assert.throws(() => ctx.getImageData(0, 0, 0, 1), RangeError)
  assert.throws(() => new ImageData(new Uint8ClampedArray(5), 1), RangeError)
})

test("PNG exports, snapshots, DOM owners, self copies and transformed patterns share RGBA semantics", () => {
  const owner = { width: 2, height: 1 }
  const canvas = createCanvas(2, 1, { owner })
  const src = canvas.getContext("2d")
  assert.equal(src.canvas, owner)
  src.putImageData(new ImageData(Uint8ClampedArray.from([...red, ...blue]), 2), 0, 0)
  const image = canvas.snapshot()
  assert.ok(image instanceof Image)
  const png = canvas.toBuffer("png")
  assert.deepEqual(loadImage(png).readPixels(), canvas.readPixels())
  assert.equal(canvas.toDataURL(), "data:image/png;base64," + png.toString("base64"))
  const ctx = context(8, 8)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(owner, 1, 0, 1, 1, 0, 0, 2, 2)
  assert.deepEqual(pixel(ctx, 1, 1), blue)
  ctx.drawImage(canvas, 0, 2, 4, 2)
  assert.deepEqual(pixel(ctx, 1, 2), red)
  assert.deepEqual(pixel(ctx, 2, 2), blue)
  const pattern = ctx.createPattern(owner, "repeat-x")
  pattern.setTransform({ e: 1, f: 4 })
  ctx.fillStyle = pattern
  ctx.fillRect(0, 4, 8, 4)
  assert.deepEqual(pixel(ctx, 1, 4), red)
  assert.deepEqual(pixel(ctx, 6, 4), blue)
  assert.deepEqual(pixel(ctx, 1, 5), transparent)
  src.drawImage(canvas, 1, 0)
  assert.deepEqual(pixel(src, 1, 0), red)
  assert.deepEqual(image.getPixel(1, 0), blue)
})

test("glyph shaping, alignment and measurement agree with the painted ink", () => {
  const ctx = context(260, 90)
  ctx.font = "bold 24px sans-serif"
  ctx.textAlign = "center"
  const metrics = ctx.measureText("Canvas")
  assert.ok(metrics.width > 60 && metrics.width < 130)
  assert.ok(metrics.actualBoundingBoxAscent > 15)
  ctx.fillText("Canvas", 130, 40)
  const bytes = ctx.getImageData(0, 0, 260, 90).data
  const xs = [],
    ys = []
  for (let i = 3; i < bytes.length; i += 4)
    if (bytes[i] > 0) {
      xs.push(Math.floor(i / 4) % 260)
      ys.push(Math.floor(i / 4 / 260))
    }
  assert.ok(Math.abs(Math.min(...xs) - (130 - metrics.actualBoundingBoxLeft)) <= 1)
  assert.ok(Math.abs(Math.max(...xs) + 1 - (130 + metrics.actualBoundingBoxRight)) <= 1)
  assert.ok(Math.abs(Math.min(...ys) - (40 - metrics.actualBoundingBoxAscent)) <= 1)
  ctx.letterSpacing = "2px"
  assert.ok(ctx.measureText("Canvas").width > metrics.width + 10)
  ctx.textBaseline = "middle"
  ctx.strokeText("Canvas", 130, 68, 40)
  assert.ok(ctx.getImageData(110, 56, 40, 25).data.some(Boolean))
  assert.ok(ctx.getImageData(0, 56, 103, 25).data.every((v) => !v))
})

test("arcs distinguish a complete turn from a zero-length sweep in either direction", () => {
  const ctx = context()
  for (const angle of [2, -2, 4, -4]) {
    for (const ccw of [true, false]) {
      ctx.beginPath()
      ctx.arc(12, 12, 9, 0, angle * Math.PI, ccw)
      assert.ok(ctx.isPointInPath(12, 12))
    }
  }
  ctx.beginPath()
  ctx.arc(12, 12, 9, 0, 0)
  assert.equal(ctx.isPointInPath(12, 12), false)
  ctx.beginPath()
  ctx.arc(12, 12, 9, 0, 2.5 * Math.PI, true)
  ctx.lineTo(12, 12)
  assert.equal(ctx.isPointInPath(14, 14), false)
  assert.equal(ctx.isPointInPath(10, 14), true)
})

test("empty paths and out-of-bounds image sources leave copy destinations intact", () => {
  const ctx = context()
  ctx.fillStyle = "red"
  ctx.fillRect(0, 0, 32, 32)
  ctx.globalCompositeOperation = "copy"
  ctx.fill()
  ctx.stroke(new Path2D())
  ctx.drawImage(createCanvas(3, 3), -4, -4, 4, 4, 0, 0, 32, 32)
  assert.deepEqual(pixel(ctx, 2, 2), red)
})

test("single-stop gradients respect their geometry and conic gradients wrap at the start angle", () => {
  const ctx = context()
  for (const gradient of [ctx.createLinearGradient(1, 1, 1, 1), ctx.createRadialGradient(5, 5, 2, 5, 5, 2)]) {
    gradient.addColorStop(0.5, "red")
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 32, 32)
    assert.deepEqual(pixel(ctx, 1, 1), transparent)
  }
  const cone = ctx.createConicGradient(Math.PI / 2, 16, 16)
  cone.addColorStop(0, "red")
  cone.addColorStop(1, "blue")
  ctx.fillStyle = cone
  ctx.fillRect(0, 0, 32, 32)
  assert.ok(pixel(ctx, 15, 31)[0] > 245)
  assert.ok(pixel(ctx, 16, 31)[2] > 245)
})

test("shadows and blur draw in device pixels while respecting the saved clip", () => {
  const ctx = context()
  ctx.fillStyle = "red"
  ctx.save()
  ctx.rect(0, 0, 15, 32)
  ctx.clip()
  ctx.scale(2, 2)
  ctx.shadowColor = "blue"
  ctx.shadowOffsetX = 10
  ctx.fillRect(1, 1, 3, 3)
  assert.deepEqual(pixel(ctx, 4, 4), red)
  assert.deepEqual(pixel(ctx, 14, 4), blue)
  assert.deepEqual(pixel(ctx, 16, 4), transparent)
  ctx.restore()
  ctx.filter = "blur(1px)"
  ctx.fillRect(20, 16, 5, 5)
  const alpha = [18, 19, 20, 21, 22].map((x) => pixel(ctx, x, 18)[3])
  assert.ok(alpha[0] > 0 && alpha.at(-1) > 240)
  assert.deepEqual(
    alpha,
    [...alpha].sort((a, b) => a - b),
  )
})

test("shapes outside any edge can cast a shadow back onto the bitmap", () => {
  for (const [dx, dy, x, y] of [
    [10, 0, -7, 2],
    [-10, 0, 21, 2],
    [0, 10, 2, -7],
    [0, -10, 2, 16],
    [1e8, -1e8, 2 - 1e8, 3 + 1e8],
  ]) {
    const ctx = context(20, 14)
    ctx.fillStyle = "red"
    ctx.shadowColor = "blue"
    ctx.shadowOffsetX = dx
    ctx.shadowOffsetY = dy
    ctx.fillRect(x, y, 4, 4)
    assert.deepEqual(pixel(ctx, x + dx + 1, y + dy + 1), blue)
    assert.deepEqual(pixel(ctx, x + dx - 1, y + dy), transparent)
    assert.equal(ctx.canvas.version, 1)
  }
})

test("shadow offsets use device pixels and the clip applies to the result", () => {
  const ctx = context(16, 12)
  ctx.save()
  ctx.rect(3, 0, 5, 12)
  ctx.clip()
  ctx.translate(2, 0)
  ctx.scale(2, 2)
  ctx.shadowColor = "blue"
  ctx.shadowOffsetX = 12
  ctx.fillRect(-6, 1, 4, 3)
  assert.deepEqual(pixel(ctx, 2, 4), transparent)
  assert.deepEqual(pixel(ctx, 3, 4), blue)
  assert.deepEqual(pixel(ctx, 7, 4), blue)
  assert.deepEqual(pixel(ctx, 8, 4), transparent)
  ctx.restore()
  ctx.fillStyle = "red"
  ctx.fillRect(0, 0, 2, 2)
  assert.deepEqual(pixel(ctx, 0, 0), red)
  assert.deepEqual(pixel(ctx, 12, 0), transparent)
})

test("cropping after a fractional shadow or blur matches drawing into a smaller canvas", () => {
  for (const settings of [
    { shadowColor: "blue", shadowBlur: 4 },
    { shadowColor: "blue", shadowOffsetX: 2.5, shadowOffsetY: -0.25 },
    { filter: "blur(2px)" },
  ]) {
    function render(padding) {
      const ctx = context(12 + padding * 2, 10 + padding * 2)
      ctx.translate(padding, padding)
      Object.assign(ctx, settings)
      ctx.fillStyle = "red"
      ctx.fillRect(-5, 1, 5, 8)
      return ctx.getImageData(padding, padding, 12, 10).data
    }
    const expected = render(12)
    assert.ok(expected.some(Boolean))
    assert.deepEqual(render(0), expected)
  }
})

test("an oversized blur leaves both pixels and drawing state intact", () => {
  const ctx = context(8, 8)
  ctx.fillStyle = "red"
  ctx.fillRect(0, 0, 8, 8)
  ctx.globalCompositeOperation = "copy"
  ctx.shadowColor = "blue"
  ctx.shadowBlur = 1e8
  assert.throws(() => ctx.fillRect(1, 1, 2, 2), RangeError)
  assert.deepEqual(pixel(ctx, 7, 7), red)
  assert.equal(ctx.canvas.version, 1)
  ctx.shadowBlur = 0
  ctx.fillRect(1, 1, 2, 2)
  assert.deepEqual(pixel(ctx, 7, 7), transparent)
})
