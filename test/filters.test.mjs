import assert from "node:assert/strict"
import test from "node:test"
import { createCanvas } from "canvas-typescript"

const optional = await import("filter-effects-typescript").catch((e) => {
  if (e.code !== "ERR_MODULE_NOT_FOUND") throw e
})
test("CSS filters honor clipping, saved state and an off-canvas source", { skip: !optional }, () => {
  const canvas = createCanvas(20, 14)
  const ctx = canvas.getContext("2d")
  const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data)
  ctx.fillStyle = "red"
  ctx.save()
  ctx.rect(0, 0, 16, 14)
  ctx.clip()
  ctx.filter = "invert(100%) drop-shadow(10px 0 0 blue)"
  ctx.filter = "blur(-3px)"
  assert.equal(ctx.filter, "invert(100%) drop-shadow(10px 0 0 blue)")
  ctx.fillRect(-7, 2, 4, 4)
  assert.deepEqual(pixel(4, 3), [0, 0, 255, 255])
  ctx.fillRect(5, 8, 5, 4)
  assert.deepEqual(pixel(7, 9), [0, 255, 255, 255])
  assert.deepEqual(pixel(17, 9), [0, 0, 0, 0])
  ctx.restore()
  assert.equal(ctx.filter, "none")
  ctx.fillRect(15, 8, 5, 4)
  assert.deepEqual(pixel(17, 9), [255, 0, 0, 255])
})
test("filters apply once per draw operation and preserve input image pixels", { skip: !optional }, () => {
  const ctx = createCanvas(16, 16).getContext("2d")
  const source = createCanvas(2, 2)
  const src = source.getContext("2d")
  src.fillStyle = "red"
  src.fillRect(0, 0, 2, 2)
  ctx.filter = "grayscale() opacity(50%)"
  ctx.drawImage(source, 0, 0, 8, 8)
  assert.deepEqual(Array.from(ctx.getImageData(4, 4, 1, 1).data), [54, 54, 54, 128])
  assert.deepEqual(Array.from(src.getImageData(1, 1, 1, 1).data), [255, 0, 0, 255])
})

test("the canvas shadow includes the filtered image beyond the viewport", { skip: !optional }, () => {
  const canvas = createCanvas(20, 14)
  const ctx = canvas.getContext("2d")
  const source = createCanvas(4, 4)
  source.getContext("2d").fillRect(0, 0, 4, 4)
  ctx.filter = "drop-shadow(6px 0 0 lime) opacity(50%)"
  ctx.shadowColor = "blue"
  ctx.shadowOffsetX = 14
  ctx.drawImage(source, -12, 3)
  const pixel = (x) => Array.from(ctx.getImageData(x, 4, 1, 1).data)
  assert.deepEqual(pixel(3), [0, 0, 255, 128])
  assert.deepEqual(pixel(7), [0, 0, 0, 0])
  assert.deepEqual(pixel(9), [0, 0, 255, 128])
  assert.equal(canvas.version, 1)
})
