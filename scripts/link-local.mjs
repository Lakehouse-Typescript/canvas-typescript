import { access, lstat, readlink, realpath, symlink } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const peers = ["skia-typescript", "text-layout-typescript"]
const filters = "filter-effects-typescript"
if (
  await access(resolve(root, "..", filters, "dist/index.js")).then(
    () => true,
    () => false,
  )
)
  peers.push(filters)
for (const name of peers) {
  const source = await realpath(resolve(root, "..", name))
  await access(resolve(source, "dist/index.js"))
  const link = resolve(root, "node_modules", name)
  const current = await lstat(link).catch((e) => {
    if (e.code !== "ENOENT") throw e
  })
  if (current) {
    if (current.isSymbolicLink() && (await realpath(link)) === source) continue
    throw new Error("A different package already exists at " + link)
  }
  await symlink(source, link, process.platform === "win32" ? "junction" : "dir")
  console.log(name + " → " + (await readlink(link)))
}
