import { createHmac } from "node:crypto"

import {
	HYPERBOT_RELAY_ALERT_THROTTLE_MS,
	raiseHyperbotRelayAlert,
	resetHyperbotRelayAlertsForTests,
} from "./hyperbot-relay-alerts"

jest.mock("@/config/env.config", () => ({ env: {} }))

function logger() {
	return { error: jest.fn(), warn: jest.fn() }
}

describe("raiseHyperbotRelayAlert", () => {
	beforeEach(() => resetHyperbotRelayAlertsForTests())

	it("always logs at error level with a stable tag", async () => {
		const log = logger()
		await expect(
			raiseHyperbotRelayAlert(
				"gave_up",
				{ transactionId: "hv-1", attempts: 6 },
				{ log, target: { url: null } }
			)
		).resolves.toEqual({ raised: true, delivered: null })
		expect(log.error).toHaveBeenCalledWith(
			"HYPERBOT_RELAY_ALERT kind=gave_up transactionId=hv-1 attempts=6"
		)
	})

	it("throttles repeats of the same alert", async () => {
		const log = logger()
		let now = 1_000_000
		const deps = { log, now: () => now, target: { url: null } }
		await raiseHyperbotRelayAlert("backlog_stale", { pending: 2 }, deps)
		await raiseHyperbotRelayAlert("backlog_stale", { pending: 3 }, deps)
		now += HYPERBOT_RELAY_ALERT_THROTTLE_MS
		await raiseHyperbotRelayAlert("backlog_stale", { pending: 4 }, deps)
		expect(log.error).toHaveBeenCalledTimes(2)
	})

	it("posts a signed alert when a target is configured, without the secret in the body", async () => {
		const fetchImpl = jest.fn(async () => new Response(null, { status: 202 }))
		const now = 1_766_000_000_000
		const result = await raiseHyperbotRelayAlert(
			"auth_failed",
			{ transactionId: "hv-1", httpStatus: 401 },
			{
				log: logger(),
				now: () => now,
				fetch: fetchImpl as unknown as typeof fetch,
				target: { url: "https://hub.example/alert", secret: "alert-secret" },
			}
		)
		expect(result).toEqual({ raised: true, delivered: true })
		const [url, init] = fetchImpl.mock.calls[0] as unknown as [
			string,
			RequestInit & { headers: Record<string, string> },
		]
		expect(url).toBe("https://hub.example/alert")
		const body = String(init.body)
		const ts = init.headers["X-Notario-Timestamp"]
		expect(init.headers["X-Notario-Signature"]).toBe(
			`sha256=${createHmac("sha256", "alert-secret").update(`${ts}.${body}`).digest("hex")}`
		)
		expect(JSON.parse(body)).toMatchObject({ type: "hyperbot_relay_alert", kind: "auth_failed" })
		expect(body).not.toContain("alert-secret")
	})

	it("refuses a non-https alert target except loopback", async () => {
		const fetchImpl = jest.fn(async () => new Response(null, { status: 200 }))
		const deps = { log: logger(), fetch: fetchImpl as unknown as typeof fetch }
		await raiseHyperbotRelayAlert(
			"no_forwards",
			{},
			{ ...deps, target: { url: "http://hub.example/a", secret: "s" } }
		)
		expect(fetchImpl).not.toHaveBeenCalled()
		await raiseHyperbotRelayAlert(
			"gave_up",
			{ transactionId: "x" },
			{ ...deps, target: { url: "http://127.0.0.1:18765/alert", secret: "s" } }
		)
		expect(fetchImpl).toHaveBeenCalledTimes(1)
	})

	it("never throws when delivery fails", async () => {
		const log = logger()
		const fetchImpl = jest.fn(async () => {
			throw new Error("refused s3cret")
		})
		await expect(
			raiseHyperbotRelayAlert(
				"gave_up",
				{ transactionId: "y" },
				{
					log,
					fetch: fetchImpl as unknown as typeof fetch,
					target: { url: "https://hub.example/a", secret: "s3cret" },
				}
			)
		).resolves.toEqual({ raised: true, delivered: false })
		expect(log.warn.mock.calls.flat().join(" ")).not.toContain("s3cret")
	})
})
