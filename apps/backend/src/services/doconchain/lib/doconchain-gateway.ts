import { AsyncLocalStorage } from "node:async_hooks"
import { Logger } from "@nestjs/common"
import type Redis from "ioredis"

import { env } from "@/config/env.config"

import { isDoconchainThrottleResponse, parseRetryAfterSec } from "./doconchain-rate-limited-error"

/**
 * Single choke point for DocOnChain API traffic. Production DocOnChain allows 10 requests per
 * window across our whole deployment, so every call to the DocOnChain API host goes through
 * {@link doconchainFetch}.
 *
 * - `observe` (default): plain fetch + one log line per call, and a warning whenever the rolling
 *   minute exceeds the budget. No behavior change.
 * - `enforce`: each call takes a slot from a shared sliding-window budget (Redis when available,
 *   process memory otherwise). Callers wait briefly for a slot; background work stops short of the
 *   full budget so headroom stays free for users. A DocOnChain 429 pauses every caller until its
 *   `Retry-After`. A held call gets a synthetic 429, which existing 429 handling already covers.
 * - `off`: plain fetch.
 *
 * Requests to other hosts (S3 / CDN PDF links) pass straight through and are not counted.
 */

export type DoconchainPriority = "interactive" | "background"

const log = new Logger("DoconchainGateway")

const WINDOW_MS = 60_000
const DEFAULT_BUDGET_PER_MIN = 8
/** Slots kept free for user actions — background work stops below the full budget. */
const INTERACTIVE_RESERVE = 2
/** A user action waits this long for a slot before getting the "busy" response. */
const INTERACTIVE_MAX_WAIT_MS = 20_000
/** Background work (archive after `project.completed`, auto-join) waits briefly too; no user is blocked. */
const BACKGROUND_MAX_WAIT_MS = 10_000
const SLOT_POLL_MS = 500
const DEFAULT_PAUSE_SEC = 60

const REDIS_WINDOW_KEY = "dc:gw:window"
const REDIS_PAUSE_KEY = "dc:gw:pause-until"

const TAKE_SLOT_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count >= limit then
  return -1
end
redis.call('ZADD', key, now, ARGV[4])
redis.call('PEXPIRE', key, window)
return count + 1
`

const priorityContext = new AsyncLocalStorage<DoconchainPriority>()

let redis: Redis | null = null
let redisFailureLogged = false
let memoryHits: number[] = []
let memoryPausedUntil = 0

/** Wire the shared Redis client (called once from {@link DoconchainModule}). */
export function configureDoconchainGateway(opts: { redis: Redis | null }): void {
	redis = opts.redis
}

/** Run DocOnChain calls made inside `fn` as background work (leaves headroom for user actions). */
export function runAsDoconchainBackground<T>(fn: () => Promise<T>): Promise<T> {
	return priorityContext.run("background", fn)
}

/** Test hook: forget process-local budget and pause state. */
export function resetDoconchainGatewayForTests(): void {
	memoryHits = []
	memoryPausedUntil = 0
	redis = null
	redisFailureLogged = false
}

function gatewayMode(): "off" | "observe" | "enforce" {
	return env.DOCONCHAIN_GATEWAY_MODE ?? "observe"
}

function budgetPerMinute(priority: DoconchainPriority): number {
	const budget = env.DOCONCHAIN_RATE_BUDGET_PER_MIN ?? DEFAULT_BUDGET_PER_MIN
	return priority === "background" ? Math.max(1, budget - INTERACTIVE_RESERVE) : budget
}

function isDoconchainApiUrl(url: URL): boolean {
	const base = env.DOCONCHAIN_API_URL?.trim()
	if (!base) return false
	try {
		return new URL(base).host === url.host
	} catch {
		return false
	}
}

function onRedisError(err: unknown): void {
	if (redisFailureLogged) return
	redisFailureLogged = true
	log.warn(
		`[DC-GW] Redis unavailable; using this process's budget only: ${
			err instanceof Error ? err.message : String(err)
		}`
	)
}

async function pausedForMs(now: number): Promise<number> {
	let until = memoryPausedUntil
	if (redis) {
		try {
			until = Math.max(until, Number((await redis.get(REDIS_PAUSE_KEY)) ?? 0))
		} catch (err) {
			onRedisError(err)
		}
	}
	return Math.max(0, until - now)
}

async function pauseAll(seconds: number): Promise<void> {
	const until = Date.now() + seconds * 1000
	memoryPausedUntil = Math.max(memoryPausedUntil, until)
	if (!redis) return
	try {
		await redis.set(REDIS_PAUSE_KEY, String(until), "PX", seconds * 1000)
	} catch (err) {
		onRedisError(err)
	}
}

/** Take one budget slot. Returns the slot's position in the window, or null when full. */
async function takeSlot(limit: number): Promise<number | null> {
	const now = Date.now()
	if (redis) {
		try {
			const result = Number(
				await redis.eval(
					TAKE_SLOT_LUA,
					1,
					REDIS_WINDOW_KEY,
					String(now),
					String(WINDOW_MS),
					String(limit),
					`${now}:${Math.random().toString(36).slice(2)}`
				)
			)
			return result < 0 ? null : result
		} catch (err) {
			onRedisError(err)
		}
	}
	memoryHits = memoryHits.filter(t => now - t < WINDOW_MS)
	if (memoryHits.length >= limit) return null
	memoryHits.push(now)
	return memoryHits.length
}

/** Observe mode: count calls in this process without holding anything. */
function recordObservedCall(): number {
	const now = Date.now()
	memoryHits = memoryHits.filter(t => now - t < WINDOW_MS)
	memoryHits.push(now)
	return memoryHits.length
}

function heldResponse(retryAfterSec: number, reason: string): Response {
	return new Response(
		JSON.stringify({
			errors: [{ message: `E_TOO_MANY_REQUESTS: Too many requests (${reason})` }],
		}),
		{
			status: 429,
			headers: {
				"Content-Type": "application/json",
				"Retry-After": String(retryAfterSec),
				"X-Qlegal-Doconchain-Gateway": "held",
			},
		}
	)
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function acquire(
	priority: DoconchainPriority
): Promise<{ ok: true; position: number } | { ok: false; retryAfterSec: number; reason: string }> {
	const limit = budgetPerMinute(priority)
	const deadline =
		Date.now() + (priority === "interactive" ? INTERACTIVE_MAX_WAIT_MS : BACKGROUND_MAX_WAIT_MS)
	for (;;) {
		const now = Date.now()
		const pausedMs = await pausedForMs(now)
		if (pausedMs > 0) {
			return { ok: false, retryAfterSec: Math.ceil(pausedMs / 1000), reason: "DocOnChain paused" }
		}
		const position = await takeSlot(limit)
		if (position !== null) return { ok: true, position }
		if (Date.now() + SLOT_POLL_MS > deadline) {
			return { ok: false, retryAfterSec: 15, reason: `budget ${limit}/min used` }
		}
		await sleep(SLOT_POLL_MS)
	}
}

async function detectThrottle(res: Response): Promise<boolean> {
	if (res.status === 429) return true
	if (res.ok || res.status === 404) return false
	try {
		return isDoconchainThrottleResponse(res.status, await res.clone().text())
	} catch {
		return false
	}
}

/** `fetch` for DocOnChain API calls. Same signature and return value as `fetch`. */
export async function doconchainFetch(input: string | URL, init?: RequestInit): Promise<Response> {
	const mode = gatewayMode()
	if (mode === "off") return fetch(input, init)

	let url: URL
	try {
		url = new URL(String(input))
	} catch {
		return fetch(input, init)
	}
	if (!isDoconchainApiUrl(url)) return fetch(input, init)

	const priority = priorityContext.getStore() ?? "interactive"
	const route = `${init?.method ?? "GET"} ${url.pathname}`
	const budget = budgetPerMinute("interactive")

	let position: number
	if (mode === "enforce") {
		const slot = await acquire(priority)
		if (!slot.ok) {
			log.warn(`[DC-GW] held ${route} (${priority}): ${slot.reason}; retry in ${slot.retryAfterSec}s`)
			return heldResponse(slot.retryAfterSec, slot.reason)
		}
		position = slot.position
	} else {
		position = recordObservedCall()
		if (position > budget) {
			log.warn(
				`[DC-GW] ${position} DocOnChain calls in the last minute (budget ${budget}); enforce mode would hold ${route}`
			)
		}
	}

	const started = Date.now()
	const res = await fetch(input, init)
	const throttled = await detectThrottle(res)
	if (throttled) {
		const retryAfterSec =
			parseRetryAfterSec(res.headers?.get?.("retry-after") ?? null) ?? DEFAULT_PAUSE_SEC
		log.warn(`[DC-GW] DocOnChain throttled ${route} (${res.status}); retry after ${retryAfterSec}s`)
		if (mode === "enforce") await pauseAll(retryAfterSec)
	}
	log.log(
		`[DC-GW] ${route} ${res.status} ${Date.now() - started}ms ${priority} ${position}/${budget} per min`
	)
	return res
}
