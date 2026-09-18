import { and, eq } from "drizzle-orm"

import { dailyLivenessValidations, livenessValidations } from "@repo/db/schema"

import {
	HypervergeLivenessService,
	isSparseFailDecision,
	type LivenessDecisionResult,
} from "@/services/hyperverge/hyperverge-liveness.service"
import { db } from "@/common/database/database.client"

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

	const output = await deps.liveness.getWorkflowOutput(tid)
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

	return { applied: true, scope }
}
