/**
 * T-012: an IEN QSign document is plotted once. Prepare and Send keep the signer rows (and
 * so the plotted fields), copy the plot to meeting scope where everyone signs, and lock the
 * quicksign copy. The ENP's notary row is stable before the first save.
 *
 * Skips unless T012_TEST_DATABASE_URL is a loopback `q-legal-new` URL whose search_path is
 * the throwaway `t012_spec` schema (`?options=-c%20search_path%3Dt012_spec`). Every table is
 * created and dropped inside that schema; `public` is never touched.
 */
import { Readable } from "node:stream"
import { PDFDocument } from "pdf-lib"
import { Client } from "pg"

import type { SigningFieldInput, SigningScope } from "@repo/contracts"

const testDatabaseUrl = process.env.T012_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const SCHEMA = "t012_spec"

function assertLocalSpecSchema(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/q-legal-new") {
		throw new Error(`Refusing database ${parsed.pathname}`)
	}
	if (!/search_path=t012_spec$/.test(parsed.searchParams.get("options") ?? "")) {
		throw new Error("Refusing a URL whose search_path is not the t012_spec schema")
	}
}

const SCHEMA_SQL = `
DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE;
CREATE SCHEMA ${SCHEMA};
CREATE TABLE ${SCHEMA}.users (id text PRIMARY KEY, email text NOT NULL, name text);
CREATE TABLE ${SCHEMA}.file_objects (id text PRIMARY KEY);
CREATE TABLE ${SCHEMA}.appointments (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES ${SCHEMA}.users (id),
	session_mode text,
	status text,
	decline_reason text,
	updated_at timestamp
);
CREATE TABLE ${SCHEMA}.quicksign_projects (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES ${SCHEMA}.users (id),
	document_file_object_id text NOT NULL REFERENCES ${SCHEMA}.file_objects (id),
	appointment_id text,
	signing_provider text,
	signing_mode text NOT NULL DEFAULT 'live',
	status text,
	cancel_reason text,
	doconchain_project_uuid text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	sealed_at timestamp,
	notarized_pdf_sha256 text,
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE ${SCHEMA}.quicksign_signers (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	project_id text NOT NULL REFERENCES ${SCHEMA}.quicksign_projects (id) ON DELETE CASCADE,
	first_name text NOT NULL,
	last_name text NOT NULL,
	email text NOT NULL,
	role text NOT NULL DEFAULT 'principal',
	sequence_order integer NOT NULL DEFAULT 1,
	user_id text REFERENCES ${SCHEMA}.users (id) ON DELETE SET NULL,
	signed_at timestamp,
	access_generation integer NOT NULL DEFAULT 1,
	invite_token_hash text,
	invite_token_issued_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE ${SCHEMA}.signing_document_fields (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	quicksign_project_id text REFERENCES ${SCHEMA}.quicksign_projects (id) ON DELETE CASCADE,
	appointment_id text REFERENCES ${SCHEMA}.appointments (id) ON DELETE CASCADE,
	document_file_object_id text REFERENCES ${SCHEMA}.file_objects (id) ON DELETE RESTRICT,
	quicksign_signer_id text REFERENCES ${SCHEMA}.quicksign_signers (id) ON DELETE CASCADE,
	signer_user_id text REFERENCES ${SCHEMA}.users (id) ON DELETE RESTRICT,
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
CREATE TABLE ${SCHEMA}.signing_audit_events (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	quicksign_project_id text,
	appointment_id text,
	document_file_object_id text,
	actor_user_id text,
	event text NOT NULL,
	assent_version_id text,
	client_timezone text,
	metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
	created_at timestamp NOT NULL DEFAULT now()
);
`

const SEED_SQL = `
INSERT INTO ${SCHEMA}.users (id, email, name) VALUES
	('enp-1', 'enp@example.com', 'Nora Reyes'),
	('ada', 'ada@example.com', 'Ada Lovelace'),
	('wit', 'wit@example.com', 'Wil Witness');
INSERT INTO ${SCHEMA}.file_objects (id) VALUES ('doc-1');
INSERT INTO ${SCHEMA}.appointments (id, enp_user_id, session_mode, status)
	VALUES ('apt-1', 'enp-1', 'in_person', 'confirmed');
INSERT INTO ${SCHEMA}.quicksign_projects
	(id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status, plot_completed_at)
	VALUES ('qs-1', 'enp-1', 'doc-1', NULL, 'qsign', 'pending_signatures', now());
INSERT INTO ${SCHEMA}.quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order, user_id)
	VALUES
	('s-ada', 'qs-1', 'Ada', 'Lovelace', 'ada@example.com', 'principal', 1, NULL),
	('s-wit', 'qs-1', 'Wil', 'Witness', 'wit@example.com', 'witness', 2, NULL),
	('s-enp', 'qs-1', 'Nora', 'Reyes', 'enp@example.com', 'notary', 3, 'enp-1');
INSERT INTO ${SCHEMA}.signing_document_fields
	(id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height)
	VALUES
	('f-ada', 'qs-1', 's-ada', 'principal', 'signature', 1, 0.1, 0.2, 0.2, 0.05),
	('f-ada-date', 'qs-1', 's-ada', 'principal', 'date', 1, 0.1, 0.3, 0.2, 0.05),
	('f-wit', 'qs-1', 's-wit', 'witness', 'signature', 2, 0.4, 0.5, 0.2, 0.05),
	('f-enp', 'qs-1', 's-enp', 'notary', 'signature', 2, 0.6, 0.7, 0.2, 0.05);
`

type Desired = {
	firstName: string
	lastName: string
	email: string
	role: "principal" | "witness" | "notary"
	sequenceOrder: number
	signedAt: Date | null
	userId: string | null
}

/** The rows finalize hands the roster sync: the same people, now linked to their users. */
const PREPARE_ROWS: Desired[] = [
	{
		firstName: "Ada",
		lastName: "Lovelace",
		email: "ada@example.com",
		role: "principal",
		sequenceOrder: 1,
		signedAt: null,
		userId: "ada",
	},
	{
		firstName: "Wil",
		lastName: "Witness",
		email: "wit@example.com",
		role: "witness",
		sequenceOrder: 2,
		signedAt: null,
		userId: "wit",
	},
	{
		firstName: "Nora",
		lastName: "Reyes",
		email: "enp@example.com",
		role: "notary",
		sequenceOrder: 3,
		signedAt: null,
		userId: "enp-1",
	},
]

async function onePagePdf(): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	pdf.addPage([612, 792])
	pdf.addPage([612, 792])
	return pdf.save()
}

suite("T-012 IEN single plot (Postgres, t012_spec schema)", () => {
	let client: Client
	let endPool: () => Promise<void> = async () => undefined
	let reconcile: typeof import("./apply-qsign-signer-reconcile").applyQsignSignerReconcile
	let materialize: typeof import("./materialize-qsign-meeting-fields").materializeQsignFieldsToMeetingScope
	let ensureNotary: typeof import("../../quicksign/lib/qsign-ien-plot").ensureQsignNotarySignerRow
	const previousDatabaseUrl = process.env.DATABASE_URL

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		assertLocalSpecSchema(testDatabaseUrl)
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "t012-single-plot-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		const database = await import("@/common/database/database.client")
		endPool = () => database.dbPool.end()
		reconcile = (await import("./apply-qsign-signer-reconcile")).applyQsignSignerReconcile
		materialize = (await import("./materialize-qsign-meeting-fields"))
			.materializeQsignFieldsToMeetingScope
		ensureNotary = (await import("../../quicksign/lib/qsign-ien-plot")).ensureQsignNotarySignerRow
	})

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		await client.query(
			`TRUNCATE ${SCHEMA}.signing_audit_events, ${SCHEMA}.signing_document_fields, ${SCHEMA}.quicksign_signers,
			 ${SCHEMA}.quicksign_projects, ${SCHEMA}.appointments, ${SCHEMA}.file_objects, ${SCHEMA}.users CASCADE`
		)
		await client.query(SEED_SQL)
	})

	afterAll(async () => {
		if (!testDatabaseUrl) return
		await client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`)
		await client.end()
		await endPool()
		process.env.DATABASE_URL = previousDatabaseUrl
	})

	const ids = async (sql: string) => (await client.query(sql)).rows.map(row => row.id as string)

	it("T1: Prepare's roster sync keeps signer ids and every plotted field", async () => {
		const result = await reconcile("qs-1", PREPARE_ROWS, new Date())
		expect(result.rosterChanged).toBe(false)
		expect(await ids(`SELECT id FROM ${SCHEMA}.quicksign_signers ORDER BY sequence_order`)).toEqual(
			["s-ada", "s-wit", "s-enp"]
		)
		expect(await ids(`SELECT id FROM ${SCHEMA}.signing_document_fields ORDER BY id`)).toEqual([
			"f-ada",
			"f-ada-date",
			"f-enp",
			"f-wit",
		])
		const linked = await client.query(
			`SELECT id, user_id FROM ${SCHEMA}.quicksign_signers ORDER BY sequence_order`
		)
		expect(linked.rows.map(row => row.user_id)).toEqual(["ada", "wit", "enp-1"])
	})

	it("T3: removing a signer is a roster change and drops only that signer's fields", async () => {
		const result = await reconcile(
			"qs-1",
			PREPARE_ROWS.filter(row => row.role !== "witness"),
			new Date()
		)
		expect(result.rosterChanged).toBe(true)
		expect(await ids(`SELECT id FROM ${SCHEMA}.signing_document_fields ORDER BY id`)).toEqual([
			"f-ada",
			"f-ada-date",
			"f-enp",
		])
	})

	it("T2/T7: copies the plot to meeting scope, owned by each signer's user, once", async () => {
		await reconcile("qs-1", PREPARE_ROWS, new Date())
		const args = {
			projectId: "qs-1",
			appointmentId: "apt-1",
			documentFileObjectId: "doc-1",
			enpUserId: "enp-1",
		}
		expect(await materialize(args)).toEqual({ status: "copied", count: 4 })
		const copied = await client.query(
			`SELECT signer_user_id, role, type, page, x, y, width, height, quicksign_signer_id
			 FROM ${SCHEMA}.signing_document_fields
			 WHERE appointment_id = 'apt-1' AND document_file_object_id = 'doc-1'
			 ORDER BY page, y`
		)
		expect(copied.rows).toEqual([
			{
				signer_user_id: "ada",
				role: "principal",
				type: "signature",
				page: 1,
				x: 0.1,
				y: 0.2,
				width: 0.2,
				height: 0.05,
				quicksign_signer_id: null,
			},
			{
				signer_user_id: "ada",
				role: "principal",
				type: "date",
				page: 1,
				x: 0.1,
				y: 0.3,
				width: 0.2,
				height: 0.05,
				quicksign_signer_id: null,
			},
			{
				signer_user_id: "wit",
				role: "witness",
				type: "signature",
				page: 2,
				x: 0.4,
				y: 0.5,
				width: 0.2,
				height: 0.05,
				quicksign_signer_id: null,
			},
			{
				signer_user_id: "enp-1",
				role: "notary",
				type: "signature",
				page: 2,
				x: 0.6,
				y: 0.7,
				width: 0.2,
				height: 0.05,
				quicksign_signer_id: null,
			},
		])
		// Send runs it again: the copy is current, so nothing is rewritten.
		const before = await ids(
			`SELECT id FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1' ORDER BY id`
		)
		expect(await materialize(args)).toEqual({ status: "current" })
		expect(
			await ids(
				`SELECT id FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1' ORDER BY id`
			)
		).toEqual(before)
		// The quicksign copy is still there (the plot is not consumed).
		expect(
			await ids(
				`SELECT id FROM ${SCHEMA}.signing_document_fields WHERE quicksign_project_id = 'qs-1'`
			)
		).toHaveLength(4)
	})

	it("never rewrites meeting fields once one is signed", async () => {
		await reconcile("qs-1", PREPARE_ROWS, new Date())
		const args = {
			projectId: "qs-1",
			appointmentId: "apt-1",
			documentFileObjectId: "doc-1",
			enpUserId: "enp-1",
		}
		await materialize(args)
		await client.query(
			`UPDATE ${SCHEMA}.signing_document_fields SET signed_at = now(), signature_value = 'ink', signature_type = 'typed'
			 WHERE appointment_id = 'apt-1' AND role = 'principal' AND type = 'signature'`
		)
		await client.query(`UPDATE ${SCHEMA}.signing_document_fields SET x = 0.9 WHERE id = 'f-wit'`)
		expect(await materialize(args)).toEqual({ status: "signed" })
		const signed = await client.query(
			`SELECT count(*)::int AS n FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1' AND signed_at IS NOT NULL`
		)
		expect(signed.rows[0].n).toBe(1)
	})

	it("fails closed, writing nothing, when a signer has no platform user", async () => {
		await expect(
			materialize({
				projectId: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "doc-1",
				enpUserId: "enp-1",
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(
			await ids(`SELECT id FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1'`)
		).toEqual([])
	})

	it("is a no-op for a project plotted in meeting scope only (REN and meeting placement)", async () => {
		await client.query(`DELETE FROM ${SCHEMA}.signing_document_fields`)
		expect(
			await materialize({
				projectId: "qs-1",
				appointmentId: "apt-1",
				documentFileObjectId: "doc-1",
				enpUserId: "enp-1",
			})
		).toEqual({ status: "no_fields" })
	})

	it("T5: the ENP notary row is created once, even under concurrent loads", async () => {
		await client.query(`DELETE FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)
		await Promise.all([
			ensureNotary("qs-1", "enp-1"),
			ensureNotary("qs-1", "enp-1"),
			ensureNotary("qs-1", "enp-1"),
		])
		const first = await ids(`SELECT id FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)
		expect(first).toHaveLength(1)
		await ensureNotary("qs-1", "enp-1")
		expect(await ids(`SELECT id FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)).toEqual(
			first
		)
		const row = await client.query(
			`SELECT user_id, email FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`
		)
		expect(row.rows[0]).toEqual({ user_id: "enp-1", email: "enp@example.com" })
	})

	it("T6: a quicksign-scope field replace after Prepare is refused, before it is allowed", async () => {
		const pdf = await onePagePdf()
		const files = {
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from(pdf)]) }),
		}
		const { QsignSigningService } = await import("../../qsign-signing/qsign-signing.service")
		const service = new QsignSigningService(files as never)
		const scope: SigningScope = { kind: "quicksign", quicksignProjectId: "qs-1" }
		const fields: SigningFieldInput[] = [
			{
				role: "principal",
				type: "signature",
				quicksignSignerId: "s-ada",
				signerUserId: null,
				label: null,
				page: 1,
				x: 0.1,
				y: 0.2,
				width: 0.2,
				height: 0.05,
				rotation: 0,
			},
		]
		// Before Prepare (no appointment link) the ENP can still edit the plot.
		await expect(service.replaceSigningFields("enp-1", scope, fields)).resolves.toBeDefined()

		await client.query(
			`UPDATE ${SCHEMA}.quicksign_projects SET appointment_id = 'apt-1' WHERE id = 'qs-1'`
		)
		await expect(service.replaceSigningFields("enp-1", scope, fields)).rejects.toMatchObject({
			code: "CONFLICT",
			message: "Signature fields have been sent for signing and can no longer be edited.",
		})

		// Changing signers clears the plot and reopens the quicksign plotter.
		await client.query(
			`UPDATE ${SCHEMA}.quicksign_projects SET plot_completed_at = NULL WHERE id = 'qs-1'`
		)
		await expect(service.replaceSigningFields("enp-1", scope, fields)).resolves.toBeDefined()
	}, 120_000)
})
