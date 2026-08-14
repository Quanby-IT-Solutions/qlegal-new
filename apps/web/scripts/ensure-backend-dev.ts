import "dotenv/config"

/* eslint-disable no-console, no-restricted-properties */

import { spawn } from "node:child_process"
import { existsSync, mkdirSync, openSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const scriptDir = dirname(fileURLToPath(import.meta.url))
const webDir = resolve(scriptDir, "..")
const repoRoot = resolve(webDir, "../..")
const backendDir = resolve(repoRoot, "apps/backend")
const defaultBackendOrigin = "http://127.0.0.1:3080"
const backendOrigin = (process.env.BACKEND_PROXY_ORIGIN ?? defaultBackendOrigin).replace(/\/$/, "")
const healthUrl = `${backendOrigin}/api/v1/health/ready`
const isWindows = process.platform === "win32"
const pnpmBin = isWindows ? "pnpm.cmd" : "pnpm"

function isRunningUnderTurbo(): boolean {
	return Object.keys(process.env).some(key => key.startsWith("TURBO_"))
}

async function canReachBackend(timeoutMs = 1_000): Promise<boolean> {
	try {
		const response = await fetch(healthUrl, {
			headers: { accept: "application/json" },
			signal: AbortSignal.timeout(timeoutMs),
		})
		return response.ok
	} catch {
		return false
	}
}

async function waitForBackend(timeoutMs: number): Promise<boolean> {
	const startedAt = Date.now()
	while (Date.now() - startedAt < timeoutMs) {
		if (await canReachBackend()) return true
		await new Promise(resolve => setTimeout(resolve, 1_000))
	}
	return false
}

function startBackend(): void {
	const cacheDir = resolve(webDir, ".cache")
	if (!existsSync(cacheDir)) mkdirSync(cacheDir, { recursive: true })
	const logPath = resolve(cacheDir, "backend-dev.log")
	const out = openSync(logPath, "a")
	// Windows: Node refuses to spawn `.cmd` without `shell: true` (CVE-2024-27980 → EINVAL).
	// Args are fixed literals here, so shell mode is safe.
	const child = spawn(pnpmBin, ["run", "dev"], {
		cwd: backendDir,
		detached: true,
		env: process.env,
		stdio: ["ignore", out, out],
		windowsHide: true,
		shell: isWindows,
	})
	child.unref()
	console.log(`Started backend dev server for web proxy. Logs: ${logPath}`)
}

if (process.env.WEB_DEV_AUTOSTART_BACKEND === "false") {
	if (!(await canReachBackend())) {
		console.warn(
			`Backend is not reachable at ${backendOrigin}. Start apps/backend before using proxied API routes.`
		)
	}
	process.exit(0)
}

if (isRunningUnderTurbo()) {
	process.exit(0)
}

if (await canReachBackend()) {
	console.log(`Backend is reachable at ${backendOrigin}`)
	process.exit(0)
}

console.log(`Backend is not reachable at ${backendOrigin}; starting apps/backend...`)
startBackend()

if (await waitForBackend(45_000)) {
	console.log(`Backend is ready at ${backendOrigin}`)
	process.exit(0)
}

console.error(
	`Backend did not become reachable at ${backendOrigin}. Check apps/web/.cache/backend-dev.log, then rerun pnpm run dev.`
)
process.exit(1)
