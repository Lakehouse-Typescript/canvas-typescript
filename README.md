# Canvas TypeScript

Draw a chart in Node.js with the Canvas 2D API and save it as a PNG. You can use Chart.js or draw paths, text and images directly. `skia-typescript` renders the pixels on the CPU, and `text-layout-typescript` shapes the text.

Node.js 20.17+ · [Quick start](#quick-start) · [Install from source](#install-from-source) · [Check label placement](#check-label-placement) · [Features](https://github.com/Lakehouse-Typescript/canvas-typescript/blob/main/FEATURES.md) · [Ecosystem](https://github.com/Lakehouse-Typescript/lakehouse-ecosystem-docs) · [Apache 2.0](LICENSE)

![City bike trips by month, drawn with Chart.js and canvas-typescript](examples/chart.png)

<a id="local-setup"></a>

## Quick start

The [city bike chart](examples/chart.mjs) compares monthly rides across two years. Check out `canvas-typescript`, `skia-typescript` and `text-layout-typescript` side by side, then run these commands in `canvas-typescript`.

```sh
npm --prefix ../skia-typescript ci
npm --prefix ../skia-typescript run build
npm --prefix ../text-layout-typescript ci
npm --prefix ../text-layout-typescript run build
npm ci
npm test
npm run demo
```

Open `build/chart.png`. The `81k` marker above July shows the busiest month.

Both `npm ci` and `npm install` link built sibling packages automatically. If you build a sibling later or use `--ignore-scripts`, run `npm run link:local` in `canvas-typescript`.

To check the packaged library, run `npm run test:package`. It installs the archive in a temporary directory, checks the types in a strict ES module project and renders the chart again.

## Install from source

Clone [Skia](https://github.com/Lakehouse-Typescript/skia-typescript) and [Text Layout](https://github.com/Lakehouse-Typescript/text-layout-typescript) alongside `canvas-typescript`. From their parent directory, pack all three libraries and try them in a temporary app.

```sh
app=$(mktemp -d)
for repo in skia-typescript text-layout-typescript canvas-typescript; do
  (cd "$repo" && npm install && npm pack --silent --pack-destination "$app")
done
npm --prefix "$app" install "$app"/*.tgz
cd "$app"
node --input-type=module <<'JS'
import { createCanvas } from "canvas-typescript"

const canvas = createCanvas(1, 1)
const ctx = canvas.getContext("2d")
ctx.fillStyle = "#007d77"
ctx.fillRect(0, 0, 1, 1)
console.log([...canvas.readPixels()])
JS
```

The example prints `[ 0, 125, 119, 255 ]`, the RGBA values for one opaque teal pixel. For [CSS filters](#css-filters), clone [Filter Effects](https://github.com/Lakehouse-Typescript/filter-effects-typescript) alongside the others and add `filter-effects-typescript` before `canvas-typescript` in the loop.

## Draw a card

Save this as `card.mjs` in the repository root. Run `node card.mjs` to create `card.png` with a white title on a blue-green gradient.

```js
import { writeFile } from "node:fs/promises"
import { createCanvas } from "canvas-typescript"

const canvas = createCanvas(480, 180)
const ctx = canvas.getContext("2d")
const wash = ctx.createLinearGradient(0, 0, canvas.width, 0)
wash.addColorStop(0, "#104e61")
wash.addColorStop(1, "#00837d")
ctx.fillStyle = wash
ctx.beginPath()
ctx.roundRect(0, 0, 480, 180, 20)
ctx.fill()

ctx.font = "bold 36px sans-serif"
ctx.fillStyle = "white"
ctx.textAlign = "center"
ctx.textBaseline = "middle"
ctx.fillText("City bike trips", 240, 90)
await writeFile("card.png", canvas.toBuffer())
```

## Use Chart.js

[Chart.js in Node](https://www.chartjs.org/docs/latest/getting-started/using-from-node-js.html) accepts either a canvas or its 2D context. Save this as `trips.mjs` and run `node trips.mjs` to plot the May–July figures in `trips.png`. Save the PNG before calling `chart.destroy()`.

```js
import { writeFile } from "node:fs/promises"
import Chart from "chart.js/auto"
import { createCanvas } from "canvas-typescript"

const canvas = createCanvas(600, 320)
const chart = new Chart(canvas, {
  type: "bar",
  data: {
    labels: ["May", "June", "July"],
    datasets: [{ label: "Trips in thousands", data: [61, 73, 81], backgroundColor: "#007d77" }],
  },
  options: { responsive: false, animation: false },
})
try {
  await writeFile("trips.png", canvas.toBuffer())
} finally {
  chart.destroy()
}
```

Chart.js declares its input using DOM types. In TypeScript, import `type ChartItem` from `chart.js` and pass `canvas as unknown as ChartItem` to the constructor. The [full demo](examples/chart.mjs) includes a gradient, a custom legend and a marker for the peak month.

## Drawing surface

| Area   | Operations                                                                                                                                                                                                                                    |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paths  | Construct a `Path2D` from SVG path data or another path. Add lines, quadratic and cubic curves, tangent arcs, ellipses and rounded rectangles. Fill, stroke, clip and hit-test paths.                                                         |
| State  | Save and restore drawing state, change the transform with six numbers or a matrix object, and set line joins, caps and dashes. Angles use radians.                                                                                            |
| Paint  | Apply CSS named, hexadecimal, RGB and HSL colors, linear, radial and conic gradients, transformed image patterns, global alpha, composite modes, shadows and pixel blur.                                                                      |
| Text   | Use `measureText`, `fillText` and `strokeText` with alignment, baselines, direction, kerning, spacing and an optional maximum width. Font families resolve to bundled Liberation Sans in regular, italic, bold and bold italic.               |
| Images | Decode PNG bytes with `loadImage(bytes)`. Pass a Skia image, canvas, registered owner or RGBA image to `drawImage` for placement, scaling or cropping. Use smoothing for linear sampling or turn it off for nearest-neighbor sampling. |
| Pixels | Use `createImageData`, `getImageData` and `putImageData` for straight-alpha sRGB RGBA bytes. Reads outside the bitmap return transparent black. Writes accept a dirty rectangle in source pixels.                                             |

## CSS filters

The optional `filter-effects-typescript` dependency adds CSS color chains, opacity, drop shadows and blur to `ctx.filter`. To enable it locally, build `filter-effects-typescript` alongside this repository before running `npm run link:local`. Basic pixel blur is built in. The filter applies to each draw operation, and `save()` and `restore()` preserve it.

## Canvas lifecycle

`createCanvas(width, height, options)` defaults to 300 × 150 transparent pixels. Each canvas keeps one 2D context. Setting either dimension or calling `resize(width, height)` clears the bitmap, drawing state and current path. The bitmap accepts integer dimensions starting at zero up to 64 × 1024 × 1024 pixels in total.

- `readPixels()` returns an independent `Uint8ClampedArray` in row order.
- `snapshot()` returns an immutable Skia `Image` and `toBuffer()` returns PNG bytes. Both operations require positive width and height.
- `toDataURL()` returns a PNG data URL. Zero-area canvases keep a usable context and return `data:,`.
- `version` increases when the bitmap is drawn into, written to or resized. Use `options.onChange` to invalidate a cached render.

To embed a drawing surface in a DOM element, pass the element as `options.owner`. The context exposes that element through `ctx.canvas`, and other contexts can use the registered element as an image source. Forward element dimension changes to `canvas.resize(width, height)` to keep the backing bitmap in sync.

## Check label placement

Change a month label in the chart to a longer name and render it again. Use [Text Layout](https://github.com/Lakehouse-Typescript/text-layout-typescript) to measure the new label, then compare its width with the space between ticks.

## License

The source is licensed under [Apache 2.0](LICENSE). The bundled Liberation Sans faces use the [SIL Open Font License 1.1](fonts/OFL.txt).
