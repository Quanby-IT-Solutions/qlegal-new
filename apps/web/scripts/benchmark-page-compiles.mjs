import { spawn } from "node:child_process"
import path from "node:path"
import { setTimeout as delay } from "node:timers/promises"

const port = Number(process.env.BENCH_PORT ?? 3011)
const bundler = process.env.BENCH_BUNDLER === "turbopack" ? "turbopack" : "webpack"
const repoRoot = path.resolve(import.meta.dirname, "../../..")
const baseUrl = `http://127.0.0.1:${port}`
const routes = [
	"/",
	"/recordings",
	"/login",
	"/register",
	"/dashboard",
	"/admin",
	"/appointments/x/meeting",
]

const logs = []

function appendLogs(chunk, output) {
	const text = chunk.toString()
	output.write(text)
	logs.push(...text.split("\n").filter(Boolean))
}

function startServer() {
	const bundlerFlag = bundler === "turbopack" ? "--turbopack" : "--webpack"
	const child = spawn(
		"pnpm",
		["--filter", "@repo/web", "exec", "next", "dev", bundlerFlag, "-p", String(port)],
		{
			cwd: repoRoot,
			env: process.env,
			stdio: ["ignore", "pipe", "pipe"],
		}
	)

	child.stdout.on("data", chunk => appendLogs(chunk, process.stdout))
	child.stderr.on("data", chunk => appendLogs(chunk, process.stderr))

	return child
}

function waitForReady(child) {
	return new Promise((resolve, reject) => {
		let ready = false
		const timeout = setTimeout(() => {
			reject(new Error(`Next dev server did not become ready at ${baseUrl}`))
		}, 30_000)

		function cleanup() {
			clearTimeout(timeout)
			child.stdout.off("data", onData)
			child.stderr.off("data", onData)
			child.off("exit", onExit)
			child.off("error", onError)
		}

		function onData(chunk) {
			if (!chunk.toString().includes("Ready in")) return
			ready = true
			cleanup()
			resolve()
		}

		function onExit(code, signal) {
			if (ready) return
			cleanup()
			reject(
				new Error(
					`Next dev server exited before ready: code=${code} signal=${signal}. Stop any running apps/web dev server before benchmarking because Next uses a single .next/dev lock.`
				)
			)
		}

		function onError(error) {
			cleanup()
			reject(error)
		}

		child.stdout.on("data", onData)
		child.stderr.on("data", onData)
		child.on("exit", onExit)
		child.on("error", onError)
	})
}

async function requestRoute(route) {
	const started = performance.now()
	const response = await fetch(`${baseUrl}${route}`, { redirect: "manual" })
	await response.arrayBuffer()
	const seconds = (performance.now() - started) / 1000

	return {
		route,
		status: response.status,
		seconds: Number(seconds.toFixed(3)),
	}
}

function compileSecondsFromLogLine(line) {
	const match = line.match(/\(compile: ([0-9.]+)(ms|s)/)
	if (!match) return null

	const value = Number(match[1])
	return match[2] === "ms" ? Number((value / 1000).toFixed(3)) : value
}

function findCompileSeconds(route) {
	const methods = [`GET ${route} `, `HEAD ${route} `]

	for (const line of logs.slice().reverse()) {
		if (!methods.some(method => line.includes(method))) continue

		return compileSecondsFromLogLine(line)
	}

	return null
}

async function stopServer(child) {
	if (child.exitCode !== null || child.signalCode !== null) return

	child.kill("SIGINT")

	for (let i = 0; i < 20; i += 1) {
		if (child.exitCode !== null || child.signalCode !== null) return
		await delay(100)
	}

	child.kill("SIGTERM")
}

const server = startServer()

try {
	await waitForReady(server)

	const results = []
	for (const route of routes) {
		const result = await requestRoute(route)
		await delay(250)
		results.push({ ...result, compileSeconds: findCompileSeconds(route) })
	}

	console.log("\nPAGE_COMPILE_BENCHMARK")
	console.log(JSON.stringify({ bundler }))
	for (const result of results) {
		console.log(JSON.stringify(result))
	}
} finally {
	await stopServer(server)
}
