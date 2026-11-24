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

function storedOutputStatus(raw: unknown): string | null {
	if (!raw || typeof raw !== "object") return null
	const result = (raw as { result?: { status?: unknown } }).result
	return typeof result?.status === "string" ? result.status : null
}

function outputStillInFlight(raw: unknown): boolean {
	const status = storedOutputStatus(raw)
	return !status || isLivenessWebhookDeferredStatus(status)
}

type ApplyDeps = {
	liveness: HypervergeLivenessService
}

export type ApplyLivenessOptions = {
	/**
	 * A webhook reported a finished status: fetch again if the stored Output was taken while
	 * HyperVerge was still deciding. Without it, Output is fetched at most once per transaction.
	 */
	afterWebhook?: boolean
}

const inFlight = new Map<string, Promise<{ applied: boolean; scope: "daily" | "session" | null }>>()

/**
 * Fetch HyperVerge Output once per liveness transaction and persist the decision onto the daily or
 * session liveness row. The stored `rawResultJson` marks the fetch, so later reads stay local.
 */
export function applyLivenessDecisionFromHypervergeOutput(
	deps: ApplyDeps,
	transactionId: string,
	opts: ApplyLivenessOptions = {}
): Promise<{ applied: boolean; scope: "daily" | "session" | null }> {
	const tid = transactionId.trim()
	if (!tid) return Promise.resolve({ applied: false, scope: null })
	const pending = inFlight.get(tid)
	if (pending) return pending
	const request = applyOnce(deps, tid, opts).finally(() => inFlight.delete(tid))
	inFlight.set(tid, request)
	return request
}

async function applyOnce(
	deps: ApplyDeps,
	tid: string,
	opts: ApplyLivenessOptions
): Promise<{ applied: boolean; scope: "daily" | "session" | null }> {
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

	if (row.rawResultJson !== null && row.rawResultJson !== undefined) {
		if (!opts.afterWebhook || !outputStillInFlight(row.rawResultJson)) {
			return { applied: false, scope }
		}
	}

	let output: Awaited<ReturnType<HypervergeLivenessService["getWorkflowOutput"]>>
	try {
		output = await deps.liveness.getWorkflowOutput(tid)
	} catch (e) {
		if (e instanceof HypervergeResultsRateLimitedError) {
			return { applied: false, scope }
		}
		throw e
	}

	const now = new Date()
	const decision = output.decision
	const settled = Boolean(decision) && !outputStillInFlight(output)
	const patch = settled
		? {
				status: decision!.isApproved ? ("pass" as const) : ("fail" as const),
				errorMessage: decision!.isApproved ? null : decision!.message,
				decisionJson: decision,
				rawResultJson: output,
				updatedAt: now,
			}
		: { rawResultJson: output, updatedAt: now }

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

	if (!settled) return { applied: false, scope }

	if (decision!.faceAuthMatch === "no" && row.userId) {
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
