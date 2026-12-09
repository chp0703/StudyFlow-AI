import fs from "node:fs"
import path from "node:path"
import { defineConfig, type Plugin } from "vite"

import react from "@vitejs/plugin-react"

import tailwindcss from "@tailwindcss/vite"

const VIRTUAL_PORTRAITS_ID = "virtual:team-portraits"
const RESOLVED_PORTRAITS_ID = `\0${VIRTUAL_PORTRAITS_ID}`

function teamPortraitsPlugin(): Plugin {
  const teamDir = path.resolve(__dirname, "public/team")
  let baseUrl = "/"
  let isDev = false

  function scanPortraits(): Record<string, string> {
    const manifest: Record<string, string> = {}
    if (!fs.existsSync(teamDir)) return manifest
    for (const file of fs.readdirSync(teamDir)) {
      if (!file.endsWith(".webp")) continue
      const slug = file.slice(0, -".webp".length)
      const fullPath = path.join(teamDir, file)
      const stat = fs.statSync(fullPath)
      if (!stat.isFile() || stat.size === 0) continue
      const url = `${baseUrl}team/${file}`
      manifest[slug] = isDev ? `${url}?v=${Math.round(stat.mtimeMs)}` : url
    }
    return manifest
  }

  return {
    name: "studyflow-team-portraits",
    configResolved(config) {
      baseUrl = config.base.endsWith("/") ? config.base : `${config.base}/`
      isDev = config.command === "serve"
    },
    resolveId(id) {
      if (id === VIRTUAL_PORTRAITS_ID) return RESOLVED_PORTRAITS_ID
    },
    load(id) {
      if (id === RESOLVED_PORTRAITS_ID) {
        return `export default ${JSON.stringify(scanPortraits())};`
      }
    },
    configureServer(server) {
      server.watcher.add(teamDir)
      const refresh = (filePath: string) => {
        if (!filePath.startsWith(teamDir) || !filePath.endsWith(".webp")) return
        const mod = server.moduleGraph.getModuleById(RESOLVED_PORTRAITS_ID)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: "full-reload" })
      }
      server.watcher.on("add", refresh)
      server.watcher.on("change", refresh)
      server.watcher.on("unlink", refresh)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), teamPortraitsPlugin()],

  // Keep optimized dependencies local to this checkout, even with a shared node_modules.
  cacheDir: ".vite",

  server: { port: Number(process.env.PORT) || 5173 },

  preview: { port: Number(process.env.PORT) || 4173 },
})
