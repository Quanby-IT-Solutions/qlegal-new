/**
 * Disposable local Postgres only. Refuses any non-loopback or non-test database.
 * Applies the Hyper Bot outbox migration against stub hyperverge_transactions / audit_events
 * tables, then runs the real SQL store, worker and sweep against it.
 *
 * Skips unless HYPERBOT_OUTBOX_TEST_DATABASE_URL is set, e.g.
 * postgres://qlegal_load_test@127.0.0.1:55432/qlegal_load_test
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "pg"

const databaseUrl = process.env.HYPERBOT_OUTBOX_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip

jest.mock("@/config/env.config", () => ({
	env: {
		HYPERBOT_FORWARD_URL: "https://hyperbot.example/hook",
		HYPERBOT_WEBHOOK_SECRET: "super-secret-value",
	},
}))

jest.mock("@/common/database/database.client", () => {
	const { drizzle } = jest.requireActual("drizzle-orm/node-postgres")
	const { Pool } = jest.requireActual("pg")
	const url = process.env.HYPERBOT_OUTBOX_TEST_DATABASE_URL
	const pool = url ? new Pool({ connectionString: url, max: 4 }) : null
	return { db: pool ? drizzle({ client: pool }) : {}, dbPool: pool }
})

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!parsed.pathname.endsWith("qlegal_load_test")) {
		throw new Error(`Refusing non-test database ${parsed.pathname}`)
	}
}

suite("Hyper Bot outbox (Postgres)", () => {
	let client: Client
	// Loaded after the env check so the mocked db only connects in this suite.
	let outbox: typeof import("./hyperbot-forward-outbox")
	let sweep: typeof import("./hyperbot-forward-sweep")
	const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn() }
	const alert = jest.fn(async () => undefined)
	const loadContext = async () => null

	beforeAll(async () => {
		assertLocalTestDatabase(databaseUrl!)
		client = new Client({ connectionString: databaseUrl })
		await client.connect()
		await client.query("DROP TABLE IF EXISTS hyperbot_kyc_forward_outbox")
		await client.query("DROP TABLE IF EXISTS hyperverge_transactions")
		await client.query("DROP TABLE IF EXISTS audit_events")
		await client.query(`CREATE TABLE hyperverge_transactions (
			id text PRIMARY KEY, hv_transaction_id text UNIQUE, status text NOT NULL,
			source text NOT NULL DEFAULT 'hyperverge', raw_response_json jsonb, hv_results_json jsonb,
			sdk_callback_at timestamp, webhook_received_at timestamp, deleted_at timestamp,
			created_at timestamp NOT NULL DEFAULT now())`)
		await client.query(`CREATE TABLE audit_events (
			id text PRIMARY KEY DEFAULT gen_random_uuid()::text, event_type text NOT NULL, target_table text,
			target_id text, payload jsonb, occurred_at timestamp NOT NULL DEFAULT now())`)
		const migration = readFileSync(
			join(
				process.cwd(),
				"../../packages/db/src/migrations/20261217070000_hyperbot_kyc_forward_outbox/migration.sql"
			),
			"utf8"
		)
		await client.query(migration)
		outbox = await import("./hyperbot-forward-outbox")
		sweep = await import("./hyperbot-forward-sweep")
	})

	afterAll(async () => {
		await client?.end()
		const { dbPool } = jest.requireMock("@/common/database/database.client") as {
			dbPool: { end: () => Promise<void> } | null
		}
		await dbPool?.end()
	})

	beforeEach(async () => {
		jest.clearAllMocks()
		await client.query(
			"TRUNCATE hyperbot_kyc_forward_outbox, hyperverge_transactions, audit_events"
		)
	})

	const fetchWith = (statuses: number[]) => {
		const queue = [...statuses]
		return jest.fn(
			async () => new Response(null, { status: queue.length > 1 ? queue.shift()! : queue[0]! })
		) as unknown as typeof fetch
	}

	async function rows() {
		return (await client.query("SELECT * FROM hyperbot_kyc_forward_outbox ORDER BY created_at"))
			.rows
	}

	it("dedupes per decision, honours pre-outbox claims, and sends after a 2xx", async () => {
		await client.query(
			"INSERT INTO audit_events (event_type, target_table, target_id, payload) VALUES ('hyperbot_kyc_forward_claimed', 'hyperbot_kyc_forward', 'hv-old', '{\"decisionStatus\":\"success\"}')"
		)
		const deps = { log, alert, loadContext }
		const enqueue = (id: string, status: string) =>
			outbox.enqueueHyperbotForward(
				{
					webhook: { transactionId: id },
					applicationStatus: status,
					origin: "webhook",
					noKick: true,
				},
				deps
			)
		await expect(enqueue("hv-1", "auto_approved")).resolves.toMatchObject({ action: "enqueued" })
		await expect(enqueue("hv-1", "auto_approved")).resolves.toMatchObject({ action: "skipped" })
		await expect(enqueue("hv-old", "auto_approved")).resolves.toMatchObject({ action: "skipped" })
		await expect(enqueue("hv-2", "user_cancelled")).resolves.toMatchObject({ action: "enqueued" })

		const fetchImpl = fetchWith([200])
		await expect(
			outbox.processDueHyperbotForwards({ log, alert, fetch: fetchImpl })
		).resolves.toMatchObject({ claimed: 2, sent: 2 })
		const all = await rows()
		expect(
			all.map(r => [
				r.hv_transaction_id,
				r.decision_status,
				r.state,
				r.attempts,
				r.last_http_status,
			])
		).toEqual([
			["hv-1", "success", "sent", 1, 200],
			["hv-2", "user_cancelled", "sent", 1, 200],
		])
		expect(all.every(r => r.sent_at instanceof Date)).toBe(true)
	})

	it("schedules a retry with backoff on 503 and only one worker claims a row", async () => {
		await outbox.enqueueHyperbotForward(
			{
				webhook: { transactionId: "hv-3" },
				applicationStatus: "auto_declined",
				origin: "webhook",
				noKick: true,
			},
			{ log, loadContext }
		)
		const slow = jest.fn(async () => {
			await new Promise(resolve => setTimeout(resolve, 100))
			return new Response(null, { status: 503 })
		}) as unknown as typeof fetch
		const [a, b] = await Promise.all([
			outbox.processDueHyperbotForwards({ log, alert, fetch: slow }),
			outbox.processDueHyperbotForwards({ log, alert, fetch: slow }),
		])
		expect(a.claimed + b.claimed).toBe(1)
		const [row] = await rows()
		expect(row).toMatchObject({ state: "pending", attempts: 1, last_http_status: 503 })
		const {
			rows: [gap],
		} = await client.query(
			"SELECT extract(epoch FROM next_attempt_at - last_attempt_at)::int AS s FROM hyperbot_kyc_forward_outbox"
		)
		expect(gap.s).toBeGreaterThanOrEqual(29)
		expect(gap.s).toBeLessThanOrEqual(31)
		// Not due yet: nothing is claimed.
		await expect(
			outbox.processDueHyperbotForwards({ log, alert, fetch: fetchWith([200]) })
		).resolves.toMatchObject({ claimed: 0 })
		// Make it due (as after 30 s, or after a restart), then it is sent.
		await client.query(
			"UPDATE hyperbot_kyc_forward_outbox SET next_attempt_at = (now() AT TIME ZONE 'UTC') - interval '1 second'"
		)
		await expect(
			outbox.processDueHyperbotForwards({ log, alert, fetch: fetchWith([200]) })
		).resolves.toMatchObject({ sent: 1 })
		expect((await rows())[0]).toMatchObject({ state: "sent", attempts: 2 })
	})

	it("gives up after the last backoff step and records the alert", async () => {
		await outbox.enqueueHyperbotForward(
			{
				webhook: { transactionId: "hv-4" },
				applicationStatus: "needs_review",
				origin: "webhook",
				noKick: true,
			},
			{ log, loadContext }
		)
		for (let i = 0; i < outbox.HYPERBOT_OUTBOX_MAX_ATTEMPTS; i++) {
			await client.query(
				"UPDATE hyperbot_kyc_forward_outbox SET next_attempt_at = (now() AT TIME ZONE 'UTC') - interval '1 second' WHERE state = 'pending'"
			)
			await outbox.processDueHyperbotForwards({ log, alert, fetch: fetchWith([500]) })
		}
		const [row] = await rows()
		expect(row).toMatchObject({ state: "failed", attempts: outbox.HYPERBOT_OUTBOX_MAX_ATTEMPTS })
		expect(row.failed_at).toBeInstanceOf(Date)
		expect(row.alerted_at).toBeInstanceOf(Date)
		expect(alert).toHaveBeenCalledWith(
			"gave_up",
			expect.objectContaining({ transactionId: "hv-4" })
		)
	})

	it("sweeps decided rows that were never queued, and reports monitor stats", async () => {
		await client.query(`INSERT INTO hyperverge_transactions (id, hv_transaction_id, status, raw_response_json, hv_results_json, webhook_received_at, sdk_callback_at) VALUES
			('k1', 'hv-a', 'fail', '{"workflowKind":"onboarding","applicationStatus":"auto_declined"}', NULL, (now() AT TIME ZONE 'UTC') - interval '10 minutes', NULL),
			('k2', 'hv-b', 'fail', '{"workflowKind":"onboarding","sdkCallback":{"status":"user_cancelled"}}', NULL, NULL, (now() AT TIME ZONE 'UTC') - interval '5 minutes'),
			('k3', 'hv-c', 'success', '{"workflowKind":"liveness","applicationStatus":"auto_approved"}', NULL, (now() AT TIME ZONE 'UTC'), NULL),
			('k4', 'hv-d', 'success', '{"workflowKind":"onboarding","applicationStatus":"auto_approved"}', NULL, (now() AT TIME ZONE 'UTC') - interval '30 hours', NULL),
			('k5', 'hv-e', 'fail', '{"workflowKind":"onboarding"}', '{"default":{"logs":{"status":"success","result":{"applicationStatus":"auto_declined"}},"at":"x","source":"output"}}', NULL, (now() AT TIME ZONE 'UTC') - interval '1 minute')`)
		await expect(
			sweep.runHyperbotForwardSweep({ log, loadContext, lookbackHours: 6 })
		).resolves.toEqual({ scanned: 4, enqueued: 3, skipped: 1 })
		// Running it again queues nothing new.
		await expect(
			sweep.runHyperbotForwardSweep({ log, loadContext, lookbackHours: 6 })
		).resolves.toMatchObject({ enqueued: 0 })
		const queued = await rows()
		expect(
			queued
				.map(r => [r.hv_transaction_id, r.application_status, r.decision_status, r.origin])
				.sort()
		).toEqual([
			["hv-a", "auto_declined", "fail", "sweep"],
			["hv-b", "user_cancelled", "user_cancelled", "sweep"],
			["hv-e", "auto_declined", "fail", "sweep"],
		])
		const stats = await outbox.dbHyperbotOutboxStore.stats({ activityWindowHours: 6 })
		expect(stats).toMatchObject({ pendingCount: 3, recentDecisions: 4, lastSentAt: null })
		expect(stats.oldestPendingCreatedAt).toBeInstanceOf(Date)
	})

	it("loads backfill candidates by created_at window with what was already forwarded", async () => {
		await client.query(`INSERT INTO hyperverge_transactions (id, hv_transaction_id, status, raw_response_json, created_at, webhook_received_at) VALUES
			('k1', 'hv-a', 'needs_review', '{"applicationStatus":"needs_review"}', '2026-12-15T00:00:00Z', '2026-12-15T00:01:00Z'),
			('k2', 'hv-b', 'success', '{"applicationStatus":"manually_approved"}', '2026-12-15T01:00:00Z', '2026-12-15T01:01:00Z'),
			('k3', 'hv-c', 'success', '{"applicationStatus":"auto_approved"}', '2026-12-17T00:00:00Z', '2026-12-17T00:01:00Z')`)
		await client.query(
			"INSERT INTO audit_events (event_type, target_table, target_id, payload) VALUES ('hyperbot_kyc_forward_claimed', 'hyperbot_kyc_forward', 'hv-b', '{\"decisionStatus\":\"needs_review\"}')"
		)
		const candidates = await sweep.loadHyperbotCandidates({
			column: "created",
			from: new Date("2026-12-14T16:53:00Z"),
			to: new Date("2026-12-15T20:57:00Z"),
			limit: 100,
		})
		const plans = candidates.map(c => sweep.planHyperbotCandidate(c, { mode: "backfill" }))
		expect(plans.map(p => [p.transactionId, p.action, p.reason ?? null])).toEqual([
			["hv-a", "enqueue", null],
			["hv-b", "skip", "already_forwarded"],
		])
	})
})
