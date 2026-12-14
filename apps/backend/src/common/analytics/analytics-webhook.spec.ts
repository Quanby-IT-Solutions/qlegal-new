import { BadRequestException, InternalServerErrorException } from "@nestjs/common"
import { createHmac } from "node:crypto"
import { lastValueFrom, of, throwError, type Observable } from "rxjs"

import {
	AnalyticsWebhookSender,
	resolveRouteTemplate,
	signNotarioAnalyticsWebhook,
	type AnalyticsEvent,
} from "./analytics-webhook"
import { AnalyticsErrorInterceptor, type AnalyticsErrorSink } from "./analytics-webhook.service"

const WEBHOOK_URL = "https://analytics.example/hook"
const SECRET = "test-secret"

const ENABLED_ENV: NodeJS.ProcessEnv = {
	NOTARIO_ANALYTICS_WEBHOOK_URL: WEBHOOK_URL,
	NOTARIO_ANALYTICS_WEBHOOK_SECRET: SECRET,
	NODE_ENV: "production",
	APP_ENV: "staging",
	RELEASE_NAME: "backend-green",
}

function hmac(secret: string, timestamp: string, rawBody: string): string {
	return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")
}

async function drain(): Promise<void> {
	for (let i = 0; i < 10; i++) {
		await new Promise(resolve => setImmediate(resolve))
	}
}

function templateRequest(route = "/v1/users/:id") {
	return {
		method: "GET",
		baseUrl: "/api",
		route: { path: route },
		originalUrl: "/api/v1/users/user_123?email=person@example.com&token=sekret",
		url: "/api/v1/users/user_123?token=sekret",
		headers: {
			"authorization": "Bearer super-secret-token",
			"cookie": "session=abc",
			"x-request-id": "req_abc-123",
			"x-forwarded-for": "203.0.113.10",
		},
		ip: "203.0.113.10",
		body: { email: "person@example.com", password: "hunter2" },
		user: { id: "user-999", email: "person@example.com" },
		query: { token: "sekret", email: "person@example.com" },
	}
}

function createSender(
	env: NodeJS.ProcessEnv,
	overrides: {
		fetchImpl?: jest.Mock
		now?: () => number
		sleep?: (ms: number) => Promise<void>
		scheduleInterval?: (callback: () => void, ms: number) => () => void
		pid?: number
	} = {}
) {
	const fetchImpl = overrides.fetchImpl ?? jest.fn(async () => new Response(null, { status: 204 }))
	let scheduled: (() => void) | undefined
	const sender = new AnalyticsWebhookSender({
		env,
		fetchImpl: fetchImpl as unknown as typeof fetch,
		now: overrides.now ?? (() => Date.parse("2026-12-14T18:00:00.000Z")),
		sleep: overrides.sleep ?? (async () => {}),
		pid: overrides.pid ?? 4242,
		scheduleInterval:
			overrides.scheduleInterval ??
			(callback => {
				scheduled = callback
				return () => {}
			}),
	})
	return { sender, fetchImpl, fireTimer: () => scheduled?.() }
}

type PostedInit = { body?: unknown; headers?: Record<string, string> }

function postedEvents(fetchImpl: jest.Mock): AnalyticsEvent[] {
	return fetchImpl.mock.calls.flatMap(call => {
		const init = call[1] as PostedInit
		const parsed = JSON.parse(String(init.body)) as { events: AnalyticsEvent[] }
		return parsed.events
	})
}

describe("signNotarioAnalyticsWebhook", () => {
	it("prefixes sha256= to the hex HMAC of timestamp + '.' + raw body", () => {
		const timestamp = "1700000000"
		const rawBody = '{"events":[]}'

		const signature = signNotarioAnalyticsWebhook(SECRET, timestamp, rawBody)

		expect(signature).toBe(`sha256=${hmac(SECRET, timestamp, rawBody)}`)
		expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/)
		expect(signNotarioAnalyticsWebhook(SECRET, timestamp, `${rawBody} `)).not.toBe(signature)
		expect(signNotarioAnalyticsWebhook(SECRET, "1700000001", rawBody)).not.toBe(signature)
	})
})

describe("AnalyticsWebhookSender", () => {
	it("is a no-op when the URL or the secret is unset or blank", async () => {
		const envs: NodeJS.ProcessEnv[] = [
			{},
			{ NOTARIO_ANALYTICS_WEBHOOK_URL: WEBHOOK_URL },
			{ NOTARIO_ANALYTICS_WEBHOOK_SECRET: SECRET },
			{ NOTARIO_ANALYTICS_WEBHOOK_URL: "   ", NOTARIO_ANALYTICS_WEBHOOK_SECRET: SECRET },
			{ NOTARIO_ANALYTICS_WEBHOOK_URL: WEBHOOK_URL, NOTARIO_ANALYTICS_WEBHOOK_SECRET: "  " },
			{
				NOTARIO_ANALYTICS_WEBHOOK_URL: "not a url",
				NOTARIO_ANALYTICS_WEBHOOK_SECRET: SECRET,
			},
		]

		for (const env of envs) {
			const fetchImpl = jest.fn()
			const { sender } = createSender(env, { fetchImpl })

			expect(sender.enabled).toBe(false)
			sender.noteProcessStart()
			sender.captureServerError(templateRequest(), 500)
			await sender.noteProcessStopAndFlush()

			expect(fetchImpl).not.toHaveBeenCalled()
			expect(sender.pendingEvents()).toHaveLength(0)
		}
	})

	it("signs the exact raw body and flushes a full batch of 50 immediately", async () => {
		const { sender, fetchImpl } = createSender(ENABLED_ENV)

		for (let index = 0; index < 50; index++) {
			sender.captureServerError(templateRequest(`/v1/hooks/${index}`), 500)
		}
		await drain()

		expect(fetchImpl).toHaveBeenCalledTimes(1)
		expect(fetchImpl).toHaveBeenCalledWith(WEBHOOK_URL, expect.any(Object))
		const init = fetchImpl.mock.calls[0]?.[1] as PostedInit
		const rawBody = String(init.body)
		const headers = init.headers as Record<string, string>
		const timestamp = headers["X-Notario-Timestamp"]

		expect(headers["Content-Type"]).toBe("application/json")
		expect(timestamp).toMatch(/^\d+$/)
		expect(headers["X-Notario-Signature"]).toBe(`sha256=${hmac(SECRET, timestamp ?? "", rawBody)}`)
		expect(JSON.parse(rawBody).events).toHaveLength(50)
		expect(sender.pendingEvents()).toHaveLength(0)
	})

	it("sends at most 50 events per batch and leaves the remainder for the next flush", async () => {
		const { sender, fetchImpl } = createSender(ENABLED_ENV)

		for (let index = 0; index < 120; index++) {
			sender.captureServerError(templateRequest(`/v1/hooks/${index}`), 500)
		}
		await drain()

		expect(fetchImpl).toHaveBeenCalledTimes(2)
		expect(postedEvents(fetchImpl)[0]).toMatchObject({ route: "/api/v1/hooks/0" })
		expect(
			JSON.parse(String((fetchImpl.mock.calls[0]?.[1] as PostedInit).body)).events
		).toHaveLength(50)
		expect(
			JSON.parse(String((fetchImpl.mock.calls[1]?.[1] as PostedInit).body)).events
		).toHaveLength(50)
		expect(sender.pendingEvents()).toHaveLength(20)
		expect(sender.pendingEvents()[0]).toMatchObject({ route: "/api/v1/hooks/100" })
	})

	it("drops the oldest queued events once the queue reaches 1000", async () => {
		const fetchImpl = jest.fn(() => new Promise<Response>(() => {}))
		const { sender } = createSender(ENABLED_ENV, { fetchImpl })

		for (let index = 0; index < 1051; index++) {
			sender.captureServerError(templateRequest(`/v1/hooks/${index}`), 500)
		}

		expect(fetchImpl).toHaveBeenCalledTimes(1)
		expect(sender.pendingEvents()).toHaveLength(1000)
		const routes = sender
			.pendingEvents()
			.map(event => (event.type === "server_error" ? event.route : ""))
		expect(routes[0]).toBe("/api/v1/hooks/51")
		expect(routes.at(-1)).toBe("/api/v1/hooks/1050")
		expect(routes).not.toContain("/api/v1/hooks/0")
		expect(routes).not.toContain("/api/v1/hooks/50")
	})

	it("flushes a partial queue at most once per second", async () => {
		let now = 1_000_000
		const { sender, fetchImpl, fireTimer } = createSender(ENABLED_ENV, { now: () => now })

		sender.noteProcessStart()
		expect(fetchImpl).not.toHaveBeenCalled()

		fireTimer()
		await drain()
		expect(fetchImpl).toHaveBeenCalledTimes(1)

		sender.captureServerError(templateRequest(), 500)
		now += 999
		fireTimer()
		await drain()
		expect(fetchImpl).toHaveBeenCalledTimes(1)

		now += 1
		fireTimer()
		await drain()
		expect(postedEvents(fetchImpl).map(event => event.type)).toEqual([
			"process_start",
			"server_error",
		])
	})

	it("retries a failed post with backoff and then drops the batch", async () => {
		const sleeps: number[] = []
		const fetchImpl = jest.fn(async () => new Response("no", { status: 503 }))
		const { sender } = createSender(ENABLED_ENV, {
			fetchImpl,
			sleep: async ms => {
				sleeps.push(ms)
			},
		})

		for (let index = 0; index < 50; index++) {
			sender.captureServerError(templateRequest(`/v1/hooks/${index}`), 500)
		}
		await drain()

		expect(fetchImpl).toHaveBeenCalledTimes(3)
		expect(sleeps).toEqual([200, 400])
		expect(sender.pendingEvents()).toHaveLength(0)
		const bodies = (fetchImpl.mock.calls as unknown as Array<[unknown, PostedInit]>).map(call =>
			String(call[1]?.body)
		)
		expect(bodies[1]).toBe(bodies[0])
		expect(bodies[2]).toBe(bodies[0])
	})

	it("emits process_start on bootstrap and process_stop with a final flush", async () => {
		const now = Date.parse("2026-12-14T18:00:00.000Z")
		const { sender, fetchImpl } = createSender(ENABLED_ENV, { now: () => now, pid: 4242 })

		sender.noteProcessStart()
		await sender.noteProcessStopAndFlush()

		expect(postedEvents(fetchImpl)).toEqual([
			{
				type: "process_start",
				ts: "2026-12-14T18:00:00.000Z",
				env: "staging",
				release: "backend-green",
				pid: 4242,
			},
			{
				type: "process_stop",
				ts: "2026-12-14T18:00:00.000Z",
				env: "staging",
				release: "backend-green",
				pid: 4242,
			},
		])
	})

	it("uses the pm2 process name when RELEASE_NAME is unset", async () => {
		const { sender, fetchImpl } = createSender({
			...ENABLED_ENV,
			RELEASE_NAME: undefined,
			name: "backend-green",
			pm_id: "2",
		})

		sender.noteProcessStart()
		await sender.noteProcessStopAndFlush()

		expect(postedEvents(fetchImpl)[0]).toMatchObject({ release: "backend-green" })
	})

	it("does not treat an unrelated name env var as the release", async () => {
		const { sender, fetchImpl } = createSender({
			...ENABLED_ENV,
			RELEASE_NAME: " ",
			name: "laptop",
		})

		sender.noteProcessStart()
		await sender.noteProcessStopAndFlush()

		expect(postedEvents(fetchImpl)[0]).toMatchObject({ release: "" })
	})
})

describe("server error capture", () => {
	it("uses the matched route template and never the raw URL", () => {
		expect(resolveRouteTemplate(templateRequest())).toBe("/api/v1/users/:id")
		const rawRequest: {
			route?: { path?: unknown } | null
			originalUrl: string
			url: string
		} = {
			originalUrl: "/api/v1/users/user_123?token=sekret",
			url: "/api/v1/users/user_123?token=sekret",
		}
		expect(resolveRouteTemplate(rawRequest)).toBe("unmatched")
	})

	it("records a 5xx with the route template and leaves out personal data", async () => {
		const { sender, fetchImpl } = createSender(ENABLED_ENV)
		const request = templateRequest()

		sender.captureServerError(request, 500)
		sender.captureServerError(
			{
				...request,
				headers: { ...request.headers, "x-request-id": "person@example.com" },
			},
			503
		)
		sender.captureServerError(request, 404)
		sender.captureServerError(
			{
				method: "POST",
				originalUrl: "/api/v1/users/user_123?token=sekret",
				url: "/api/v1/users/user_123?email=person@example.com",
				headers: { authorization: "Bearer super-secret-token" },
				body: { email: "person@example.com" },
				ip: "203.0.113.10",
			},
			500
		)
		await sender.noteProcessStopAndFlush()

		const events = postedEvents(fetchImpl)
		expect(events).toEqual([
			{
				type: "server_error",
				ts: "2026-12-14T18:00:00.000Z",
				env: "staging",
				release: "backend-green",
				pid: 4242,
				method: "GET",
				route: "/api/v1/users/:id",
				status: 500,
				request_id: "req_abc-123",
			},
			{
				type: "server_error",
				ts: "2026-12-14T18:00:00.000Z",
				env: "staging",
				release: "backend-green",
				pid: 4242,
				method: "GET",
				route: "/api/v1/users/:id",
				status: 503,
			},
			{
				type: "server_error",
				ts: "2026-12-14T18:00:00.000Z",
				env: "staging",
				release: "backend-green",
				pid: 4242,
				method: "POST",
				route: "unmatched",
				status: 500,
			},
			{
				type: "process_stop",
				ts: "2026-12-14T18:00:00.000Z",
				env: "staging",
				release: "backend-green",
				pid: 4242,
			},
		])

		const serialized = JSON.stringify(events)
		for (const secret of [
			"person@example.com",
			"hunter2",
			"sekret",
			"super-secret-token",
			"203.0.113.10",
			"user-999",
			"user_123",
			"session=abc",
		]) {
			expect(serialized).not.toContain(secret)
		}
	})
})

describe("AnalyticsErrorInterceptor", () => {
	function httpContext(request: object, response: { statusCode: number }) {
		return {
			getType: () => "http" as const,
			switchToHttp: () => ({
				getRequest: () => request,
				getResponse: () => response,
			}),
		}
	}

	it("records 5xx responses and rethrown errors without taking the raw URL or the error text", async () => {
		const captureServerError = jest.fn()
		const interceptor = new AnalyticsErrorInterceptor({
			enabled: true,
			captureServerError,
		} as AnalyticsErrorSink)
		const request = templateRequest()
		const response = { statusCode: 500 }

		await lastValueFrom(
			interceptor.intercept(httpContext(request, response) as never, {
				handle: () => of({ ok: true }),
			}) as Observable<unknown>
		)
		response.statusCode = 200
		await expect(
			lastValueFrom(
				interceptor.intercept(httpContext(request, response) as never, {
					handle: () => throwError(() => new Error("boom person@example.com token=sekret")),
				}) as Observable<unknown>
			)
		).rejects.toThrow("boom person@example.com token=sekret")
		await expect(
			lastValueFrom(
				interceptor.intercept(httpContext(request, response) as never, {
					handle: () => throwError(() => new BadRequestException("person@example.com")),
				}) as Observable<unknown>
			)
		).rejects.toBeInstanceOf(BadRequestException)
		await expect(
			lastValueFrom(
				interceptor.intercept(httpContext(request, response) as never, {
					handle: () => throwError(() => new InternalServerErrorException("still secret")),
				}) as Observable<unknown>
			)
		).rejects.toBeInstanceOf(InternalServerErrorException)

		expect(captureServerError.mock.calls).toEqual([
			[request, 500],
			[request, 500],
			[request, 500],
		])
		for (const call of captureServerError.mock.calls) {
			expect(call).toHaveLength(2)
		}
	})

	it("does nothing when analytics is disabled, even if the sink would throw", async () => {
		const captureServerError = jest.fn(() => {
			throw new Error("should not be called")
		})
		const interceptor = new AnalyticsErrorInterceptor({
			enabled: false,
			captureServerError,
		} as AnalyticsErrorSink)

		await expect(
			lastValueFrom(
				interceptor.intercept(httpContext(templateRequest(), { statusCode: 500 }) as never, {
					handle: () => throwError(() => new Error("boom")),
				}) as Observable<unknown>
			)
		).rejects.toThrow("boom")
		expect(captureServerError).not.toHaveBeenCalled()
	})
})
