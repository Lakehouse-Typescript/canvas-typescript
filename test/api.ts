import Chart from "chart.js/auto"
import type { ChartItem } from "chart.js"
import {
  Canvas,
  createCanvas,
  Path2D,
  ImageData,
  loadImage,
  type CanvasRenderingContext2D,
  type TextMetrics,
} from "canvas-typescript"

const canvas: Canvas = createCanvas(320, 180)
const ctx: CanvasRenderingContext2D = canvas.getContext("2d")
const custom = new Path2D("M0 0 L10 10 L10 0 Z")
ctx.save()
ctx.fillStyle = ctx.createLinearGradient(0, 0, 10, 10)
ctx.fill(custom, "evenodd")
ctx.clip(custom)
ctx.stroke(custom)
ctx.restore()
const metrics: TextMetrics = ctx.measureText("Test")
ctx.fillText("Test", metrics.width, 24)
const pixels: ImageData = ctx.getImageData(0, 0, 10, 10)
ctx.putImageData(pixels, 20, 20)
ctx.drawImage(loadImage(canvas.toBuffer()), 0, 0)
ctx.drawImage(canvas, 0, 0, 10, 10, 0, 0, 20, 20)
ctx.setTransform(ctx.getTransform())
const chart = new Chart(canvas as unknown as ChartItem, {
  type: "bar",
  data: { labels: ["A"], datasets: [{ data: [1] }] },
})
chart.destroy()

const rgba = new Uint8Array(canvas.width * canvas.height * 4)
const frame = new ImageData(rgba, canvas.width)
ctx.putImageData(frame, 0, 0)
const captured: ImageData = canvas.toImageData()
const reusable = { width: canvas.width, height: canvas.height, data: rgba, pts: 0 }
const sameFrame: typeof reusable = canvas.toImageData(reusable)
ctx.putImageData(sameFrame, 0, 0)
ctx.putImageData(captured, 0, 0)
