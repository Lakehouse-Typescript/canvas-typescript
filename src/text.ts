import { readFileSync } from "node:fs"
import { Matrix, Path } from "skia-typescript"
import { TextLayout } from "text-layout-typescript"

export interface TextMetrics {
  width: number
  actualBoundingBoxLeft: number
  actualBoundingBoxRight: number
  actualBoundingBoxAscent: number
  actualBoundingBoxDescent: number
  fontBoundingBoxAscent: number
  fontBoundingBoxDescent: number
  emHeightAscent: number
  emHeightDescent: number
  alphabeticBaseline: number
  hangingBaseline: number
  ideographicBaseline: number
}
export interface TextState {
  font: string
  textAlign: "start" | "end" | "center" | "left" | "right"
  textBaseline: "alphabetic" | "bottom" | "top" | "middle" | "hanging" | "ideographic"
  direction: "inherit" | "ltr" | "rtl"
  fontKerning: "auto" | "normal" | "none"
  letterSpacing: string
  wordSpacing: string
}
let engine: TextLayout | undefined
function fonts() {
  return (engine ??= new TextLayout(
    ["Regular", "Bold", "Italic", "BoldItalic"].map((id) => ({
      id,
      data: readFileSync(new URL("../fonts/LiberationSans-" + id + ".ttf", import.meta.url)),
    })),
  ))
}

export function fontSpec(input: string) {
  const match = /^(.*?)(\d*\.?\d+)(px|pt|em|rem|%)\s*(?:\/\s*\S+\s*)?\s+(.+)$/i.exec(input.trim())
  if (!match) return
  const prefix = match[1]
  const bold = /\b(bold(?:er)?|[6-9]00)\b/i.test(prefix)
  const italic = /\b(italic|oblique)\b/i.test(prefix)
  const unit = match[3].toLowerCase()
  const fontSize = Number(match[2]) * (unit === "pt" ? 4 / 3 : unit === "%" ? 0.16 : unit === "px" ? 1 : 16)
  if (!Number.isFinite(fontSize) || fontSize <= 0) return
  const fontId = (bold ? "Bold" : "") + (italic ? "Italic" : "") || "Regular"
  return { fontSize, fontId }
}

export function shape(text: string, state: TextState) {
  const { fontId, fontSize } = fontSpec(state.font)!
  const engine = fonts()
  const spacing = (value: string) => parseFloat(value) * (value.endsWith("em") ? fontSize : 1)
  const rtl = state.direction === "rtl"
  const style = {
    fontId,
    fontSize,
    direction: rtl ? ("rtl" as const) : ("ltr" as const),
    letterSpacing: spacing(state.letterSpacing),
    wordSpacing: spacing(state.wordSpacing),
    features: state.fontKerning === "none" ? { kern: false } : undefined,
  }
  const runs = engine.shape(String(text).replace(/[\t\n\f\r]/g, " "), style)
  const { ascent, descent } = engine.metrics(style)
  const width = runs.reduce((sum, run) => sum + run.width, 0)
  const align = state.textAlign
  const left =
    align === "center" ? -width / 2 : align === "right" || align === (rtl ? "start" : "end") ? -width : 0
  const baseline = {
    alphabetic: 0,
    top: ascent,
    bottom: -descent,
    middle: (ascent - descent) / 2,
    hanging: 0.8 * ascent,
    ideographic: -descent,
  }[state.textBaseline]
  const path = new Path()
  engine.tracePath(runs, path, left, baseline)
  return { path, width, baseline, ascent, descent }
}

export function metrics(text: string, state: TextState): TextMetrics {
  const { path, width, baseline, ascent, descent } = shape(text, state)
  const bounds = path.computeTightBounds()
  return {
    width,
    actualBoundingBoxLeft: -bounds.left,
    actualBoundingBoxRight: bounds.right,
    actualBoundingBoxAscent: -bounds.top,
    actualBoundingBoxDescent: bounds.bottom,
    fontBoundingBoxAscent: ascent - baseline,
    fontBoundingBoxDescent: descent + baseline,
    emHeightAscent: ascent - baseline,
    emHeightDescent: descent + baseline,
    alphabeticBaseline: -baseline,
    hangingBaseline: ascent * 0.8 - baseline,
    ideographicBaseline: -descent - baseline,
  }
}
export function textPath(text: string, state: TextState, x: number, y: number, maxWidth: number) {
  const { path, width } = shape(text, state)
  return path.transform(new Matrix(width > maxWidth ? maxWidth / width : 1, 0, 0, 1, x, y))
}
