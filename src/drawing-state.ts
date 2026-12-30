import type { StrokeCap, StrokeJoin } from "skia-typescript"
import type { Filter } from "./filter.js"
import { blends, type CanvasStyle } from "./styles.js"
import type { TextState } from "./text.js"

export type CompositeOperation = keyof typeof blends
export interface State extends TextState {
  fillStyle: CanvasStyle
  strokeStyle: CanvasStyle
  lineWidth: number
  lineCap: StrokeCap
  lineJoin: StrokeJoin
  miterLimit: number
  dash: number[]
  lineDashOffset: number
  globalAlpha: number
  globalCompositeOperation: CompositeOperation
  imageSmoothingEnabled: boolean
  imageSmoothingQuality: "low" | "medium" | "high"
  shadowBlur: number
  shadowColor: string
  shadowOffsetX: number
  shadowOffsetY: number
  filter: string
  effects?: Filter
}
export function defaults(): State {
  return {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    miterLimit: 10,
    dash: [],
    lineDashOffset: 0,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "low",
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    direction: "inherit",
    fontKerning: "auto",
    letterSpacing: "0px",
    wordSpacing: "0px",
    shadowBlur: 0,
    shadowColor: "rgba(0, 0, 0, 0)",
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    filter: "none",
  }
}
// In these modes transparent source pixels outside a shape affect the destination.
export const isolated = new Set(["src", "srcIn", "srcOut", "dstIn", "dstATop"])
