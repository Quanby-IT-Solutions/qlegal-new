import { Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { and, eq, inArray, sql } from "drizzle-orm"

import { auditEvents, clientProfiles, enpProfiles, hypervergeTransactions } from "@repo/db/schema"

import {
	extractDedupeOutcome,
	foreignDedupeMatches,
	resolveEnrolledUid,
	type DedupeOutcome,
} from "@/services/hyperverge/hyperverge-dedupe-faceauth"
import {
	HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS,
	sleepMs,
} from "@/services/hyperverge/hyperverge-kyc-logs-retry"
import {
	HypervergeRateLimitError,
	HypervergeTransactionNotFoundError,
	logsHaveModuleResults,
	type HypervergeKycLogsService,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"

const log = new Logger("ApplyDedupeOutcomeFromKyc")

export type DedupeReviewDecision = "pending" | "approved" | "rejected"

/** Why no dedupe outcome was applied; only transient reasons are worth another Logs fetch. */
export type DedupeNoneReason =
	/** No dedupe module or summary yet; success promotion waits for reconcile to retry. */
	| "no_outcome"
	/** The workflow's module results have no dedupe module at all. */
	| "no_dedupe_module"
	| "logs_error"
	| "not_found"
	| "rate_limited"
	| "no_record"

export type DedupeApplyResult =
	| { kind: "none"; reason?: DedupeNoneReason }
	| { kind: "enrolled"; uid: string; autoVerified: boolean }
	| { kind: "blocked"; matchedUid: string | null }
	/** `hold`: a suspected duplicate is recorded and identity stays pending for HyperVerge's reviewer. */
	| { kind: "held"; matchedUid: string | null }
	| { kind: "skipped_resolved" }

/**
 * - `decide`: a duplicate blocks identity (auto-approved KYC).
 * - `hold`: a duplicate is only recorded while HyperVerge's reviewer decides (`needs_review`).
 * - `reviewer_approved`: the reviewer approved; only a blocklist hit blocks, otherwise enroll.
 */
export type DedupeApplyMode = "decide" | "hold" | "reviewer_approved"

type DedupeProfilePatch = Partial<
	Pick<
		typeof enpProfiles.$inferInsert,
		| "identityStatus"
		| "identityVerifiedAt"
		| "identityLastExpiredAt"
		| "identityReverifyReason"
		| "latestHypervergeTxnId"
		| "hypervergeDedupeEnrolledAt"
		| "hypervergeDedupeUid"
		| "identityReviewReason"
		| "identityReviewMatchedUid"
	>
>

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** Dedupe decision recorded on the onboarding transaction; replays must not reopen it. */
export function dedupeReviewDecisionFromTxnRaw(raw: unknown): DedupeReviewDecision | null {
	if (!isRecord(raw) || !isRecord(raw.dedupeReview)) return null
	const status = raw.dedupeReview.status
	return status === "pending" || status === "approved" || status === "rejected" ? status : null
}

/** A duplicate rejection caused by HyperVerge's blocklist, which a reviewer approval cannot lift. */
export function dedupeRejectedByBlocklist(raw: unknown): boolean {
	return (
		isRecord(raw) &&
		isRecord(raw.dedupeReview) &&
		raw.dedupeReview.status === "rejected" &&
		raw.dedupeReview.blocklisted === true
	)
}

/** First matched record of a held/rejected duplicate, for the profile's `identityReviewMatchedUid`. */
export function dedupeMatchedUidFromTxnRaw(raw: unknown): string | null {
	if (!isRecord(raw) || !isRecord(raw.dedupeReview)) return null
	const uids = raw.dedupeReview.matchedUids
	if (!Array.isArray(uids)) return null
	const first = uids.find((u): u is string => typeof u === "string" && u.length > 0)
	return first ?? null
}

/** Webhook replays can re-mark a blocked transaction verified; put the block back. */
async function reassertRejectedDedupe(userId: string, txnId: string): Promise<void> {
	const now = new Date()
	const rejectedSet = {
		identityStatus: "failed" as const,
		identityVerifiedAt: null,
		identityReviewReason: "dedupe_match" as const,
		updatedAt: now,
	}
	const [enp] = await db
		.select({
			latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
			identityStatus: enpProfiles.identityStatus,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, userId))
		.limit(1)
	if (enp) {
		if (enp.latestHypervergeTxnId === txnId && enp.identityStatus !== "failed") {
			await db.update(enpProfiles).set(rejectedSet).where(eq(enpProfiles.userId, userId))
		}
		return
	}
	const [client] = await db
		.select({
			latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
			identityStatus: clientProfiles.identityStatus,
		})
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, userId))
		.limit(1)
	if (client?.latestHypervergeTxnId === txnId && client.identityStatus !== "failed") {
		await db.update(clientProfiles).set(rejectedSet).where(eq(clientProfiles.userId, userId))
	}
}

async function fetchDedupeOutcome(
	kycLogs: HypervergeKycLogsService,
	hvTransactionId: string,
	userId: string,
	retryDelaysMs: readonly number[]
): Promise<{ outcome: DedupeOutcome } | { outcome: null; reason: DedupeNoneReason }> {
	let reason: DedupeNoneReason = "no_outcome"
	for (const [attempt, delay] of retryDelaysMs.entries()) {
		if (delay > 0) await sleepMs(delay)
		try {
			const logs = await kycLogs.getKycLogs(hvTransactionId, {
				fresh: attempt > 0,
				requireModules: true,
			})
			const outcome = extractDedupeOutcome(logs)
			if (outcome) return { outcome }
			reason = "no_outcome"
			// Module results without a dedupe entry will not gain one later; retrying only spends
			// Results budget. Output-only payloads may still be missing their dedupe summary.
			if (logsHaveModuleResults(logs)) return { outcome: null, reason: "no_dedupe_module" }
		} catch (error) {
			if (error instanceof HypervergeTransactionNotFoundError) {
				return { outcome: null, reason: "not_found" }
			}
			if (error instanceof HypervergeRateLimitError) {
				log.warn(`DEDUPE_LOGS_RATE_LIMITED userId=${userId} transactionId=${hvTransactionId}`)
				return { outcome: null, reason: "rate_limited" }
			}
			reason = "logs_error"
			log.warn(
				`DEDUPE_LOGS_ATTEMPT_FAILED userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}
	return { outcome: null, reason }
}

/**
 * Read the HyperVerge dedupe result for an onboarding transaction and persist it:
 * - face enrolled (or matched only this user's own earlier enrolment) → store the face-auth UID
 * - face matched another account or the blocklist → block identity (`failed`, reason `dedupe_match`)
 *   until a newer KYC attempt passes dedupe; in `hold` mode only record it for HyperVerge's reviewer
 */
export async function applyDedupeOutcomeFromKyc(
	kycLogs: HypervergeKycLogsService,
	args: {
		userId: string
		txnId: string
		hvTransactionId: string
		actorUserId: string | null
		/** Pre-fetched outcome (tests / callers that already have Logs). */
		outcome?: DedupeOutcome | null
		/** Logs retry schedule; request-path callers pass a short one. */
		logsRetryDelaysMs?: readonly number[]
		mode?: DedupeApplyMode
	}
): Promise<DedupeApplyResult> {
	const mode = args.mode ?? "decide"
	try {
		const [txn] = await db
			.select({
				rawResponseJson: hypervergeTransactions.rawResponseJson,
				status: hypervergeTransactions.status,
			})
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.id, args.txnId))
			.limit(1)
		if (!txn) return { kind: "none", reason: "no_record" }
		const decided = dedupeReviewDecisionFromTxnRaw(txn.rawResponseJson)
		// A reviewer approval is written before this runs; it still needs Logs for face enrolment.
		if (decided === "approved" && mode !== "reviewer_approved") return { kind: "skipped_resolved" }
		if (decided === "rejected") {
			if (txn.status !== "fail") {
				await db
					.update(hypervergeTransactions)
					.set({ status: "fail", updatedAt: new Date() })
					.where(eq(hypervergeTransactions.id, args.txnId))
			}
			await reassertRejectedDedupe(args.userId, args.txnId)
			return { kind: "blocked", matchedUid: null }
		}

		const fetched =
			args.outcome !== undefined
				? args.outcome
					? { outcome: args.outcome }
					: { outcome: null, reason: "no_outcome" as const }
				: await fetchDedupeOutcome(
						kycLogs,
						args.hvTransactionId,
						args.userId,
						args.logsRetryDelaysMs ?? HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS
					)
		if (!fetched.outcome) {
			return { kind: "none", reason: fetched.reason }
		}
		const outcome = fetched.outcome

		const ownRows = await db
			.select({
				hvTransactionId: hypervergeTransactions.hvTransactionId,
				rawResponseJson: hypervergeTransactions.rawResponseJson,
			})
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.userId, args.userId))
		const ownUids = new Set(
			ownRows.map(r => r.hvTransactionId).filter((v): v is string => Boolean(v))
		)

		const rawForeign = foreignDedupeMatches(outcome, ownUids)
		// Count-only matches: more matches than this user's own earlier KYC records means at least
		// one belongs to someone else.
		const ownPriorKycCount = ownRows.filter(
			r =>
				r.hvTransactionId &&
				r.hvTransactionId !== args.hvTransactionId &&
				!isLivenessWorkflowKind(workflowKindFromTxnRaw(r.rawResponseJson))
		).length
		const now = new Date()

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, args.userId))
			.limit(1)
		const [client] = enp
			? [undefined]
			: await db
					.select()
					.from(clientProfiles)
					.where(eq(clientProfiles.userId, args.userId))
					.limit(1)
		const profile = enp ?? client
		if (!profile) return { kind: "none", reason: "no_record" }
		const subOrgId = profile.subOrgId ?? null
		const platformId = profile.platformId ?? null

		let foreign = rawForeign
		if (platformId && rawForeign.length > 0) {
			const samePlatformMatches = await db
				.select({ hvTransactionId: hypervergeTransactions.hvTransactionId })
				.from(hypervergeTransactions)
				.where(
					and(
						eq(hypervergeTransactions.platformId, platformId),
						inArray(hypervergeTransactions.hvTransactionId, rawForeign)
					)
				)
			const samePlatformUids = new Set(
				samePlatformMatches
					.map(r => r.hvTransactionId)
					.filter((value): value is string => Boolean(value))
			)
			foreign = rawForeign.filter(uid => samePlatformUids.has(uid))
		}
		// HyperVerge count-only matches do not identify which platform owns the match. Once a row is
		// tenant-scoped, only concrete same-platform matches should block another account.
		const unidentifiedForeign =
			platformId === null && outcome.unidentifiedMatchCount > ownPriorKycCount

		const updateProfile = async (patch: DedupeProfilePatch) => {
			if (enp) {
				await db
					.update(enpProfiles)
					.set({ ...patch, updatedAt: now })
					.where(eq(enpProfiles.userId, args.userId))
			} else {
				await db
					.update(clientProfiles)
					.set({ ...patch, updatedAt: now })
					.where(eq(clientProfiles.userId, args.userId))
			}
		}

		const duplicate = foreign.length > 0 || outcome.blocklisted || unidentifiedForeign
		const matchedUid = foreign[0] ?? (platformId === null ? (outcome.matchedUids[0] ?? null) : null)
		const prior = isRecord(txn.rawResponseJson) ? txn.rawResponseJson : {}
		const dedupeCounts = {
			enrolled: outcome.enrolled,
			matchedUids: outcome.matchedUids,
			blocklisted: outcome.blocklisted,
			unidentifiedMatchCount: outcome.unidentifiedMatchCount,
			action: outcome.action,
		}

		if (duplicate && mode === "hold") {
			await db
				.update(hypervergeTransactions)
				.set({
					rawResponseJson: {
						...prior,
						dedupeReview: {
							status: "pending",
							reason: "duplicate_suspected",
							...dedupeCounts,
							at: now.toISOString(),
						},
					},
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, args.txnId))
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: args.actorUserId,
				subOrgId,
				eventType: "hyperverge_dedupe_review_pending",
				targetTable: "hyperverge_transactions",
				targetId: args.txnId,
				payload: {
					transactionId: args.hvTransactionId,
					foreignMatchedUids: foreign,
					ownPriorKycCount,
					...dedupeCounts,
				},
				occurredAt: now,
			})
			log.log(
				`DEDUPE_MATCH_HELD userId=${args.userId} transactionId=${args.hvTransactionId}; waiting for HyperVerge review`
			)
			return { kind: "held", matchedUid }
		}

		const blocks = mode === "reviewer_approved" ? outcome.blocklisted : duplicate
		if (duplicate && !blocks) {
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: args.actorUserId,
				subOrgId,
				eventType: "hyperverge_dedupe_review_approved",
				targetTable: "hyperverge_transactions",
				targetId: args.txnId,
				payload: {
					transactionId: args.hvTransactionId,
					foreignMatchedUids: foreign,
					ownPriorKycCount,
					...dedupeCounts,
				},
				occurredAt: now,
			})
		}

		if (blocks) {
			await updateProfile({
				identityStatus: "failed",
				identityVerifiedAt: null,
				identityReviewReason: "dedupe_match",
				identityReviewMatchedUid: matchedUid,
				hypervergeDedupeEnrolledAt: null,
				hypervergeDedupeUid: null,
				latestHypervergeTxnId: args.txnId,
			})
			await db
				.update(hypervergeTransactions)
				.set({
					status: "fail",
					rawResponseJson: {
						...prior,
						dedupeReview: {
							status: "rejected",
							reason: "duplicate_identity",
							...dedupeCounts,
							at: now.toISOString(),
						},
					},
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, args.txnId))
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: args.actorUserId,
				subOrgId,
				eventType: "hyperverge_dedupe_blocked",
				targetTable: "hyperverge_transactions",
				targetId: args.txnId,
				payload: {
					transactionId: args.hvTransactionId,
					matchedUids: outcome.matchedUids,
					foreignMatchedUids: foreign,
					ignoredCrossPlatformMatchedUids: rawForeign.filter(uid => !foreign.includes(uid)),
					blocklisted: outcome.blocklisted,
					unidentifiedMatchCount: outcome.unidentifiedMatchCount,
					ownPriorKycCount,
					action: outcome.action,
				},
				occurredAt: now,
			})
			const matchedLabel =
				foreign.join(",") ||
				(outcome.blocklisted ? "blocklist" : `count:${outcome.unidentifiedMatchCount}`)
			log.warn(
				`DEDUPE_MATCH_BLOCKED userId=${args.userId} transactionId=${args.hvTransactionId} matched=${matchedLabel}`
			)
			return { kind: "blocked", matchedUid }
		}

		const uid = resolveEnrolledUid({
			outcome,
			hvTransactionId: args.hvTransactionId,
			ownUids,
		})
		if (!uid) return { kind: "none" }

		// Re-KYC by an already-enrolled user: HyperVerge flags the match against their own record for
		// review, but it is the same person — verify instead of leaving identity stuck in pending.
		const autoVerify = txn.status === "needs_review" && outcome.matchedUids.length > 0

		if (
			!autoVerify &&
			profile.hypervergeDedupeUid === uid &&
			profile.hypervergeDedupeEnrolledAt &&
			!profile.identityReviewReason
		) {
			return { kind: "enrolled", uid, autoVerified: false }
		}

		await updateProfile({
			hypervergeDedupeEnrolledAt: profile.hypervergeDedupeEnrolledAt ?? now,
			hypervergeDedupeUid: uid,
			identityReviewReason: null,
			identityReviewMatchedUid: null,
			...(autoVerify
				? {
						identityStatus: "verified",
						identityVerifiedAt: now,
						identityLastExpiredAt: null,
						identityReverifyReason: null,
						latestHypervergeTxnId: args.txnId,
					}
				: {}),
		})
		await db.insert(auditEvents).values({
			id: randomUUID(),
			actorUserId: args.actorUserId,
			subOrgId,
			eventType: "hyperverge_dedupe_enrolled",
			targetTable: "hyperverge_transactions",
			targetId: args.txnId,
			payload: {
				transactionId: args.hvTransactionId,
				uid,
				newlyEnrolled: outcome.enrolled,
				autoVerified: autoVerify,
			},
			occurredAt: now,
		})
		log.log(
			`DEDUPE_ENROLLED userId=${args.userId} transactionId=${args.hvTransactionId} uid=${uid} autoVerified=${autoVerify}`
		)
		return { kind: "enrolled", uid, autoVerified: autoVerify }
	} catch (error) {
		log.warn(
			`DEDUPE_APPLY_FAILED userId=${args.userId} transactionId=${args.hvTransactionId}: ${error instanceof Error ? error.message : String(error)}`
		)
		return { kind: "none" }
	}
}
