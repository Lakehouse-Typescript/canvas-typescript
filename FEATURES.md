# Canvas TypeScript features

Follow the [local setup](README.md#quick-start) and run `npm run demo`. The [city bike example](examples/chart.mjs) draws a monthly chart with a gradient, a custom legend and a marker for the peak month. Compare `build/chart.png` with the [sample image](examples/chart.png).

## Draw a scene

- [Draw a card](README.md#draw-a-card) with a rounded path, a linear gradient and centered text. Use `Path2D` to reuse SVG path data for painting, clipping and hit testing.
- Measure and draw labels with the bundled Liberation Sans faces. Choose a baseline, text direction, kerning and spacing for each label.
- Decode a PNG with `loadImage`, then crop or scale it with `drawImage`. Use [CSS filters](README.md#css-filters) for blur, color adjustments and shadows.

## Export the result

[Pass a canvas to Chart.js](README.md#use-chartjs), then call `toBuffer()` to save a PNG. Use `readPixels()` for a copy of the RGBA bytes or `snapshot()` for a Skia image. The [canvas lifecycle](README.md#canvas-lifecycle) explains how to track changes when caching renders.
