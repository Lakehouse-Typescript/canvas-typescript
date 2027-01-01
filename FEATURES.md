# Canvas TypeScript features

[Project overview](README.md) · [Quick start](README.md#quick-start)

Run `npm run demo` after setup to draw the [city bike chart](examples/chart.mjs). Open `build/chart.png` and compare the gradient, legend and peak month marker with the [sample image](examples/chart.png).

## Draw a scene

- [Draw a card](README.md#draw-a-card) with a rounded path, a linear gradient and centered text. Use `Path2D` to reuse SVG path data for painting, clipping and hit testing.
- Measure and draw labels with the bundled Liberation Sans faces. Choose a baseline, text direction, kerning and spacing for each label.
- Decode a PNG with `loadImage`, then crop or scale it with `drawImage`. Use [CSS filters](README.md#css-filters) for blur, color adjustments and shadows.
- Set `shadowOffsetX`, `shadowOffsetY` and `shadowBlur` in canvas pixels. A shape outside the canvas can cast a shadow into the visible area. A clip limits the final result.

For shadows and blur, allow room for the filter margins around the canvas. Each temporary bitmap supports up to 64 × 1024 × 1024 pixels, or 32 × 1024 × 1024 with the optional CSS filters. Canvas shadow offsets move the sampling area while keeping its size independent of the distance.

## Export the result

[Pass a canvas to Chart.js](README.md#use-chartjs), then call `toBuffer()` to save a PNG. Use `readPixels()` for a copy of the RGBA bytes or `snapshot()` for a Skia image. The [canvas lifecycle](README.md#canvas-lifecycle) explains how to track changes when caching renders.

## Exchange RGBA frames

Use `putImageData` for a byte-exact copy of a packed, top-to-bottom RGBA8 frame. It preserves straight alpha and the color bytes of transparent pixels. Use `drawImage` for scaling and compositing.

```ts
import { createCanvas } from "canvas-typescript"

const width = 200
const height = 120
const canvas = createCanvas(width, height)
const ctx = canvas.getContext("2d")
const frame = { width, height, data: new Uint8Array(width * height * 4) }
frame.data.set([24, 150, 88, 128])
ctx.putImageData(frame, 0, 0)
const still = canvas.toImageData()
ctx.fillRect(16, 12, 5, 5)
canvas.toImageData(frame)
```

`still` holds an independent image. Passing a frame to `toImageData` fills and returns that same object. Its dimensions must match the canvas. Reuse it after the consumer finishes reading each frame.

Both operations accept `Uint8Array` and `Uint8ClampedArray` views, including Node.js buffers. Use `new ImageData(bytes, width, height)` to share the supplied bytes through a clamped view. The view starts at the original byte offset.
