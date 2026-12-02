/**
 * Real Postgres proof that a QSIGN signer can only sign or complete on their turn, and that the
 * turn advances once the earlier signer finishes.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is a loopback database named qlegal_qua522 and
 * DATABASE_URL is that same database. Run it serially with the other qsign Postgres specs: they
 * share the same hand-built tables. Keep the password in the environment, not in this file.
 */
import { Readable } from "node:stream"
import { Client } from "pg"

import type { SigningScope } from "@repo/contracts"

import {
	APPOINTMENT_DOCUMENTS_TABLE_SQL,
	APPOINTMENTS_SESSION_MODE_COLUMN,
	DROP_APPOINTMENT_DOCUMENTS_SQL,
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
} from "./qsign-pg-fixture-schema"
import { withPriorAssent } from "./qsign-signing.assent-test-support"

const testDatabaseUrl = process.env.SIGNING_REPLACE_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip

type OrpcFailure = {
	code?: string
	message?: string
	data?: { code?: string; waitingFor?: string[] }
}

type SigningApi = {
	signSigningField(
		userId: string,
		input: {
			scope: SigningScope
			fieldId: string
			signatureType: "typed"
			signatureValue: string
		}
	): Promise<unknown>
	completeSigning(
		userId: string,
		sessionId: string | null,
		input: { scope: SigningScope; assentVersionId?: string }
	): Promise<unknown>
}

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua522") {
		throw new Error(`Refusing non-test database ${parsed.pathname}`)
	}
}

async function failureOf(run: () => Promise<unknown>): Promise<OrpcFailure> {
	try {
		await run()
	} catch (error) {
		return error as OrpcFailure
	}
	throw new Error("Expected the call to be rejected")
}

const SCHEMA_SQL = `
${DROP_APPOINTMENT_DOCUMENTS_SQL}
DROP TABLE IF EXISTS ceremony_commit_log CASCADE;
DROP TABLE IF EXISTS document_review_request_files CASCADE;
DROP TABLE IF EXISTS document_review_requests CASCADE;
DROP TABLE IF EXISTS signing_audit_events CASCADE;
DROP TABLE IF EXISTS signing_document_fields CASCADE;
DROP TABLE IF EXISTS meeting_signature_requests CASCADE;
DROP TABLE IF EXISTS quicksign_signers CASCADE;
DROP TABLE IF EXISTS quicksign_projects CASCADE;
DROP TABLE IF EXISTS appointments CASCADE;
DROP TABLE IF EXISTS file_objects CASCADE;
DROP TABLE IF EXISTS client_profiles CASCADE;
DROP TABLE IF EXISTS enp_profiles CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL, name text);
CREATE TABLE client_profiles (user_id text PRIMARY KEY, first_name text NOT NULL, last_name text NOT NULL);
CREATE TABLE enp_profiles (
	user_id text PRIMARY KEY,
	prefix text,
	first_name text,
	last_name text,
	suffix text
);
CREATE TABLE file_objects (id text PRIMARY KEY);
CREATE TABLE appointments (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	${APPOINTMENTS_SESSION_MODE_COLUMN},
	status text,
	decline_reason text,
	updated_at timestamp
);

${APPOINTMENT_DOCUMENTS_TABLE_SQL}

CREATE TABLE quicksign_projects (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	document_file_object_id text NOT NULL REFERENCES file_objects (id),
	appointment_id text,
	signing_provider text,
	${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN},
	status text,
	cancel_reason text,
	doconchain_project_uuid text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	sealed_at timestamp,
	notarized_pdf_sha256 text,
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	role text NOT NULL,
	email text NOT NULL,
	user_id text,
	signed_at timestamp,
	updated_at timestamp
);
CREATE TABLE meeting_signature_requests (
	id text PRIMARY KEY,
	appointment_id text NOT NULL REFERENCES appointments (id) ON DELETE CASCADE,
	document_file_object_id text NOT NULL REFERENCES file_objects (id) ON DELETE CASCADE,
	signer_user_id text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	signer_role text NOT NULL,
	signing_order integer NOT NULL DEFAULT 1,
	signing_provider text,
	status text,
	scheduled_at timestamp,
	signed_at timestamp,
	updated_at timestamp
);
CREATE TABLE signing_document_fields (
	id text PRIMARY KEY,
	quicksign_project_id text REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	appointment_id text REFERENCES appointments (id) ON DELETE CASCADE,
	document_file_object_id text REFERENCES file_objects (id) ON DELETE RESTRICT,
	quicksign_signer_id text REFERENCES quicksign_signers (id) ON DELETE CASCADE,
	signer_user_id text REFERENCES users (id) ON DELETE RESTRICT,
	role text NOT NULL,
	type text NOT NULL,
	page integer NOT NULL,
	x double precision NOT NULL,
	y double precision NOT NULL,
	width double precision NOT NULL,
	height double precision NOT NULL,
	rotation integer NOT NULL DEFAULT 0,
	label text,
	purpose text,
	signature_value text,
	signature_type text,
	signed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE signing_audit_events (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	quicksign_project_id text,
	appointment_id text,
	document_file_object_id text,
	actor_user_id text REFERENCES users (id) ON DELETE SET NULL,
	event text NOT NULL,
	assent_version_id text,
	client_timezone text,
	metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
	created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE document_review_requests (
	id text PRIMARY KEY,
	status text,
	active_quicksign_project_id text,
	decline_reason text,
	approved_path text,
	updated_at timestamp
);
CREATE TABLE document_review_request_files (review_request_id text, quicksign_project_id text);
`

suite("QSIGN signing turn on Postgres", () => {
	let client: Client
	let SigningService: (new (files: never, ...rest: unknown[]) => SigningApi) | undefined
	let endPool: () => Promise<void> = async () => undefined

	const scope: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-1",
	}

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qsign-turn-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email, name) VALUES
				('enp-1', 'enp@example.com', 'Notary Account'),
				('maria', 'maria@example.com', 'maria-account'),
				('juan', 'juan@example.com', 'Juan Cruz'),
				('ana', 'ana@example.com', NULL)`
		)
		await client.query(
			`INSERT INTO client_profiles (user_id, first_name, last_name) VALUES ('maria', 'Maria', 'Santos')`
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, prefix, first_name, last_name) VALUES ('enp-1', 'Atty.', 'Nora', 'Reyes')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode, status, updated_at)
			 VALUES ('appt-1', 'enp-1', 'in_person', 'pending', $1)`,
			[new Date("2026-11-01T00:00:00.000Z")]
		)
	}, 30_000)

	afterAll(async () => {
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	/** Rows are [userId, role, signingOrder]. Every signer gets one signature field. */
	async function seedOrder(rows: [string, string, number][]) {
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM signing_document_fields")
		await client.query("DELETE FROM meeting_signature_requests")
		for (const [userId, role, order] of rows) {
			await client.query(
				`INSERT INTO meeting_signature_requests (
					id, appointment_id, document_file_object_id, signer_user_id, signer_role,
					signing_order, signing_provider, status
				) VALUES ($1, 'appt-1', 'file-1', $2, $3, $4, 'qsign', 'pending')`,
				[`req-${userId}`, userId, role, order]
			)
			await client.query(
				`INSERT INTO signing_document_fields (
					id, appointment_id, document_file_object_id, signer_user_id, role, type,
					page, x, y, width, height, rotation, label
				) VALUES ($1, 'appt-1', 'file-1', $2, $3, 'signature', 1, 72, 140, 160, 40, 0, 'Sign')`,
				[`field-${userId}`, userId, role]
			)
		}
	}

	function service(notifier?: { emitMeetingSigningUpdated: jest.Mock }) {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from("%PDF")]) }),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		// files, stepUp, nextTurn, anchors, enpHandoff, notarizedDelivery, enpCustody, kycLogs, enbSync, signingUpdated
		return withPriorAssent(
			new SigningService(
				files as never,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				undefined,
				notifier
			)
		)
	}

	function signInput(userId: string) {
		return {
			scope,
			fieldId: `field-${userId}`,
			signatureType: "typed" as const,
			signatureValue: "Ada Lovelace",
		}
	}

	async function fieldSignedAt(userId: string): Promise<string | null> {
		const result = await client.query(
			`SELECT signed_at::text AS signed_at FROM signing_document_fields WHERE id = $1`,
			[`field-${userId}`]
		)
		return (result.rows[0]?.signed_at as string | null) ?? null
	}

	async function markSigned(userId: string) {
		await client.query(
			`UPDATE meeting_signature_requests SET status = 'signed', signed_at = '2026-11-14T00:00:00.000Z'
			 WHERE signer_user_id = $1`,
			[userId]
		)
	}

	it("rejects an out-of-turn sign with a clear NOT_YOUR_TURN conflict and writes nothing", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["juan", "witness", 2],
			["enp-1", "notary", 3],
		])
		const error = await failureOf(() => service().signSigningField("juan", signInput("juan")))
		expect(error.code).toBe("CONFLICT")
		expect(error.message).toBe("It is not your turn to sign yet. Waiting for Maria Santos to sign.")
		expect(error.data).toEqual({ code: "NOT_YOUR_TURN", waitingFor: ["Maria Santos"] })
		expect(await fieldSignedAt("juan")).toBeNull()
		const audits = await client.query("SELECT count(*)::int AS n FROM signing_audit_events")
		expect(audits.rows[0]?.n).toBe(0)
	})

	it("rejects an out-of-turn complete before it checks fields or assent", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["juan", "witness", 2],
			["enp-1", "notary", 3],
		])
		const error = await failureOf(() =>
			service().completeSigning("juan", null, { scope, assentVersionId: "assent-1" })
		)
		expect(error.code).toBe("CONFLICT")
		expect(error.data?.code).toBe("NOT_YOUR_TURN")
		const requests = await client.query(
			`SELECT status FROM meeting_signature_requests WHERE signer_user_id = 'juan'`
		)
		expect(requests.rows[0]?.status).toBe("pending")
	})

	it("lets the current signer sign and complete, then the next signer, as the turn advances", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["juan", "witness", 2],
			["enp-1", "notary", 3],
		])
		const api = service()
		expect(
			(await failureOf(() => api.signSigningField("juan", signInput("juan")))).data?.code
		).toBe("NOT_YOUR_TURN")

		await api.signSigningField("maria", signInput("maria"))
		expect(await fieldSignedAt("maria")).not.toBeNull()
		await api.completeSigning("maria", null, { scope, assentVersionId: "assent-1" })
		const maria = await client.query(
			`SELECT status FROM meeting_signature_requests WHERE signer_user_id = 'maria'`
		)
		expect(maria.rows[0]?.status).toBe("signed")

		// The turn moved to Juan: the same call that was rejected now succeeds.
		await api.signSigningField("juan", signInput("juan"))
		expect(await fieldSignedAt("juan")).not.toBeNull()

		// The notary is still waiting on Juan, so the notary-last rule keeps its own code.
		const notary = await failureOf(() => api.signSigningField("enp-1", signInput("enp-1")))
		expect(notary.data?.code).toBe("NOTARY_SIGNS_LAST")
	})

	it("names every current signer when several share the turn, and lets each of them sign", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["juan", "principal", 1],
			["ana", "witness", 2],
			["enp-1", "notary", 3],
		])
		const api = service()
		const error = await failureOf(() => api.signSigningField("ana", signInput("ana")))
		expect(error.message).toBe(
			"It is not your turn to sign yet. Waiting for Maria Santos and Juan Cruz to sign."
		)
		expect(error.data).toEqual({ code: "NOT_YOUR_TURN", waitingFor: ["Maria Santos", "Juan Cruz"] })

		await api.signSigningField("juan", signInput("juan"))
		await api.signSigningField("maria", signInput("maria"))

		await markSigned("juan")
		const still = await failureOf(() => api.signSigningField("ana", signInput("ana")))
		expect(still.data).toEqual({ code: "NOT_YOUR_TURN", waitingFor: ["Maria Santos"] })
		await markSigned("maria")
		await api.signSigningField("ana", signInput("ana"))
		expect(await fieldSignedAt("ana")).not.toBeNull()
	})

	it("tells the meeting the turn moved after a signer completes, so the next card refreshes", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["juan", "witness", 2],
			["enp-1", "notary", 3],
		])
		const notifier = { emitMeetingSigningUpdated: jest.fn().mockResolvedValue(undefined) }
		const api = service(notifier)
		await api.signSigningField("maria", signInput("maria"))
		expect(notifier.emitMeetingSigningUpdated).not.toHaveBeenCalled()
		await api.completeSigning("maria", null, { scope, assentVersionId: "assent-1" })
		expect(notifier.emitMeetingSigningUpdated).toHaveBeenCalledTimes(1)
		expect(notifier.emitMeetingSigningUpdated).toHaveBeenCalledWith("appt-1", "file-1")

		// A rejected out-of-turn complete does not announce a change.
		notifier.emitMeetingSigningUpdated.mockClear()
		await failureOf(() =>
			service(notifier).completeSigning("enp-1", null, { scope, assentVersionId: "assent-1" })
		)
		expect(notifier.emitMeetingSigningUpdated).not.toHaveBeenCalled()
	})

	it("still completes when the realtime notifier fails", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["enp-1", "notary", 2],
		])
		const notifier = {
			emitMeetingSigningUpdated: jest.fn().mockRejectedValue(new Error("ws down")),
		}
		const api = service(notifier)
		await api.signSigningField("maria", signInput("maria"))
		await expect(
			api.completeSigning("maria", null, { scope, assentVersionId: "assent-1" })
		).resolves.toMatchObject({ role: "principal" })
	})

	it("lets the notary sign on their own step once every other signer is done", async () => {
		await seedOrder([
			["maria", "principal", 1],
			["enp-1", "notary", 2],
		])
		const api = service()
		const waiting = await failureOf(() => api.signSigningField("enp-1", signInput("enp-1")))
		expect(waiting.code).toBe("CONFLICT")
		await markSigned("maria")
		await api.signSigningField("enp-1", signInput("enp-1"))
		expect(await fieldSignedAt("enp-1")).not.toBeNull()
	})

	it("falls back to the roster's 'User' label when the current signer has no name at all", async () => {
		await client.query(`UPDATE users SET name = '' WHERE id = 'ana'`)
		await seedOrder([
			["ana", "principal", 1],
			["juan", "witness", 2],
			["enp-1", "notary", 3],
		])
		const error = await failureOf(() => service().signSigningField("juan", signInput("juan")))
		expect(error.data?.waitingFor).toEqual(["User"])
	})
})
