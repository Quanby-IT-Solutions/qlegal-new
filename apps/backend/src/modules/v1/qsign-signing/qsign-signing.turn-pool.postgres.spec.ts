/**
 * QUA-627 regression: an out-of-turn sign-all, per-field sign, or complete must be refused with
 * 409 NOT_YOUR_TURN quickly, even with several in flight at once on a small connection pool.
 *
 * The turn guard used to read the waiting signers' names on the global pool while the signing
 * transaction already held a pool connection. With a pool of N, N parallel out-of-turn calls each
 * held one connection and waited for a second, so they starved: four returned 409 after about ten
 * seconds and one returned 500. The names are now read on the signing transaction.
 *
 * Skips unless QUA627_TEST_DATABASE_URL is a loopback database named qlegal_qua627pool whose
 * schema was pushed from the Drizzle schema. Never a shared database.
 */
import { Client } from "pg"

import type { SigningScope } from "@repo/contracts"

import { withPriorAssent } from "./qsign-signing.assent-test-support"

const url = process.env.QUA627_TEST_DATABASE_URL
const suite = url ? describe : describe.skip
const POOL_MAX = 2
const PARALLEL = 6
const PER_CALL_BUDGET_MS = 2_000
const SCOPE: SigningScope = {
	kind: "meeting",
	appointmentId: "appt-1",
	documentFileObjectId: "file-1",
}

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua627pool") {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

type Outcome = { ok: boolean; ms: number; code?: string; status?: number; turn?: string }

type SigningApi = {
	signAllSigningFields(
		userId: string,
		sessionId: string | null,
		input: {
			scope: SigningScope
			signatureType: "typed"
			signatureValue: string
			assentVersionId: string
		}
	): Promise<unknown>
	signSigningField(
		userId: string,
		input: { scope: SigningScope; fieldId: string; signatureType: "typed"; signatureValue: string }
	): Promise<unknown>
	completeSigning(
		userId: string,
		sessionId: string | null,
		input: { scope: SigningScope; assentVersionId?: string }
	): Promise<unknown>
}

suite("QUA-627 out-of-turn calls on a small pool (Postgres)", () => {
	let client: Client
	let signing: SigningApi
	let endPool: () => Promise<void> = async () => undefined

	beforeAll(async () => {
		if (!url) return
		assertThrowawayDatabase(url)
		process.env.DATABASE_URL = url
		process.env.DATABASE_POOL_MAX = String(POOL_MAX)
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua627-turn-pool-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		const database = await import("@/common/database/database.client")
		endPool = () => database.dbPool.end()
		expect(database.dbPool.options.max).toBe(POOL_MAX)
		const { QsignSigningService } = await import("./qsign-signing.service")
		const files = {} as never
		signing = withPriorAssent(new QsignSigningService(files)) as unknown as SigningApi
		client = new Client({ connectionString: url })
		await client.connect()
	}, 60_000)

	afterAll(async () => {
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		await client.query(`TRUNCATE users CASCADE`)
		await client.query(
			`INSERT INTO users (id, name, email) VALUES
				('enp-1', 'Elena Cruz', 'elena@notario.example'),
				('maria', 'Maria Santos', 'maria@example.com'),
				('juan', 'Juan Cruz', 'juan@example.com')`
		)
		await client.query(
			`INSERT INTO sub_orgs (id, owner_id, name, kind) VALUES ('sub-1', 'enp-1', 'Cruz Notary', 'personal')`
		)
		await client.query(
			`INSERT INTO file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 VALUES ('file-1', 'sub-1', 'enp-1', 'local-test', 'file-1', 'application/pdf', 10, $1, 'quicksign_document')`,
			["a".repeat(64)]
		)
		await client.query(
			`INSERT INTO appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type, session_mode, status)
			 VALUES ('appt-1', 'maria', 'enp-1', 'Deed', '2026-11-14T01:00:00Z', 'acknowledgment', 'remote', 'in_session')`
		)
		for (const [userId, role, order] of [
			["maria", "principal", 1],
			["juan", "witness", 2],
			["enp-1", "notary", 3],
		] as const) {
			await client.query(
				`INSERT INTO meeting_signature_requests (id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_order, signing_provider, status)
				 VALUES ($1, 'appt-1', 'file-1', $2, $3, $4, 'qsign', 'pending')`,
				[`req-${userId}`, userId, role, order]
			)
			await client.query(
				`INSERT INTO signing_document_fields (id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height, rotation, label)
				 VALUES ($1, 'appt-1', 'file-1', $2, $3, 'signature', 1, 72, 140, 160, 40, 0, 'Sign')`,
				[`field-${userId}`, userId, role]
			)
		}
	})

	async function timed(run: () => Promise<unknown>): Promise<Outcome> {
		const started = Date.now()
		try {
			await run()
			return { ok: true, ms: Date.now() - started }
		} catch (error) {
			const failure = error as {
				code?: string
				status?: number
				data?: { code?: string }
			}
			return {
				ok: false,
				ms: Date.now() - started,
				code: failure.code,
				status: failure.status,
				turn: failure.data?.code,
			}
		}
	}

	async function expectAllRefusedFastWithNothingWritten(outcomes: Outcome[]) {
		expect(outcomes).toHaveLength(PARALLEL)
		for (const outcome of outcomes) {
			expect(outcome).toMatchObject({ ok: false, code: "CONFLICT", turn: "NOT_YOUR_TURN" })
			expect(outcome.status ?? 409).toBe(409)
			expect(outcome.ms).toBeLessThan(PER_CALL_BUDGET_MS)
		}
		const fields = await client.query(
			`SELECT count(*)::int AS n FROM signing_document_fields WHERE signed_at IS NOT NULL OR signature_value IS NOT NULL`
		)
		expect(fields.rows[0]?.n).toBe(0)
		const audits = await client.query(`SELECT count(*)::int AS n FROM signing_audit_events`)
		expect(audits.rows[0]?.n).toBe(0)
		const requests = await client.query(
			`SELECT count(*)::int AS n FROM meeting_signature_requests WHERE status <> 'pending'`
		)
		expect(requests.rows[0]?.n).toBe(0)
	}

	const parallel = <T>(run: () => Promise<T>) => Promise.all(Array.from({ length: PARALLEL }, run))

	it("refuses parallel out-of-turn sign-all calls with 409 NOT_YOUR_TURN, fast, writing nothing", async () => {
		const outcomes = await parallel(() =>
			timed(() =>
				signing.signAllSigningFields("juan", null, {
					scope: SCOPE,
					signatureType: "typed",
					signatureValue: "Juan Cruz",
					assentVersionId: "assent-1",
				})
			)
		)
		await expectAllRefusedFastWithNothingWritten(outcomes)
	}, 60_000)

	it("refuses parallel out-of-turn per-field signs with 409 NOT_YOUR_TURN, fast, writing nothing", async () => {
		const outcomes = await parallel(() =>
			timed(() =>
				signing.signSigningField("juan", {
					scope: SCOPE,
					fieldId: "field-juan",
					signatureType: "typed",
					signatureValue: "Juan Cruz",
				})
			)
		)
		await expectAllRefusedFastWithNothingWritten(outcomes)
	}, 60_000)

	it("refuses parallel out-of-turn completes with 409 NOT_YOUR_TURN, fast, writing nothing", async () => {
		const outcomes = await parallel(() =>
			timed(() =>
				signing.completeSigning("juan", null, { scope: SCOPE, assentVersionId: "assent-1" })
			)
		)
		await expectAllRefusedFastWithNothingWritten(outcomes)
	}, 60_000)

	it("names who the signer is waiting on, from the transaction's own read", async () => {
		const failure = await signing
			.signSigningField("juan", {
				scope: SCOPE,
				fieldId: "field-juan",
				signatureType: "typed",
				signatureValue: "Juan Cruz",
			})
			.then(
				() => null,
				(error: unknown) => error as { message?: string; data?: { waitingFor?: string[] } }
			)
		expect(failure?.data?.waitingFor).toEqual(["Maria Santos"])
		expect(failure?.message).toContain("Waiting for Maria Santos to sign.")
	}, 60_000)
})
