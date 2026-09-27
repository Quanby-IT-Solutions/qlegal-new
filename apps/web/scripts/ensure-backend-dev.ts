import "dotenv/config"

/* eslint-disable no-console, no-restricted-properties */

import { spawn } from "node:child_process"
import { existsSync, mkdirSync, openSync } from "node:fs"
import { request as httpRequest } from "node:http"
import { request as httpsRequest } from "node:https"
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

/**
 * Uses `node:http` instead of `fetch` on purpose: undici keeps pooled sockets and worker
 * handles alive after the response, which trips libuv's `UV_HANDLE_CLOSING` assertion on
 * Windows when the script exits (`Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)`).
 * `agent: false` closes the socket immediately so the event loop drains on its own.
 */
function canReachBackend(timeoutMs = 1_000): Promise<boolean> {
	return new Promise(resolveReachable => {
		let settled = false
		const finish = (reachable: boolean) => {
			if (settled) return
			settled = true
			resolveReachable(reachable)
		}

		const url = new URL(healthUrl)
		const sendRequest = url.protocol === "https:" ? httpsRequest : httpRequest
		const req = sendRequest(
			url,
			{
				method: "GET",
				headers: { accept: "application/json" },
				agent: false,
				timeout: timeoutMs,
			},
			res => {
				const ok = res.statusCode !== undefined && res.statusCode >= 200 && res.statusCode < 300
				res.resume()
				res.on("end", () => finish(ok))
				res.on("error", () => finish(false))
			}
		)

		req.on("timeout", () => req.destroy())
		req.on("error", () => finish(false))
		req.end()
	})
}

async function waitForBackend(timeoutMs: number): Promise<boolean> {
	const startedAt = Date.now()
	while (Date.now() - startedAt < timeoutMs) {
		if (await canReachBackend()) return true
		await new Promise(resolveDelay => setTimeout(resolveDelay, 1_000))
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
		env: {
			...process.env,
			NODE_OPTIONS: [process.env.NODE_OPTIONS, "--max-http-header-size=131072"]
				.filter(Boolean)
				.join(" "),
		},
		stdio: ["ignore", out, out],
		windowsHide: true,
		shell: isWindows,
	})
	child.unref()
	console.log(`Started backend dev server for web proxy. Logs: ${logPath}`)
}

/**
 * Returns the exit code instead of calling `process.exit()`: a hard exit while sockets or
 * tsx's loader threads are still closing aborts the process on Windows (exit 0xC0000409).
 */
async function main(): Promise<number> {
	if (process.env.WEB_DEV_AUTOSTART_BACKEND === "false") {
		if (!(await canReachBackend())) {
			console.warn(
				`Backend is not reachable at ${backendOrigin}. Start apps/backend before using proxied API routes.`
			)
		}
		return 0
	}

	if (isRunningUnderTurbo()) return 0

	if (await canReachBackend()) {
		console.log(`Backend is reachable at ${backendOrigin}`)
		return 0
	}

	console.log(`Backend is not reachable at ${backendOrigin}; starting apps/backend...`)
	startBackend()

	// Nest --watch cold starts can exceed a minute on Windows (SWC + DI + module init).
	if (await waitForBackend(180_000)) {
		console.log(`Backend is ready at ${backendOrigin}`)
		return 0
	}

	console.error(
		`Backend did not become reachable at ${backendOrigin} within 180s. Check apps/web/.cache/backend-dev.log, or start it manually with \`pnpm -F @repo/backend dev\`, then rerun pnpm run dev.`
	)
	return 1
}

process.exitCode = await main()
