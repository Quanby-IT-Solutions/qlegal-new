/**
 * Real Postgres proof that decline is terminal, and that ENP completion does
 * not keep a notary signature when the notarize handoff fails.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is a loopback database named
 * qlegal_qua522 and DATABASE_URL is that same database. The service loads
 * inside the suite. Keep the password in the environment, not in this file.
 */
import { Readable } from "node:stream"
import { ORPCError } from "@orpc/server"
import { PDFDocument } from "pdf-lib"
import { Client } from "pg"

import type { SigningFieldInput, SigningScope } from "@repo/contracts"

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
const RACE_TRIALS = 8

type OrpcFailure = { code?: string; status?: number; data?: { code?: string }; message?: string }

type SigningApi = {
	replaceSigningFields(
		userId: string,
		scope: SigningScope,
		fields: SigningFieldInput[]
	): Promise<unknown>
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
		input: {
			scope: SigningScope
			assentVersionId?: string
			p12Base64?: string
			passphrase?: string
		}
	): Promise<unknown>
	declineSigning(
		userId: string,
		input: { scope: SigningScope; reason: string }
	): Promise<{ declined: true }>
}

type Handoff = {
	complete(
		ctx: { signingProvider: string | null },
		persistCeremony: () => Promise<void>
	): Promise<void>
}

type SetSigningGaps = (gaps: {
	replace?: (() => Promise<void>) | null
	write?: (() => Promise<void>) | null
	decline?: (() => Promise<void>) | null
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

function failure(error: unknown): OrpcFailure {
	if (!error || typeof error !== "object") return {}
	return error as OrpcFailure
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
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
	id text PRIMARY KEY,
	email text NOT NULL
);

CREATE TABLE file_objects (
	id text PRIMARY KEY
);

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

CREATE TABLE document_review_requests (
	id text PRIMARY KEY,
	status text,
	active_quicksign_project_id text,
	decline_reason text,
	approved_path text,
	updated_at timestamp
);

CREATE TABLE document_review_request_files (
	review_request_id text,
	quicksign_project_id text
);

CREATE TABLE ceremony_commit_log (
	id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	kind text NOT NULL
);

CREATE OR REPLACE FUNCTION log_ceremony_commit() RETURNS trigger AS $$
BEGIN
	IF TG_ARGV[0] = 'sign' THEN
		IF OLD.signature_value IS NULL AND NEW.signature_value IS NOT NULL THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('sign');
		END IF;
	ELSIF TG_ARGV[0] = 'project_decline' THEN
		IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('decline');
		END IF;
	ELSIF TG_ARGV[0] = 'appointment_decline' THEN
		IF NEW.status = 'declined' AND OLD.status IS DISTINCT FROM 'declined' THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('decline');
		END IF;
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER signing_document_fields_sign_log
	AFTER UPDATE ON signing_document_fields
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('sign');

CREATE TRIGGER quicksign_projects_decline_log
	AFTER UPDATE ON quicksign_projects
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('project_decline');

CREATE TRIGGER appointments_decline_log
	AFTER UPDATE ON appointments
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('appointment_decline');
`

suite("decline is terminal and ENP handoff rolls back on Postgres", () => {
	let client: Client
	let pdfBytes: Uint8Array
	let SigningService:
		| (new (
				files: never,
				stepUp?: unknown,
				nextTurn?: unknown,
				anchors?: unknown,
				handoff?: Handoff
		  ) => SigningApi)
		| undefined
	let setGaps: SetSigningGaps | undefined
	let setKeystore: ((fn: (() => Promise<void>) | null) => void) | undefined
	let endPool: () => Promise<void> = async () => undefined
	let phase = "idle"

	const quicksignScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
	const meetingScope: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-1",
	}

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
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		setGaps = (await import("./qsign-signing.lock")).setSigningGapsForTest
		setKeystore = (await import("./qsign-signing.enp")).setOpenValidEnpKeystoreForTest
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email) VALUES
				('enp-1', 'enp@example.com'),
				('principal-1', 'ada@example.com')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, signing_provider, status, updated_at
			) VALUES (
				'project-1', 'enp-1', 'file-1', 'qsign', 'pending_signatures', '2026-11-01T00:00:00.000Z'
			)`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email) VALUES
				('signer-1', 'project-1', 'principal', 'ada@example.com'),
				('notary-1', 'project-1', 'notary', 'enp@example.com')`
		)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode, status, updated_at)
			 VALUES ('appt-1', 'enp-1', 'in_person', 'pending', $1)`,
			[new Date("2026-11-01T00:00:00.000Z")]
		)
		await client.query(
			`INSERT INTO meeting_signature_requests (
				id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_provider, status
			) VALUES (
				'req-1', 'appt-1', 'file-1', 'principal-1', 'principal', 'qsign', 'pending'
			)`
		)
		const pdf = await PDFDocument.create()
		pdf.addPage([612, 792])
		pdfBytes = await pdf.save()
	}, 30_000)

	afterAll(async () => {
		setKeystore?.(null)
		setGaps?.({ replace: null, write: null, decline: null })
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		phase = "idle"
		setGaps?.({ replace: null, write: null, decline: null })
		setKeystore?.(null)
		await resetCeremony()
	})

	function service(handoff?: Handoff) {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from(pdfBytes)]) }),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		return withPriorAssent(
			new SigningService(files as never, undefined, undefined, undefined, handoff)
		)
	}

	async function resetCeremony() {
		await client.query("DELETE FROM ceremony_commit_log")
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM signing_document_fields")
		await client.query(
			`UPDATE quicksign_projects
			 SET status = 'pending_signatures', cancel_reason = NULL, sealed_at = NULL,
			     notarized_pdf_sha256 = NULL, plot_completed_at = NULL,
			     updated_at = '2026-11-01T00:00:00.000Z'
			 WHERE id = 'project-1'`
		)
		await client.query(
			`UPDATE quicksign_signers SET signed_at = NULL, updated_at = NULL WHERE project_id = 'project-1'`
		)
		await client.query(
			`UPDATE appointments
			 SET status = 'pending', decline_reason = NULL, updated_at = '2026-11-01T00:00:00.000Z'
			 WHERE id = 'appt-1'`
		)
		await client.query(
			`UPDATE meeting_signature_requests
			 SET status = 'pending', signed_at = NULL, updated_at = NULL
			 WHERE id = 'req-1'`
		)
	}

	async function seedField(scope: SigningScope) {
		if (scope.kind === "quicksign") {
			await client.query(
				`INSERT INTO signing_document_fields (
					id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label
				) VALUES (
					'field-qs', 'project-1', 'signer-1', 'principal', 'signature', 1, 72, 140, 160, 40, 0, 'Sign'
				)`
			)
			return
		}
		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height, rotation, label
			) VALUES (
				'field-mt', 'appt-1', 'file-1', 'principal-1', 'principal', 'signature', 1, 72, 140, 160, 40, 0, 'Sign'
			)`
		)
	}

	function signInput(scope: SigningScope) {
		return {
			scope,
			fieldId: scope.kind === "quicksign" ? "field-qs" : "field-mt",
			signatureType: "typed" as const,
			signatureValue: SIGNATURE,
		}
	}

	function replacement(scope: SigningScope): SigningFieldInput {
		return {
			role: "principal",
			type: "signature",
			quicksignSignerId: scope.kind === "quicksign" ? "signer-1" : null,
			signerUserId: scope.kind === "meeting" ? "principal-1" : null,
			label: "Replacement",
			page: 1,
			x: 72,
			y: 140,
			width: 160,
			height: 40,
			rotation: 0,
		}
	}

	async function fingerprint() {
		const [projects, appointments, signers, fields, audits, requests] = await Promise.all([
			client.query(
				`SELECT id, status, cancel_reason, sealed_at::text, notarized_pdf_sha256, updated_at::text
				 FROM quicksign_projects ORDER BY id`
			),
			client.query(
				`SELECT id, status, decline_reason, updated_at::text FROM appointments ORDER BY id`
			),
			client.query(
				`SELECT id, signed_at::text, updated_at::text FROM quicksign_signers ORDER BY id`
			),
			client.query(
				`SELECT id, signature_value, signed_at::text, updated_at::text
				 FROM signing_document_fields ORDER BY id`
			),
			client.query(
				`SELECT event, assent_version_id, metadata::text, created_at::text, actor_user_id
				 FROM signing_audit_events ORDER BY created_at, event`
			),
			client.query(
				`SELECT id, status, signed_at::text, updated_at::text
				 FROM meeting_signature_requests ORDER BY id`
			),
		])
		return JSON.stringify({
			projects: projects.rows,
			appointments: appointments.rows,
			signers: signers.rows,
			fields: fields.rows,
			audits: audits.rows,
			requests: requests.rows,
		})
	}

	async function commitLog() {
		const rows = await client.query<{ kind: string }>(
			`SELECT kind FROM ceremony_commit_log ORDER BY id`
		)
		return rows.rows.map(row => row.kind)
	}

	async function signatureValue(fieldId: string) {
		const rows = await client.query<{ signature_value: string | null }>(
			`SELECT signature_value FROM signing_document_fields WHERE id = $1`,
			[fieldId]
		)
		return rows.rows[0]?.signature_value ?? null
	}

	function expectConflict(error: unknown) {
		const body = failure(error)
		expect(body.code).toBe("CONFLICT")
		expect(body.status).toBe(409)
		expect(body.message).toContain("Notario.PH by Qlegal")
	}

	async function waitForLockWait() {
		const started = Date.now()
		while (Date.now() - started < 5_000) {
			const waiting = await client.query<{ n: number }>(
				`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted`
			)
			if ((waiting.rows[0]?.n ?? 0) > 0) return
			await new Promise(resolve => setTimeout(resolve, 20))
		}
		throw new Error("timed out waiting for the signer to block on the scope lock")
	}

	async function waitPhase(name: string) {
		const started = Date.now()
		while (phase !== name) {
			if (Date.now() - started > 5_000) throw new Error(`timed out waiting for ${name}`)
			await new Promise(resolve => setTimeout(resolve, 20))
		}
	}

	it("quicksign decline cancels the project and then refuses ceremony writes", async () => {
		await seedField(quicksignScope)
		const signing = service()
		const declined = await signing.declineSigning("principal-1", {
			scope: quicksignScope,
			reason: "Changed my mind",
		})
		expect(declined).toEqual({ declined: true })
		const project = await client.query<{ status: string; cancel_reason: string }>(
			`SELECT status, cancel_reason FROM quicksign_projects WHERE id = 'project-1'`
		)
		expect(project.rows[0]).toEqual({ status: "cancelled", cancel_reason: "Changed my mind" })
		const appointment = await client.query<{ status: string }>(
			`SELECT status FROM appointments WHERE id = 'appt-1'`
		)
		expect(appointment.rows[0]?.status).toBe("pending")
		const afterDecline = await fingerprint()
		expect(afterDecline).toContain('"event":"declined"')

		const attempts = [
			signing.signSigningField("principal-1", signInput(quicksignScope)),
			signing.declineSigning("principal-1", { scope: quicksignScope, reason: "Again" }),
			signing.replaceSigningFields("enp-1", quicksignScope, [replacement(quicksignScope)]),
			signing.completeSigning("principal-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
			}),
			signing.completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64: "AAAA-p12-bytes",
				passphrase: "enp-passphrase-value",
			}),
		]
		const settled = await Promise.allSettled(attempts)
		for (const result of settled) {
			expect(result.status).toBe("rejected")
			if (result.status === "rejected") expectConflict(result.reason)
		}
		expect(await fingerprint()).toBe(afterDecline)
		expect(await signatureValue("field-qs")).toBeNull()
	}, 20_000)

	it("meeting decline with no QuickSign project sets the appointment to declined", async () => {
		await seedField(meetingScope)
		const signing = service()
		const declined = await signing.declineSigning("principal-1", {
			scope: meetingScope,
			reason: "Changed my mind",
		})
		expect(declined).toEqual({ declined: true })
		const appointment = await client.query<{ status: string; decline_reason: string }>(
			`SELECT status, decline_reason FROM appointments WHERE id = 'appt-1'`
		)
		expect(appointment.rows[0]).toEqual({ status: "declined", decline_reason: "Changed my mind" })
		const project = await client.query<{ status: string; cancel_reason: string | null }>(
			`SELECT status, cancel_reason FROM quicksign_projects WHERE id = 'project-1'`
		)
		expect(project.rows[0]).toEqual({ status: "pending_signatures", cancel_reason: null })
		const audits = await client.query<{
			event: string
			appointment_id: string
			quicksign_project_id: string | null
		}>(`SELECT event, appointment_id, quicksign_project_id FROM signing_audit_events`)
		expect(audits.rows).toEqual([
			{ event: "declined", appointment_id: "appt-1", quicksign_project_id: null },
		])
		const afterDecline = await fingerprint()

		const settled = await Promise.allSettled([
			signing.signSigningField("principal-1", signInput(meetingScope)),
			signing.declineSigning("principal-1", { scope: meetingScope, reason: "Again" }),
			signing.replaceSigningFields("enp-1", meetingScope, [replacement(meetingScope)]),
			signing.completeSigning("principal-1", "session-1", {
				scope: meetingScope,
				assentVersionId: "policy-v3",
			}),
			signing.completeSigning("enp-1", "session-1", {
				scope: meetingScope,
				assentVersionId: "policy-v3",
				p12Base64: "AAAA-p12-bytes",
				passphrase: "enp-passphrase-value",
			}),
		])
		for (const result of settled) {
			expect(result.status).toBe("rejected")
			if (result.status === "rejected") expectConflict(result.reason)
		}
		expect(await fingerprint()).toBe(afterDecline)
		expect(await signatureValue("field-mt")).toBeNull()
	}, 20_000)

	it.each([
		["quicksign", quicksignScope],
		["meeting", meetingScope],
	] as const)(
		"%s decline holds the parent lock and the concurrent sign gets 409",
		async (_label, scope) => {
			await seedField(scope)
			let release: () => void = () => undefined
			const gate = new Promise<void>(resolve => {
				release = resolve
			})
			setGaps?.({
				decline: async () => {
					phase = "decline-gap"
					await gate
				},
			})
			const signing = service()
			const declinePromise = signing.declineSigning("principal-1", {
				scope,
				reason: "Changed my mind",
			})
			await waitPhase("decline-gap")
			const signPromise = signing.signSigningField("principal-1", signInput(scope))
			await waitForLockWait()
			release()
			const [declined, signed] = await Promise.allSettled([declinePromise, signPromise])
			expect(declined.status).toBe("fulfilled")
			expect(signed.status).toBe("rejected")
			if (signed.status === "rejected") expectConflict(signed.reason)
			expect(await signatureValue(scope.kind === "quicksign" ? "field-qs" : "field-mt")).toBeNull()
			expect(await commitLog()).toEqual(["decline"])
			const events = await client.query<{ event: string }>(
				`SELECT event FROM signing_audit_events ORDER BY event`
			)
			expect(events.rows.map(row => row.event)).toEqual(["declined"])
		},
		20_000
	)

	it.each([
		["quicksign", quicksignScope],
		["meeting", meetingScope],
	] as const)(
		"%s sign that lands while it holds the lock is not undone by the later decline",
		async (_label, scope) => {
			await seedField(scope)
			let release: () => void = () => undefined
			const gate = new Promise<void>(resolve => {
				release = resolve
			})
			setGaps?.({
				write: async () => {
					phase = "write-gap"
					await gate
				},
			})
			const signing = service()
			const signPromise = signing.signSigningField("principal-1", signInput(scope))
			await waitPhase("write-gap")
			const declinePromise = signing.declineSigning("principal-1", {
				scope,
				reason: "Changed my mind",
			})
			await waitForLockWait()
			release()
			const [signed, declined] = await Promise.allSettled([signPromise, declinePromise])
			expect(signed.status).toBe("fulfilled")
			expect(declined.status).toBe("fulfilled")
			expect(await signatureValue(scope.kind === "quicksign" ? "field-qs" : "field-mt")).toBe(
				SIGNATURE
			)
			expect(await commitLog()).toEqual(["sign", "decline"])
		},
		20_000
	)

	it.each([
		["quicksign", quicksignScope],
		["meeting", meetingScope],
	] as const)(
		"%s concurrent sign and decline never commit a signature after the decline",
		async (_label, scope) => {
			const fieldId = scope.kind === "quicksign" ? "field-qs" : "field-mt"
			for (let trial = 1; trial <= RACE_TRIALS; trial += 1) {
				await resetCeremony()
				await seedField(scope)
				setGaps?.({ replace: null, write: null, decline: null })
				const signing = service()
				const [signed, declined] = await Promise.allSettled([
					signing.signSigningField("principal-1", signInput(scope)),
					signing.declineSigning("principal-1", { scope, reason: "Changed my mind" }),
				])
				const log = await commitLog()
				expect(declined.status).toBe("fulfilled")
				expect(log).not.toEqual(["decline", "sign"])
				if (signed.status === "rejected") {
					expectConflict(signed.reason)
					expect(await signatureValue(fieldId)).toBeNull()
					expect(log).toEqual(["decline"])
				} else {
					expect(await signatureValue(fieldId)).toBe(SIGNATURE)
					expect(log).toEqual(["sign", "decline"])
				}
			}
		},
		30_000
	)

	it("ENP 501 writes nothing, retry writes nothing, and a successful handoff commits once", async () => {
		await client.query(
			`UPDATE quicksign_signers SET signed_at = '2026-11-01T00:00:00.000Z' WHERE id = 'signer-1'`
		)
		await client.query(
			`INSERT INTO signing_document_fields (
				id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height,
				rotation, label, signature_value, signature_type, signed_at
			) VALUES (
				'field-enp', 'project-1', 'notary-1', 'notary', 'signature', 1, 72, 140, 160, 40,
				0, 'Notary', 'ENP', 'typed', '2026-11-01T00:00:00.000Z'
			)`
		)
		const passphrase = "enp-passphrase-value"
		const p12Base64 = "AAAA-p12-bytes"
		let opened = 0
		setKeystore?.(() => {
			opened += 1
			return Promise.resolve()
		})
		const input = {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
			p12Base64,
			passphrase,
		}
		const signing = service()
		await (
			signing as unknown as {
				acceptSigningAssent: (
					userId: string,
					body: { scope: typeof quicksignScope; assentVersionId: string }
				) => Promise<unknown>
			}
		).acceptSigningAssent("enp-1", {
			scope: quicksignScope,
			assentVersionId: "policy-v3",
		})
		const before = await fingerprint()
		await expect(signing.completeSigning("enp-1", "session-1", input)).rejects.toMatchObject({
			code: "NOT_IMPLEMENTED",
			status: 501,
			data: { code: "NOTARIZE_PENDING_FEAT_008" },
			message: "Notarization is not available yet in Notario.PH by Qlegal.",
		})
		expect(await fingerprint()).toBe(before)
		await expect(service().completeSigning("enp-1", "session-1", input)).rejects.toMatchObject({
			code: "NOT_IMPLEMENTED",
			status: 501,
		})
		expect(await fingerprint()).toBe(before)
		expect(before).not.toContain(passphrase)
		expect(before).not.toContain(p12Base64)

		await expect(
			service({
				complete: async (_ctx, persistCeremony) => {
					await persistCeremony()
					throw new ORPCError("NOT_IMPLEMENTED", {
						message: "Notarization is not available yet in Notario.PH by Qlegal.",
						data: { code: "NOTARIZE_PENDING_FEAT_008" },
					})
				},
			}).completeSigning("enp-1", "session-1", input)
		).rejects.toMatchObject({ code: "NOT_IMPLEMENTED", status: 501 })
		expect(await fingerprint()).toBe(before)

		let persisted = 0
		const completed = await service({
			complete: async (_ctx, persistCeremony) => {
				persisted += 1
				await persistCeremony()
			},
		}).completeSigning("enp-1", "session-1", input)
		expect(persisted).toBe(1)
		expect(completed).toEqual({
			signedAt: expect.any(String),
			role: "notary",
			assentVersionId: "policy-v3",
			// Nothing was left off: the handoff here reports no frame skips (QUA-630).
			frameSkips: [],
		})
		const notary = await client.query<{ signed_at: Date | null }>(
			`SELECT signed_at FROM quicksign_signers WHERE id = 'notary-1'`
		)
		expect(notary.rows[0]?.signed_at).toBeInstanceOf(Date)
		const events = await client.query<{ event: string; assent_version_id: string | null }>(
			`SELECT event, assent_version_id FROM signing_audit_events ORDER BY event`
		)
		expect(events.rows).toEqual([
			{ event: "assent_accepted", assent_version_id: "policy-v3" },
			{ event: "completed", assent_version_id: null },
		])
		const sealed = await client.query<{
			sealed_at: Date | null
			notarized_pdf_sha256: string | null
		}>(`SELECT sealed_at, notarized_pdf_sha256 FROM quicksign_projects WHERE id = 'project-1'`)
		expect(sealed.rows[0]).toEqual({ sealed_at: null, notarized_pdf_sha256: null })
		expect(await fingerprint()).not.toContain(passphrase)
		expect(await fingerprint()).not.toContain(p12Base64)
		expect(opened).toBe(4)
	}, 20_000)
})
