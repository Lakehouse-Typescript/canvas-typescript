import { isUint8Array, isUint8ClampedArray } from "node:util/types"
import { Canvas as Raster, Image, type ImageDataLike } from "skia-typescript"

export interface CanvasOwner {
  width: number
  height: number
}
export interface CanvasOptions {
  /** Let the context expose an embedding canvas element as its owner. */
  owner?: CanvasOwner
  /** Fires after drawing, writing pixels, or replacing the backing bitmap. */
  onChange?: () => void
}

const owners = new WeakMap<CanvasOwner, Bitmap>()
const limit = 64 * 1024 * 1024
function size(width: number, height: number) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 0 ||
    height < 0 ||
    width * height > limit
  )
    throw new RangeError("Expected nonnegative integer dimensions up to 64 megapixels")
  return width * height * 4
}

type Pixels = ImageDataLike["data"]

function checkPixels(data: Pixels, length: number) {
  if ((!isUint8ClampedArray(data) && !isUint8Array(data)) || data.length !== length)
    throw new RangeError("Expected four RGBA bytes per pixel")
}

// A full-width band can move in one copy, including a vertically clipped frame.
function copyRows(
  source: Pixels,
  sourceWidth: number,
  from: number,
  target: Pixels,
  targetWidth: number,
  to: number,
  width: number,
  height: number,
) {
  if (width === sourceWidth && width === targetWidth) {
    const end = from + height * width * 4
    target.set(from === 0 && end === source.length ? source : source.subarray(from, end), to)
    return
  }
  for (let row = 0; row < height; row++) {
    target.set(source.subarray(from, from + width * 4), to)
    from += sourceWidth * 4
    to += targetWidth * 4
  }
}

export class ImageData {
  readonly data: Uint8ClampedArray
  readonly width: number
  readonly height: number
  readonly colorSpace = "srgb"
  constructor(width: number, height: number)
  /** Share the supplied RGBA8 view, including its byte offset. */
  constructor(data: Pixels, width: number, height?: number)
  constructor(input: number | Pixels, w: number, h?: number) {
    this.width = typeof input === "number" ? input : w
    this.height = typeof input === "number" ? w : (h ?? input.length / (4 * w))
    const length = size(this.width, this.height)
    if (!length) throw new RangeError("ImageData needs positive dimensions")
    if (typeof input === "number") this.data = new Uint8ClampedArray(length)
    else {
      checkPixels(input, length)
      this.data = isUint8ClampedArray(input)
        ? input
        : new Uint8ClampedArray(input.buffer, input.byteOffset, length)
    }
  }
}

export class Bitmap {
  width = 0
  height = 0
  version = 0
  pixels!: Uint8ClampedArray
  drawing!: Raster
  onResize?: () => void
  readonly owner: CanvasOwner
  readonly #changed?: () => void

  constructor(canvas: CanvasOwner, width: number, height: number, options: CanvasOptions) {
    this.owner = options.owner ?? canvas
    this.#changed = options.onChange
    this.resize(width, height)
    owners.set(canvas, this)
    if (options.owner) owners.set(options.owner, this)
  }
  resize(width: number, height: number) {
    const pixels = new Uint8ClampedArray(size(width, height))
    // Skia has positive dimensions. A zero-size HTML canvas still has a usable context.
    const drawing = pixels.length ? new Raster(width, height, pixels) : new Raster(1, 1)
    this.width = width
    this.height = height
    this.pixels = pixels
    this.drawing = drawing
    this.onResize?.()
  }
  changed() {
    this.version++
    this.#changed?.()
  }
  snapshot() {
    if (!this.pixels.length) throw new RangeError("The canvas has no pixels")
    return Image.fromRGBA(this.width, this.height, this.pixels)
  }
  copyTo<T extends ImageDataLike>(target: T) {
    const { width, height, data } = target
    if (width !== this.width || height !== this.height)
      throw new RangeError("Expected the same dimensions as the canvas")
    checkPixels(data, this.pixels.length)
    data.set(this.pixels)
    return target
  }
  read(x: number, y: number, width: number, height: number) {
    x = Math.trunc(x)
    y = Math.trunc(y)
    width = Math.trunc(width)
    height = Math.trunc(height)
    if (!Number.isFinite(x + y)) throw new RangeError("Expected finite pixel coordinates")
    if (width < 0) {
      x += width
      width = -width
    }
    if (height < 0) {
      y += height
      height = -height
    }
    const output = new ImageData(width, height)
    const left = Math.max(0, x),
      right = Math.min(this.width, x + width),
      top = Math.max(0, y),
      bottom = Math.min(this.height, y + height)
    if (right > left && bottom > top)
      copyRows(
        this.pixels,
        this.width,
        4 * (top * this.width + left),
        output.data,
        width,
        4 * ((top - y) * width + left - x),
        right - left,
        bottom - top,
      )
    return output
  }
  write(image: ImageDataLike, dx: number, dy: number, x = 0, y = 0, w = image.width, h = image.height) {
    if (![dx, dy, x, y, w, h].every(Number.isFinite) || !this.pixels.length) return
    const { width, height, data } = image
    checkPixels(data, size(width, height))
    dx = Math.trunc(dx)
    dy = Math.trunc(dy)
    x = Math.trunc(x)
    y = Math.trunc(y)
    w = Math.trunc(w)
    h = Math.trunc(h)
    if (w < 0) {
      x += w
      w = -w
    }
    if (h < 0) {
      y += h
      h = -h
    }
    const left = Math.max(0, x, -dx),
      right = Math.min(width, x + w, this.width - dx)
    const top = Math.max(0, y, -dy),
      bottom = Math.min(height, y + h, this.height - dy)
    if (right <= left || bottom <= top) return
    copyRows(
      data,
      width,
      4 * (top * width + left),
      this.pixels,
      this.width,
      4 * ((top + dy) * this.width + dx + left),
      right - left,
      bottom - top,
    )
    this.changed()
  }
}

export type ImageSource = Image | ImageDataLike | CanvasOwner
export function asImage(source: ImageSource): Image {
  if (source instanceof Image) return source
  const canvas = owners.get(source)
  if (canvas) return canvas.snapshot()
  if ("data" in source) return Image.fromImageData(source)
  throw new TypeError("Expected a canvas, Skia image or RGBA data")
}

/** Decode PNG bytes synchronously. */
export function loadImage(bytes: Uint8Array | ArrayBuffer) {
  return Image.fromEncoded(bytes)
}
