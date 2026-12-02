/**
 * Linked QuickSign and meeting ceremonies share one lock order.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is a loopback database named
 * qlegal_qua522 and DATABASE_URL is that same database. Keep the password in
 * the environment, not in this file.
 */
import { Readable } from "node:stream"
import { PDFDocument } from "pdf-lib"
import { Client } from "pg"

import type { SigningFieldInput, SigningScope } from "@repo/contracts"

import {
	APPOINTMENTS_SESSION_MODE_COLUMN,
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
} from "./qsign-pg-fixture-schema"
import { withPriorAssent } from "./qsign-signing.assent-test-support"

const testDatabaseUrl = process.env.SIGNING_REPLACE_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const RACE_TRIALS = 20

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
	declineSigning(userId: string, input: { scope: SigningScope; reason: string }): Promise<unknown>
}

type CeremonyCounts = {
	signed_fields: number
	audits: number
	meeting_requests_signed: number
	field_rows: number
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

function failure(error: unknown): { code?: string; status?: number; message?: string } {
	if (!error || typeof error !== "object") return {}
	return error as { code?: string; status?: number; message?: string }
}

function isDeadlock(error: unknown): boolean {
	const parts: string[] = []
	let current: unknown = error
	for (let depth = 0; current && depth < 5; depth++) {
		if (current instanceof Error) parts.push(current.message)
		if (typeof current === "object" && current && "code" in current) {
			parts.push(String((current as { code?: unknown }).code))
		}
		current =
			typeof current === "object" && current && "cause" in current ? current.cause : undefined
	}
	return /deadlock|40P01/i.test(parts.join(" "))
}

const SCHEMA_SQL = `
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
	ELSIF TG_ARGV[0] = 'complete_signer' THEN
		IF NEW.signed_at IS NOT NULL AND OLD.signed_at IS NULL THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('complete');
		END IF;
	ELSIF TG_ARGV[0] = 'complete_request' THEN
		IF NEW.status = 'signed' AND OLD.status IS DISTINCT FROM 'signed' THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('complete');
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

CREATE TRIGGER quicksign_signers_complete_log
	AFTER UPDATE ON quicksign_signers
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('complete_signer');

CREATE TRIGGER meeting_signature_requests_complete_log
	AFTER UPDATE ON meeting_signature_requests
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('complete_request');

CREATE TRIGGER quicksign_projects_decline_log
	AFTER UPDATE ON quicksign_projects
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('project_decline');

CREATE TRIGGER appointments_decline_log
	AFTER UPDATE ON appointments
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('appointment_decline');
`

suite("linked decline closes both QuickSign and meeting scopes", () => {
	let client: Client
	let pdfBytes: Uint8Array
	let SigningService: (new (files: never) => SigningApi) | undefined
	let setKeystore: ((fn: (() => Promise<void>) | null) => void) | undefined
	let endPool: () => Promise<void> = async () => undefined

	const quicksignScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-a" }
	const meetingScope: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-1",
	}
	const unlinkedScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-free" }

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua535-signing-lock-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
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
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1'), ('file-2')`)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode, status) VALUES
				('appt-1', 'enp-1', 'in_person', 'pending'),
				('appt-other', 'enp-1', 'in_person', 'pending')`
		)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status
			) VALUES
				('project-a', 'enp-1', 'file-1', 'appt-1', 'qsign', 'pending_signatures'),
				('project-b', 'enp-1', 'file-1', 'appt-1', 'qsign', 'pending_signatures'),
				('project-free', 'enp-1', 'file-2', NULL, 'qsign', 'pending_signatures')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email) VALUES
				('signer-a', 'project-a', 'principal', 'ada@example.com'),
				('notary-a', 'project-a', 'notary', 'enp@example.com'),
				('signer-b', 'project-b', 'principal', 'ada@example.com'),
				('signer-free', 'project-free', 'principal', 'ada@example.com')`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests (
				id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_provider, status
			) VALUES
				('req-principal', 'appt-1', 'file-1', 'principal-1', 'principal', 'qsign', 'pending'),
				('req-notary', 'appt-1', 'file-1', 'enp-1', 'notary', 'qsign', 'pending')`
		)
		const pdf = await PDFDocument.create()
		pdf.addPage([612, 792])
		pdfBytes = await pdf.save()
	}, 30_000)

	afterAll(async () => {
		setKeystore?.(null)
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		setKeystore?.(async () => undefined)
		await resetCeremony()
	})

	function service() {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from(pdfBytes)]) }),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		return withPriorAssent(new SigningService(files as never))
	}

	async function resetCeremony() {
		await client.query("DELETE FROM ceremony_commit_log")
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM signing_document_fields")
		await client.query(
			`UPDATE quicksign_projects
			 SET status = 'pending_signatures', cancel_reason = NULL
			 WHERE id IN ('project-a', 'project-b', 'project-free')`
		)
		await client.query(`UPDATE quicksign_signers SET signed_at = NULL, updated_at = NULL`)
		await client.query(
			`UPDATE appointments
			 SET status = 'pending', decline_reason = NULL
			 WHERE id IN ('appt-1', 'appt-other')`
		)
		await client.query(
			`UPDATE meeting_signature_requests
			 SET status = 'pending', signed_at = NULL, updated_at = NULL`
		)
	}

	async function counts(): Promise<CeremonyCounts> {
		const result = await client.query<CeremonyCounts>(
			`SELECT
				(SELECT count(*)::int FROM signing_document_fields
					WHERE signature_value IS NOT NULL OR signed_at IS NOT NULL) AS signed_fields,
				(SELECT count(*)::int FROM signing_audit_events) AS audits,
				(SELECT count(*)::int FROM meeting_signature_requests WHERE status = 'signed') AS meeting_requests_signed,
				(SELECT count(*)::int FROM signing_document_fields) AS field_rows`
		)
		return result.rows[0]!
	}

	async function commitLog() {
		const rows = await client.query<{ kind: string }>(
			`SELECT kind FROM ceremony_commit_log ORDER BY id`
		)
		return rows.rows.map(row => row.kind)
	}

	function expectClosed(error: unknown) {
		const body = failure(error)
		expect(body.code).toBe("CONFLICT")
		expect(body.status).toBe(409)
		expect(body.message).toContain("declined")
	}

	async function insertField(input: {
		id: string
		scope: "quicksign" | "meeting"
		signed?: boolean
	}) {
		const signedAt = input.signed ? "2026-11-01T00:00:00.000Z" : null
		const signature = input.signed ? "Ada Lovelace" : null
		if (input.scope === "quicksign") {
			await client.query(
				`INSERT INTO signing_document_fields (
					id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height,
					rotation, label, signature_value, signature_type, signed_at
				) VALUES (
					$1, 'project-a', 'signer-a', 'principal', 'signature', 1, 72, 140, 160, 40,
					0, 'Sign', $2, $3, $4
				)`,
				[input.id, signature, signature ? "typed" : null, signedAt]
			)
			return
		}
		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height,
				rotation, label, signature_value, signature_type, signed_at
			) VALUES (
				$1, 'appt-1', 'file-1', 'principal-1', 'principal', 'signature', 1, 72, 140, 160, 40,
				0, 'Sign', $2, $3, $4
			)`,
			[input.id, signature, signature ? "typed" : null, signedAt]
		)
	}

	function replacement(scope: SigningScope): SigningFieldInput {
		return {
			role: "principal",
			type: "signature",
			quicksignSignerId: scope.kind === "quicksign" ? "signer-a" : null,
			signerUserId: scope.kind === "meeting" ? "principal-1" : null,
			label: "Replacement",
			page: 1,
			x: 80,
			y: 160,
			width: 160,
			height: 40,
			rotation: 0,
		}
	}

	async function refuseWrites(run: () => Promise<unknown>) {
		const before = await counts()
		try {
			await run()
			throw new Error("expected a closed ceremony")
		} catch (error) {
			if (error instanceof Error && error.message === "expected a closed ceremony") throw error
			expectClosed(error)
		}
		expect(await counts()).toEqual(before)
	}

	it("QuickSign decline of a linked project closes later meeting calls with zero writes", async () => {
		await insertField({ id: "field-mt", scope: "meeting" })
		await insertField({ id: "field-qs", scope: "quicksign" })
		const signing = service()
		await signing.declineSigning("principal-1", {
			scope: quicksignScope,
			reason: "Changed my mind",
		})
		const projects = await client.query<{ id: string; status: string; cancel_reason: string }>(
			`SELECT id, status, cancel_reason FROM quicksign_projects WHERE appointment_id = 'appt-1' ORDER BY id`
		)
		expect(projects.rows).toEqual([
			{ id: "project-a", status: "cancelled", cancel_reason: "Changed my mind" },
			{ id: "project-b", status: "cancelled", cancel_reason: "Changed my mind" },
		])
		const appointment = await client.query<{ status: string; decline_reason: string }>(
			`SELECT status, decline_reason FROM appointments WHERE id = 'appt-1'`
		)
		expect(appointment.rows[0]).toEqual({ status: "declined", decline_reason: "Changed my mind" })

		await refuseWrites(() =>
			signing.signSigningField("principal-1", {
				scope: meetingScope,
				fieldId: "field-mt",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		)
		await refuseWrites(() =>
			signing.replaceSigningFields("enp-1", meetingScope, [replacement(meetingScope)])
		)
		await refuseWrites(() =>
			signing.completeSigning("principal-1", "session-1", {
				scope: meetingScope,
				assentVersionId: "policy-v3",
			})
		)
		await refuseWrites(() =>
			signing.completeSigning("enp-1", "session-1", {
				scope: meetingScope,
				assentVersionId: "policy-v3",
				p12Base64: "AAAA-p12-bytes",
				passphrase: "enp-passphrase-value",
			})
		)
	}, 20_000)

	it("meeting decline closes later QuickSign calls with zero writes", async () => {
		await insertField({ id: "field-qs", scope: "quicksign" })
		const signing = service()
		await signing.declineSigning("principal-1", {
			scope: meetingScope,
			reason: "Changed my mind",
		})
		const projects = await client.query<{ id: string; status: string }>(
			`SELECT id, status FROM quicksign_projects WHERE appointment_id = 'appt-1' ORDER BY id`
		)
		expect(projects.rows).toEqual([
			{ id: "project-a", status: "cancelled" },
			{ id: "project-b", status: "cancelled" },
		])
		await refuseWrites(() =>
			signing.signSigningField("principal-1", {
				scope: quicksignScope,
				fieldId: "field-qs",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		)
		await refuseWrites(() =>
			signing.replaceSigningFields("enp-1", quicksignScope, [replacement(quicksignScope)])
		)
		await refuseWrites(() =>
			signing.completeSigning("principal-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
			})
		)
		await refuseWrites(() =>
			signing.completeSigning("enp-1", "session-1", {
				scope: quicksignScope,
				assentVersionId: "policy-v3",
				p12Base64: "AAAA-p12-bytes",
				passphrase: "enp-passphrase-value",
			})
		)
	}, 20_000)

	it("leaves an unrelated appointment untouched when the project is not linked", async () => {
		const signing = service()
		await signing.declineSigning("principal-1", {
			scope: unlinkedScope,
			reason: "Changed my mind",
		})
		const appointments = await client.query<{
			id: string
			status: string
			decline_reason: string | null
		}>(`SELECT id, status, decline_reason FROM appointments ORDER BY id`)
		expect(appointments.rows).toEqual([
			{ id: "appt-1", status: "pending", decline_reason: null },
			{ id: "appt-other", status: "pending", decline_reason: null },
		])
		const free = await client.query<{ status: string }>(
			`SELECT status FROM quicksign_projects WHERE id = 'project-free'`
		)
		expect(free.rows[0]?.status).toBe("cancelled")
		const linked = await client.query<{ status: string }>(
			`SELECT status FROM quicksign_projects WHERE id = 'project-a'`
		)
		expect(linked.rows[0]?.status).toBe("pending_signatures")
	})

	it("cross-scope decline versus sign or complete never deadlocks or signs after decline", async () => {
		const summary = {
			trials: 0,
			deadlocks: 0,
			violations: 0,
			declineFirst: 0,
			otherFirst: 0,
		}
		const pairs = [
			{ decline: quicksignScope, other: "meeting-sign" },
			{ decline: meetingScope, other: "quicksign-sign" },
			{ decline: quicksignScope, other: "meeting-complete" },
			{ decline: meetingScope, other: "quicksign-complete" },
		] as const
		for (const pair of pairs) {
			for (let trial = 0; trial < RACE_TRIALS; trial++) {
				summary.trials += 1
				await resetCeremony()
				const complete = pair.other.endsWith("complete")
				if (pair.other.startsWith("meeting")) {
					await insertField({ id: "field-mt", scope: "meeting", signed: complete })
				} else {
					await insertField({ id: "field-qs", scope: "quicksign", signed: complete })
				}
				const signing = service()
				const otherScope = pair.other.startsWith("meeting") ? meetingScope : quicksignScope
				const other =
					pair.other === "meeting-sign" || pair.other === "quicksign-sign"
						? signing.signSigningField("principal-1", {
								scope: otherScope,
								fieldId: pair.other.startsWith("meeting") ? "field-mt" : "field-qs",
								signatureType: "typed",
								signatureValue: "Ada Lovelace",
							})
						: signing.completeSigning("principal-1", "session-1", {
								scope: otherScope,
								assentVersionId: "policy-v3",
							})
				const [declined, acted] = await Promise.allSettled([
					signing.declineSigning("principal-1", {
						scope: pair.decline,
						reason: "Changed my mind",
					}),
					other,
				])
				if (
					(declined.status === "rejected" && isDeadlock(declined.reason)) ||
					(acted.status === "rejected" && isDeadlock(acted.reason))
				) {
					summary.deadlocks += 1
					continue
				}
				expect(declined.status).toBe("fulfilled")
				const log = await commitLog()
				let sawDecline = false
				for (const kind of log) {
					if (kind === "decline") sawDecline = true
					if (sawDecline && (kind === "sign" || kind === "complete")) summary.violations += 1
				}
				if (acted.status === "rejected") summary.declineFirst += 1
				if (acted.status === "fulfilled") summary.otherFirst += 1
			}
		}
		console.log(
			`QUA535_RACE trials=${summary.trials} deadlocks=${summary.deadlocks} violations=${summary.violations} declineFirst=${summary.declineFirst} otherFirst=${summary.otherFirst}`
		)
		expect(summary.deadlocks).toBe(0)
		expect(summary.violations).toBe(0)
		expect(summary.declineFirst + summary.otherFirst).toBe(summary.trials)
	}, 60_000)
})
