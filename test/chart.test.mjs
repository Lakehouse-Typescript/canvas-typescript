import assert from "node:assert/strict"
import test from "node:test"
import Chart from "chart.js/auto"
import { createCanvas, loadImage } from "canvas-typescript"

for (const type of ["bar", "line", "pie", "doughnut", "radar", "polarArea"]) {
  test("Chart.js renders and updates a " + type + " chart through its standard Node platform", () => {
    const canvas = createCanvas(360, 240)
    const ctx = canvas.getContext("2d")
    const chart = new Chart(type === "line" ? ctx : canvas, {
      type,
      data: {
        labels: ["North", "East", "South", "West"],
        datasets: [
          {
            label: "Distance",
            data: [18, 26, 13, 21],
            backgroundColor: "#008c81",
            borderColor: "#195274",
            tension: 0.3,
            borderWidth: 2,
            borderRadius: 4,
          },
        ],
      },
      options: { responsive: false, animation: false },
    })
    try {
      assert.equal(chart.canvas, canvas)
      assert.equal(chart.ctx, ctx)
      assert.equal(chart.getDatasetMeta(0).data.length, 4)
      const image = loadImage(canvas.toBuffer())
      assert.deepEqual([image.width, image.height], [360, 240])
      const pixels = image.readPixels()
      let ink = 0,
        filled = 0
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i + 3]) {
          ink++
          if (pixels[i] === 0 && pixels[i + 1] === 140 && pixels[i + 2] === 129) filled++
        }
      assert.ok(ink > 1000)
      assert.ok(filled > 5)
      assert.equal(chart.toBase64Image(), canvas.toDataURL())
      chart.data.datasets[0].data[0] = 5
      chart.update("none")
      assert.notDeepEqual(canvas.readPixels(), pixels)
    } finally {
      chart.destroy()
    }
    assert.equal(Chart.getChart(canvas), undefined)
  })
}
