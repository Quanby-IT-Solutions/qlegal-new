import { Logger } from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"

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
	HypervergeTransactionNotFoundError,
	type HypervergeKycLogsService,
} from "@/services/hyperverge/hyperverge-kyc-logs.service"
import { db } from "@/common/database/database.client"

const log = new Logger("ApplyDedupeOutcomeFromKyc")

export type DedupeReviewDecision = "pending" | "approved" | "rejected"

export type DedupeApplyResult =
	| { kind: "none" }
	| { kind: "enrolled"; uid: string; autoVerified: boolean }
	| { kind: "blocked"; matchedUid: string | null }
	| { kind: "skipped_resolved" }

type DedupeProfilePatch = Partial<
	Pick<
		typeof enpProfiles.$inferInsert,
		| "identityStatus"
		| "identityVerifiedAt"
		| "identityLastExpiredAt"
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
): Promise<DedupeOutcome | null> {
	for (const [attempt, delay] of retryDelaysMs.entries()) {
		if (delay > 0) await sleepMs(delay)
		try {
			const logs = await kycLogs.getKycLogs(hvTransactionId)
			const outcome = extractDedupeOutcome(logs)
			if (outcome) return outcome
		} catch (error) {
			if (error instanceof HypervergeTransactionNotFoundError) return null
			log.warn(
				`DEDUPE_LOGS_ATTEMPT_FAILED userId=${userId} transactionId=${hvTransactionId} attempt=${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}
	return null
}

/**
 * Read the HyperVerge dedupe result for an onboarding transaction and persist it:
 * - face enrolled (or matched only this user's own earlier enrolment) → store the face-auth UID
 * - face matched another account or the blocklist → block identity (`failed`, reason `dedupe_match`);
 *   until a newer KYC attempt passes dedupe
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
	}
): Promise<DedupeApplyResult> {
	try {
		const [txn] = await db
			.select({
				rawResponseJson: hypervergeTransactions.rawResponseJson,
				status: hypervergeTransactions.status,
			})
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.id, args.txnId))
			.limit(1)
		if (!txn) return { kind: "none" }
		const decided = dedupeReviewDecisionFromTxnRaw(txn.rawResponseJson)
		if (decided === "approved") return { kind: "skipped_resolved" }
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

		const outcome =
			args.outcome !== undefined
				? args.outcome
				: await fetchDedupeOutcome(
						kycLogs,
						args.hvTransactionId,
						args.userId,
						args.logsRetryDelaysMs ?? HYPERVERGE_KYC_LOGS_RETRY_DELAYS_MS
					)
		if (!outcome) return { kind: "none" }

		const ownRows = await db
			.select({ hvTransactionId: hypervergeTransactions.hvTransactionId })
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.userId, args.userId))
		const ownUids = new Set(
			ownRows.map(r => r.hvTransactionId).filter((v): v is string => Boolean(v))
		)

		const foreign = foreignDedupeMatches(outcome, ownUids)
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
		if (!profile) return { kind: "none" }
		const subOrgId = profile.subOrgId ?? null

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

		if (foreign.length > 0 || outcome.blocklisted) {
			const matchedUid = foreign[0] ?? outcome.matchedUids[0] ?? null
			await updateProfile({
				identityStatus: "failed",
				identityVerifiedAt: null,
				identityReviewReason: "dedupe_match",
				identityReviewMatchedUid: matchedUid,
				hypervergeDedupeEnrolledAt: null,
				hypervergeDedupeUid: null,
				latestHypervergeTxnId: args.txnId,
			})
			const prior = isRecord(txn.rawResponseJson) ? txn.rawResponseJson : {}
			await db
				.update(hypervergeTransactions)
				.set({
					status: "fail",
					rawResponseJson: {
						...prior,
						dedupeReview: {
							status: "rejected",
							reason: "duplicate_identity",
							enrolled: outcome.enrolled,
							matchedUids: outcome.matchedUids,
							blocklisted: outcome.blocklisted,
							action: outcome.action,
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
					blocklisted: outcome.blocklisted,
					action: outcome.action,
				},
				occurredAt: now,
			})
			log.warn(
				`DEDUPE_MATCH_BLOCKED userId=${args.userId} transactionId=${args.hvTransactionId} matched=${foreign.join(",") || "blocklist"}`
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
