import { Logger } from "@nestjs/common"
import { and, eq } from "drizzle-orm"

import { dailyLivenessValidations, livenessValidations } from "@repo/db/schema"

import {
	HypervergeLivenessService,
	isSparseFailDecision,
	type LivenessDecisionResult,
} from "@/services/hyperverge/hyperverge-liveness.service"
import { HypervergeResultsRateLimitedError } from "@/services/hyperverge/hyperverge-results-rate-limit"
import { db } from "@/common/database/database.client"

import { escalateRepeatedFaceAuthFailures } from "./escalate-face-auth-failures"
import {
	recordLivenessOutputFetchAttempt,
	shouldAttemptLivenessOutputFetch,
} from "./liveness-output-cooldown"

const log = new Logger("ApplyLivenessFromHypervergeOutput")

/** Statuses that mean HV is not finished deciding — do not call Logs/output yet. */
export function isLivenessWebhookDeferredStatus(hyperStatus: string): boolean {
	const x = hyperStatus.toLowerCase().trim().replace(/\s+/g, "_")
	return (
		x === "kyc_in_progress" ||
		x === "needs_review" ||
		x === "manual_review" ||
		x === "needsreview" ||
		x === "started"
	)
}

type ApplyDeps = {
	liveness: HypervergeLivenessService
}

/**
 * After a Results webhook for a liveness txn, fetch Output/Logs enrichment and persist
 * the decision onto daily or session liveness rows. Idempotent when a rich decision exists.
 * Skips remote fetch when per-txn cooldown or shared Results RPM budget says so.
 */
export async function applyLivenessDecisionFromHypervergeOutput(
	deps: ApplyDeps,
	transactionId: string
): Promise<{ applied: boolean; scope: "daily" | "session" | null }> {
	const tid = transactionId.trim()
	if (!tid) return { applied: false, scope: null }

	const [daily] = await db
		.select()
		.from(dailyLivenessValidations)
		.where(eq(dailyLivenessValidations.transactionId, tid))
		.limit(1)

	const [session] = daily
		? [null]
		: await db
				.select()
				.from(livenessValidations)
				.where(eq(livenessValidations.transactionId, tid))
				.limit(1)

	const row = daily ?? session
	const scope = daily ? ("daily" as const) : session ? ("session" as const) : null
	if (!row || !scope) return { applied: false, scope: null }

	const existingDecision = row.decisionJson as LivenessDecisionResult | null
	if (
		(row.status === "pass" || row.status === "fail") &&
		existingDecision &&
		!isSparseFailDecision(existingDecision)
	) {
		return { applied: false, scope }
	}

	if (!shouldAttemptLivenessOutputFetch(tid)) {
		return { applied: false, scope }
	}
	recordLivenessOutputFetchAttempt(tid)

	let output: Awaited<ReturnType<HypervergeLivenessService["getWorkflowOutput"]>>
	try {
		output = await deps.liveness.getWorkflowOutput(tid)
	} catch (e) {
		if (e instanceof HypervergeResultsRateLimitedError) {
			return { applied: false, scope }
		}
		throw e
	}
	const decision = output.decision
	if (!decision) return { applied: false, scope }

	const now = new Date()
	const status = decision.isApproved ? ("pass" as const) : ("fail" as const)
	const patch = {
		status,
		errorMessage: decision.isApproved ? null : decision.message,
		decisionJson: decision,
		rawResultJson: output,
		updatedAt: now,
	}

	if (scope === "daily") {
		await db
			.update(dailyLivenessValidations)
			.set(patch)
			.where(
				and(
					eq(dailyLivenessValidations.id, row.id),
					eq(dailyLivenessValidations.transactionId, tid)
				)
			)
	} else {
		await db
			.update(livenessValidations)
			.set(patch)
			.where(and(eq(livenessValidations.id, row.id), eq(livenessValidations.transactionId, tid)))
	}

	if (decision.faceAuthMatch === "no" && row.userId) {
		try {
			await escalateRepeatedFaceAuthFailures(row.userId, now)
		} catch (e) {
			log.warn(
				`FACEAUTH_ESCALATION_FAILED userId=${row.userId} transactionId=${tid}: ${e instanceof Error ? e.message : String(e)}`
			)
		}
	}

	return { applied: true, scope }
}
