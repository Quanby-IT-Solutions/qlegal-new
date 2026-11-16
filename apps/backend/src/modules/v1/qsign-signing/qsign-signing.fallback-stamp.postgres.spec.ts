/**
 * A QuickSign decline of the ENP+file fallback can commit before a meeting
 * replace locks that row. The replace must then return 409 and leave
 * plot_completed_at null.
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
	APPOINTMENT_DOCUMENTS_TABLE_SQL,
	APPOINTMENTS_SESSION_MODE_COLUMN,
	DROP_APPOINTMENT_DOCUMENTS_SQL,
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
} from "./qsign-pg-fixture-schema"
import { withPriorAssent } from "./qsign-signing.assent-test-support"

const testDatabaseUrl = process.env.SIGNING_REPLACE_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const RACE_TRIALS = 50

type SigningApi = {
	replaceSigningFields(
		userId: string,
		scope: SigningScope,
		fields: SigningFieldInput[]
	): Promise<{ plotCompletedAt: string | null }>
	declineSigning(userId: string, input: { scope: SigningScope; reason: string }): Promise<unknown>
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
	IF TG_ARGV[0] = 'project_decline' THEN
		IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('decline');
		END IF;
	ELSIF TG_ARGV[0] = 'plot_stamp' THEN
		IF OLD.plot_completed_at IS NULL AND NEW.plot_completed_at IS NOT NULL THEN
			INSERT INTO ceremony_commit_log (kind) VALUES ('stamp');
		END IF;
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER quicksign_projects_decline_log
	AFTER UPDATE ON quicksign_projects
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('project_decline');

CREATE TRIGGER quicksign_projects_stamp_log
	AFTER UPDATE ON quicksign_projects
	FOR EACH ROW EXECUTE FUNCTION log_ceremony_commit('plot_stamp');
`

suite("meeting replace does not stamp a cancelled ENP-file fallback", () => {
	let client: Client
	let pdfBytes: Uint8Array
	let SigningService: (new (files: never) => SigningApi) | undefined
	let setGaps: SetSigningGaps | undefined
	let endPool: () => Promise<void> = async () => undefined
	let phase = "idle"

	const quicksignScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-fallback" }
	const meetingScope: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-1",
	}
	const replacement: SigningFieldInput = {
		role: "principal",
		type: "signature",
		quicksignSignerId: null,
		signerUserId: "principal-1",
		label: "Replacement",
		page: 1,
		x: 80,
		y: 160,
		width: 160,
		height: 40,
		rotation: 0,
	}

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua545-signing-lock-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const serviceUrl = process.env.DATABASE_URL
		if (!serviceUrl) throw new Error("DATABASE_URL is not set")
		assertLocalTestDatabase(serviceUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		setGaps = (await import("./qsign-signing.lock")).setSigningGapsForTest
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
			`INSERT INTO appointments (id, enp_user_id, session_mode, status, updated_at)
			 VALUES ('appt-1', 'enp-1', 'in_person', 'pending', $1)`,
			[new Date("2026-11-01T00:00:00.000Z")]
		)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status,
				doconchain_project_uuid, created_at, updated_at
			) VALUES (
				'project-fallback', 'enp-1', 'file-1', NULL, 'qsign', 'pending_signatures',
				NULL, '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z'
			)`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email) VALUES
				('signer-1', 'project-fallback', 'principal', 'ada@example.com')`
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
		setGaps?.({ replace: null, write: null, decline: null })
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		phase = "idle"
		setGaps?.({ replace: null, write: null, decline: null })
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
			 SET status = 'pending_signatures', cancel_reason = NULL, plot_completed_at = NULL,
			     updated_at = '2026-11-01T00:00:00.000Z'
			 WHERE id = 'project-fallback'`
		)
		await client.query(
			`UPDATE appointments
			 SET status = 'pending', decline_reason = NULL
			 WHERE id = 'appt-1'`
		)
	}

	async function projectRow() {
		const result = await client.query<{
			status: string
			cancel_reason: string | null
			plot_completed_at: Date | null
		}>(
			`SELECT status, cancel_reason, plot_completed_at
			 FROM quicksign_projects WHERE id = 'project-fallback'`
		)
		return result.rows[0]!
	}

	async function meetingWrites() {
		const result = await client.query<{ fields: number; audits: number }>(
			`SELECT
				(SELECT count(*)::int FROM signing_document_fields WHERE appointment_id = 'appt-1') AS fields,
				(SELECT count(*)::int FROM signing_audit_events WHERE appointment_id = 'appt-1') AS audits`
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

	async function waitForLockWait() {
		const started = Date.now()
		while (Date.now() - started < 5_000) {
			const waiting = await client.query<{ n: number }>(
				`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted`
			)
			if ((waiting.rows[0]?.n ?? 0) > 0) return
			await new Promise(resolve => setTimeout(resolve, 20))
		}
		throw new Error("timed out waiting for the ceremony to block on the project lock")
	}

	async function waitPhase(name: string) {
		const started = Date.now()
		while (phase !== name) {
			if (Date.now() - started > 5_000) throw new Error(`timed out waiting for ${name}`)
			await new Promise(resolve => setTimeout(resolve, 20))
		}
	}

	it("decline that commits first leaves plot_completed_at null and the replace returns 409", async () => {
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
			scope: quicksignScope,
			reason: "Changed my mind",
		})
		await waitPhase("decline-gap")
		const replacePromise = signing.replaceSigningFields("enp-1", meetingScope, [replacement])
		await waitForLockWait()
		release()
		const [declined, replaced] = await Promise.allSettled([declinePromise, replacePromise])
		expect(declined.status).toBe("fulfilled")
		expect(replaced.status).toBe("rejected")
		if (replaced.status === "rejected") expectClosed(replaced.reason)
		const project = await projectRow()
		expect(project.status).toBe("cancelled")
		expect(project.cancel_reason).toBe("Changed my mind")
		expect(project.plot_completed_at).toBeNull()
		expect(await meetingWrites()).toEqual({ fields: 0, audits: 0 })
		expect(await commitLog()).toEqual(["decline"])
		const appointment = await client.query<{ status: string }>(
			`SELECT status FROM appointments WHERE id = 'appt-1'`
		)
		expect(appointment.rows[0]?.status).toBe("pending")
	}, 20_000)

	it("replace that commits first stamps plot completion and the later decline cancels the project", async () => {
		let release: () => void = () => undefined
		const gate = new Promise<void>(resolve => {
			release = resolve
		})
		setGaps?.({
			replace: async () => {
				phase = "replace-gap"
				await gate
			},
		})
		const signing = service()
		const replacePromise = signing.replaceSigningFields("enp-1", meetingScope, [replacement])
		await waitPhase("replace-gap")
		const declinePromise = signing.declineSigning("principal-1", {
			scope: quicksignScope,
			reason: "Changed my mind",
		})
		await waitForLockWait()
		release()
		const [replaced, declined] = await Promise.allSettled([replacePromise, declinePromise])
		expect(replaced.status).toBe("fulfilled")
		expect(declined.status).toBe("fulfilled")
		if (replaced.status === "fulfilled") {
			expect(replaced.value.plotCompletedAt).toEqual(expect.any(String))
		}
		const project = await projectRow()
		expect(project.status).toBe("cancelled")
		expect(project.cancel_reason).toBe("Changed my mind")
		expect(project.plot_completed_at).not.toBeNull()
		expect(await meetingWrites()).toEqual({ fields: 1, audits: 1 })
		expect(await commitLog()).toEqual(["stamp", "decline"])
		const appointment = await client.query<{ status: string }>(
			`SELECT status FROM appointments WHERE id = 'appt-1'`
		)
		expect(appointment.rows[0]?.status).toBe("pending")
	}, 20_000)

	it("concurrent decline and meeting replace never deadlock or stamp after a decline", async () => {
		const summary = {
			trials: 0,
			deadlocks: 0,
			violations: 0,
			declineFirst: 0,
			replaceFirst: 0,
			fairDeclineFirst: 0,
			fairReplaceFirst: 0,
			leadDeclineFirst: 0,
			leadReplaceFirst: 0,
		}
		for (let trial = 0; trial < RACE_TRIALS; trial++) {
			summary.trials += 1
			await resetCeremony()
			setGaps?.({ replace: null, write: null, decline: null })
			const signing = service()
			// Even trials start together. Odd trials give the replace a 15ms head
			// start so it can commit the stamp before the decline takes the row.
			const replacePromise = signing.replaceSigningFields("enp-1", meetingScope, [replacement])
			if (trial % 2 === 1) await new Promise(resolve => setTimeout(resolve, 15))
			const [declined, replaced] = await Promise.allSettled([
				signing.declineSigning("principal-1", {
					scope: quicksignScope,
					reason: "Changed my mind",
				}),
				replacePromise,
			])
			if (
				(declined.status === "rejected" && isDeadlock(declined.reason)) ||
				(replaced.status === "rejected" && isDeadlock(replaced.reason))
			) {
				summary.deadlocks += 1
				continue
			}
			const log = await commitLog()
			const project = await projectRow()
			const writes = await meetingWrites()
			const declineAt = log.indexOf("decline")
			const stampAt = log.indexOf("stamp")
			if (declineAt !== -1 && stampAt > declineAt) summary.violations += 1
			if (declined.status !== "fulfilled") summary.violations += 1
			if (replaced.status === "rejected") {
				const reason = replaced.reason
				const body = failure(reason)
				if (body.code !== "CONFLICT" || body.status !== 409) summary.violations += 1
				if (project.plot_completed_at !== null || writes.fields !== 0 || writes.audits !== 0) {
					summary.violations += 1
				}
				if (project.status !== "cancelled") summary.violations += 1
				summary.declineFirst += 1
				if (trial % 2 === 0) summary.fairDeclineFirst += 1
				else summary.leadDeclineFirst += 1
			} else if (replaced.status === "fulfilled") {
				if (project.plot_completed_at === null || project.status !== "cancelled") {
					summary.violations += 1
				}
				if (writes.fields !== 1 || writes.audits !== 1) summary.violations += 1
				if (log[0] !== "stamp") summary.violations += 1
				summary.replaceFirst += 1
				if (trial % 2 === 0) summary.fairReplaceFirst += 1
				else summary.leadReplaceFirst += 1
			}
		}
		console.log(
			`QUA545_RACE trials=${summary.trials} deadlocks=${summary.deadlocks} violations=${summary.violations} declineFirst=${summary.declineFirst} replaceFirst=${summary.replaceFirst} fairDeclineFirst=${summary.fairDeclineFirst} fairReplaceFirst=${summary.fairReplaceFirst} leadDeclineFirst=${summary.leadDeclineFirst} leadReplaceFirst=${summary.leadReplaceFirst}`
		)
		expect(summary.deadlocks).toBe(0)
		expect(summary.violations).toBe(0)
		expect(summary.declineFirst + summary.replaceFirst).toBe(summary.trials)
		expect(summary.declineFirst).toBeGreaterThan(0)
		expect(summary.replaceFirst).toBeGreaterThan(0)
	}, 90_000)
})
