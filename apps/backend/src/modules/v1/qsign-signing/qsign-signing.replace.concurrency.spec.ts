/**
 * Real Postgres concurrency for replaceSigningFields. No database mocks.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is set to a loopback database
 * named qlegal_qua522, and DATABASE_URL is that same database (the service uses
 * the shared client). The service and database client load only inside this
 * suite, so a skipped run does not validate backend env. Keep the password in
 * the environment, not in this file.
 *
 * Timing-injected cases install a statement-level BEFORE DELETE trigger that
 * only runs pg_sleep. It does not change row data. Uninstrumented cases do not.
 */
import "@/test-support/signing-spec-env"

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
import type { QsignSigningService } from "./qsign-signing.service"

const testDatabaseUrl = process.env.SIGNING_REPLACE_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const UNINSTRUMENTED_TRIALS = Number(process.env.QUA522_UNINSTRUMENTED_TRIALS ?? "20")
const INJECTED_SLEEP_SECONDS = 0.4

type StoredField = { id: string; label: string | null }
type AuditRow = { metadata: { fieldId?: string; cleared?: boolean } }
type ReplaceResult = Awaited<ReturnType<QsignSigningService["replaceSigningFields"]>>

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
	status text
);

${APPOINTMENT_DOCUMENTS_TABLE_SQL}

CREATE TABLE quicksign_projects (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	document_file_object_id text NOT NULL REFERENCES file_objects (id),
	appointment_id text REFERENCES appointments (id) ON DELETE SET NULL,
	doconchain_project_uuid text,
	signing_provider text,
	${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN},
	status text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	role text NOT NULL,
	email text NOT NULL,
	user_id text
);

CREATE TABLE meeting_signature_requests (
	id text PRIMARY KEY,
	appointment_id text NOT NULL REFERENCES appointments (id) ON DELETE CASCADE,
	document_file_object_id text NOT NULL REFERENCES file_objects (id) ON DELETE CASCADE,
	signer_user_id text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	signer_role text NOT NULL,
	signing_order integer NOT NULL DEFAULT 1,
	signing_provider text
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

suite("replaceSigningFields concurrency on Postgres", () => {
	let client: Client
	let pdfBytes: Uint8Array
	let SigningService: typeof import("./qsign-signing.service").QsignSigningService | undefined
	let endPool: () => Promise<void> = async () => undefined

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService
		endPool = () => database.dbPool.end()
		assertLocalTestDatabase(testDatabaseUrl)
		const serviceUrl = process.env.DATABASE_URL
		if (!serviceUrl) throw new Error("DATABASE_URL is not set")
		assertLocalTestDatabase(serviceUrl)
		if (new URL(serviceUrl).pathname !== new URL(testDatabaseUrl).pathname) {
			throw new Error(
				"DATABASE_URL must be the same test database as SIGNING_REPLACE_TEST_DATABASE_URL"
			)
		}
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email) VALUES ('enp-1', 'enp@example.com'), ('principal-1', 'ada@example.com')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode) VALUES ('appt-1', 'enp-1', 'in_person')`
		)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider
			) VALUES ('project-1', 'enp-1', 'file-1', 'appt-1', 'qsign')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email)
			 VALUES ('signer-1', 'project-1', 'principal', 'ada@example.com')`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests
				(id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_provider)
			 VALUES ('req-1', 'appt-1', 'file-1', 'principal-1', 'principal', 'qsign')`
		)
		const pdf = await PDFDocument.create()
		pdf.addPage([612, 792])
		pdfBytes = await pdf.save()
	}, 30_000)

	afterAll(async () => {
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		await client.query(
			"DROP TRIGGER IF EXISTS qua522_delay_field_delete ON signing_document_fields"
		)
		await client.query("DROP FUNCTION IF EXISTS qua522_delay_field_delete()")
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM signing_document_fields")
		await client.query(
			"UPDATE quicksign_projects SET plot_completed_at = NULL, updated_at = now() WHERE id = 'project-1'"
		)
	})

	function service() {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({
				stream: Readable.from([Buffer.from(pdfBytes)]),
			}),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		return new SigningService(files as never)
	}

	function input(scope: SigningScope, label: string): SigningFieldInput {
		return {
			role: "principal",
			type: "signature",
			quicksignSignerId: scope.kind === "quicksign" ? "signer-1" : null,
			signerUserId: scope.kind === "meeting" ? "principal-1" : null,
			label,
			page: 1,
			x: 72,
			y: 140,
			width: 160,
			height: 40,
			rotation: 0,
		}
	}

	async function installDeleteDelay() {
		await client.query(`
			CREATE OR REPLACE FUNCTION qua522_delay_field_delete() RETURNS trigger
			LANGUAGE plpgsql AS $fn$
			BEGIN
				PERFORM pg_sleep(${INJECTED_SLEEP_SECONDS});
				RETURN NULL;
			END;
			$fn$
		`)
		await client.query(`
			CREATE TRIGGER qua522_delay_field_delete
			BEFORE DELETE ON signing_document_fields
			FOR EACH STATEMENT
			EXECUTE FUNCTION qua522_delay_field_delete()
		`)
	}

	async function readScope(scope: SigningScope) {
		if (scope.kind === "quicksign") {
			const fields = await client.query<StoredField>(
				`SELECT id, label FROM signing_document_fields WHERE quicksign_project_id = $1 ORDER BY id`,
				[scope.quicksignProjectId]
			)
			const audits = await client.query<AuditRow>(
				`SELECT metadata FROM signing_audit_events
				 WHERE quicksign_project_id = $1 AND event = 'field_placed'`,
				[scope.quicksignProjectId]
			)
			return { fields: fields.rows, audits: audits.rows }
		}
		const fields = await client.query<StoredField>(
			`SELECT id, label FROM signing_document_fields
			 WHERE appointment_id = $1 AND document_file_object_id = $2 ORDER BY id`,
			[scope.appointmentId, scope.documentFileObjectId]
		)
		const audits = await client.query<AuditRow>(
			`SELECT metadata FROM signing_audit_events
			 WHERE appointment_id = $1 AND document_file_object_id = $2 AND event = 'field_placed'`,
			[scope.appointmentId, scope.documentFileObjectId]
		)
		return { fields: fields.rows, audits: audits.rows }
	}

	function storedSetMismatch(
		stored: StoredField[],
		audits: AuditRow[],
		left: PromiseSettledResult<ReplaceResult>,
		right: PromiseSettledResult<ReplaceResult>
	): string | null {
		const fulfilled = [left, right].filter(
			(result): result is PromiseFulfilledResult<ReplaceResult> => result.status === "fulfilled"
		)
		if (fulfilled.length === 0) {
			const reasons = [left, right]
				.filter((result): result is PromiseRejectedResult => result.status === "rejected")
				.map(result => String(result.reason))
			return `both calls failed: ${reasons.join(" | ")}`
		}
		const storedIds = stored.map(row => row.id).sort()
		const matches = fulfilled.filter(result => {
			const ids = result.value.fields.map(field => field.id).sort()
			return JSON.stringify(ids) === JSON.stringify(storedIds)
		})
		if (matches.length !== 1) {
			return `stored labels [${stored.map(row => row.label).join(", ")}] matched ${matches.length} callers`
		}
		const winnerIds = new Set(matches[0]!.value.fields.map(field => field.id))
		const auditIds = audits
			.map(row => row.metadata?.fieldId)
			.filter((id): id is string => typeof id === "string")
		for (const id of winnerIds) {
			if (!auditIds.includes(id)) return `stored field ${id} has no field_placed audit`
		}
		for (const id of auditIds) {
			if (storedIds.includes(id) && !winnerIds.has(id)) {
				return `audit ${id} is stored but is not part of the winning set`
			}
		}
		return null
	}

	async function runOverlap(scope: SigningScope, labelA: string, labelB: string) {
		const signing = service()
		const [left, right] = await Promise.allSettled([
			signing.replaceSigningFields("enp-1", scope, [input(scope, labelA)]),
			signing.replaceSigningFields("enp-1", scope, [input(scope, labelB)]),
		])
		const { fields, audits } = await readScope(scope)
		return { left, right, fields, audits }
	}

	function logTrial(details: {
		mode: "injected" | "uninstrumented"
		scope: SigningScope["kind"]
		trial: number
		fields: StoredField[]
		left: PromiseSettledResult<ReplaceResult>
		right: PromiseSettledResult<ReplaceResult>
	}) {
		const labels = details.fields.map(row => row.label)
		console.log(
			`QUA522_TRIAL mode=${details.mode} scope=${details.scope} trial=${details.trial} stored=${labels.join("+") || "(none)"} left=${details.left.status} right=${details.right.status}`
		)
		return labels.length > 1
	}

	async function expectOneSet(
		scope: SigningScope,
		mode: "injected" | "uninstrumented",
		trials: number
	) {
		let unions = 0
		const failures: string[] = []
		for (let trial = 1; trial <= trials; trial += 1) {
			await client.query("DELETE FROM signing_audit_events")
			await client.query("DELETE FROM signing_document_fields")
			const result = await runOverlap(scope, "SetA", "SetB")
			const union = logTrial({ mode, scope: scope.kind, trial, ...result })
			if (union) unions += 1
			const mismatch = storedSetMismatch(result.fields, result.audits, result.left, result.right)
			if (mismatch) failures.push(`trial ${trial}: ${mismatch}`)
		}
		console.log(
			`QUA522_RESULT mode=${mode} scope=${scope.kind} trials=${trials} unions=${unions} singles=${trials - unions} failures=${failures.length}`
		)
		expect(failures).toEqual([])
	}

	const quicksignScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
	const meetingScope: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-1",
	}

	it("quicksign scope, timing-injected delete overlap stores exactly one caller's set", async () => {
		await installDeleteDelay()
		await expectOneSet(quicksignScope, "injected", 1)
	}, 20_000)

	it("meeting scope, timing-injected delete overlap stores exactly one caller's set", async () => {
		await installDeleteDelay()
		await expectOneSet(meetingScope, "injected", 1)
	}, 20_000)

	it("quicksign scope, uninstrumented overlap stores exactly one caller's set", async () => {
		await expectOneSet(quicksignScope, "uninstrumented", UNINSTRUMENTED_TRIALS)
	}, 60_000)

	it("meeting scope, uninstrumented overlap stores exactly one caller's set", async () => {
		await expectOneSet(meetingScope, "uninstrumented", UNINSTRUMENTED_TRIALS)
	}, 60_000)

	it("refuses a replace once a field has signature_value or signed_at and leaves that row", async () => {
		await client.query(
			`INSERT INTO signing_document_fields (
				id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label, signature_value
			) VALUES (
				'signed-project', 'project-1', 'signer-1', 'principal', 'signature', 1, 72, 140, 160, 40, 0, 'Kept', 'sig-bytes'
			)`
		)
		await expect(
			service().replaceSigningFields("enp-1", quicksignScope, [
				input(quicksignScope, "Replacement"),
			])
		).rejects.toMatchObject({ code: "CONFLICT" })

		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height, rotation, label, signed_at
			) VALUES (
				'signed-meeting', 'appt-1', 'file-1', 'principal-1', 'principal', 'signature', 1, 72, 140, 160, 40, 0, 'Kept', now()
			)`
		)
		await expect(
			service().replaceSigningFields("enp-1", meetingScope, [input(meetingScope, "Replacement")])
		).rejects.toMatchObject({ code: "CONFLICT" })

		const fields = await client.query<{
			id: string
			signature_value: string | null
			signed: boolean
		}>(
			`SELECT id, signature_value, signed_at IS NOT NULL AS signed
			 FROM signing_document_fields ORDER BY id`
		)
		expect(fields.rows).toEqual([
			{ id: "signed-meeting", signature_value: null, signed: true },
			{ id: "signed-project", signature_value: "sig-bytes", signed: false },
		])
		const audits = await client.query<{ n: number }>(
			"SELECT count(*)::int AS n FROM signing_audit_events"
		)
		expect(audits.rows[0]?.n).toBe(0)
		const project = await client.query<{ plot_completed_at: Date | null }>(
			"SELECT plot_completed_at FROM quicksign_projects WHERE id = 'project-1'"
		)
		expect(project.rows[0]?.plot_completed_at).toBeNull()
	})
})
