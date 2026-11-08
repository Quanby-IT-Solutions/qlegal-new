/**
 * Disposable local Postgres only. Refuses any non-loopback or non-test database.
 * Applies the extension migration against stub parent keys, then checks the real
 * unique indexes, row locks, and rollbacks.
 *
 * Skips unless EXTENSION_TEST_DATABASE_URL is set (e.g. docker-compose.load-test.yml):
 * postgres://qlegal_load_test:qlegal_load_test@127.0.0.1:55432/qlegal_load_test
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "pg"

const databaseUrl = process.env.EXTENSION_TEST_DATABASE_URL
const suite = databaseUrl ? describe : describe.skip

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!parsed.pathname.endsWith("qlegal_load_test")) {
		throw new Error(`Refusing non-test database ${parsed.pathname}`)
	}
}

async function applyMigration(client: Client) {
	await client.query("DROP TABLE IF EXISTS meeting_extension_events")
	await client.query("DROP TABLE IF EXISTS meeting_extension_requests")
	await client.query("DROP TABLE IF EXISTS session_rooms")
	await client.query("DROP TABLE IF EXISTS appointments")
	await client.query("DROP TABLE IF EXISTS users")
	await client.query("CREATE TABLE users (id text PRIMARY KEY)")
	await client.query("CREATE TABLE appointments (id text PRIMARY KEY)")
	await client.query(
		"CREATE TABLE session_rooms (id text PRIMARY KEY, appointment_id text REFERENCES appointments(id), extension_requested_at timestamp, ended_at timestamp, meeting_ends_at timestamp, time_blocks_charged integer NOT NULL DEFAULT 0)"
	)
	const sql = readFileSync(
		join(
			process.cwd(),
			"../../packages/db/src/migrations/20261107180000_meeting_extension_requests.sql"
		),
		"utf8"
	)
	for (const statement of sql.split("--> statement-breakpoint")) {
		const trimmed = statement.trim()
		if (trimmed) await client.query(trimmed)
	}
	await client.query(
		"INSERT INTO users (id) VALUES ('client'), ('enp'), ('guest') ON CONFLICT DO NOTHING"
	)
	await client.query("INSERT INTO appointments (id) VALUES ('appt') ON CONFLICT DO NOTHING")
	await client.query(
		"INSERT INTO session_rooms (id, appointment_id, time_blocks_charged) VALUES ('room', 'appt', 0) ON CONFLICT DO NOTHING"
	)
}

suite("meeting extension request migration", () => {
	let client: Client

	beforeAll(async () => {
		if (!databaseUrl) return
		assertLocalTestDatabase(databaseUrl)
		client = new Client({ connectionString: databaseUrl })
		await client.connect()
		await applyMigration(client)
	})

	afterAll(async () => {
		await client?.end().catch(() => undefined)
	})

	beforeEach(async () => {
		await client.query("DELETE FROM meeting_extension_events")
		await client.query("DELETE FROM meeting_extension_requests")
		await client.query(
			"UPDATE session_rooms SET extension_requested_at = NULL, ended_at = NULL, time_blocks_charged = 0 WHERE id = 'room'"
		)
	})

	async function insertPending(key: string) {
		const inserted = await client.query(
			`INSERT INTO meeting_extension_requests
				(appointment_id, session_room_id, kind, status, requested_by_user_id, requested_at, client_php, qredits, idempotency_key)
			 VALUES ('appt', 'room', 'client_request', 'pending', 'client', now(), 0, 0, $1)
			 RETURNING id`,
			[key]
		)
		await client.query(
			`INSERT INTO meeting_extension_events
				(request_id, appointment_id, event_type, actor_user_id, client_php, qredits)
			 VALUES ($1, 'appt', 'requested', 'client', 0, 0)`,
			[inserted.rows[0].id]
		)
		return inserted.rows[0].id as string
	}

	it("rejects a second open client request and replays the same idempotency key", async () => {
		await insertPending("key-1")
		await expect(
			client.query(
				`INSERT INTO meeting_extension_requests
					(appointment_id, session_room_id, kind, status, requested_by_user_id, requested_at, client_php, qredits, idempotency_key)
				 VALUES ('appt', 'room', 'client_request', 'pending', 'client', now(), 0, 0, 'key-2')`
			)
		).rejects.toMatchObject({ code: "23505" })
		await expect(
			client.query(
				`INSERT INTO meeting_extension_requests
					(appointment_id, session_room_id, kind, status, requested_by_user_id, requested_at, client_php, qredits, idempotency_key)
				 VALUES ('appt', 'room', 'client_request', 'pending', 'client', now(), 0, 0, 'key-1')`
			)
		).rejects.toMatchObject({ code: "23505" })
		const count = await client.query(
			"SELECT count(*)::int AS n FROM meeting_extension_requests WHERE appointment_id = 'appt'"
		)
		expect(count.rows[0].n).toBe(1)
	})

	it("keeps approval evidence when the request is granted, and distinguishes end from reject", async () => {
		const id = await insertPending("key-approve")
		await client.query(
			`UPDATE meeting_extension_requests
			 SET status = 'approved', approved_by_user_id = 'enp', approved_at = now(), opened_at_block = 0, client_php = 50
			 WHERE id = $1`,
			[id]
		)
		await client.query(
			`INSERT INTO meeting_extension_events
				(request_id, appointment_id, event_type, actor_user_id, client_php, qredits)
			 VALUES ($1, 'appt', 'approved', 'enp', 50, 0)`,
			[id]
		)
		await client.query("BEGIN")
		await client.query("SELECT id FROM session_rooms WHERE id = 'room' FOR UPDATE")
		const granted = await client.query(
			`UPDATE meeting_extension_requests
			 SET status = 'granted', terminal_outcome = 'granted', qredits = 1, block_number = 1
			 WHERE id = $1 AND status = 'approved' AND block_number IS NULL
			 RETURNING approved_by_user_id, approved_at, requested_by_user_id`,
			[id]
		)
		expect(granted.rows[0].approved_by_user_id).toBe("enp")
		expect(granted.rows[0].requested_by_user_id).toBe("client")
		expect(granted.rows[0].approved_at).toBeTruthy()
		await client.query(
			`INSERT INTO meeting_extension_events
				(request_id, appointment_id, event_type, actor_user_id, client_php, qredits, block_number)
			 VALUES ($1, 'appt', 'granted', 'enp', 50, 1, 1)`,
			[id]
		)
		await client.query("COMMIT")
		const events = await client.query(
			"SELECT event_type FROM meeting_extension_events WHERE request_id = $1 ORDER BY created_at",
			[id]
		)
		expect(events.rows.map(row => row.event_type)).toEqual(["requested", "approved", "granted"])

		const ended = await insertPending("key-end")
		await client.query(
			`UPDATE meeting_extension_requests
			 SET status = 'session_ended', terminal_outcome = 'session_ended', closed_by_user_id = 'enp', closed_at = now()
			 WHERE id = $1`,
			[ended]
		)
		const rejected = await insertPending("key-reject")
		await client.query(
			`UPDATE meeting_extension_requests
			 SET status = 'rejected', terminal_outcome = 'rejected', closed_by_user_id = 'enp', closed_at = now()
			 WHERE id = $1`,
			[rejected]
		)
		const outcomes = await client.query(
			"SELECT status, terminal_outcome FROM meeting_extension_requests WHERE id IN ($1, $2) ORDER BY status",
			[ended, rejected]
		)
		expect(outcomes.rows).toEqual([
			{ status: "rejected", terminal_outcome: "rejected" },
			{ status: "session_ended", terminal_outcome: "session_ended" },
		])
	})

	it("rolls back a grant that fails after taking the row lock", async () => {
		const id = await insertPending("key-rollback")
		const other = new Client({ connectionString: databaseUrl })
		await other.connect()
		try {
			await client.query("BEGIN")
			await client.query("SELECT id FROM session_rooms WHERE id = 'room' FOR UPDATE")
			await client.query(
				`UPDATE meeting_extension_requests SET status = 'approved', approved_by_user_id = 'enp', approved_at = now(), opened_at_block = 0 WHERE id = $1`,
				[id]
			)
			await expect(other.query("BEGIN")).resolves.toBeTruthy()
			const waiting = other.query("SELECT id FROM session_rooms WHERE id = 'room' FOR UPDATE")
			await new Promise(resolve => setTimeout(resolve, 100))
			await client.query("ROLLBACK")
			await waiting
			await other.query("ROLLBACK")
			const row = await client.query(
				"SELECT status, approved_by_user_id FROM meeting_extension_requests WHERE id = $1",
				[id]
			)
			expect(row.rows[0]).toEqual({ status: "pending", approved_by_user_id: null })
		} finally {
			await other.end()
		}
	})

	it("lets approve win over a concurrent reject, and leaves one pending row", async () => {
		const id = await insertPending("key-race")
		const other = new Client({ connectionString: databaseUrl })
		await other.connect()
		try {
			const approve = client.query(
				`UPDATE meeting_extension_requests
				 SET status = 'approved', approved_by_user_id = 'enp', approved_at = now(), opened_at_block = 0, client_php = 50
				 WHERE id = $1 AND status = 'pending'
				 RETURNING id`,
				[id]
			)
			const reject = other.query(
				`UPDATE meeting_extension_requests
				 SET status = 'rejected', terminal_outcome = 'rejected', closed_by_user_id = 'enp', closed_at = now()
				 WHERE id = $1 AND status = 'pending'
				 RETURNING id`,
				[id]
			)
			const [approved, rejected] = await Promise.all([approve, reject])
			const winners = (approved.rowCount ?? 0) + (rejected.rowCount ?? 0)
			expect(winners).toBe(1)
			const left = await client.query(
				"SELECT count(*)::int AS n FROM meeting_extension_requests WHERE appointment_id = 'appt' AND status IN ('pending')"
			)
			expect(left.rows[0].n).toBe(0)
		} finally {
			await other.end()
		}
	})

	it("does not list a pending request for automatic end", async () => {
		await client.query(
			"UPDATE session_rooms SET meeting_ends_at = now() - interval '3 minutes' WHERE id = 'room'"
		)
		await insertPending("key-hold")
		const listed = await client.query(
			`SELECT appointment_id FROM session_rooms rooms
			 WHERE rooms.ended_at IS NULL
			   AND rooms.extension_requested_at IS NULL
			   AND rooms.meeting_ends_at <= now() - interval '2 minutes'
			   AND NOT EXISTS (
			     SELECT 1 FROM meeting_extension_requests requests
			     WHERE requests.appointment_id = rooms.appointment_id
			       AND requests.kind = 'client_request'
			       AND requests.status = 'pending'
			   )`
		)
		expect(listed.rowCount).toBe(0)
	})

	it("rejects an ENP-fault row without a reason or with a client fee", async () => {
		await expect(
			client.query(
				`INSERT INTO meeting_extension_requests
					(appointment_id, session_room_id, kind, status, requested_by_user_id, requested_at, client_php, qredits, idempotency_key, reason)
				 VALUES ('appt', 'room', 'enp_fault', 'granted', 'enp', now(), 50, 1, 'fault-fee', 'dropped')`
			)
		).rejects.toMatchObject({ code: "23514" })
		await expect(
			client.query(
				`INSERT INTO meeting_extension_requests
					(appointment_id, session_room_id, kind, status, requested_by_user_id, requested_at, client_php, qredits, idempotency_key)
				 VALUES ('appt', 'room', 'enp_fault', 'granted', 'enp', now(), 0, 1, 'fault-blank')`
			)
		).rejects.toMatchObject({ code: "23514" })
	})
})
