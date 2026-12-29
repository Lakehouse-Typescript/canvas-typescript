import type { ImageDataLike } from "skia-typescript"
import { Bitmap, ImageData, type CanvasOptions } from "./bitmap.js"
import { CanvasRenderingContext2D } from "./context.js"

export class Canvas {
  readonly #bitmap: Bitmap
  #context?: CanvasRenderingContext2D
  constructor(width = 300, height = 150, options: CanvasOptions = {}) {
    this.#bitmap = new Bitmap(this, width, height, options)
  }
  get width() {
    return this.#bitmap.width
  }
  set width(value: number) {
    this.resize(value, this.height)
  }
  get height() {
    return this.#bitmap.height
  }
  set height(value: number) {
    this.resize(this.width, value)
  }
  get version() {
    return this.#bitmap.version
  }
  resize(width: number, height: number) {
    this.#bitmap.resize(width, height)
    this.#bitmap.changed()
  }
  getContext(type: "2d", options?: object): CanvasRenderingContext2D
  getContext(type: string, options?: object): CanvasRenderingContext2D | null
  getContext(type: string, _options?: object) {
    if (type !== "2d") return null
    return (this.#context ??= new CanvasRenderingContext2D(this.#bitmap))
  }
  readPixels() {
    return this.#bitmap.pixels.slice()
  }
  /** Copy straight RGBA8 pixels into a fresh image or a reusable frame. */
  toImageData(): ImageData
  toImageData<T extends ImageDataLike>(target: T): T
  toImageData(target?: ImageDataLike) {
    if (!this.#bitmap.pixels.length) throw new RangeError("The canvas has no pixels")
    if (target === undefined) return new ImageData(this.readPixels(), this.width, this.height)
    return this.#bitmap.copyTo(target)
  }
  snapshot() {
    return this.#bitmap.snapshot()
  }
  toBuffer(type: "png" | "image/png" = "image/png") {
    if (type !== "png" && type !== "image/png") throw new TypeError("Expected image/png")
    return Buffer.from(this.snapshot().encodeToBytes())
  }
  toDataURL(_type = "image/png", _quality?: number) {
    return this.width && this.height
      ? "data:image/png;base64," + this.toBuffer().toString("base64")
      : "data:,"
  }
}

export function createCanvas(width = 300, height = 150, options?: CanvasOptions) {
  return new Canvas(width, height, options)
}
