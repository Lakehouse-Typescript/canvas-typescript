// Run `npm run demo` from the repository root.

import { mkdir, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import Chart from "chart.js/auto"
import { createCanvas } from "canvas-typescript"

const output = process.argv[2]
  ? resolve(process.argv[2])
  : fileURLToPath(new URL("../build/chart.png", import.meta.url))
const canvas = createCanvas(960, 500)
const ctx = canvas.getContext("2d")
const ink = "#163749",
  teal = "#007d77",
  muted = "#536b76",
  orange = "#db7548"
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const rides = [29, 32, 41, 46, 61, 73, 81, 76, 69, 55, 47, 39]
const prior = [24, 26, 33, 41, 47, 60, 64, 62, 53, 46, 38, 35]
const wash = ctx.createLinearGradient(0, 135, 0, 440)
wash.addColorStop(0, "rgba(0, 140, 130, .24)")
wash.addColorStop(1, "rgba(0, 140, 130, .01)")

const frame = {
  id: "frame",
  beforeDraw() {
    ctx.save()
    ctx.fillStyle = "#f9fbfa"
    ctx.fillRect(0, 0, 960, 500)
    ctx.fillStyle = ink
    ctx.font = "bold 32px sans-serif"
    ctx.textBaseline = "alphabetic"
    ctx.fillText("City bike trips", 50, 62)
    ctx.fillStyle = muted
    ctx.font = "16px sans-serif"
    ctx.fillText("Monthly rides in thousands", 50, 93)
    for (const [x, label, color] of [
      [683, "This year", teal],
      [813, "Last year", orange],
    ]) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, 69, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = "bold 15px sans-serif"
      ctx.fillStyle = ink
      ctx.fillText(label, x + 15, 74)
    }
    ctx.restore()
  },
  afterDatasetsDraw(chart) {
    const peak = chart.getDatasetMeta(0).data[6]
    ctx.save()
    ctx.fillStyle = teal
    ctx.beginPath()
    ctx.roundRect(peak.x - 29, peak.y - 47, 58, 30, 8)
    ctx.fill()
    ctx.font = "bold 15px sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillStyle = "white"
    ctx.fillText("81k", peak.x, peak.y - 32)
    ctx.restore()
  },
}

const chart = new Chart(canvas, {
  type: "line",
  plugins: [frame],
  data: {
    labels: months,
    datasets: [
      {
        label: "This year",
        data: rides,
        borderColor: teal,
        backgroundColor: wash,
        fill: true,
        borderWidth: 3,
        pointRadius: 4,
        pointBackgroundColor: "#f9fbfa",
        pointBorderWidth: 2.5,
        tension: 0.32,
      },
      {
        label: "Last year",
        data: prior,
        borderColor: orange,
        borderWidth: 2.5,
        pointRadius: 0,
        borderDash: [7, 6],
        tension: 0.32,
      },
    ],
  },
  options: {
    responsive: false,
    animation: false,
    layout: { padding: { left: 40, right: 56, top: 143, bottom: 30 } },
    font: { family: "sans-serif", size: 14 },
    color: muted,
    plugins: { legend: { display: false }, tooltip: { enabled: false } },
    scales: {
      x: { border: { display: false }, grid: { display: false }, ticks: { padding: 12 } },
      y: {
        min: 0,
        max: 90,
        border: { display: false },
        grid: { color: "#d9e4e3", drawTicks: false },
        ticks: { stepSize: 15, padding: 13 },
      },
    },
  },
})
try {
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, canvas.toBuffer())
  console.log(output)
} finally {
  chart.destroy()
}
