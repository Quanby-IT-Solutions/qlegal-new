/**
 * QUA-620: real Postgres proof for signAllSigningFields. Atomic rollback on a
 * mid-batch failure, idempotent retry, out-of-turn rejection and the audit
 * entries.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is a loopback database named
 * qlegal_qua522 and DATABASE_URL is that same database.
 */
import { Readable } from "node:stream"
import { PDFDocument } from "pdf-lib"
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
const SIGNATURE = "Ada Lovelace"

type SigningApi = {
	signAllSigningFields(
		userId: string,
		sessionId: string | null,
		input: {
			scope: SigningScope
			signatureType: "typed"
			signatureValue: string
			assentVersionId: string
			clientTimezone?: string
		}
	): Promise<{
		batchId: string | null
		signedFieldIds: string[]
		alreadySignedFieldIds: string[]
	}>
	signSigningField(
		userId: string,
		input: { scope: SigningScope; fieldId: string; signatureType: "typed"; signatureValue: string }
	): Promise<{ signed: boolean }>
}

type SetSigningGaps = (gaps: {
	replace?: (() => Promise<void>) | null
	write?: (() => Promise<void>) | null
}) => void

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua522") {
		throw new Error(`Refusing non-test database ${parsed.pathname}`)
	}
}

const SCHEMA_SQL = `
${DROP_APPOINTMENT_DOCUMENTS_SQL}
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

CREATE TABLE users (
	id text PRIMARY KEY,
	email text NOT NULL,
	name text
);

CREATE TABLE client_profiles (user_id text PRIMARY KEY, first_name text NOT NULL, last_name text NOT NULL);
CREATE TABLE enp_profiles (
	user_id text PRIMARY KEY,
	prefix text,
	first_name text,
	last_name text,
	suffix text
);

CREATE TABLE file_objects (
	id text PRIMARY KEY
);

CREATE TABLE appointments (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	${APPOINTMENTS_SESSION_MODE_COLUMN},
	status text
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
	doconchain_project_uuid text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	role text NOT NULL,
	email text NOT NULL,
	user_id text,
	signed_at timestamp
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
	signed_at timestamp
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
	updated_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT signing_document_fields_scope_chk CHECK (
		(quicksign_project_id IS NOT NULL AND appointment_id IS NULL AND document_file_object_id IS NULL)
		OR (quicksign_project_id IS NULL AND appointment_id IS NOT NULL AND document_file_object_id IS NOT NULL)
	),
	CONSTRAINT signing_document_fields_signer_chk CHECK (
		(quicksign_signer_id IS NOT NULL) <> (signer_user_id IS NOT NULL)
	)
);

ALTER TABLE signing_document_fields
	ADD CONSTRAINT signing_document_fields_purpose_chk
	CHECK (purpose IS NULL OR purpose IN ('notary_certificate_signature'));
CREATE UNIQUE INDEX signing_document_fields_qs_purpose_uidx
	ON signing_document_fields (quicksign_project_id, purpose)
	WHERE purpose IS NOT NULL AND quicksign_project_id IS NOT NULL;
CREATE UNIQUE INDEX signing_document_fields_meeting_purpose_uidx
	ON signing_document_fields (appointment_id, document_file_object_id, purpose)
	WHERE purpose IS NOT NULL AND appointment_id IS NOT NULL AND document_file_object_id IS NOT NULL;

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
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT signing_audit_events_scope_chk CHECK (
		(quicksign_project_id IS NOT NULL AND appointment_id IS NULL AND document_file_object_id IS NULL)
		OR (quicksign_project_id IS NULL AND appointment_id IS NOT NULL AND document_file_object_id IS NOT NULL)
	)
);
`

suite("sign all my fields on Postgres (QUA-620)", () => {
	let client: Client
	let pdfBytes: Uint8Array
	let SigningService: (new (files: never, stepUp?: unknown) => SigningApi) | undefined
	let setGaps: SetSigningGaps | undefined
	let endPool: () => Promise<void> = async () => undefined

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua502-signing-lock-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const serviceUrl = process.env.DATABASE_URL
		if (!serviceUrl) throw new Error("DATABASE_URL is not set")
		assertLocalTestDatabase(serviceUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service"))
			.QsignSigningService as unknown as new (files: never, stepUp?: unknown) => SigningApi
		setGaps = (await import("./qsign-signing.lock")).setSigningGapsForTest as SetSigningGaps
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email) VALUES ('enp-1', 'enp@example.com'), ('principal-1', 'ada@example.com')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO quicksign_projects (id, enp_user_id, document_file_object_id, signing_provider)
			 VALUES ('project-1', 'enp-1', 'file-1', 'qsign')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email)
			 VALUES ('signer-1', 'project-1', 'principal', 'ada@example.com'),
			        ('signer-enp', 'project-1', 'notary', 'enp@example.com')`
		)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode) VALUES ('appt-1', 'enp-1', 'in_person')`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests
				(id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_provider, status)
			 VALUES ('req-1', 'appt-1', 'file-1', 'principal-1', 'principal', 'qsign', 'pending')`
		)
		const pdf = await PDFDocument.create()
		pdf.addPage([612, 792])
		pdfBytes = await pdf.save()
	}, 30_000)

	afterAll(async () => {
		await client
			?.query("DROP TRIGGER IF EXISTS qua620_boom ON signing_document_fields")
			.catch(() => undefined)
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		setGaps?.({ replace: null, write: null })
		await client.query("DROP TRIGGER IF EXISTS qua620_boom ON signing_document_fields")
		await client.query("UPDATE quicksign_signers SET signed_at = NULL")
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM signing_document_fields")
	})

	function service(stepUp?: unknown) {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from(pdfBytes)]) }),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		return withPriorAssent(new SigningService(files as never, stepUp))
	}

	const scope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
	const input = {
		scope,
		signatureType: "typed" as const,
		signatureValue: SIGNATURE,
		assentVersionId: "qsign-assent-v1",
		clientTimezone: "Asia/Manila",
	}

	async function seed(signer: string, ids: string[], role = "principal", type = "signature") {
		for (const id of ids) {
			await client.query(
				`INSERT INTO signing_document_fields (
					id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label
				) VALUES ($1, 'project-1', $2, $3, $4, 1, 72, 140, 160, 40, 0, $1)`,
				[id, signer, role, type]
			)
		}
	}

	async function signedIds() {
		const rows = await client.query<{ id: string }>(
			"SELECT id FROM signing_document_fields WHERE signed_at IS NOT NULL ORDER BY id"
		)
		return rows.rows.map(row => row.id)
	}

	async function audits() {
		const rows = await client.query<{
			event: string
			metadata: Record<string, unknown>
			assent_version_id: string | null
		}>(
			"SELECT event, metadata, assent_version_id FROM signing_audit_events ORDER BY created_at, event"
		)
		return rows.rows
	}

	it("signs every field the caller owns with one mark and audits the batch with every field id", async () => {
		await seed("signer-1", ["p-1", "p-2", "p-3"])
		await seed("signer-enp", ["n-1"], "notary")
		const result = await service().signAllSigningFields("principal-1", "session-1", input)
		expect(result.signedFieldIds.sort()).toEqual(["p-1", "p-2", "p-3"])
		expect(result.alreadySignedFieldIds).toEqual([])
		expect(await signedIds()).toEqual(["p-1", "p-2", "p-3"])
		const marks = await client.query(
			"SELECT DISTINCT signature_value, signature_type FROM signing_document_fields WHERE signed_at IS NOT NULL"
		)
		expect(marks.rows).toEqual([{ signature_value: SIGNATURE, signature_type: "typed" }])
		const rows = await audits()
		const perField = rows.filter(row => row.event === "field_signed")
		expect(perField.map(row => row.metadata.fieldId).sort()).toEqual(["p-1", "p-2", "p-3"])
		expect(perField.every(row => row.metadata.batchId === result.batchId)).toBe(true)
		const batch = rows.filter(row => row.event === "fields_batch_signed")
		expect(batch).toHaveLength(1)
		expect(batch[0]?.assent_version_id).toBe("qsign-assent-v1")
		expect(batch[0]?.metadata).toMatchObject({
			batchId: result.batchId,
			count: 3,
			role: "principal",
		})
		expect((batch[0]?.metadata.fieldIds as string[]).sort()).toEqual(["p-1", "p-2", "p-3"])
		expect(JSON.stringify(rows)).not.toContain(SIGNATURE)
	})

	it("rolls the whole batch back when a field write fails mid-batch", async () => {
		await seed("signer-1", ["p-1", "p-2", "p-3"])
		await client.query(`
			CREATE OR REPLACE FUNCTION qua620_boom_fn() RETURNS trigger AS $$
			BEGIN
				IF NEW.id = 'p-3' AND NEW.signed_at IS NOT NULL THEN RAISE EXCEPTION 'qua620 boom'; END IF;
				RETURN NEW;
			END $$ LANGUAGE plpgsql;
			CREATE TRIGGER qua620_boom BEFORE UPDATE ON signing_document_fields
				FOR EACH ROW EXECUTE FUNCTION qua620_boom_fn();
		`)
		await expect(
			service().signAllSigningFields("principal-1", "session-1", input)
		).rejects.toThrow()
		expect(await signedIds()).toEqual([])
		expect(await audits()).toEqual([
			expect.objectContaining({ event: "assent_accepted", assent_version_id: "qsign-assent-v1" }),
		])
		await client.query("DROP TRIGGER qua620_boom ON signing_document_fields")
		const retry = await service().signAllSigningFields("principal-1", "session-1", input)
		expect(retry.signedFieldIds).toHaveLength(3)
	})

	it("is idempotent: a retry or double click skips signed fields and adds no audits", async () => {
		await seed("signer-1", ["p-1", "p-2"])
		const first = await service().signAllSigningFields("principal-1", "session-1", input)
		const auditsAfterFirst = await audits()
		const again = await service().signAllSigningFields("principal-1", "session-1", input)
		expect(again.batchId).toBeNull()
		expect(again.signedFieldIds).toEqual([])
		expect(again.alreadySignedFieldIds.sort()).toEqual(["p-1", "p-2"])
		expect(await audits()).toEqual(auditsAfterFirst)
		const [concurrentA, concurrentB] = await Promise.all([
			service().signAllSigningFields("principal-1", "session-1", input),
			service().signAllSigningFields("principal-1", "session-1", input),
		])
		expect(concurrentA.signedFieldIds.length + concurrentB.signedFieldIds.length).toBe(0)
		expect(first.signedFieldIds).toHaveLength(2)
	})

	it("skips a field that was signed one by one and signs the rest", async () => {
		await seed("signer-1", ["p-1", "p-2", "p-3"])
		await service().signSigningField("principal-1", {
			scope,
			fieldId: "p-2",
			signatureType: "typed",
			signatureValue: SIGNATURE,
		})
		const result = await service().signAllSigningFields("principal-1", "session-1", input)
		expect(result.signedFieldIds.sort()).toEqual(["p-1", "p-3"])
		expect(result.alreadySignedFieldIds).toEqual(["p-2"])
		const batch = (await audits()).find(row => row.event === "fields_batch_signed")
		expect((batch?.metadata.fieldIds as string[]).sort()).toEqual(["p-1", "p-3"])
	})

	it("rejects an out-of-turn batch: the ENP cannot sign all before the principal finishes", async () => {
		await seed("signer-1", ["p-1"])
		await seed("signer-enp", ["n-1", "n-2"], "notary")
		await expect(service().signAllSigningFields("enp-1", "session-2", input)).rejects.toMatchObject(
			{ code: "CONFLICT" }
		)
		expect(await signedIds()).toEqual([])
		expect(await audits()).toEqual([])
		await client.query("UPDATE quicksign_signers SET signed_at = now() WHERE id = 'signer-1'")
		const turn = await service().signAllSigningFields("enp-1", "session-2", input)
		expect(turn.signedFieldIds.sort()).toEqual(["n-1", "n-2"])
	})

	it("never signs another signer's fields and refuses a caller with none", async () => {
		await seed("signer-1", ["p-1"])
		await seed("signer-enp", ["n-1"], "notary")
		await client.query("UPDATE quicksign_signers SET signed_at = now() WHERE id = 'signer-1'")
		await service().signAllSigningFields("enp-1", "session-2", input)
		expect(await signedIds()).toEqual(["n-1"])
		await client.query("INSERT INTO users (id, email) VALUES ('stranger', 'x@example.com')")
		await expect(
			service().signAllSigningFields("stranger", "session-3", input)
		).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) })
		await client.query("DELETE FROM users WHERE id = 'stranger'")
	})

	it("needs one email code for the whole batch, and writes nothing without it", async () => {
		await seed("signer-1", ["p-1", "p-2"])
		const verifyOtp = jest.fn(async () => undefined)
		const stepUp = {
			getStatus: async () => ({ enabled: true, mfaVerified: false }),
			verifyOtp,
		}
		await expect(
			service(stepUp).signAllSigningFields("principal-1", "session-1", input)
		).rejects.toMatchObject({ code: "FORBIDDEN", data: { stepUp: true } })
		expect(await signedIds()).toEqual([])
		expect(verifyOtp).not.toHaveBeenCalled()
		const result = await service(stepUp).signAllSigningFields("principal-1", "session-1", {
			...input,
			mfaCode: "123456",
		} as typeof input)
		expect(result.signedFieldIds).toHaveLength(2)
		expect(verifyOtp).toHaveBeenCalledTimes(1)
		expect(await signedIds()).toEqual(["p-1", "p-2"])
	})

	it("meeting scope: a witness at order 2 gets NOT_YOUR_TURN while both principals are unsigned, writes nothing, then succeeds on their turn", async () => {
		const meeting: SigningScope = {
			kind: "meeting",
			appointmentId: "appt-1",
			documentFileObjectId: "file-1",
		}
		await client.query(
			`INSERT INTO users (id, email, name) VALUES
				('witness-1', 'wit@example.com', 'Wanda Witness'),
				('principal-2', 'bo@example.com', 'Bo Cruz')`
		)
		await client.query(`UPDATE users SET name = 'Maria Santos' WHERE id = 'principal-1'`)
		await client.query(
			`INSERT INTO meeting_signature_requests
				(id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_order, signing_provider, status)
			 VALUES
				('req-p2', 'appt-1', 'file-1', 'principal-2', 'principal', 1, 'qsign', 'pending'),
				('req-w', 'appt-1', 'file-1', 'witness-1', 'witness', 2, 'qsign', 'pending')`
		)
		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height, rotation, label
			) VALUES
				('w-1', 'appt-1', 'file-1', 'witness-1', 'witness', 'signature', 1, 72, 140, 160, 40, 0, 'W1'),
				('w-2', 'appt-1', 'file-1', 'witness-1', 'witness', 'signature', 1, 72, 200, 160, 40, 0, 'W2')`
		)
		const meetingInput = { ...input, scope: meeting }
		const blocked = async () =>
			expect(
				service().signAllSigningFields("witness-1", "session-w", meetingInput)
			).rejects.toMatchObject({
				code: "CONFLICT",
				data: {
					code: "NOT_YOUR_TURN",
					waitingFor: expect.arrayContaining([expect.any(String)]),
				},
			})
		const rowCounts = async () => {
			const signed = await client.query(
				"SELECT count(*)::int AS n FROM signing_document_fields WHERE signed_at IS NOT NULL OR signature_value IS NOT NULL"
			)
			const audit = await client.query("SELECT count(*)::int AS n FROM signing_audit_events")
			return { signed: signed.rows[0].n, audits: audit.rows[0].n }
		}
		// Both principals (order 1) unsigned.
		await blocked()
		expect(await rowCounts()).toEqual({ signed: 0, audits: 0 })
		// One principal signed, the other still pending: still not the witness's turn.
		await client.query("UPDATE meeting_signature_requests SET status = 'signed' WHERE id = 'req-1'")
		await blocked()
		expect(await rowCounts()).toEqual({ signed: 0, audits: 0 })
		await client.query(
			"UPDATE meeting_signature_requests SET status = 'signed' WHERE id = 'req-p2'"
		)
		const turn = await service().signAllSigningFields("witness-1", "session-w", meetingInput)
		expect(turn.signedFieldIds.sort()).toEqual(["w-1", "w-2"])
		expect(await signedIds()).toEqual(["w-1", "w-2"])
		await client.query("DELETE FROM meeting_signature_requests WHERE id IN ('req-w', 'req-p2')")
		await client.query(
			"UPDATE meeting_signature_requests SET status = 'pending' WHERE id = 'req-1'"
		)
		await client.query("DELETE FROM signing_document_fields WHERE signer_user_id = 'witness-1'")
		await client.query("DELETE FROM users WHERE id IN ('witness-1', 'principal-2')")
	})

	it("keeps per-field signing working", async () => {
		await seed("signer-1", ["p-1", "p-2"])
		const one = await service().signSigningField("principal-1", {
			scope,
			fieldId: "p-1",
			signatureType: "typed",
			signatureValue: SIGNATURE,
		})
		expect(one.signed).toBe(true)
		expect(await signedIds()).toEqual(["p-1"])
	})
})
