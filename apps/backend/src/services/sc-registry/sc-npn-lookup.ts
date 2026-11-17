import { env } from "@/config/env.config"
import { normalizeScCommissionStatus } from "@/modules/v1/auth-profile/lib/enp-commission-validation"

import {
	clearSupremeCourtTokenCache,
	getSupremeCourtAccessToken,
	scNormalizeId,
	supremeCourtIsConfigured,
} from "./supreme-court-client"

/** Overall deadline for one admin lookup, auth, retry and backoff included (plan §7.2). */
export const SC_NPN_LOOKUP_DEADLINE_MS = 20_000

/**
 * The one SC reply we read as "this NPN + Roll pair is not on record" (`400`, seen in the client
 * tests and the ENF(P) guide). Any other 4xx is an integration error, never proof of absence.
 */
const INVALID_PAIR_SIGNATURE = /invalid notary public number or roll number/i

export type ScPairLookupOutcome =
	| { kind: "status"; normalizedStatus: string }
	| { kind: "invalid_pair" }
	| { kind: "unknown" }

export type ScLookupFailureReason = "timeout" | "rate_limited" | "unavailable"

/** A lookup that produced no SC answer. Its message never carries the SC body or credentials. */
export class ScLookupError extends Error {
	constructor(
		readonly reason: ScLookupFailureReason,
		readonly retryAfterSeconds?: number
	) {
		super(`SC lookup ${reason}`)
		this.name = "ScLookupError"
	}
}

function retryAfterSeconds(res: Response): number | undefined {
	const header = Number.parseInt(res.headers?.get?.("retry-after") ?? "", 10)
	return Number.isFinite(header) && header > 0 ? header : undefined
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal.aborted) return reject(signal.reason)
		const timer = setTimeout(() => {
			signal.removeEventListener("abort", onAbort)
			resolve()
		}, ms)
		const onAbort = () => {
			clearTimeout(timer)
			reject(signal.reason)
		}
		signal.addEventListener("abort", onAbort, { once: true })
	})
}

function isAbort(error: unknown): boolean {
	return (
		error instanceof Error &&
		(error.name === "AbortError" || error.name === "TimeoutError" || error.name === "DeadlineError")
	)
}

class DeadlineError extends Error {
	constructor() {
		super("SC lookup deadline")
		this.name = "DeadlineError"
	}
}

/**
 * Read-only SC commission status for one NPN + Roll pair, for the superadmin lookup (T-007).
 *
 * Separate from `queryNotaryCommissionStatus` on purpose: the registry/cron path keeps its 45 s
 * per-fetch timeout and four 429 retries, while this one has a single overall deadline (auth
 * included), at most one 429 retry when it fits, and no retry for anything else. When the
 * deadline passes, the outstanding fetch and any backoff are aborted, not left running.
 *
 * Never throws an SC body upward: callers get an outcome or a `ScLookupError` reason.
 */
export async function lookupScCommissionStatusPair(args: {
	npn: string
	rollNo: string
	deadlineMs?: number
	signal?: AbortSignal
	fetchImpl?: typeof fetch
}): Promise<ScPairLookupOutcome> {
	if (!supremeCourtIsConfigured()) throw new ScLookupError("unavailable")
	const base = env.SUPREME_COURT_API_URL?.trim()
	if (!base) throw new ScLookupError("unavailable")

	const deadlineMs = args.deadlineMs ?? SC_NPN_LOOKUP_DEADLINE_MS
	const startedAt = Date.now()
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(new DeadlineError()), deadlineMs)
	const onOuterAbort = () => controller.abort(new DeadlineError())
	args.signal?.addEventListener("abort", onOuterAbort, { once: true })
	const signal = controller.signal
	const doFetch = args.fetchImpl ?? fetch

	try {
		let token: string
		try {
			token = await getSupremeCourtAccessToken({ signal })
		} catch (error) {
			if (signal.aborted || isAbort(error)) throw new ScLookupError("timeout")
			throw new ScLookupError("unavailable")
		}

		const url = `${base.replace(/\/$/, "")}/public-use/cs`
		const body = JSON.stringify({
			npn: scNormalizeId(args.npn, "NPN-"),
			rn: scNormalizeId(args.rollNo, "RN-"),
		})

		for (let attempt = 0; ; attempt++) {
			let res: Response
			try {
				res = await doFetch(url, {
					method: "POST",
					headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
					body,
					signal,
				})
			} catch (error) {
				if (signal.aborted || isAbort(error)) throw new ScLookupError("timeout")
				throw new ScLookupError("unavailable")
			}

			if (res.status === 429) {
				const waitSeconds = retryAfterSeconds(res) ?? 1
				const remaining = deadlineMs - (Date.now() - startedAt)
				if (attempt === 0 && waitSeconds * 1000 < remaining - 1_000) {
					try {
						await abortableSleep(waitSeconds * 1000, signal)
					} catch {
						throw new ScLookupError("timeout")
					}
					continue
				}
				throw new ScLookupError("rate_limited", waitSeconds)
			}

			let raw = ""
			try {
				raw = await res.text()
			} catch (error) {
				if (signal.aborted || isAbort(error)) throw new ScLookupError("timeout")
				throw new ScLookupError("unavailable")
			}

			if (res.status === 401 || res.status === 403) {
				// A stale cached token; the next lookup re-authenticates. Never an admin prompt.
				clearSupremeCourtTokenCache()
				throw new ScLookupError("unavailable")
			}
			if (res.status === 400 && INVALID_PAIR_SIGNATURE.test(raw)) return { kind: "invalid_pair" }
			if (!res.ok) throw new ScLookupError("unavailable")

			let json: Record<string, unknown>
			try {
				json = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
			} catch {
				return { kind: "unknown" }
			}
			if (!json || typeof json !== "object") return { kind: "unknown" }
			const rawStatus = json.commissionStatus ?? json.status
			const normalizedStatus =
				typeof rawStatus === "string" ? normalizeScCommissionStatus(rawStatus) : ""
			if (!normalizedStatus || normalizedStatus === "unknown") return { kind: "unknown" }
			// Only a status word goes back: letters, spaces and dashes, at most 40 characters.
			if (!/^[a-z][a-z _-]{0,39}$/.test(normalizedStatus)) return { kind: "unknown" }
			return { kind: "status", normalizedStatus }
		}
	} finally {
		clearTimeout(timer)
		args.signal?.removeEventListener("abort", onOuterAbort)
	}
}

/** Which SC environment a cached answer belongs to, so staging and production never mix. */
export function scLookupEnvironmentKey(): string {
	return (env.SUPREME_COURT_API_URL ?? "").trim().toLowerCase()
}

/** `production`, `staging` or `legacy`, for the audit row; never the host itself. */
export { supremeCourtEnvironment as supremeCourtEnvironmentLabel } from "./supreme-court-client"
