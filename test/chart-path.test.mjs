import assert from "node:assert/strict"
import test from "node:test"
import { createCanvas, Path2D } from "canvas-typescript"

test("the optional Path2D fast path and high-DPI resizes use the original context", async () => {
  const old = globalThis.Path2D
  let paths = 0
  globalThis.Path2D = class extends Path2D {
    constructor() {
      super()
      paths++
    }
  }
  const canvas = createCanvas(240, 120)
  const ctx = canvas.getContext("2d")
  let chart
  try {
    // Chart.js detects Path2D once when the module loads.
    const { default: Chart } = await import("chart.js/auto")
    chart = new Chart(canvas, {
      type: "line",
      data: { labels: ["A", "B", "C"], datasets: [{ data: [2, 5, 1] }] },
      options: { devicePixelRatio: 2, responsive: false, animation: false },
    })
    assert.deepEqual([canvas.width, canvas.height], [480, 240])
    assert.equal(ctx.getTransform().a, 2)
    assert.ok(paths > 0)
    chart.resize(320, 160)
    assert.equal(chart.ctx, ctx)
    assert.equal(canvas.width, 640)
    assert.ok(canvas.readPixels().some(Boolean))
  } finally {
    chart?.destroy()
    if (old === undefined) delete globalThis.Path2D
    else globalThis.Path2D = old
  }
})
