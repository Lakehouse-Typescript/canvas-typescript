import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { copyFile, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { loadImage } from "canvas-typescript"

const root = fileURLToPath(new URL("../", import.meta.url))
const consumer = await mkdtemp(join(tmpdir(), "canvas-typescript-"))
const npm = process.platform === "win32" ? "npm.cmd" : "npm"
try {
  const [tarball] = JSON.parse(
    execFileSync(npm, ["pack", "--ignore-scripts", "--json", "--pack-destination", consumer], {
      cwd: root,
      encoding: "utf8",
    }),
  )
  const files = tarball.files.map((f) => f.path)
  for (const path of [
    "README.md",
    "LICENSE",
    "dist/index.js",
    "dist/index.d.ts",
    "examples/chart.mjs",
    "examples/chart.png",
    "fonts/OFL.txt",
    ...["Regular", "Bold", "Italic", "BoldItalic"].map((id) => "fonts/LiberationSans-" + id + ".ttf"),
  ]) {
    assert.ok(files.includes(path), "Missing packed file " + path)
  }
  assert.ok(files.every((f) => f !== ".npmrc" && !f.startsWith("node_modules/") && !f.startsWith("test/")))
  assert.deepEqual(tarball.name, "canvas-typescript")
  await writeFile(join(consumer, "package.json"), JSON.stringify({ private: true, type: "module" }))
  execFileSync(
    npm,
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--legacy-peer-deps",
      "--no-audit",
      "--no-fund",
      "./" + tarball.filename,
    ],
    { cwd: consumer, stdio: "inherit" },
  )
  const modules = join(consumer, "node_modules")
  for (const name of ["skia-typescript", "text-layout-typescript", "chart.js", "@types"]) {
    const path = await realpath(join(root, "node_modules", name))
    await symlink(path, join(modules, name), process.platform === "win32" ? "junction" : "dir")
  }
  await copyFile(join(root, "test/api.ts"), join(consumer, "api.ts"))
  execFileSync(
    process.execPath,
    [
      join(root, "node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--target",
      "ES2023",
      "--module",
      "NodeNext",
      "--types",
      "node",
      "--lib",
      "ES2023,DOM,DOM.Iterable",
      "api.ts",
    ],
    { cwd: consumer, stdio: "inherit" },
  )
  const examples = join(modules, "canvas-typescript/examples")
  execFileSync(process.execPath, [join(examples, "chart.mjs"), "chart.png"], {
    cwd: consumer,
    stdio: "inherit",
  })
  const png = await readFile(join(consumer, "chart.png"))
  // The preview may have been compressed by a different version of the Skia peer.
  const preview = loadImage(await readFile(join(examples, "chart.png")))
  const chart = loadImage(png)
  assert.equal(chart.width, preview.width)
  assert.equal(chart.height, preview.height)
  assert.deepEqual(
    chart.readPixels(),
    preview.readPixels(),
    "Generated chart differs from the packaged preview",
  )
  assert.ok(png.equals(chart.encodeToBytes()), "PNG encoding is inconsistent for the same pixels")
  console.log("Packed canvas-typescript passed the strict TypeScript and Chart.js checks.")
} finally {
  await rm(consumer, { recursive: true, force: true })
}
