import { createRequire } from "node:module"

export interface Filter {
  readonly outsets: { left: number; right: number; top: number; bottom: number }
  applyInPlace(image: { width: number; height: number; data: Uint8ClampedArray }): void
}
interface Library {
  parseFilter(value: string, context: { length: (token: string) => number }): Filter
}
const require = createRequire(import.meta.url)
let library: Library | undefined | null
export function parseFilter(value: string, fontSize: number): Filter | undefined {
  if (library === undefined) {
    try {
      require.resolve("filter-effects-typescript")
    } catch {
      library = null
    }
    if (library === undefined) library = require("filter-effects-typescript") as Library
  }
  return library?.parseFilter(value, {
    length: (token) => {
      const m = /^([-+]?(?:\d*\.)?\d+)(em|rem)$/.exec(token)
      return m ? Number(m[1]) * (m[2] === "em" ? fontSize : 16) : NaN
    },
  })
}
