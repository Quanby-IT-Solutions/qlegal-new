import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const ext = process.platform === "win32" ? ".exe" : ""
const venvUvicorn = join(root, ".venv", process.platform === "win32" ? "Scripts" : "bin", `uvicorn${ext}`)

const bin = existsSync(venvUvicorn) ? venvUvicorn : "uvicorn"

const child = spawn(bin, process.argv.slice(2), {
	stdio: "inherit",
	env: process.env,
})

child.on("close", code => process.exit(code ?? 1))
child.on("error", err => {
	console.error(`Failed to start ${bin}: ${err.message}`)
	process.exit(1)
})
