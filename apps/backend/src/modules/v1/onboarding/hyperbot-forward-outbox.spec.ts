import {
	enqueueHyperbotForward,
	HYPERBOT_OUTBOX_BACKOFF_MS,
	HYPERBOT_OUTBOX_MAX_ATTEMPTS,
	HYPERBOT_OUTBOX_MAX_CLIENT_ERROR_ATTEMPTS,
	planNextHyperbotAttempt,
	processDueHyperbotForwards,
	runHyperbotForwardMonitor,
	type HyperbotOutboxNewEntry,
	type HyperbotOutboxRow,
	type HyperbotOutboxStats,
	type HyperbotOutboxStore,
} from "./hyperbot-forward-outbox"
import type { HyperbotForwardContext, HyperbotForwardLog } from "./hyperbot-kyc-forward"

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERBOT_FORWARD_URL: "https://hyperbot.example/hook",
		HYPERBOT_WEBHOOK_SECRET: "super-secret-value",
	},
}))

jest.mock("@/common/database/database.client", () => ({
	db: { execute: jest.fn(), select: jest.fn() },
}))

const SECRET = "super-secret-value"

type MemRow = HyperbotOutboxRow & {
	state: "pending" | "sent" | "failed"
	nextAttemptAt: number
	origin: string
	lastHttpStatus: number | null
	alerted: boolean
}

/**
 * In-memory outbox with the same rules as the SQL store: one row per (transaction, decision),
 * pre-outbox claims block inserts, claims lease rows, and the clock is controllable.
 */
class MemoryOutbox implements HyperbotOutboxStore {
	rows: MemRow[] = []
	legacyClaims: { transactionId: string; decision: string }[] = []
	clock = Date.parse("2026-12-17T00:00:00Z")
	stats_: Partial<HyperbotOutboxStats> = {}

	async insert(entry: HyperbotOutboxNewEntry) {
		if (
			this.rows.some(
				r =>
					r.hvTransactionId === entry.hvTransactionId && r.decisionStatus === entry.decisionStatus
			)
		)
			return null
		if (
			this.legacyClaims.some(
				c => c.transactionId === entry.hvTransactionId && c.decision === entry.decisionStatus
			)
		)
			return null
		const row: MemRow = {
			id: `ob-${this.rows.length + 1}`,
			hvTransactionId: entry.hvTransactionId,
			decisionStatus: entry.decisionStatus,
			applicationStatus: entry.applicationStatus,
			source: entry.source,
			historical: entry.historical,
			payload: entry.payload,
			attempts: 0,
			createdAt: new Date(this.clock),
			state: "pending",
			nextAttemptAt: this.clock + (entry.holdMs ?? 0),
			origin: entry.origin,
			lastHttpStatus: null,
			alerted: false,
		}
		this.rows.push(row)
		return { id: row.id }
	}

	async claimDue({ limit, leaseMs, ids }: { limit: number; leaseMs: number; ids?: string[] }) {
		const due = this.rows
			.filter(
				r => r.state === "pending" && (ids ? ids.includes(r.id) : r.nextAttemptAt <= this.clock)
			)
			.slice(0, limit)
		for (const row of due) row.nextAttemptAt = this.clock + leaseMs
		return due.map(row => ({ ...row }))
	}

	async recordAttempt(
		id: string,
		update: {
			state: MemRow["state"]
			attempts: number
			retryInMs: number | null
			httpStatus: number | null
		}
	) {
		const row = this.rows.find(r => r.id === id)!
		row.state = update.state
		row.attempts = update.attempts
		row.lastHttpStatus = update.httpStatus
		if (update.retryInMs !== null) row.nextAttemptAt = this.clock + update.retryInMs
	}

	async markAlerted(id: string) {
		this.rows.find(r => r.id === id)!.alerted = true
	}

	async stats() {
		const pending = this.rows.filter(r => r.state === "pending")
		return {
			pendingCount: pending.length,
			oldestPendingCreatedAt: pending[0]?.createdAt ?? null,
			lastSentAt: null,
			recentDecisions: 0,
			...this.stats_,
		}
	}
}

function logger(): HyperbotForwardLog & {
	info: jest.Mock
	warn: jest.Mock
	error: jest.Mock
	lines: () => string
} {
	const info = jest.fn()
	const warn = jest.fn()
	const error = jest.fn()
	return {
		info,
		warn,
		error,
		lines: () => [...info.mock.calls, ...warn.mock.calls, ...error.mock.calls].flat().join("\n"),
	}
}

const context: HyperbotForwardContext = {
	id: "kyc-1",
	userId: "user-1",
	hvTransactionId: "hv-1",
	rawResponseJson: { workflowKind: "onboarding" },
	ocrJson: null,
	hvResultsJson: null,
}

function setup(responses: Array<number | Error> = [200]) {
	const store = new MemoryOutbox()
	const log = logger()
	const alert = jest.fn(async () => undefined)
	const queue = [...responses]
	const fetchImpl = jest.fn(async () => {
		const next = queue.length > 1 ? queue.shift()! : queue[0]!
		if (next instanceof Error) throw next
		return new Response(null, { status: next })
	})
	const deps = {
		store,
		log,
		alert,
		fetch: fetchImpl as unknown as typeof fetch,
		loadContext: async () => context,
		now: () => store.clock,
	}
	return { store, log, alert, fetchImpl, deps }
}

async function enqueue(
	deps: ReturnType<typeof setup>["deps"],
	status: string,
	extra: Record<string, unknown> = {}
) {
	return enqueueHyperbotForward(
		{
			webhook: { transactionId: "hv-1", applicationStatus: status, ...extra },
			applicationStatus: status,
			origin: "webhook",
			noKick: true,
		},
		deps
	)
}

describe("planNextHyperbotAttempt", () => {
	it("backs off 30 s, 2 m, 10 m, 1 h, 6 h on server errors, then gives up", () => {
		const delays: Array<number | null> = []
		for (let attempt = 1; attempt <= HYPERBOT_OUTBOX_MAX_ATTEMPTS; attempt++) {
			delays.push(planNextHyperbotAttempt(attempt, { kind: "server" }).retryInMs)
		}
		expect(delays).toEqual([30_000, 120_000, 600_000, 3_600_000, 21_600_000, null])
		expect(planNextHyperbotAttempt(HYPERBOT_OUTBOX_MAX_ATTEMPTS, { kind: "server" }).state).toBe(
			"failed"
		)
		expect([...HYPERBOT_OUTBOX_BACKOFF_MS]).toEqual([
			30_000, 120_000, 600_000, 3_600_000, 21_600_000,
		])
	})

	it("retries client errors only a few times", () => {
		expect(planNextHyperbotAttempt(1, { kind: "client" })).toEqual({
			state: "pending",
			retryInMs: 30_000,
		})
		expect(
			planNextHyperbotAttempt(HYPERBOT_OUTBOX_MAX_CLIENT_ERROR_ATTEMPTS, { kind: "client" }).state
		).toBe("failed")
	})

	it("marks a 2xx sent", () => {
		expect(planNextHyperbotAttempt(1, { kind: "ok" })).toEqual({ state: "sent", retryInMs: null })
	})
})

describe("enqueueHyperbotForward", () => {
	it("queues one live row per decision and logs the decision", async () => {
		const { store, log, deps } = setup()
		await expect(enqueue(deps, "auto_approved")).resolves.toMatchObject({ action: "enqueued" })
		await expect(enqueue(deps, "auto_approved")).resolves.toMatchObject({
			action: "skipped",
			reason: "already_queued_or_sent",
		})
		expect(store.rows).toHaveLength(1)
		expect(store.rows[0]).toMatchObject({
			decisionStatus: "success",
			source: "live",
			historical: false,
			origin: "webhook",
		})
		expect(store.rows[0]?.payload).toMatchObject({ source: "live", notarioKycId: "kyc-1" })
		expect(log.info).toHaveBeenCalledWith(
			expect.stringMatching(
				/^HYPERBOT_DECISION origin=webhook transactionId=hv-1 applicationStatus=auto_approved decision=success source=live action=enqueued/
			)
		)
	})

	it("queues a later different decision for the same transaction", async () => {
		const { store, deps } = setup()
		await enqueue(deps, "needs_review")
		await enqueue(deps, "manually_declined")
		expect(store.rows.map(r => r.decisionStatus)).toEqual(["needs_review", "fail"])
	})

	it("queues user_cancelled under its own label", async () => {
		const { store, deps } = setup()
		await enqueue(deps, "user_cancelled")
		expect(store.rows[0]?.payload).toMatchObject({
			applicationStatus: "user_cancelled",
			decisionStatus: "user_cancelled",
			source: "live",
		})
	})

	it("does not queue a decision a pre-outbox claim already sent", async () => {
		const { store, deps } = setup()
		store.legacyClaims.push({ transactionId: "hv-1", decision: "success" })
		await expect(enqueue(deps, "auto_approved")).resolves.toMatchObject({ action: "skipped" })
		expect(store.rows).toHaveLength(0)
	})

	it("skips undecided statuses, liveness workflows and disabled forwarding with a reason", async () => {
		const { deps, log } = setup()
		await expect(enqueue(deps, "kyc_in_progress")).resolves.toMatchObject({
			reason: "undecided_status",
		})
		await expect(
			enqueueHyperbotForward(
				{
					webhook: { transactionId: "hv-1", applicationStatus: "auto_approved" },
					applicationStatus: "auto_approved",
					origin: "reconcile",
					noKick: true,
				},
				{
					...deps,
					loadContext: async () => ({ ...context, rawResponseJson: { workflowKind: "liveness" } }),
				}
			)
		).resolves.toMatchObject({ reason: "liveness_workflow" })
		await expect(
			enqueueHyperbotForward(
				{
					webhook: { transactionId: "hv-1" },
					applicationStatus: "auto_approved",
					origin: "reconcile",
					noKick: true,
				},
				{ ...deps, settings: { url: "" } }
			)
		).resolves.toMatchObject({ reason: "forwarding_disabled" })
		expect(log.lines()).toContain("reason=undecided_status")
	})

	it("queues backfill rows as historical", async () => {
		const { store, deps } = setup()
		await enqueueHyperbotForward(
			{
				webhook: { transactionId: "hv-1" },
				applicationStatus: "needs_review",
				origin: "backfill",
				source: "backfill",
				noKick: true,
			},
			deps
		)
		expect(store.rows[0]).toMatchObject({ source: "backfill", historical: true })
		expect(store.rows[0]?.payload).toMatchObject({ source: "backfill", historical: true })
	})

	it("queues a result with no facility record as notarioRecord false and logs it at warn", async () => {
		const { store, log, deps } = setup()
		const loadContext = jest.fn()
		await enqueueHyperbotForward(
			{
				webhook: {
					transactionId: "c6cbbec0",
					applicationStatus: "auto_declined",
					status: "auto_declined",
					workflowId: "wf_1",
					appId: "app_1",
				},
				applicationStatus: "auto_declined",
				origin: "webhook",
				notarioRecord: false,
				noKick: true,
			},
			{ ...deps, loadContext }
		)
		expect(loadContext).not.toHaveBeenCalled()
		expect(store.rows[0]?.payload).toEqual({
			transactionId: "c6cbbec0",
			hypervergeTransactionId: "c6cbbec0",
			applicationStatus: "auto_declined",
			decisionStatus: "fail",
			source: "live",
			notarioRecord: false,
			status: "auto_declined",
			workflowId: "wf_1",
			appId: "app_1",
		})
		expect(log.warn).toHaveBeenCalledWith(expect.stringContaining("notarioRecord=false"))
	})

	it("never throws when the store fails", async () => {
		const { store, log, deps } = setup()
		store.insert = async () => {
			throw new Error("db down")
		}
		await expect(enqueue(deps, "auto_approved")).resolves.toMatchObject({
			reason: "enqueue_failed",
		})
		expect(log.error).toHaveBeenCalledWith(
			expect.stringContaining("HYPERBOT_FORWARD_ENQUEUE_FAILED")
		)
	})
})

describe("processDueHyperbotForwards", () => {
	it("sends a pending row once and marks it sent only after a 2xx", async () => {
		const { store, log, fetchImpl, deps } = setup([200])
		await enqueue(deps, "auto_approved")
		await expect(processDueHyperbotForwards(deps)).resolves.toMatchObject({ claimed: 1, sent: 1 })
		expect(store.rows[0]).toMatchObject({ state: "sent", attempts: 1, lastHttpStatus: 200 })
		await processDueHyperbotForwards(deps)
		expect(fetchImpl).toHaveBeenCalledTimes(1)
		expect(log.info).toHaveBeenCalledWith(
			expect.stringMatching(
				/HYPERBOT_FORWARD_ATTEMPT transactionId=hv-1 decision=success source=live attempt=1 httpStatus=200 latencyMs=\d+ outcome=sent/
			)
		)
		expect(log.lines()).not.toContain(SECRET)
	})

	it("retries 5xx and network errors on the backoff schedule, then gives up and alerts", async () => {
		const { store, alert, fetchImpl, deps } = setup([
			503,
			new Error("ECONNREFUSED"),
			502,
			503,
			500,
			503,
		])
		await enqueue(deps, "auto_declined")
		for (let i = 0; i < HYPERBOT_OUTBOX_MAX_ATTEMPTS; i++) {
			await processDueHyperbotForwards(deps)
			// Not due again until its backoff passes.
			await processDueHyperbotForwards(deps)
			const delay = HYPERBOT_OUTBOX_BACKOFF_MS[i]
			if (delay) store.clock += delay
		}
		expect(fetchImpl).toHaveBeenCalledTimes(HYPERBOT_OUTBOX_MAX_ATTEMPTS)
		expect(store.rows[0]).toMatchObject({
			state: "failed",
			attempts: HYPERBOT_OUTBOX_MAX_ATTEMPTS,
			alerted: true,
		})
		expect(alert).toHaveBeenCalledWith(
			"gave_up",
			expect.objectContaining({ transactionId: "hv-1", decision: "fail" })
		)
	})

	it("recovers when Hyper Bot comes back during the backoff", async () => {
		const { store, deps } = setup([503, 503, 200])
		await enqueue(deps, "needs_review")
		await processDueHyperbotForwards(deps)
		store.clock += 30_000
		await processDueHyperbotForwards(deps)
		store.clock += 120_000
		await processDueHyperbotForwards(deps)
		expect(store.rows[0]).toMatchObject({ state: "sent", attempts: 3 })
	})

	it("alerts AUTH_FAILED on 401 and stops after the client-error limit", async () => {
		const { store, alert, log, deps } = setup([401])
		await enqueue(deps, "auto_approved")
		for (let i = 0; i < 5; i++) {
			await processDueHyperbotForwards(deps)
			store.clock += 6 * 3_600_000
		}
		expect(store.rows[0]).toMatchObject({
			state: "failed",
			attempts: HYPERBOT_OUTBOX_MAX_CLIENT_ERROR_ATTEMPTS,
		})
		expect(alert).toHaveBeenCalledWith("auth_failed", expect.objectContaining({ httpStatus: 401 }))
		expect(log.error).toHaveBeenCalledWith(expect.stringContaining("HYPERBOT_FORWARD_AUTH_FAILED"))
	})

	it("picks a pending retry up again with a fresh worker (restart)", async () => {
		const { store, deps } = setup([503])
		await enqueue(deps, "auto_approved")
		await processDueHyperbotForwards(deps)
		expect(store.rows[0]).toMatchObject({ state: "pending", attempts: 1 })
		// A new process: only the store survives.
		const fresh = setup([200])
		fresh.store.rows = store.rows
		fresh.store.clock = store.clock + 30_000
		await processDueHyperbotForwards(fresh.deps)
		expect(store.rows[0]).toMatchObject({ state: "sent", attempts: 2 })
	})

	it("retries a row whose lease expired after a crash mid-send", async () => {
		const { store, deps } = setup([200])
		await enqueue(deps, "auto_approved")
		await store.claimDue({ limit: 10, leaseMs: 60_000 }) // claimed, then the process died
		await expect(processDueHyperbotForwards(deps)).resolves.toMatchObject({ claimed: 0 })
		store.clock += 60_000
		await expect(processDueHyperbotForwards(deps)).resolves.toMatchObject({ sent: 1 })
	})

	it("ends a row as failed without retry when noRetry is set", async () => {
		const { store, deps } = setup([503])
		const { id } = (await enqueue(deps, "auto_approved")) as { id: string }
		await processDueHyperbotForwards({ ...deps, ids: [id], noRetry: true })
		expect(store.rows[0]).toMatchObject({ state: "failed", attempts: 1 })
	})

	it("leaves rows pending while forwarding is off", async () => {
		const { store, fetchImpl, deps } = setup([200])
		await enqueue(deps, "auto_approved")
		await expect(
			processDueHyperbotForwards({ ...deps, settings: { secret: "" } })
		).resolves.toMatchObject({ disabled: true })
		expect(fetchImpl).not.toHaveBeenCalled()
		expect(store.rows[0]?.state).toBe("pending")
	})
})

describe("runHyperbotForwardMonitor", () => {
	it("alerts when the oldest pending row is older than 15 minutes", async () => {
		const { store, alert, deps } = setup()
		await enqueue(deps, "auto_approved")
		store.clock += 16 * 60_000
		await runHyperbotForwardMonitor(deps)
		expect(alert).toHaveBeenCalledWith(
			"backlog_stale",
			expect.objectContaining({ pending: 1, oldestPendingMinutes: 16 })
		)
	})

	it("alerts when KYC is active but nothing was forwarded for N hours", async () => {
		const { store, alert, deps } = setup()
		store.stats_ = { recentDecisions: 3, lastSentAt: new Date(store.clock - 7 * 3_600_000) }
		await runHyperbotForwardMonitor({ ...deps, staleHours: 6 })
		expect(alert).toHaveBeenCalledWith(
			"no_forwards",
			expect.objectContaining({ decisionsInWindow: 3, windowHours: 6 })
		)
	})

	it("stays quiet when forwards are flowing", async () => {
		const { store, alert, deps } = setup()
		store.stats_ = { recentDecisions: 3, lastSentAt: new Date(store.clock - 60_000) }
		await runHyperbotForwardMonitor(deps)
		expect(alert).not.toHaveBeenCalled()
	})
})
