import test from "node:test"
import assert from "node:assert/strict"
import { createCanvas, ImageData, loadImage } from "canvas-typescript"

test("shared ImageData views keep the byte offset, hidden colors and clamping", () => {
  const storage = Buffer.from([91, 92, 93, 7, 40, 60, 0, 99, 88, 77, 128, 94])
  const bytes = storage.subarray(3, 11)
  const image = new ImageData(bytes, 2)
  assert.equal(image.height, 1)
  assert.equal(image.data.byteOffset, bytes.byteOffset)
  assert.equal(image.data.length, 8)
  assert.equal(image.data.buffer, bytes.buffer)
  assert.ok(image.data instanceof Uint8ClampedArray)
  image.data[0] = 1000
  bytes[7] = 16
  assert.deepEqual([...image.data], [255, 40, 60, 0, 99, 88, 77, 16])
  assert.equal(storage[2], 93)
  assert.equal(storage[11], 94)
  assert.equal(new ImageData(image.data, 2).data, image.data)
})

test("a packed frame can be copied into reusable storage, a new image and a lossless PNG", () => {
  const canvas = createCanvas(2, 2)
  const ctx = canvas.getContext("2d")
  const data = Uint8Array.from([11, 22, 33, 0, 44, 55, 66, 1, 77, 88, 99, 128, 9, 8, 7, 255])
  const frame = { width: 2, height: 2, data }
  ctx.putImageData(frame, 0, 0)
  const snapshot = canvas.toImageData()
  assert.ok(snapshot instanceof ImageData)
  assert.deepEqual([...snapshot.data], [...data])
  assert.deepEqual(loadImage(canvas.toBuffer()).readPixels(), snapshot.data)
  const storage = new Uint8Array(37).fill(70)
  const target = { width: 2, height: 2, data: storage.subarray(17, 33) }
  assert.equal(canvas.toImageData(target), target)
  assert.deepEqual(target.data, data)
  assert.ok(storage.subarray(0, 17).every((b) => b === 70))
  assert.ok(storage.subarray(33).every((b) => b === 70))
  data.fill(1)
  target.data.fill(2)
  assert.equal(canvas.version, 1)
  assert.deepEqual(canvas.readPixels(), snapshot.data)
  ctx.putImageData(frame, 0, 0)
  assert.equal(canvas.toImageData(target), target)
  assert.deepEqual(target.data, data)
  assert.equal(snapshot.data[0], 11)
  ctx.clearRect(0, 0, 2, 2)
  assert.equal(canvas.toImageData(snapshot), snapshot)
  assert.ok(snapshot.data.every((b) => b === 0))
})

test("full-width clipped transfers keep their source and destination row offsets", () => {
  const canvas = createCanvas(3, 4)
  const ctx = canvas.getContext("2d")
  const bytes = Uint8Array.from({ length: 68 }, (_, i) => i)
  const frame = { width: 3, height: 5, data: bytes.subarray(4, 64) }
  ctx.putImageData(frame, 0, -1, 0, 4, 3, -4)
  const expected = [...bytes.subarray(16, 52), ...new Uint8Array(12)]
  assert.deepEqual([...canvas.readPixels()], expected)
  const rows = ctx.getImageData(0, -1, 3, 6)
  assert.deepEqual([...rows.data], [...new Uint8Array(12), ...expected, ...new Uint8Array(12)])
  ctx.putImageData(frame, 0, 2)
  assert.deepEqual([...ctx.getImageData(0, 2, 3, 2).data], [...bytes.subarray(4, 28)])
})

test("packed RGBA transfers validate byte views and the full target shape before writing", () => {
  const canvas = createCanvas(2, 2)
  const ctx = canvas.getContext("2d")
  for (const data of [new Uint16Array(16), new Int8Array(16), new Uint8Array(15), new Uint8Array(17)]) {
    data.fill(42)
    const frame = { width: 2, height: 2, data }
    assert.throws(() => new ImageData(data, 2, 2), RangeError)
    assert.throws(() => ctx.putImageData(frame, 0, 0), RangeError)
    assert.throws(() => canvas.toImageData(frame), RangeError)
    assert.ok(data.every((b) => b === 42))
  }
  const target = new ImageData(1, 4)
  target.data.fill(75)
  assert.throws(() => canvas.toImageData(target), /dimensions/)
  assert.ok(target.data.every((b) => b === 75))
  assert.equal(canvas.version, 0)
  assert.throws(() => createCanvas(0, 0).toImageData(), /pixels/)
})
