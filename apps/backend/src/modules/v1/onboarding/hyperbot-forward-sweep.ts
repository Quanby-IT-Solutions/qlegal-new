import { sql } from "drizzle-orm"

import {
	isLivenessWorkflowKind,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { db } from "@/common/database/database.client"

import { enqueueHyperbotForward, type HyperbotOutboxDeps } from "./hyperbot-forward-outbox"
import {
	defaultHyperbotForwardLog,
	forwardDecisionFor,
	HYPERBOT_FORWARD_CLAIM_EVENT,
	HYPERBOT_FORWARD_CLAIM_TARGET,
	resolveHyperbotForwardSettings,
	safeHyperbotError,
	type HyperbotForwardDecision,
	type HyperbotForwardSource,
} from "./hyperbot-kyc-forward"
import { extractHypervergeApplicationStatus } from "./lib/extract-hyperverge-application-status"
import { parseHypervergeResultsSnapshot } from "./lib/hyperverge-results-snapshot"

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

/**
 * HyperVerge's own status for a local KYC row. The browser-reported SDK status is used only for
 * a cancel (user_cancelled), never for a decision: that one must come from HyperVerge.
 */
export function hvAuthoritativeStatus(row: {
	rawResponseJson: unknown
	hvResultsJson: unknown
}): { status: string; via: "decision" | "results" | "sdk_cancel" } | null {
	const raw = isRecord(row.rawResponseJson) ? row.rawResponseJson : {}
	const applied = typeof raw.applicationStatus === "string" ? raw.applicationStatus.trim() : ""
	if (applied && forwardDecisionFor(applied)) return { status: applied, via: "decision" }
	const snapshot = parseHypervergeResultsSnapshot(row.hvResultsJson)
	for (const entry of [snapshot?.default, snapshot?.modules]) {
		const status = entry ? extractHypervergeApplicationStatus(entry.logs) : null
		if (status && forwardDecisionFor(status)) return { status, via: "results" }
	}
	const sdk =
		isRecord(raw.sdkCallback) && typeof raw.sdkCallback.status === "string"
			? raw.sdkCallback.status
			: ""
	if (sdk && forwardDecisionFor(sdk) === "user_cancelled")
		return { status: "user_cancelled", via: "sdk_cancel" }
	return null
}

export type HyperbotCandidateRow = {
	id: string
	hvTransactionId: string
	dbStatus: string
	rawResponseJson: unknown
	hvResultsJson: unknown
	createdAt: Date | null
	decidedAt: Date | null
	/** Decisions already in the outbox for this transaction, any state. */
	queuedDecisions: string[]
	/** Decisions already sent (outbox sent, or a pre-outbox claim). */
	sentDecisions: string[]
}

export type HyperbotCandidatePlan = {
	transactionId: string
	kycId: string
	dbStatus: string
	applicationStatus: string | null
	decision: HyperbotForwardDecision | null
	via: string | null
	decidedAt: Date | null
	action: "enqueue" | "skip"
	reason?: string
}

/** Decides, without side effects, whether one row still needs a forward. */
export function planHyperbotCandidate(
	row: HyperbotCandidateRow,
	opts: { mode: "sweep" | "backfill" }
): HyperbotCandidatePlan {
	const base = {
		transactionId: row.hvTransactionId,
		kycId: row.id,
		dbStatus: row.dbStatus,
		decidedAt: row.decidedAt,
	}
	if (isLivenessWorkflowKind(workflowKindFromTxnRaw(row.rawResponseJson))) {
		return {
			...base,
			applicationStatus: null,
			decision: null,
			via: null,
			action: "skip",
			reason: "liveness_workflow",
		}
	}
	const hv = hvAuthoritativeStatus(row)
	if (!hv) {
		return {
			...base,
			applicationStatus: null,
			decision: null,
			via: null,
			action: "skip",
			reason: "no_hv_status",
		}
	}
	const decision = forwardDecisionFor(hv.status)
	const plan = { ...base, applicationStatus: hv.status, decision, via: hv.via }
	if (!decision) return { ...plan, action: "skip", reason: "undecided_status" }
	// Backfill: anything already delivered for this transaction counts as forwarded.
	if (opts.mode === "backfill" && row.sentDecisions.length > 0) {
		return { ...plan, action: "skip", reason: "already_forwarded" }
	}
	if (row.queuedDecisions.includes(decision) || row.sentDecisions.includes(decision)) {
		return { ...plan, action: "skip", reason: "already_queued_or_sent" }
	}
	return { ...plan, action: "enqueue" }
}

const toDate = (value: unknown): Date | null => {
	if (value === null || value === undefined) return null
	const date = value instanceof Date ? value : new Date(String(value))
	return Number.isNaN(date.getTime()) ? null : date
}

/** Decided HyperVerge rows in a window, with what the outbox/claim ledger already holds for them. */
export async function loadHyperbotCandidates(window: {
	column: "decided" | "created"
	from: Date
	to: Date
	limit: number
}): Promise<HyperbotCandidateRow[]> {
	const timeExpr =
		window.column === "decided"
			? sql`coalesce(t.webhook_received_at, t.sdk_callback_at)`
			: sql`t.created_at`
	const result = await db.execute(sql`
		SELECT t.id, t.hv_transaction_id, t.status, t.raw_response_json, t.hv_results_json,
			t.created_at AT TIME ZONE 'UTC' AS created_at,
			coalesce(t.webhook_received_at, t.sdk_callback_at) AT TIME ZONE 'UTC' AS decided_at,
			coalesce((SELECT array_agg(o.decision_status) FROM hyperbot_kyc_forward_outbox o
				WHERE o.hv_transaction_id = t.hv_transaction_id), '{}') AS queued,
			coalesce((SELECT array_agg(o.decision_status) FROM hyperbot_kyc_forward_outbox o
				WHERE o.hv_transaction_id = t.hv_transaction_id AND o.state = 'sent'), '{}')
			|| coalesce((SELECT array_agg(a.payload->>'decisionStatus') FROM audit_events a
				WHERE a.event_type = ${HYPERBOT_FORWARD_CLAIM_EVENT}
					AND a.target_table = ${HYPERBOT_FORWARD_CLAIM_TARGET}
					AND a.target_id = t.hv_transaction_id), '{}') AS sent
		FROM hyperverge_transactions t
		WHERE t.deleted_at IS NULL
			AND t.hv_transaction_id IS NOT NULL
			AND t.source = 'hyperverge'
			AND t.status IN ('success', 'fail', 'needs_review')
			AND ${timeExpr} >= ${window.from.toISOString()}::timestamptz AT TIME ZONE 'UTC'
			AND ${timeExpr} < ${window.to.toISOString()}::timestamptz AT TIME ZONE 'UTC'
		ORDER BY ${timeExpr} ASC
		LIMIT ${window.limit}
	`)
	type Row = {
		id: string
		hv_transaction_id: string
		status: string
		raw_response_json: unknown
		hv_results_json: unknown
		created_at: unknown
		decided_at: unknown
		queued: string[] | null
		sent: string[] | null
	}
	return ((result as unknown as { rows: Row[] }).rows ?? []).map(row => ({
		id: row.id,
		hvTransactionId: row.hv_transaction_id,
		dbStatus: row.status,
		rawResponseJson: row.raw_response_json,
		hvResultsJson: row.hv_results_json,
		createdAt: toDate(row.created_at),
		decidedAt: toDate(row.decided_at),
		queuedDecisions: (row.queued ?? []).filter(Boolean),
		sentDecisions: (row.sent ?? []).filter(Boolean),
	}))
}

export type HyperbotSweepDeps = HyperbotOutboxDeps & {
	loadCandidates?: typeof loadHyperbotCandidates
	lookbackHours?: number
}

/**
 * Reconcile sweep: queues every decided transaction from the last few hours that has no outbox
 * row for its current HyperVerge decision (any path that missed its enqueue). Never throws.
 */
export async function runHyperbotForwardSweep(
	deps: HyperbotSweepDeps = {}
): Promise<{ scanned: number; enqueued: number; skipped: number } | null> {
	const log = deps.log ?? defaultHyperbotForwardLog()
	if (!resolveHyperbotForwardSettings(deps.settings ?? {}, log)) return null
	const now = (deps.now ?? Date.now)()
	const lookbackHours = deps.lookbackHours ?? 6
	try {
		const rows = await (deps.loadCandidates ?? loadHyperbotCandidates)({
			column: "decided",
			from: new Date(now - lookbackHours * 3_600_000),
			to: new Date(now + 60_000),
			limit: 500,
		})
		let enqueued = 0
		let skipped = 0
		for (const row of rows) {
			const plan = planHyperbotCandidate(row, { mode: "sweep" })
			if (plan.action !== "enqueue") {
				skipped += 1
				continue
			}
			const outcome = await enqueueHyperbotForward(
				{
					webhook: {
						transactionId: plan.transactionId,
						applicationStatus: plan.applicationStatus,
						status: plan.applicationStatus,
					},
					applicationStatus: plan.applicationStatus,
					origin: "sweep",
				},
				deps
			)
			if (outcome.action === "enqueued") enqueued += 1
			else skipped += 1
		}
		log.info(
			`HYPERBOT_SWEEP scanned=${rows.length} enqueued=${enqueued} skipped=${skipped} lookbackHours=${lookbackHours}`
		)
		return { scanned: rows.length, enqueued, skipped }
	} catch (error) {
		log.error(`HYPERBOT_SWEEP_FAILED error=${safeHyperbotError(error, undefined)}`)
		return null
	}
}

export type HyperbotBackfillSource = HyperbotForwardSource
