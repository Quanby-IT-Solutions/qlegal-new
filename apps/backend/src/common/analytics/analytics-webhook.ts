import { createHmac } from "node:crypto"

/** Receiver contract: at most 50 events per POST. */
export const ANALYTICS_BATCH_LIMIT = 50
/** Drop the oldest events once the in-memory queue passes this. */
export const ANALYTICS_QUEUE_CAP = 1000
export const ANALYTICS_FLUSH_INTERVAL_MS = 1000
export const ANALYTICS_REQUEST_TIMEOUT_MS = 2000
export const ANALYTICS_SHUTDOWN_BUDGET_MS = 2000
/** Backoff before the second and third attempts. The batch is then dropped. */
export const ANALYTICS_RETRY_DELAYS_MS = [200, 400] as const

const CAPTURED = Symbol.for("notario.analytics.serverErrorCaptured")
const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
const ROUTE_PATTERN = /^\/[A-Za-z0-9._~:/*-]{0,255}$/
const SAFE_LABEL = /^[A-Za-z0-9._:-]{1,128}$/
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export type AnalyticsProcessEvent = {
	type: "process_start" | "process_stop"
	ts: string
	env: string
	release: string
	pid: number
}

export type AnalyticsServerErrorEvent = {
	type: "server_error"
	ts: string
	env: string
	release: string
	pid: number
	method: string
	route: string
	status: number
	request_id?: string
}

export type AnalyticsEvent = AnalyticsProcessEvent | AnalyticsServerErrorEvent

type RouteCarrier = {
	route?: { path?: unknown } | null
	baseUrl?: unknown
}

export type AnalyticsWebhookSenderOptions = {
	env?: NodeJS.ProcessEnv
	fetchImpl?: typeof fetch
	now?: () => number
	sleep?: (ms: number) => Promise<void>
	scheduleInterval?: (callback: () => void, ms: number) => () => void
	pid?: number
	onDeliveryFailure?: (detail: string) => void
}

/**
 * HMAC-SHA256 of `timestamp + "." + rawBody`, prefixed with `sha256=`.
 * `timestamp` is the exact `X-Notario-Timestamp` header value (unix seconds).
 */
export function signNotarioAnalyticsWebhook(
	secret: string,
	timestampSeconds: string,
	rawBody: string
): string {
	const hex = createHmac("sha256", secret)
		.update(`${timestampSeconds}.${rawBody}`, "utf8")
		.digest("hex")
	return `sha256=${hex}`
}

/**
 * Matched Express/Nest route template only (`/api/v1/users/:id`).
 * A missing template becomes `unmatched` so the raw URL and query string are never sent.
 */
export function resolveRouteTemplate(request: RouteCarrier): string {
	const routePath = request.route?.path
	if (typeof routePath !== "string" || routePath.length === 0) return "unmatched"

	const pathOnly = routePath.split("?")[0]?.split("#")[0] ?? ""
	if (!pathOnly.startsWith("/")) return "unmatched"

	const baseRaw =
		typeof request.baseUrl === "string" ? (request.baseUrl.split("?")[0]?.split("#")[0] ?? "") : ""
	if (baseRaw !== "" && !baseRaw.startsWith("/")) return "unmatched"

	const base = baseRaw.endsWith("/") ? baseRaw.slice(0, -1) : baseRaw
	const combined =
		base === "" || pathOnly === base || pathOnly.startsWith(`${base}/`)
			? pathOnly
			: `${base}${pathOnly}`

	if (!ROUTE_PATTERN.test(combined)) return "unmatched"
	return combined
}

/** HTTP status for an exception. Anything that is not already an HTTP error is an unhandled 500. */
export function statusFromUnknownError(error: unknown): number {
	if (typeof error === "object" && error !== null) {
		const record = error as {
			getStatus?: () => unknown
			status?: unknown
			statusCode?: unknown
		}
		if (typeof record.getStatus === "function") {
			try {
				const status = record.getStatus()
				if (typeof status === "number") return status
			} catch {
				// Fall through to other status fields.
			}
		}
		if (typeof record.status === "number") return record.status
		if (typeof record.statusCode === "number") return record.statusCode
	}
	return 500
}

function safeLabel(value: string | undefined, max = 128): string {
	const trimmed = value?.trim() ?? ""
	if (!trimmed || trimmed.length > max || !SAFE_LABEL.test(trimmed)) return ""
	return trimmed
}

function resolveEnvName(env: NodeJS.ProcessEnv): string {
	return safeLabel(env.APP_ENV, 32) || safeLabel(env.NODE_ENV, 32) || "unknown"
}

function resolveRelease(env: NodeJS.ProcessEnv): string {
	const explicit = safeLabel(env.RELEASE_NAME)
	if (explicit) return explicit
	// pm2 injects the process name as `name` together with `pm_id`.
	if (env.pm_id?.trim()) return safeLabel(env.name)
	return ""
}

function readEndpoint(env: NodeJS.ProcessEnv): { url: string; secret: string } | null {
	const urlRaw = env.NOTARIO_ANALYTICS_WEBHOOK_URL?.trim() ?? ""
	const secret = env.NOTARIO_ANALYTICS_WEBHOOK_SECRET?.trim() ?? ""
	if (!urlRaw || !secret) return null
	try {
		const parsed = new URL(urlRaw)
		if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null
		if (parsed.username || parsed.password) return null
		return { url: urlRaw, secret }
	} catch {
		return null
	}
}

function readRequestId(headers: unknown): string | undefined {
	if (!headers || typeof headers !== "object") return undefined
	const bag = headers as Record<string, unknown>
	const raw = bag["x-request-id"] ?? bag["x-correlation-id"] ?? bag["request-id"]
	const value = Array.isArray(raw) ? raw[0] : raw
	if (typeof value !== "string") return undefined
	const trimmed = value.trim()
	if (!REQUEST_ID_PATTERN.test(trimmed)) return undefined
	return trimmed
}

function defaultSchedule(callback: () => void, ms: number): () => void {
	const timer = setInterval(callback, ms)
	timer.unref?.()
	return () => clearInterval(timer)
}

/**
 * In-memory batch sender. Disabled, and a pure no-op, unless both webhook env vars are set.
 * Never throws. Network work happens off the request path.
 */
export class AnalyticsWebhookSender {
	readonly enabled: boolean

	private readonly url: string
	private readonly secret: string
	private readonly envName: string
	private readonly release: string
	private readonly pid: number
	private readonly fetchImpl: typeof fetch
	private readonly now: () => number
	private readonly sleep: (ms: number) => Promise<void>
	private readonly onDeliveryFailure?: (detail: string) => void
	private readonly queue: AnalyticsEvent[] = []
	private readonly stopSchedule: (() => void) | undefined

	private flushing = false
	private inflight: Promise<void> | null = null
	private activeRequest: AbortController | null = null
	private lastFlushAt = Number.NEGATIVE_INFINITY
	private hasFlushed = false
	private started = false
	private stopped = false
	private stopPromise: Promise<void> | null = null

	constructor(options: AnalyticsWebhookSenderOptions = {}) {
		const env = options.env ?? process.env
		const endpoint = readEndpoint(env)
		this.enabled = endpoint !== null
		this.url = endpoint?.url ?? ""
		this.secret = endpoint?.secret ?? ""
		this.envName = resolveEnvName(env)
		this.release = resolveRelease(env)
		this.pid = options.pid ?? process.pid
		this.fetchImpl = options.fetchImpl ?? fetch
		this.now = options.now ?? Date.now
		this.sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)))
		this.onDeliveryFailure = options.onDeliveryFailure

		if (!this.enabled) return

		const schedule = options.scheduleInterval ?? defaultSchedule
		this.stopSchedule = schedule(() => {
			this.flush("timer")
		}, ANALYTICS_FLUSH_INTERVAL_MS)
	}

	noteProcessStart(): void {
		if (!this.enabled || this.started || this.stopped) return
		this.started = true
		this.enqueue(this.processEvent("process_start"))
	}

	/**
	 * Records `process_stop` and tries to deliver the queue within the shutdown budget.
	 * Safe to call from SIGTERM, SIGINT, and Nest's `onApplicationShutdown` — later calls
	 * share the first flush. Nest re-raises the signal after its own hooks, so this sender
	 * does not register another process listener (that listener would swallow the re-raise).
	 */
	noteProcessStopAndFlush(): Promise<void> {
		if (!this.enabled) return Promise.resolve()
		if (this.stopPromise) return this.stopPromise
		this.stopPromise = this.finishShutdown()
		return this.stopPromise
	}

	captureServerError(request: unknown, status: number): void {
		if (!this.enabled || this.stopped) return
		if (!Number.isInteger(status) || status < 500 || status > 599) return
		if (isCaptured(request)) return
		try {
			markCaptured(request)
			this.enqueue(this.serverErrorEvent(request, status))
		} catch {
			// Never throw into the request path.
		}
	}

	pendingEvents(): readonly AnalyticsEvent[] {
		return this.queue.map(event => ({ ...event }))
	}

	private processEvent(type: "process_start" | "process_stop"): AnalyticsProcessEvent {
		return { type, ...this.commonFields() }
	}

	private serverErrorEvent(request: unknown, status: number): AnalyticsServerErrorEvent {
		const req = request && typeof request === "object" ? (request as Record<string, unknown>) : {}
		const method =
			typeof req.method === "string" && HTTP_METHODS.has(req.method.toUpperCase())
				? req.method.toUpperCase()
				: "UNKNOWN"
		const requestId = readRequestId(req.headers)
		const event: AnalyticsServerErrorEvent = {
			type: "server_error",
			...this.commonFields(),
			method,
			route: resolveRouteTemplate({
				route: req.route as RouteCarrier["route"],
				baseUrl: req.baseUrl,
			}),
			status,
		}
		if (requestId) event.request_id = requestId
		return event
	}

	private commonFields(): { ts: string; env: string; release: string; pid: number } {
		return {
			ts: new Date(this.now()).toISOString(),
			env: this.envName,
			release: this.release,
			pid: this.pid,
		}
	}

	private enqueue(event: AnalyticsEvent): void {
		if (!this.enabled || this.stopped) return
		this.queue.push(event)
		this.trimQueue()
		if (this.queue.length >= ANALYTICS_BATCH_LIMIT) this.flush("size")
	}

	private trimQueue(): void {
		if (this.queue.length > ANALYTICS_QUEUE_CAP) {
			this.queue.splice(0, this.queue.length - ANALYTICS_QUEUE_CAP)
		}
	}

	private flush(reason: "size" | "timer"): void {
		if (!this.enabled || this.stopped || this.flushing) return
		this.flushing = true
		const run = this.runFlush(reason).finally(() => {
			this.flushing = false
			this.inflight = null
		})
		this.inflight = run
	}

	private async runFlush(reason: "size" | "timer"): Promise<void> {
		try {
			do {
				if (this.stopped || this.queue.length === 0) return
				const full = this.queue.length >= ANALYTICS_BATCH_LIMIT
				const due = this.now() - this.lastFlushAt >= ANALYTICS_FLUSH_INTERVAL_MS
				if (!full && this.hasFlushed && !due) return

				const batch = this.queue.splice(0, ANALYTICS_BATCH_LIMIT)
				await this.postWithRetry(batch)
				this.lastFlushAt = this.now()
				this.hasFlushed = true
			} while (reason === "size" && this.queue.length >= ANALYTICS_BATCH_LIMIT && !this.stopped)
		} catch {
			// A failed batch was already removed. Drop it.
		}
	}

	private async finishShutdown(): Promise<void> {
		this.stopped = true
		this.stopSchedule?.()
		this.queue.push(this.processEvent("process_stop"))
		this.trimQueue()
		// Let an in-flight post fail fast so the final flush can use the shutdown budget.
		this.activeRequest?.abort()

		const deadline = this.now() + ANALYTICS_SHUTDOWN_BUDGET_MS
		try {
			if (this.inflight) {
				await Promise.race([this.inflight, this.sleep(Math.max(0, deadline - this.now()))])
			}
			while (!this.flushing && this.queue.length > 0 && this.now() < deadline) {
				const batch = this.queue.splice(0, ANALYTICS_BATCH_LIMIT)
				const timeout = Math.max(1, Math.min(ANALYTICS_REQUEST_TIMEOUT_MS, deadline - this.now()))
				await this.postOnce(batch, timeout)
			}
		} catch {
			// Best-effort. The process is exiting.
		}
	}

	private async postWithRetry(batch: AnalyticsEvent[]): Promise<boolean> {
		const delays = [0, ...ANALYTICS_RETRY_DELAYS_MS]
		let lastDetail = "network"
		for (let attempt = 0; attempt < delays.length; attempt++) {
			const delay = delays[attempt] ?? 0
			if (delay > 0) {
				if (this.stopped) return false
				await this.sleep(delay)
			}
			const result = await this.postOnce(batch, ANALYTICS_REQUEST_TIMEOUT_MS)
			if (result.ok) return true
			lastDetail = result.detail
		}
		this.reportFailure(lastDetail)
		return false
	}

	private async postOnce(
		batch: AnalyticsEvent[],
		timeoutMs: number
	): Promise<{ ok: true } | { ok: false; detail: string }> {
		const rawBody = JSON.stringify({ events: batch })
		const timestamp = String(Math.floor(this.now() / 1000))
		const controller = new AbortController()
		this.activeRequest = controller
		const timer = setTimeout(() => controller.abort(), timeoutMs)
		timer.unref?.()
		try {
			const response = await this.fetchImpl(this.url, {
				method: "POST",
				redirect: "error",
				headers: {
					"Content-Type": "application/json",
					"X-Notario-Timestamp": timestamp,
					"X-Notario-Signature": signNotarioAnalyticsWebhook(this.secret, timestamp, rawBody),
				},
				body: rawBody,
				signal: controller.signal,
			})
			await cancelBody(response)
			if (response.ok) return { ok: true }
			return { ok: false, detail: `http ${response.status}` }
		} catch {
			return { ok: false, detail: "network" }
		} finally {
			clearTimeout(timer)
			if (this.activeRequest === controller) this.activeRequest = null
		}
	}

	private reportFailure(detail: string): void {
		try {
			this.onDeliveryFailure?.(detail)
		} catch {
			// Logging must not surface on the request path.
		}
	}
}

function isCaptured(request: unknown): boolean {
	return !!request && typeof request === "object" && CAPTURED in request
}

function markCaptured(request: unknown): void {
	if (!request || typeof request !== "object") return
	Object.defineProperty(request, CAPTURED, { value: true, enumerable: false })
}

async function cancelBody(response: Response): Promise<void> {
	try {
		await response.body?.cancel()
	} catch {
		// Ignore a body we never read.
	}
}
