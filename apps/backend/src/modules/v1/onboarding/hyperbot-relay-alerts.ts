import { Logger } from "@nestjs/common"
import { createHmac } from "node:crypto"
import { hostname } from "node:os"

import { env } from "@/config/env.config"

/**
 * Hyper Bot relay alerts. Every alert is logged at error level with the stable tag
 * HYPERBOT_RELAY_ALERT. When HYPERBOT_RELAY_ALERT_URL is set, the alert is also POSTed there,
 * signed like the analytics ingest webhook (X-Notario-Timestamp + X-Notario-Signature,
 * HMAC-SHA256 of "timestamp.body"), so the analytics hub can push it to Michael's devices.
 */
export type HyperbotRelayAlertKind = "gave_up" | "auth_failed" | "backlog_stale" | "no_forwards"

export const HYPERBOT_RELAY_ALERT_THROTTLE_MS = 30 * 60_000
const ALERT_TIMEOUT_MS = 5_000
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"])

const TITLES: Record<HyperbotRelayAlertKind, string> = {
	gave_up: "Hyper Bot relay gave up on a KYC result",
	auth_failed: "Hyper Bot relay: Hyper Bot rejected the secret (401/403)",
	backlog_stale: "Hyper Bot relay backlog is older than 15 minutes",
	no_forwards: "Hyper Bot relay has forwarded nothing while KYC is active",
}

const lastRaised = new Map<string, number>()

export function resetHyperbotRelayAlertsForTests(): void {
	lastRaised.clear()
}

export type HyperbotRelayAlertDetail = Record<string, string | number | boolean | null | undefined>

export type HyperbotRelayAlertDeps = {
	fetch?: typeof fetch
	now?: () => number
	log?: { error: (message: string) => void; warn: (message: string) => void }
	target?: { url?: string | null; secret?: string | null }
}

const nestLog = new Logger("HyperbotRelayAlert")

function alertTarget(deps: HyperbotRelayAlertDeps): { url: string; secret: string } | null {
	const url = (deps.target?.url ?? env.HYPERBOT_RELAY_ALERT_URL)?.trim() ?? ""
	const secret =
		(
			deps.target?.secret ??
			env.HYPERBOT_RELAY_ALERT_SECRET ??
			process.env.NOTARIO_ANALYTICS_WEBHOOK_SECRET
		)?.trim() ?? ""
	if (!url || !secret) return null
	try {
		const parsed = new URL(url)
		const loopbackHttp = parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname)
		if (parsed.protocol !== "https:" && !loopbackHttp) return null
		if (parsed.username || parsed.password) return null
		return { url: parsed.toString(), secret }
	} catch {
		return null
	}
}

function throttleKey(kind: HyperbotRelayAlertKind, detail: HyperbotRelayAlertDetail): string {
	// Per transaction for a give-up; per kind for relay-wide conditions.
	return kind === "gave_up"
		? `${kind}:${String(detail.transactionId ?? "")}:${String(detail.decision ?? "")}`
		: kind
}

function formatDetail(detail: HyperbotRelayAlertDetail): string {
	return Object.entries(detail)
		.filter(([, value]) => value !== undefined && value !== null && value !== "")
		.map(([key, value]) => `${key}=${String(value).replace(/\s+/g, "_").slice(0, 200)}`)
		.join(" ")
}

/** Logs (always) and delivers (when configured) one alert. Repeats are throttled. Never throws. */
export async function raiseHyperbotRelayAlert(
	kind: HyperbotRelayAlertKind,
	detail: HyperbotRelayAlertDetail,
	deps: HyperbotRelayAlertDeps = {}
): Promise<{ raised: boolean; delivered: boolean | null }> {
	const log = deps.log ?? {
		error: (m: string) => nestLog.error(m),
		warn: (m: string) => nestLog.warn(m),
	}
	const now = (deps.now ?? Date.now)()
	const key = throttleKey(kind, detail)
	const last = lastRaised.get(key)
	if (last !== undefined && now - last < HYPERBOT_RELAY_ALERT_THROTTLE_MS) {
		return { raised: false, delivered: null }
	}
	lastRaised.set(key, now)
	log.error(`HYPERBOT_RELAY_ALERT kind=${kind} ${formatDetail(detail)}`.trim())

	const target = alertTarget(deps)
	if (!target) return { raised: true, delivered: null }
	const timestamp = String(Math.floor(now / 1000))
	const body = JSON.stringify({
		type: "hyperbot_relay_alert",
		kind,
		ts: new Date(now).toISOString(),
		env: process.env.APP_ENV?.trim() || process.env.NODE_ENV?.trim() || "unknown",
		/** Staging also runs with NODE_ENV=production, so the host tells staging and prod apart. */
		host: hostname(),
		title: TITLES[kind],
		body: formatDetail(detail),
		detail,
	})
	const signature = `sha256=${createHmac("sha256", target.secret).update(`${timestamp}.${body}`, "utf8").digest("hex")}`
	try {
		const response = await (deps.fetch ?? fetch)(target.url, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Notario-Timestamp": timestamp,
				"X-Notario-Signature": signature,
			},
			body,
			redirect: "manual",
			signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
		})
		void response.body?.cancel().catch(() => undefined)
		const delivered = response.status >= 200 && response.status < 300
		if (!delivered)
			log.warn(`HYPERBOT_RELAY_ALERT_DELIVERY_FAILED kind=${kind} httpStatus=${response.status}`)
		return { raised: true, delivered }
	} catch (error) {
		const message = (error instanceof Error ? error.message : String(error))
			.split(target.secret)
			.join("[redacted]")
			.slice(0, 200)
		log.warn(`HYPERBOT_RELAY_ALERT_DELIVERY_FAILED kind=${kind} error=${message}`)
		return { raised: true, delivered: false }
	}
}
