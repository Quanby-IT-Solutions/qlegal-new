import { Logger } from "@nestjs/common"
import { sql } from "drizzle-orm"

import { db } from "@/common/database/database.client"

import {
	buildHyperbotForwardBodyFor,
	defaultHyperbotForwardLog,
	extractHyperbotTransactionId,
	forwardDecisionFor,
	HYPERBOT_FORWARD_CLAIM_EVENT,
	HYPERBOT_FORWARD_CLAIM_TARGET,
	postHyperbotForward,
	resolveHyperbotForwardSettings,
	safeHyperbotError,
	type HyperbotForwardContext,
	type HyperbotForwardDecision,
	type HyperbotForwardLog,
	type HyperbotForwardSettingsInput,
	type HyperbotForwardSource,
	type HyperbotKycForwardBody,
	type HyperbotPostResult,
} from "./hyperbot-kyc-forward"
import { raiseHyperbotRelayAlert, type HyperbotRelayAlertKind } from "./hyperbot-relay-alerts"

/**
 * Durable outbox for KYC decisions sent to Hyper Bot.
 *
 * Every decided HyperVerge result (and every applicant cancel) becomes one row per
 * (transaction, decision). A worker sends due rows, records each attempt, and retries 5xx,
 * timeouts and network errors on a 30 s / 2 m / 10 m / 1 h / 6 h backoff. Rows live in the
 * database, so a pending retry survives restarts and deploys. A row counts as forwarded only
 * after Hyper Bot answers 2xx.
 */
export const HYPERBOT_OUTBOX_BACKOFF_MS = [30_000, 120_000, 600_000, 3_600_000, 21_600_000] as const
/** First try plus one retry per backoff step. */
export const HYPERBOT_OUTBOX_MAX_ATTEMPTS = HYPERBOT_OUTBOX_BACKOFF_MS.length + 1
/** 4xx (and other non-2xx, non-5xx) answers are retried less: a bad request rarely heals itself. */
export const HYPERBOT_OUTBOX_MAX_CLIENT_ERROR_ATTEMPTS = 3
/** A claimed row is hidden from other workers this long, so a crash mid-send only delays it. */
export const HYPERBOT_OUTBOX_LEASE_MS = 60_000
export const HYPERBOT_OUTBOX_BATCH_SIZE = 20

export type HyperbotDecisionOrigin =
	| "webhook"
	| "sdk_callback"
	| "refresh"
	| "reconcile"
	| "admin_sync"
	| "sweep"
	| "backfill"
	| "test"
	/** A super-admin action in the facility (e.g. approving a declined KYC record). */
	| "admin_action"

export type HyperbotOutboxState = "pending" | "sent" | "failed"

export type HyperbotOutboxRow = {
	id: string
	hvTransactionId: string
	decisionStatus: HyperbotForwardDecision
	applicationStatus: string
	source: HyperbotForwardSource
	historical: boolean
	payload: HyperbotKycForwardBody
	attempts: number
	createdAt: Date
}

export type HyperbotOutboxNewEntry = {
	hvTransactionId: string
	decisionStatus: HyperbotForwardDecision
	applicationStatus: string
	source: HyperbotForwardSource
	historical: boolean
	origin: HyperbotDecisionOrigin
	payload: HyperbotKycForwardBody
	/** Delay before the first send (scripts hold rows so the backend worker does not race them). */
	holdMs?: number
}

export type HyperbotOutboxAttemptUpdate = {
	state: HyperbotOutboxState
	attempts: number
	/** null keeps next_attempt_at as is (terminal states). */
	retryInMs: number | null
	httpStatus: number | null
	latencyMs: number
	error: string | null
}

export type HyperbotOutboxStats = {
	pendingCount: number
	oldestPendingCreatedAt: Date | null
	lastSentAt: Date | null
	recentDecisions: number
}

export interface HyperbotOutboxStore {
	/** Inserts unless the (transaction, decision) row exists or a pre-outbox claim covers it. */
	insert(entry: HyperbotOutboxNewEntry): Promise<{ id: string } | null>
	/** Leases due pending rows (or the given ids, due or not) for one send each. */
	claimDue(opts: { limit: number; leaseMs: number; ids?: string[] }): Promise<HyperbotOutboxRow[]>
	recordAttempt(id: string, update: HyperbotOutboxAttemptUpdate): Promise<void>
	markAlerted(id: string): Promise<void>
	stats(opts: { activityWindowHours: number }): Promise<HyperbotOutboxStats>
}

const nestLog = new Logger("HyperbotForwardOutbox")

type SqlRows<T> = { rows: T[] }
const rowsOf = <T>(result: unknown): T[] => (result as SqlRows<T>).rows ?? []

const toDate = (value: unknown): Date | null => {
	if (value === null || value === undefined) return null
	const date = value instanceof Date ? value : new Date(String(value))
	return Number.isNaN(date.getTime()) ? null : date
}

type DbOutboxRow = {
	id: string
	hv_transaction_id: string
	decision_status: HyperbotForwardDecision
	application_status: string
	source: HyperbotForwardSource
	historical: boolean
	payload: HyperbotKycForwardBody
	attempts: number
	created_at: unknown
}

export const dbHyperbotOutboxStore: HyperbotOutboxStore = {
	async insert(entry) {
		const holdMs = Math.max(0, Math.floor(entry.holdMs ?? 0))
		const result = await db.execute(sql`
			INSERT INTO hyperbot_kyc_forward_outbox
				(hv_transaction_id, decision_status, application_status, source, historical, origin, payload, next_attempt_at)
			SELECT ${entry.hvTransactionId}::text, ${entry.decisionStatus}::text, ${entry.applicationStatus}::text,
				${entry.source}::text, ${entry.historical}::boolean, ${entry.origin}::text,
				${JSON.stringify(entry.payload)}::jsonb, (now() AT TIME ZONE 'UTC') + (${holdMs}::int * interval '1 millisecond')
			WHERE NOT EXISTS (
				SELECT 1 FROM audit_events
				WHERE event_type = ${HYPERBOT_FORWARD_CLAIM_EVENT}
					AND target_table = ${HYPERBOT_FORWARD_CLAIM_TARGET}
					AND target_id = ${entry.hvTransactionId}
					AND payload->>'decisionStatus' = ${entry.decisionStatus}
			)
			ON CONFLICT (hv_transaction_id, decision_status) DO NOTHING
			RETURNING id
		`)
		const [row] = rowsOf<{ id: string }>(result)
		return row ? { id: row.id } : null
	},

	async claimDue({ limit, leaseMs, ids }) {
		const idFilter =
			ids && ids.length > 0
				? sql`AND id IN (${sql.join(
						ids.map(id => sql`${id}`),
						sql`, `
					)})`
				: sql`AND next_attempt_at <= (now() AT TIME ZONE 'UTC')`
		const result = await db.execute(sql`
			WITH candidate AS (
				SELECT id FROM hyperbot_kyc_forward_outbox
				WHERE state = 'pending' ${idFilter}
				ORDER BY next_attempt_at ASC, created_at ASC
				FOR UPDATE SKIP LOCKED
				LIMIT ${limit}
			)
			UPDATE hyperbot_kyc_forward_outbox AS o
			SET next_attempt_at = (now() AT TIME ZONE 'UTC') + (${leaseMs}::int * interval '1 millisecond'), updated_at = (now() AT TIME ZONE 'UTC')
			FROM candidate
			WHERE o.id = candidate.id
			RETURNING o.id, o.hv_transaction_id, o.decision_status, o.application_status, o.source,
				o.historical, o.payload, o.attempts, o.created_at AT TIME ZONE 'UTC' AS created_at
		`)
		return rowsOf<DbOutboxRow>(result).map(row => ({
			id: row.id,
			hvTransactionId: row.hv_transaction_id,
			decisionStatus: row.decision_status,
			applicationStatus: row.application_status,
			source: row.source,
			historical: row.historical,
			payload: row.payload,
			attempts: Number(row.attempts),
			createdAt: toDate(row.created_at) ?? new Date(),
		}))
	},

	async recordAttempt(id, update) {
		await db.execute(sql`
			UPDATE hyperbot_kyc_forward_outbox
			SET state = ${update.state}::text,
				attempts = ${update.attempts}::int,
				last_attempt_at = (now() AT TIME ZONE 'UTC'),
				last_http_status = ${update.httpStatus}::int,
				last_latency_ms = ${update.latencyMs}::int,
				last_error = ${update.error}::text,
				next_attempt_at = CASE WHEN ${update.retryInMs}::int IS NULL THEN next_attempt_at
					ELSE (now() AT TIME ZONE 'UTC') + (${update.retryInMs}::int * interval '1 millisecond') END,
				sent_at = CASE WHEN ${update.state}::text = 'sent' THEN (now() AT TIME ZONE 'UTC') ELSE sent_at END,
				failed_at = CASE WHEN ${update.state}::text = 'failed' THEN (now() AT TIME ZONE 'UTC') ELSE failed_at END,
				updated_at = (now() AT TIME ZONE 'UTC')
			WHERE id = ${id}
		`)
	},

	async markAlerted(id) {
		await db.execute(
			sql`UPDATE hyperbot_kyc_forward_outbox SET alerted_at = (now() AT TIME ZONE 'UTC'), updated_at = (now() AT TIME ZONE 'UTC') WHERE id = ${id}`
		)
	},

	async stats({ activityWindowHours }) {
		const result = await db.execute(sql`
			SELECT
				(SELECT count(*)::int FROM hyperbot_kyc_forward_outbox WHERE state = 'pending') AS pending_count,
				(SELECT min(created_at) AT TIME ZONE 'UTC' FROM hyperbot_kyc_forward_outbox WHERE state = 'pending') AS oldest_pending,
				GREATEST(
					(SELECT max(sent_at) FROM hyperbot_kyc_forward_outbox WHERE state = 'sent'),
					(SELECT max(occurred_at) FROM audit_events
						WHERE event_type = ${HYPERBOT_FORWARD_CLAIM_EVENT} AND target_table = ${HYPERBOT_FORWARD_CLAIM_TARGET})
				) AT TIME ZONE 'UTC' AS last_sent,
				(SELECT count(*)::int FROM hyperverge_transactions
					WHERE deleted_at IS NULL AND hv_transaction_id IS NOT NULL
						AND status IN ('success', 'fail', 'needs_review')
						AND coalesce(webhook_received_at, sdk_callback_at)
							>= (now() AT TIME ZONE 'UTC') - (${activityWindowHours}::int * interval '1 hour')) AS recent_decisions
		`)
		const [row] = rowsOf<{
			pending_count: number
			oldest_pending: unknown
			last_sent: unknown
			recent_decisions: number
		}>(result)
		return {
			pendingCount: Number(row?.pending_count ?? 0),
			oldestPendingCreatedAt: toDate(row?.oldest_pending),
			lastSentAt: toDate(row?.last_sent),
			recentDecisions: Number(row?.recent_decisions ?? 0),
		}
	},
}

/** What happens after an attempt: sent, retry after delayMs, or give up. */
export function planNextHyperbotAttempt(
	attempts: number,
	result: Pick<HyperbotPostResult, "kind">
): { state: HyperbotOutboxState; retryInMs: number | null } {
	if (result.kind === "ok") return { state: "sent", retryInMs: null }
	const limit =
		result.kind === "client"
			? HYPERBOT_OUTBOX_MAX_CLIENT_ERROR_ATTEMPTS
			: HYPERBOT_OUTBOX_MAX_ATTEMPTS
	if (attempts >= limit) return { state: "failed", retryInMs: null }
	const delay: number =
		HYPERBOT_OUTBOX_BACKOFF_MS[Math.min(attempts - 1, HYPERBOT_OUTBOX_BACKOFF_MS.length - 1)] ??
		21_600_000
	return { state: "pending", retryInMs: delay }
}

export type HyperbotOutboxDeps = {
	store?: HyperbotOutboxStore
	fetch?: typeof fetch
	log?: HyperbotForwardLog
	settings?: HyperbotForwardSettingsInput
	alert?: (
		kind: HyperbotRelayAlertKind,
		detail: Record<string, string | number | null>
	) => Promise<unknown>
	loadContext?: (hvTransactionId: string) => Promise<HyperbotForwardContext | null>
	now?: () => number
}

const kv = (value: string | number | null | undefined) =>
	value === null || value === undefined || value === "" ? "-" : String(value).replace(/\s+/g, "_")

/** One structured line per decision the facility applied or skipped for Hyper Bot. */
export function logHyperbotDecision(
	fields: {
		origin: HyperbotDecisionOrigin
		transactionId: string | null | undefined
		applicationStatus: string | null | undefined
		decision?: HyperbotForwardDecision | null
		source?: HyperbotForwardSource
		action: "enqueued" | "skipped"
		reason?: string
		notarioRecord?: false
	},
	log: HyperbotForwardLog = defaultHyperbotForwardLog()
): void {
	// Results for transactions the facility has no record of are logged at warn level.
	;(fields.notarioRecord === false ? log.warn : log.info)(
		`HYPERBOT_DECISION origin=${fields.origin} transactionId=${kv(fields.transactionId)} applicationStatus=${kv(fields.applicationStatus)} decision=${kv(fields.decision)} source=${fields.source ?? "live"} action=${fields.action} reason=${kv(fields.reason)}${fields.notarioRecord === false ? " notarioRecord=false" : ""}`
	)
}

/**
 * The one entry point for sending a KYC status to Hyper Bot (any feature may call it with a
 * HyperVerge-style applicationStatus, e.g. "manually_approved"). Queues one decision for Hyper Bot. Never throws. Returns what happened so callers and scripts
 * can report it; the same outcome is logged as HYPERBOT_DECISION.
 */
export async function enqueueHyperbotForward(
	input: {
		webhook: Record<string, unknown>
		applicationStatus: string | null | undefined
		origin: HyperbotDecisionOrigin
		source?: HyperbotForwardSource
		holdMs?: number
		/** Skip the immediate worker kick (scripts send their own rows). */
		noKick?: boolean
		/** false: HyperVerge sent a result for a transaction the facility has no record of. */
		notarioRecord?: false
	},
	deps: HyperbotOutboxDeps = {}
): Promise<{
	action: "enqueued" | "skipped"
	reason?: string
	id?: string
	body?: HyperbotKycForwardBody
}> {
	const log = deps.log ?? defaultHyperbotForwardLog()
	const source = input.source ?? "live"
	const transactionId = extractHyperbotTransactionId(input.webhook)
	const decision = forwardDecisionFor(input.applicationStatus)
	const report = (action: "enqueued" | "skipped", reason?: string) =>
		logHyperbotDecision(
			{
				origin: input.origin,
				transactionId,
				applicationStatus: input.applicationStatus,
				decision,
				source,
				action,
				reason,
				notarioRecord: input.notarioRecord,
			},
			log
		)
	try {
		if (!resolveHyperbotForwardSettings(deps.settings ?? {}, log)) {
			report("skipped", "forwarding_disabled")
			return { action: "skipped", reason: "forwarding_disabled" }
		}
		if (!transactionId) {
			report("skipped", "no_transaction_id")
			return { action: "skipped", reason: "no_transaction_id" }
		}
		if (!decision || !input.applicationStatus) {
			report("skipped", "undecided_status")
			return { action: "skipped", reason: "undecided_status" }
		}
		const body = await buildHyperbotForwardBodyFor(
			{ ...input.webhook, transactionId, applicationStatus: input.applicationStatus },
			{ source, notarioRecord: input.notarioRecord, loadContext: deps.loadContext, log }
		)
		if (!body) {
			report("skipped", "liveness_workflow")
			return { action: "skipped", reason: "liveness_workflow" }
		}
		const inserted = await (deps.store ?? dbHyperbotOutboxStore).insert({
			hvTransactionId: transactionId,
			decisionStatus: body.decisionStatus as HyperbotForwardDecision,
			applicationStatus: input.applicationStatus,
			source,
			historical: body.historical === true,
			origin: input.origin,
			payload: body,
			holdMs: input.holdMs,
		})
		if (!inserted) {
			report("skipped", "already_queued_or_sent")
			return { action: "skipped", reason: "already_queued_or_sent", body }
		}
		report("enqueued")
		if (!input.noKick && !input.holdMs) kickHyperbotForwardWorker(deps)
		return { action: "enqueued", id: inserted.id, body }
	} catch (error) {
		log.error(
			`HYPERBOT_FORWARD_ENQUEUE_FAILED origin=${input.origin} transactionId=${kv(transactionId)} error=${safeHyperbotError(error, undefined)}`
		)
		return { action: "skipped", reason: "enqueue_failed" }
	}
}

/**
 * Fire-and-forget entry point for the decision paths (webhook, refresh, reconcile, admin sync,
 * SDK close). A failed enqueue is logged; the reconcile sweep queues it again later.
 */
export function scheduleHyperbotForwardForDecision(
	webhook: Record<string, unknown>,
	applicationStatus: string | null | undefined,
	origin: HyperbotDecisionOrigin
): void {
	void enqueueHyperbotForward({ webhook, applicationStatus, origin })
}

export type HyperbotWorkerSummary = {
	disabled: boolean
	claimed: number
	sent: number
	retrying: number
	failed: number
}

/**
 * Sends due rows once each. Never throws. With noRetry, a failed attempt ends the row as failed
 * (used by one-off test sends so nothing is retried later).
 */
export async function processDueHyperbotForwards(
	deps: HyperbotOutboxDeps & { limit?: number; ids?: string[]; noRetry?: boolean } = {}
): Promise<HyperbotWorkerSummary> {
	const log = deps.log ?? defaultHyperbotForwardLog()
	const store = deps.store ?? dbHyperbotOutboxStore
	const alert = deps.alert ?? ((kind, detail) => raiseHyperbotRelayAlert(kind, detail))
	const summary: HyperbotWorkerSummary = {
		disabled: false,
		claimed: 0,
		sent: 0,
		retrying: 0,
		failed: 0,
	}
	const settings = resolveHyperbotForwardSettings(deps.settings ?? {}, log)
	if (!settings) return { ...summary, disabled: true }

	let rows: HyperbotOutboxRow[]
	try {
		rows = await store.claimDue({
			limit: deps.limit ?? HYPERBOT_OUTBOX_BATCH_SIZE,
			leaseMs: HYPERBOT_OUTBOX_LEASE_MS,
			ids: deps.ids,
		})
	} catch (error) {
		log.error(
			`HYPERBOT_FORWARD_CLAIM_DUE_FAILED error=${safeHyperbotError(error, settings.secret)}`
		)
		return summary
	}
	summary.claimed = rows.length

	for (const row of rows) {
		const result = await postHyperbotForward(
			settings.url,
			settings.secret,
			row.payload,
			deps.fetch,
			deps.now
		)
		const attempts = row.attempts + 1
		let plan = planNextHyperbotAttempt(attempts, result)
		if (deps.noRetry && plan.state === "pending") plan = { state: "failed", retryInMs: null }
		const outcome = plan.state === "sent" ? "sent" : plan.state === "pending" ? "retry" : "failed"
		const line = `HYPERBOT_FORWARD_ATTEMPT transactionId=${row.hvTransactionId} decision=${row.decisionStatus} source=${row.source} attempt=${attempts} httpStatus=${kv(result.status)} latencyMs=${result.latencyMs} outcome=${outcome}${plan.retryInMs !== null ? ` nextRetryInMs=${plan.retryInMs}` : ""}${result.error ? ` error=${result.error}` : ""}`
		if (outcome === "sent") log.info(line)
		else if (outcome === "retry") log.warn(line)
		else log.error(line)

		try {
			await store.recordAttempt(row.id, {
				state: plan.state,
				attempts,
				retryInMs: plan.retryInMs,
				httpStatus: result.status,
				latencyMs: result.latencyMs,
				error: result.error ?? (result.kind === "ok" ? null : `http_${kv(result.status)}`),
			})
		} catch (error) {
			// The lease expires and the row is tried again; a duplicate send is the worst case.
			log.error(
				`HYPERBOT_FORWARD_RECORD_FAILED transactionId=${row.hvTransactionId} error=${safeHyperbotError(error, settings.secret)}`
			)
		}

		if (plan.state === "sent") summary.sent += 1
		else if (plan.state === "pending") summary.retrying += 1
		else summary.failed += 1

		if (result.status === 401 || result.status === 403) {
			log.error(
				`HYPERBOT_FORWARD_AUTH_FAILED transactionId=${row.hvTransactionId} httpStatus=${result.status}`
			)
			await alert("auth_failed", {
				transactionId: row.hvTransactionId,
				httpStatus: result.status,
				attempt: attempts,
			}).catch(() => undefined)
		}
		if (plan.state === "failed") {
			await alert("gave_up", {
				transactionId: row.hvTransactionId,
				decision: row.decisionStatus,
				source: row.source,
				attempts,
				httpStatus: result.status,
				error: result.error ?? null,
			}).catch(() => undefined)
			await store.markAlerted(row.id).catch(() => undefined)
		}
	}
	return summary
}

let workerRunning = false
let workerRerun = false

/** Runs the worker now in this process (after an enqueue). Overlapping kicks coalesce. */
export function kickHyperbotForwardWorker(deps: HyperbotOutboxDeps = {}): void {
	if (workerRunning) {
		workerRerun = true
		return
	}
	workerRunning = true
	void (async () => {
		try {
			do {
				workerRerun = false
				await processDueHyperbotForwards(deps)
			} while (workerRerun)
		} catch (error) {
			nestLog.error(`HYPERBOT_FORWARD_WORKER_FAILED error=${safeHyperbotError(error, undefined)}`)
		} finally {
			workerRunning = false
		}
	})()
}

export const HYPERBOT_BACKLOG_ALERT_MS = 15 * 60_000

/** Raises backlog_stale and no_forwards alerts. Never throws. */
export async function runHyperbotForwardMonitor(
	deps: HyperbotOutboxDeps & { staleHours?: number } = {}
): Promise<HyperbotOutboxStats | null> {
	const log = deps.log ?? defaultHyperbotForwardLog()
	if (!resolveHyperbotForwardSettings(deps.settings ?? {}, log)) return null
	const store = deps.store ?? dbHyperbotOutboxStore
	const alert = deps.alert ?? ((kind, detail) => raiseHyperbotRelayAlert(kind, detail))
	const now = (deps.now ?? Date.now)()
	const staleHours = deps.staleHours ?? 6
	try {
		const stats = await store.stats({ activityWindowHours: staleHours })
		if (stats.oldestPendingCreatedAt) {
			const ageMs = now - stats.oldestPendingCreatedAt.getTime()
			if (ageMs > HYPERBOT_BACKLOG_ALERT_MS) {
				await alert("backlog_stale", {
					pending: stats.pendingCount,
					oldestPendingMinutes: Math.round(ageMs / 60_000),
				})
			}
		}
		const lastSentAge = stats.lastSentAt ? now - stats.lastSentAt.getTime() : null
		if (
			stats.recentDecisions > 0 &&
			(lastSentAge === null || lastSentAge > staleHours * 3_600_000)
		) {
			await alert("no_forwards", {
				decisionsInWindow: stats.recentDecisions,
				windowHours: staleHours,
				lastSentAt: stats.lastSentAt ? stats.lastSentAt.toISOString() : null,
			})
		}
		log.info(
			`HYPERBOT_FORWARD_MONITOR pending=${stats.pendingCount} oldestPending=${stats.oldestPendingCreatedAt?.toISOString() ?? "-"} lastSent=${stats.lastSentAt?.toISOString() ?? "-"} recentDecisions=${stats.recentDecisions}`
		)
		return stats
	} catch (error) {
		log.error(`HYPERBOT_FORWARD_MONITOR_FAILED error=${safeHyperbotError(error, undefined)}`)
		return null
	}
}
