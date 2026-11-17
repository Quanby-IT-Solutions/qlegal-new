import { Inject, Injectable, Logger, Optional } from "@nestjs/common"
import { createHmac, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull, sql } from "drizzle-orm"

import type { AdminVerifyNpnCommissionInput, AdminVerifyNpnCommissionResult } from "@repo/contracts"
import { auditEvents, enpProfiles, users } from "@repo/db/schema"

import {
	lookupScCommissionStatusPair,
	scLookupEnvironmentKey,
	ScLookupError,
	supremeCourtEnvironmentLabel,
	type ScPairLookupOutcome,
} from "@/services/sc-registry/sc-npn-lookup"
import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import { env } from "@/config/env.config"

/** Plan §7.2: 10 lookups a minute per superadmin. */
export const NPN_LOOKUP_PER_ADMIN_PER_MINUTE = 10
/** Only validated SC answers are cached, for 60 s, keyed by environment + normalised pair. */
export const NPN_LOOKUP_CACHE_TTL_MS = 60_000
const WINDOW_MS = 60_000

type CachedAnswer = {
	outcome: Exclude<ScPairLookupOutcome, { kind: "unknown" }>
	checkedAt: string
}

/** Test seam: replace the SC call, the local Roll lookup, the audit write or the clock. */
export const NPN_LOOKUP_DEPS = Symbol("NPN_LOOKUP_DEPS")

export type NpnLookupDeps = {
	lookup: typeof lookupScCommissionStatusPair
	resolveStoredRolls: (npn: string) => Promise<string[]>
	insertAudit: (row: typeof auditEvents.$inferInsert) => Promise<void>
	now: () => Date
}

/** Normalised Roll digits: `RN-012345` and `12345` are the same Roll. */
function rollDigits(value: string): string {
	return value
		.trim()
		.replace(/^RN-?/i, "")
		.replace(/^0+(?=\d)/, "")
}

/**
 * Keyed and short: identifies a pair in the audit log without storing it. An HMAC with a
 * server secret, because a plain hash of an NPN/Roll pair can be brute-forced from the small
 * NPN and Roll spaces (T-007 review). Without `SC_NPN_LOOKUP_HASH_SECRET` no hash is written.
 */
export function maskedPairHash(npn: string, roll: string | null): string | null {
	const secret = env.SC_NPN_LOOKUP_HASH_SECRET?.trim()
	if (!secret) return null
	return createHmac("sha256", secret)
		.update(`${npn}|${roll ?? ""}`)
		.digest("hex")
		.slice(0, 16)
}

async function resolveStoredRollsFromDb(npn: string): Promise<string[]> {
	const rows = await db
		.select({ rollNo: enpProfiles.rollNo })
		.from(enpProfiles)
		.innerJoin(users, eq(users.id, enpProfiles.userId))
		.where(and(sql`upper(btrim(${enpProfiles.npnCommissionNo})) = ${npn}`, isNull(users.deletedAt)))
	return rows.map(r => (r.rollNo ?? "").trim())
}

/**
 * Superadmin "Verify NPN with Supreme Court" (T-007, plan §7, Ken D6–D9).
 *
 * Read-only: it never writes approval, revocation, SC status or overrides. The only write is its
 * audit row, and no result is returned without that row (the audit insert failing fails the
 * call). The result is status and checked time only.
 *
 * - NPN first: one unambiguous stored Roll is used server-side; none, blank or conflicting
 *   Rolls answer `needs_roll` (which does not say which). The local match never leaves here.
 * - 10 lookups/minute per admin and one in flight per admin (in this process), plus a shared
 *   upstream budget (`SC_NPN_LOOKUP_UPSTREAM_PER_MINUTE`). Attempts count even when cached.
 * - 20 s overall deadline with at most one 429 retry (see `lookupScCommissionStatusPair`).
 * - Validated answers (`verified_status`, `invalid_pair`) are cached for 60 s per environment
 *   and pair; identical concurrent requests share one SC call; errors and `unknown` are never
 *   cached.
 */
@Injectable()
export class NpnCommissionVerificationService {
	private readonly log = new Logger(NpnCommissionVerificationService.name)
	private readonly cache = new Map<string, { value: CachedAnswer; expiresAt: number }>()
	private readonly pending = new Map<
		string,
		Promise<CachedAnswer | { outcome: { kind: "unknown" }; checkedAt: string }>
	>()
	private readonly inFlightByAdmin = new Set<string>()
	private readonly deps: NpnLookupDeps

	constructor(
		private readonly rateLimit: SlidingWindowRateLimitService,
		@Optional() @Inject(NPN_LOOKUP_DEPS) deps?: Partial<NpnLookupDeps>
	) {
		this.deps = {
			lookup: deps?.lookup ?? lookupScCommissionStatusPair,
			resolveStoredRolls: deps?.resolveStoredRolls ?? resolveStoredRollsFromDb,
			insertAudit:
				deps?.insertAudit ??
				(async row => {
					await db.insert(auditEvents).values(row)
				}),
			now: deps?.now ?? (() => new Date()),
		}
	}

	async verify(
		input: AdminVerifyNpnCommissionInput,
		actorUserId: string
	): Promise<AdminVerifyNpnCommissionResult> {
		await this.limitAdmin(actorUserId)
		if (this.inFlightByAdmin.has(actorUserId)) {
			throw new ORPCError("CONFLICT", {
				message: "A check is already running. Wait for it to finish, then try again.",
				data: { reason: "in_flight" },
			})
		}
		this.inFlightByAdmin.add(actorUserId)
		const correlationId = randomUUID()
		const startedAt = Date.now()
		try {
			const npn = input.npn
			let roll = input.rollNo ? rollDigits(input.rollNo) : null
			const rollSource = roll ? "typed" : "stored"
			if (!roll) {
				// Exactly one usable stored Roll, or ask. Never the first of several, never a guess.
				const stored = (await this.deps.resolveStoredRolls(npn)).map(rollDigits)
				const distinct = [...new Set(stored)]
				if (distinct.length !== 1 || !/^\d{1,6}$/.test(distinct[0]!)) {
					await this.audit(actorUserId, correlationId, npn, null, "needs_roll", startedAt, "none")
					return { kind: "needs_roll" }
				}
				roll = distinct[0]!
			}

			let answer: { outcome: ScPairLookupOutcome; checkedAt: string }
			try {
				answer = await this.lookupCached(npn, roll)
			} catch (error) {
				const reason = error instanceof ScLookupError ? error.reason : "unavailable"
				await this.audit(
					actorUserId,
					correlationId,
					npn,
					roll,
					`error:${reason}`,
					startedAt,
					rollSource
				)
				throw this.toOrpcError(error)
			}

			const result: AdminVerifyNpnCommissionResult =
				answer.outcome.kind === "status"
					? {
							kind: "verified_status",
							scStatus: answer.outcome.normalizedStatus,
							checkedAt: answer.checkedAt,
						}
					: { kind: answer.outcome.kind, checkedAt: answer.checkedAt }
			await this.audit(
				actorUserId,
				correlationId,
				npn,
				roll,
				result.kind === "verified_status" ? `verified_status:${result.scStatus}` : result.kind,
				startedAt,
				rollSource
			)
			return result
		} finally {
			this.inFlightByAdmin.delete(actorUserId)
		}
	}

	private async limitAdmin(actorUserId: string): Promise<void> {
		try {
			await this.rateLimit.check(`admin-npn-verify:${actorUserId}`, {
				limit: NPN_LOOKUP_PER_ADMIN_PER_MINUTE,
				windowMs: WINDOW_MS,
				message: "Too many checks. Superadmins can run 10 checks a minute.",
			})
		} catch (error) {
			if (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS") {
				throw new ORPCError("TOO_MANY_REQUESTS", {
					message: error.message,
					data: { retryAfterSeconds: WINDOW_MS / 1000 },
				})
			}
			throw error
		}
	}

	private async lookupCached(
		npn: string,
		roll: string
	): Promise<{ outcome: ScPairLookupOutcome; checkedAt: string }> {
		const key = `${scLookupEnvironmentKey()}|${npn}|${roll}`
		const now = this.deps.now().getTime()
		const hit = this.cache.get(key)
		if (hit && hit.expiresAt > now) return hit.value
		if (hit) this.cache.delete(key)

		const shared = this.pending.get(key)
		if (shared) return shared

		const run = (async () => {
			await this.limitUpstream()
			const outcome = await this.deps.lookup({ npn, rollNo: roll })
			const checkedAt = this.deps.now().toISOString()
			if (outcome.kind !== "unknown") {
				this.cache.set(key, {
					value: { outcome, checkedAt },
					expiresAt: this.deps.now().getTime() + NPN_LOOKUP_CACHE_TTL_MS,
				})
			}
			return { outcome, checkedAt } as
				| CachedAnswer
				| { outcome: { kind: "unknown" }; checkedAt: string }
		})()
		this.pending.set(key, run)
		try {
			return await run
		} finally {
			this.pending.delete(key)
		}
	}

	/** Shared budget for every SC lookup from this deployment (Redis-backed when configured). */
	private async limitUpstream(): Promise<void> {
		try {
			await this.rateLimit.check("admin-npn-verify:upstream", {
				limit: env.SC_NPN_LOOKUP_UPSTREAM_PER_MINUTE,
				windowMs: WINDOW_MS,
				message: "The Supreme Court check budget is used up. Try again in a minute.",
			})
		} catch (error) {
			if (error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS") {
				throw new ScLookupError("rate_limited", WINDOW_MS / 1000)
			}
			throw error
		}
	}

	private toOrpcError(error: unknown): ORPCError<string, unknown> {
		if (error instanceof ScLookupError) {
			if (error.reason === "timeout") {
				return new ORPCError("TIMEOUT", {
					message: "The Supreme Court didn't respond in time. Nothing was changed.",
				})
			}
			if (error.reason === "rate_limited") {
				return new ORPCError("TOO_MANY_REQUESTS", {
					message: "The Supreme Court is limiting checks right now. Try again shortly.",
					data: { retryAfterSeconds: Math.min(Math.max(error.retryAfterSeconds ?? 30, 1), 120) },
				})
			}
		}
		if (error instanceof ORPCError) return error
		return new ORPCError("SERVICE_UNAVAILABLE", {
			message: "Supreme Court check is unavailable. Nothing was changed.",
		})
	}

	/**
	 * Every valid-input attempt, failures included. Never the pair itself, a token, a name, an
	 * email or an SC body: a short hash identifies the pair, and the outcome is a fixed word.
	 */
	private async audit(
		actorUserId: string,
		correlationId: string,
		npn: string,
		roll: string | null,
		outcome: string,
		startedAt: number,
		rollSource: "typed" | "stored" | "none"
	): Promise<void> {
		const latencyMs = Date.now() - startedAt
		this.log.log(
			`npn-verify outcome=${outcome.split(":")[0]} latencyMs=${latencyMs} correlation=${correlationId}`
		)
		await this.deps.insertAudit({
			actorUserId,
			subOrgId: null,
			eventType: "admin_enp_commission_certificate_npn_verified",
			targetTable: null,
			targetId: null,
			payload: {
				actorId: actorUserId,
				outcome,
				environment: supremeCourtEnvironmentLabel(),
				correlationId,
				pairHash: maskedPairHash(npn, roll),
				rollSource,
				latencyMs,
				checkedAt: this.deps.now().toISOString(),
			},
		})
	}
}
