/**
 * T-012: an IEN QSign document is plotted once. Prepare and Send keep the signer rows (and
 * so the plotted fields), copy the plot to meeting scope where everyone signs, and lock the
 * quicksign copy. The ENP's notary row is stable before the first save.
 *
 * Skips unless T012_TEST_DATABASE_URL is set. It must be a loopback URL to a dedicated,
 * disposable database whose name ends in `_test` (for example `qlegal_t012_test`; never the
 * working `q-legal-new` or `qlegal_local`), with its search_path on the throwaway `t012_spec`
 * schema (`?options=-c%20search_path%3Dt012_spec`). Every table is created and dropped inside
 * that schema, and the app's drizzle client is checked to be on that database and schema
 * before any test runs.
 */
import { Readable } from "node:stream"
import { PDFDocument } from "pdf-lib"
import { Client } from "pg"

import type { SigningFieldInput, SigningScope } from "@repo/contracts"

// setMeetingDocumentSigners checks the prep window first; the lock under test comes after it.
jest.mock("@/modules/v1/sessions/lib/can-prepare-meeting-signing", () => ({
	canPrepareMeetingSigning: jest.fn().mockResolvedValue(true),
}))

const testDatabaseUrl = process.env.T012_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const SCHEMA = "t012_spec"

function assertLocalSpecSchema(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""))
	if (!/^[a-z0-9_]+_test$/.test(name) || ["q-legal-new", "qlegal_local"].includes(name)) {
		throw new Error(`Refusing database ${parsed.pathname}: use a disposable *_test database`)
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
	signers_confirmed_at timestamp,
	principal_signing_invite_sent_at timestamp,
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
CREATE TABLE ${SCHEMA}.appointment_documents (
	appointment_id text NOT NULL,
	file_object_id text NOT NULL,
	expected_session_signer_count integer,
	session_signer_roles jsonb,
	session_signer_slots jsonb
);
CREATE TABLE ${SCHEMA}.meeting_signature_requests (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	appointment_id text NOT NULL,
	document_file_object_id text NOT NULL,
	signer_user_id text NOT NULL,
	signer_role text NOT NULL,
	appearance_mode text,
	signing_order integer NOT NULL DEFAULT 1,
	status text NOT NULL DEFAULT 'pending',
	signed_at timestamp,
	scheduled_at timestamp,
	signing_provider text NOT NULL DEFAULT 'qsign',
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE ${SCHEMA}.document_review_requests (id text PRIMARY KEY, session_mode text NOT NULL);
CREATE TABLE ${SCHEMA}.document_review_request_files (
	review_request_id text NOT NULL,
	file_object_id text NOT NULL,
	quicksign_project_id text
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
	let signerAccountMessage: typeof import("./materialize-qsign-meeting-fields").materializeSignerAccountMessage
	const ENV_KEYS = [
		"DATABASE_URL",
		"NODE_ENV",
		"CORS_ORIGINS",
		"BETTER_AUTH_SECRET",
		"BETTER_AUTH_TRUSTED_ORIGINS",
	] as const
	const previousEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]))

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		assertLocalSpecSchema(testDatabaseUrl)
		// Set before the app's database client is first imported, so it is built from this URL.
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
		// The app's drizzle client must be on the disposable database and schema, never public.
		const { sql } = await import("drizzle-orm")
		const probe = await database.db.execute(
			sql`select current_database() as database, current_schema() as schema`
		)
		const where = probe.rows[0] as { database?: string; schema?: string } | undefined
		const expected = decodeURIComponent(new URL(testDatabaseUrl).pathname.slice(1))
		if (where?.database !== expected || where?.schema !== SCHEMA) {
			throw new Error(
				`The app database client is on ${where?.database}/${where?.schema}, not ${expected}/${SCHEMA}`
			)
		}
		reconcile = (await import("./apply-qsign-signer-reconcile")).applyQsignSignerReconcile
		materialize = (await import("./materialize-qsign-meeting-fields"))
			.materializeQsignFieldsToMeetingScope
		signerAccountMessage = (await import("./materialize-qsign-meeting-fields"))
			.materializeSignerAccountMessage
		ensureNotary = (await import("../../quicksign/lib/qsign-ien-plot")).ensureQsignNotarySignerRow
	})

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		await client.query(
			`TRUNCATE ${SCHEMA}.signing_audit_events, ${SCHEMA}.signing_document_fields, ${SCHEMA}.quicksign_signers,
			 ${SCHEMA}.meeting_signature_requests, ${SCHEMA}.appointment_documents,
			 ${SCHEMA}.document_review_request_files, ${SCHEMA}.document_review_requests,
			 ${SCHEMA}.quicksign_projects, ${SCHEMA}.appointments, ${SCHEMA}.file_objects, ${SCHEMA}.users CASCADE`
		)
		await client.query(SEED_SQL)
	})

	afterAll(async () => {
		if (!testDatabaseUrl) return
		await client.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`)
		await client.end()
		await endPool()
		for (const key of ENV_KEYS) {
			const previous = previousEnv[key]
			if (previous === undefined) delete process.env[key]
			else process.env[key] = previous
		}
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
		).rejects.toMatchObject({ code: "BAD_REQUEST", message: signerAccountMessage() })
		// Muse: the brand's short name, never a hard-coded one.
		expect(signerAccountMessage("Acme Notary")).toContain("needs a Acme Notary account")
		expect(signerAccountMessage()).not.toContain("${shortName}")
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

	// ---- Review round 1 (4cf09cbb0) ----

	type OrpcFailure = { code?: string; message?: string; data?: { code?: string } }
	async function failureOf(run: () => Promise<unknown>): Promise<OrpcFailure> {
		try {
			await run()
		} catch (error) {
			return error as OrpcFailure
		}
		throw new Error("Expected the call to be rejected")
	}

	async function signingService() {
		const { QsignSigningService } = await import("../../qsign-signing/qsign-signing.service")
		const files = {
			openDownloadStreamById: async () => ({
				stream: Readable.from([Buffer.from(await onePagePdf())]),
			}),
		}
		return new QsignSigningService(files as never)
	}

	const quicksignScope: SigningScope = { kind: "quicksign", quicksignProjectId: "qs-1" }
	const meetingScope: SigningScope = {
		kind: "meeting",
		appointmentId: "apt-1",
		documentFileObjectId: "doc-1",
	}
	const prepare = () =>
		client.query(
			`UPDATE ${SCHEMA}.quicksign_projects SET appointment_id = 'apt-1' WHERE id = 'qs-1';
			 UPDATE ${SCHEMA}.quicksign_signers SET user_id = 'ada' WHERE id = 's-ada';
			 UPDATE ${SCHEMA}.quicksign_signers SET user_id = 'wit' WHERE id = 's-wit'`
		)

	const setSession = (mode: string) =>
		client.query(`UPDATE ${SCHEMA}.appointments SET session_mode = $1 WHERE id = 'apt-1'`, [mode])
	const linkReview = (mode: string) =>
		client.query(
			`INSERT INTO ${SCHEMA}.document_review_requests (id, session_mode) VALUES ('rr-1', $1);
			 INSERT INTO ${SCHEMA}.document_review_request_files (review_request_id, file_object_id, quicksign_project_id)
			 VALUES ('rr-1', 'doc-1', 'qs-1')`.replace("$1", `'${mode}'`)
		)

	it("HIGH 1: a quicksign-scope sign or complete is refused once a live QSign project is prepared", async () => {
		await prepare()
		const service = await signingService()
		const signed = await failureOf(() =>
			service.signSigningField("ada", {
				scope: quicksignScope,
				fieldId: "f-ada",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		)
		expect(signed).toMatchObject({ code: "CONFLICT", data: { code: "CEREMONY_IN_MEETING_SCOPE" } })
		const sealed = await failureOf(() =>
			service.completeSigning("enp-1", null, {
				scope: quicksignScope,
				assentVersionId: "assent-1",
				p12Base64: "QUJD",
				passphrase: "phrase-value",
			})
		)
		expect(sealed).toMatchObject({ code: "CONFLICT", data: { code: "CEREMONY_IN_MEETING_SCOPE" } })
		expect(
			(
				await client.query(
					`SELECT count(*)::int AS n FROM ${SCHEMA}.signing_document_fields WHERE signed_at IS NOT NULL`
				)
			).rows[0].n
		).toBe(0)
	}, 120_000)

	it.each([
		[
			"before Prepare",
			`UPDATE ${SCHEMA}.quicksign_projects SET appointment_id = NULL WHERE id = 'qs-1'`,
		],
		[
			"for a pre-signed document",
			`UPDATE ${SCHEMA}.quicksign_projects SET signing_mode = 'pre_signed' WHERE id = 'qs-1'`,
		],
		[
			"while the plot is open again",
			`UPDATE ${SCHEMA}.quicksign_projects SET plot_completed_at = NULL WHERE id = 'qs-1'`,
		],
		[
			"for a REN (remote) session, as before T-012",
			`UPDATE ${SCHEMA}.appointments SET session_mode = 'remote' WHERE id = 'apt-1'`,
		],
		[
			"for a hybrid session, as before T-012",
			`UPDATE ${SCHEMA}.appointments SET session_mode = 'hybrid' WHERE id = 'apt-1'`,
		],
	])(
		"HIGH 1: the quicksign copy stays open %s",
		async (_label, change) => {
			await prepare()
			await client.query(change)
			const service = await signingService()
			const result = await failureOf(() =>
				service.signSigningField("ada", {
					scope: quicksignScope,
					fieldId: "f-ada",
					signatureType: "typed",
					signatureValue: "Ada Lovelace",
				})
			)
			// It fails later for its own reasons (no assent in this fixture), never on the scope guard.
			expect(result.data?.code).not.toBe("CEREMONY_IN_MEETING_SCOPE")
		},
		120_000
	)

	it("HIGH 1: the seal itself refuses a quicksign-scope context for a prepared live project", async () => {
		await prepare()
		const { QsignNotarizeSealService } =
			await import("../../qsign-signing/qsign-notarize-seal.service")
		const { db } = await import("@/common/database/database.client")
		const seal = new QsignNotarizeSealService({} as never, {} as never, null)
		const persist = jest.fn()
		const refused = await failureOf(() =>
			db.transaction(tx =>
				seal.complete(
					{
						tx,
						scope: quicksignScope,
						signingProvider: "qsign",
						actorUserId: "enp-1",
						signedAt: new Date(),
					} as never,
					persist
				)
			)
		)
		expect(refused).toMatchObject({ code: "CONFLICT", data: { code: "CEREMONY_IN_MEETING_SCOPE" } })
		expect(persist).not.toHaveBeenCalled()
	}, 120_000)

	describe("HIGH 1: assertNotaryLast counts parties in the scope being sealed", () => {
		async function seedSignedRoster() {
			await prepare()
			await client.query(
				`UPDATE ${SCHEMA}.quicksign_signers SET signed_at = now() WHERE role <> 'notary';
				 INSERT INTO ${SCHEMA}.meeting_signature_requests
					(appointment_id, document_file_object_id, signer_user_id, signer_role, signing_order, status, signed_at)
				 VALUES
					('apt-1', 'doc-1', 'ada', 'principal', 1, 'signed', now()),
					('apt-1', 'doc-1', 'wit', 'witness', 2, 'signed', now()),
					('apt-1', 'doc-1', 'enp-1', 'notary', 3, 'pending', NULL)`
			)
		}
		const completed = (actor: string, scope: "quicksign" | "meeting") =>
			client.query(
				scope === "quicksign"
					? `INSERT INTO ${SCHEMA}.signing_audit_events (quicksign_project_id, actor_user_id, event) VALUES ('qs-1', $1, 'completed')`
					: `INSERT INTO ${SCHEMA}.signing_audit_events (appointment_id, document_file_object_id, actor_user_id, event) VALUES ('apt-1', 'doc-1', $1, 'completed')`,
				[actor]
			)
		async function notaryLast(scope: SigningScope) {
			const service = (await signingService()) as unknown as {
				assertNotaryLast(tx: unknown, party: unknown): Promise<void>
			}
			const { db } = await import("@/common/database/database.client")
			return service.assertNotaryLast(db, { scope, enpUserId: "enp-1" })
		}

		it("blocks a meeting-scope seal while a party completed only on the quicksign copy", async () => {
			await seedSignedRoster()
			await completed("ada", "quicksign")
			await completed("wit", "meeting")
			const blocked = await failureOf(() => notaryLast(meetingScope))
			expect(blocked).toMatchObject({ code: "CONFLICT", data: { code: "NOTARY_SIGNS_LAST" } })

			await completed("ada", "meeting")
			await expect(notaryLast(meetingScope)).resolves.toBeUndefined()
		}, 120_000)

		it("blocks a quicksign-scope seal of a linked project whose parties completed in meeting scope", async () => {
			await seedSignedRoster()
			await client.query(
				`UPDATE ${SCHEMA}.quicksign_projects SET plot_completed_at = NULL WHERE id = 'qs-1'`
			)
			await completed("ada", "meeting")
			await completed("wit", "meeting")
			const blocked = await failureOf(() => notaryLast(quicksignScope))
			expect(blocked.data?.code).toBe("NOTARY_SIGNS_LAST")
		}, 120_000)

		it.each(["remote", "hybrid"])(
			"keeps the pre-T-012 roster-only rule for a %s session (Ken: IEN only)",
			async mode => {
				await seedSignedRoster()
				await setSession(mode)
				await completed("ada", "quicksign")
				await completed("wit", "meeting")
				await expect(notaryLast(meetingScope)).resolves.toBeUndefined()
				await expect(notaryLast(quicksignScope)).resolves.toBeUndefined()
			},
			120_000
		)

		it("leaves an unlinked QuickSign seal and parties signed outside a ceremony as before", async () => {
			await client.query(
				`UPDATE ${SCHEMA}.quicksign_signers SET signed_at = now(), user_id = 'ada' WHERE id = 's-ada';
				 UPDATE ${SCHEMA}.quicksign_signers SET signed_at = now(), user_id = 'wit' WHERE id = 's-wit'`
			)
			await completed("ada", "quicksign")
			// wit is marked signed with no ceremony Complete anywhere (pre-signed upload / DocOnChain).
			await expect(notaryLast(quicksignScope)).resolves.toBeUndefined()
		}, 120_000)
	})

	/**
	 * setMeetingDocumentSigners on the real DB, with only the appointment, access and
	 * notification edges stubbed. `sessionMode` is the appointment's session_mode.
	 */
	async function meetingSignersFor(sessionMode: string, linksSentAt: Date | null) {
		const { MeetingSignersService } = await import("../meeting-signers.service")
		const apt = {
			id: "apt-1",
			enpUserId: "enp-1",
			clientUserId: "ada",
			status: "confirmed",
			sessionMode,
			kind: "quicksign",
			expectedSessionSignerCount: 5,
		}
		const project = await client.query(
			`SELECT plot_completed_at FROM ${SCHEMA}.quicksign_projects WHERE id = 'qs-1'`
		)
		const service = Object.create(MeetingSignersService.prototype) as InstanceType<
			typeof MeetingSignersService
		>
		Object.assign(service, {
			log: { debug: jest.fn(), log: jest.fn(), warn: jest.fn(), error: jest.fn() },
			loadAppointmentForMeeting: jest.fn().mockResolvedValue(apt),
			assertCanManageMeetingSigning: jest.fn().mockResolvedValue(undefined),
			assertEnpCommissionActiveForNotarialActs: jest.fn().mockResolvedValue(undefined),
			assertDocumentOnAppointment: jest.fn().mockResolvedValue(undefined),
			loadQuicksignProjectForDocument: jest.fn().mockResolvedValue({
				id: "qs-1",
				documentFileObjectId: "doc-1",
				doconchainProjectUuid: null,
				plotCompletedAt: project.rows[0]?.plot_completed_at ?? null,
				signersConfirmedAt: null,
				status: "pending_signatures",
				signingMode: "live",
				signingProvider: "qsign",
				principalSigningInviteSentAt: linksSentAt,
			}),
			quicksign: { resolveSessionSignerQuoteForProject: jest.fn().mockResolvedValue(null) },
			notarizedArchive: { isPreSignedQuicksignProject: jest.fn().mockResolvedValue(false) },
			listMeetingSignerParticipants: jest.fn().mockResolvedValue([
				{ userId: "ada", pendingJoin: false },
				{ userId: "wit", pendingJoin: false },
				{ userId: "enp-1", pendingJoin: false },
			]),
			loadSignerUserMeta: jest.fn().mockResolvedValue(
				new Map([
					["ada", { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" }],
					["wit", { firstName: "Wil", lastName: "Witness", email: "wit@example.com" }],
					["enp-1", { firstName: "Nora", lastName: "Reyes", email: "enp@example.com" }],
				])
			),
			enforceQuoteParticipantModes: jest.fn().mockResolvedValue(undefined),
			emitMeetingSigningUpdated: jest.fn().mockResolvedValue(undefined),
			signerQueue: { reorderWaitingBySigningOrder: jest.fn().mockResolvedValue(undefined) },
			scheduleProgressiveEnbSync: jest.fn(),
			listMeetingDocumentSignerAssignments: jest.fn().mockResolvedValue([]),
		})
		return service
	}

	describe("MED 2: the live QSign roster is frozen after Send", () => {
		const sentAt = "2026-11-18T01:00:00.000Z"

		it("setMeetingDocumentSigners refuses a removal after Send before writing anything", async () => {
			await prepare()
			await client.query(
				`UPDATE ${SCHEMA}.quicksign_projects SET principal_signing_invite_sent_at = $1 WHERE id = 'qs-1';
				 INSERT INTO ${SCHEMA}.meeting_signature_requests
					(appointment_id, document_file_object_id, signer_user_id, signer_role, signing_order)
				 VALUES ('apt-1', 'doc-1', 'ada', 'principal', 1), ('apt-1', 'doc-1', 'wit', 'witness', 2),
					('apt-1', 'doc-1', 'enp-1', 'notary', 3)`.replace("$1", `'${sentAt}'`)
			)
			const service = await meetingSignersFor("in_person", new Date(sentAt))
			const snapshot = () =>
				client.query(
					`SELECT
						(SELECT json_agg(id ORDER BY id) FROM ${SCHEMA}.quicksign_signers) AS signers,
						(SELECT json_agg(id ORDER BY id) FROM ${SCHEMA}.signing_document_fields) AS fields,
						(SELECT json_agg(signer_user_id ORDER BY signing_order) FROM ${SCHEMA}.meeting_signature_requests) AS requests,
						(SELECT plot_completed_at IS NOT NULL FROM ${SCHEMA}.quicksign_projects WHERE id = 'qs-1') AS plotted`
				)
			const before = (await snapshot()).rows[0]

			const refused = await failureOf(() =>
				service.setMeetingDocumentSigners(
					{ userId: "enp-1" } as never,
					"apt-1",
					"doc-1",
					[{ userId: "ada", role: "principal" }],
					{ preservePlottedProject: true }
				)
			)
			expect(refused).toMatchObject({
				code: "BAD_REQUEST",
				message: "Signers cannot be changed after signing links are sent.",
			})
			expect((await snapshot()).rows[0]).toEqual(before)
			expect(before.plotted).toBe(true)
		}, 120_000)

		async function addSignerService(row: Record<string, unknown>, reviewSession = "in_person") {
			// Before Prepare the project has no appointment: its review request's mode decides.
			await linkReview(reviewSession)
			const { QuicksignService } = await import("../../quicksign/quicksign.service")
			const service = Object.create(QuicksignService.prototype) as InstanceType<
				typeof QuicksignService
			>
			const registerSigner = jest.fn().mockResolvedValue(undefined)
			Object.assign(service, {
				assertEnp: jest.fn().mockResolvedValue({ userId: "enp-1" }),
				assertCommissionForNotarialActs: jest.fn().mockResolvedValue(undefined),
				loadProjectForEnp: jest.fn().mockResolvedValue({
					id: "qs-1",
					enpUserId: "enp-1",
					doconchainProjectUuid: null,
					signingProvider: "qsign",
					signingMode: "live",
					plotCompletedAt: new Date(),
					principalSigningInviteSentAt: null,
					...row,
				}),
				shouldDeferDoconchainSignerSync: jest.fn().mockReturnValue(true),
				registerSigner,
				loadSigners: jest.fn().mockResolvedValue([]),
				shapeProject: jest.fn(async (shaped: unknown) => shaped),
			})
			const add = () =>
				service.addSigner({ userId: "enp-1" } as never, {
					id: "qs-1",
					firstName: "New",
					lastName: "Witness",
					email: "new@example.com",
					role: "witness",
				}) as Promise<{ plotCompletedAt: Date | null }>
			return { add, registerSigner }
		}
		const plotted = async () =>
			(
				await client.query(
					`SELECT plot_completed_at IS NOT NULL AS plotted FROM ${SCHEMA}.quicksign_projects WHERE id = 'qs-1'`
				)
			).rows[0].plotted

		it("addSigner refuses after Send and writes nothing", async () => {
			const { add, registerSigner } = await addSignerService({
				principalSigningInviteSentAt: new Date(sentAt),
			})
			await expect(add()).rejects.toMatchObject({
				message: "Signers cannot be changed after signing links are sent.",
			})
			expect(registerSigner).not.toHaveBeenCalled()
			expect(await plotted()).toBe(true)
		}, 120_000)

		it("addSigner before Send clears the plot so the new signer gets a field", async () => {
			const { add, registerSigner } = await addSignerService({})
			const shaped = await add()
			expect(registerSigner).toHaveBeenCalledTimes(1)
			expect(shaped.plotCompletedAt).toBeNull()
			expect(await plotted()).toBe(false)
		}, 120_000)

		it.each(["remote", "hybrid"])(
			"addSigner on a %s QSign project is not locked after Send and leaves the plot (as before)",
			async mode => {
				const { add, registerSigner } = await addSignerService(
					{ principalSigningInviteSentAt: new Date(sentAt) },
					mode
				)
				await add()
				expect(registerSigner).toHaveBeenCalledTimes(1)
				expect(await plotted()).toBe(true)
			},
			120_000
		)

		it.each([
			["pre-signed", { signingMode: "pre_signed" }],
			["DocOnChain", { signingProvider: "doconchain" }],
		])(
			"addSigner on a %s project leaves the plot alone",
			async (_label, row) => {
				const { add } = await addSignerService(row)
				await add()
				expect(await plotted()).toBe(true)
			},
			120_000
		)
	})

	// ---- Guard L-1 and Info (round 3) ----

	it("Guard L-1: an additional ENP's notary row is never reused; the main ENP's row is created", async () => {
		await client.query(`DELETE FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)
		await client.query(
			`INSERT INTO ${SCHEMA}.users (id, email, name) VALUES ('enp-2', 'enp2@example.com', 'Ella Second')`
		)
		await client.query(
			`INSERT INTO ${SCHEMA}.quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order, user_id)
			 VALUES ('s-enp-2', 'qs-1', 'Ella', 'Second', 'enp2@example.com', 'notary', 4, 'enp-2')`
		)
		const id = await ensureNotary("qs-1", "enp-1")
		expect(id).not.toBe("s-enp-2")
		const rows = await client.query(
			`SELECT id, user_id, email FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary' ORDER BY id`
		)
		expect(rows.rows).toEqual(
			expect.arrayContaining([
				{ id: "s-enp-2", user_id: "enp-2", email: "enp2@example.com" },
				{ id, user_id: "enp-1", email: "enp@example.com" },
			])
		)
		expect(rows.rows).toHaveLength(2)
		// Stable: a second call returns the main ENP's row again.
		expect(await ensureNotary("qs-1", "enp-1")).toBe(id)
	})

	it("Guard L-1: an unlinked notary row with the main ENP's email (any case) is reused", async () => {
		await client.query(`DELETE FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)
		await client.query(
			`INSERT INTO ${SCHEMA}.quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order, user_id)
			 VALUES ('s-enp-mail', 'qs-1', 'Nora', 'Reyes', 'ENP@Example.com', 'notary', 3, NULL)`
		)
		expect(await ensureNotary("qs-1", "enp-1")).toBe("s-enp-mail")
		expect(await ids(`SELECT id FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)).toEqual([
			"s-enp-mail",
		])
	})

	it("Guard Info: replaceSigningFields writes no notary row for a caller who may not place fields", async () => {
		await client.query(`DELETE FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)
		await client.query(
			`UPDATE ${SCHEMA}.quicksign_projects SET appointment_id = NULL, plot_completed_at = NULL WHERE id = 'qs-1'`
		)
		const service = await signingService()
		const scope: SigningScope = { kind: "quicksign", quicksignProjectId: "qs-1" }
		const fields: SigningFieldInput[] = [
			{
				role: "notary",
				type: "signature",
				quicksignSignerId: "synthetic-notary",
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
		for (const caller of ["ada", "stranger"]) {
			expect(
				(await failureOf(() => service.replaceSigningFields(caller, scope, fields))).code
			).toBe("FORBIDDEN")
		}
		expect(await ids(`SELECT id FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)).toEqual(
			[]
		)
		// The owning ENP still gets the row created and the field bound to it.
		await expect(service.replaceSigningFields("enp-1", scope, fields)).resolves.toBeDefined()
		const [notaryId] = await ids(
			`SELECT id FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary' AND user_id = 'enp-1'`
		)
		expect(notaryId).toBeDefined()
		expect(
			await ids(
				`SELECT quicksign_signer_id AS id FROM ${SCHEMA}.signing_document_fields WHERE role = 'notary'`
			)
		).toEqual([notaryId])
	}, 120_000)

	it("MED 4: the legacy replace-path ensure and the project-load ensure create one notary row", async () => {
		await client.query(`DELETE FROM ${SCHEMA}.quicksign_signers WHERE role = 'notary'`)
		const legacy = (await signingService()) as unknown as {
			ensureQuicksignNotarySigner(projectId: string, enpUserId: string): Promise<string>
		}
		const ids = await Promise.all([
			legacy.ensureQuicksignNotarySigner("qs-1", "enp-1"),
			ensureNotary("qs-1", "enp-1"),
			legacy.ensureQuicksignNotarySigner("qs-1", "enp-1"),
			ensureNotary("qs-1", "enp-1"),
			legacy.ensureQuicksignNotarySigner("qs-1", "enp-1"),
			ensureNotary("qs-1", "enp-1"),
		])
		const rows = await client.query(
			`SELECT id FROM ${SCHEMA}.quicksign_signers WHERE project_id = 'qs-1' AND role = 'notary'`
		)
		expect(rows.rows).toHaveLength(1)
		expect(new Set(ids)).toEqual(new Set([rows.rows[0].id]))
	}, 120_000)

	describe("MED 5: a notary field's owner", () => {
		const args = {
			projectId: "qs-1",
			appointmentId: "apt-1",
			documentFileObjectId: "doc-1",
			enpUserId: "enp-1",
		}

		it("fails closed for an additional ENP's notary row with no user, writing nothing", async () => {
			await reconcile("qs-1", PREPARE_ROWS, new Date())
			await client.query(
				`INSERT INTO ${SCHEMA}.quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order, user_id)
				 VALUES ('s-enp2', 'qs-1', 'Other', 'Notary', 'other-enp@example.com', 'notary', 4, NULL);
				 INSERT INTO ${SCHEMA}.signing_document_fields
					(id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height)
				 VALUES ('f-enp2', 'qs-1', 's-enp2', 'notary', 'signature', 2, 0.1, 0.8, 0.2, 0.05)`
			)
			await expect(materialize(args)).rejects.toMatchObject({ code: "BAD_REQUEST" })
			expect(
				await ids(`SELECT id FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1'`)
			).toEqual([])
		})

		it("still maps the main ENP's own row with no user link to the ENP", async () => {
			await reconcile("qs-1", PREPARE_ROWS, new Date())
			await client.query(`UPDATE ${SCHEMA}.quicksign_signers SET user_id = NULL WHERE id = 's-enp'`)
			expect(await materialize(args)).toEqual({ status: "copied", count: 4 })
			const owners = await client.query(
				`SELECT signer_user_id FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1' AND role = 'notary'`
			)
			expect(owners.rows).toEqual([{ signer_user_id: "enp-1" }])
		})
	})

	it("LOW 6: the copy joins the caller's transaction and rolls back with it", async () => {
		await reconcile("qs-1", PREPARE_ROWS, new Date())
		const { db } = await import("@/common/database/database.client")
		await expect(
			db.transaction(async tx => {
				await materialize(
					{
						projectId: "qs-1",
						appointmentId: "apt-1",
						documentFileObjectId: "doc-1",
						enpUserId: "enp-1",
					},
					tx
				)
				throw new Error("plot write failed")
			})
		).rejects.toThrow("plot write failed")
		expect(
			await ids(`SELECT id FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1'`)
		).toEqual([])
	})

	// ---- Round 2 (Ken): single plot is IEN-only ----

	describe("Round 2: IEN is detected from server data only", () => {
		it("reads the linked appointment's session_mode, else the review request's", async () => {
			const { loadQsignProjectSessionMode } =
				await import("../../quicksign/lib/qsign-ien-single-plot")
			const { db } = await import("@/common/database/database.client")
			expect(await loadQsignProjectSessionMode(db, "qs-1")).toBeNull()
			await linkReview("hybrid")
			expect(await loadQsignProjectSessionMode(db, "qs-1")).toBe("hybrid")
			await prepare()
			// Once linked, the appointment wins over the review.
			expect(await loadQsignProjectSessionMode(db, "qs-1")).toBe("in_person")
			await setSession("remote")
			expect(await loadQsignProjectSessionMode(db, "qs-1")).toBe("remote")
		})

		it.each([
			["IEN appointment", "in_person", {}, true],
			["REN appointment", "remote", {}, false],
			["hybrid appointment", "hybrid", {}, false],
			["IEN pre-signed", "in_person", { signingMode: "pre_signed" }, false],
			["IEN DocOnChain", "in_person", { signingProvider: "doconchain" }, false],
		])("QuicksignService.isIenSinglePlot: %s", async (_label, mode, change, expected) => {
			await prepare()
			await setSession(mode)
			const { QuicksignService } = await import("../../quicksign/quicksign.service")
			const service = Object.create(QuicksignService.prototype) as {
				isIenSinglePlot(row: unknown, appointmentId?: string | null): Promise<boolean>
			}
			const row = { id: "qs-1", signingProvider: "qsign", signingMode: "live", ...change }
			expect(await service.isIenSinglePlot(row)).toBe(expected)
			expect(await service.isIenSinglePlot(row, "apt-1")).toBe(expected)
		})
	})

	describe("Round 2: REN and hybrid on QSign keep the pre-T-012 roster sync", () => {
		const roster = [
			{ userId: "ada", role: "principal" as const },
			{ userId: "wit", role: "witness" as const },
		]
		const state = async () =>
			(
				await client.query(
					`SELECT
						(SELECT json_agg(id ORDER BY sequence_order) FROM ${SCHEMA}.quicksign_signers) AS signers,
						(SELECT count(*)::int FROM ${SCHEMA}.signing_document_fields WHERE quicksign_project_id = 'qs-1') AS plot_fields,
						(SELECT count(*)::int FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1') AS meeting_fields,
						(SELECT plot_completed_at IS NOT NULL FROM ${SCHEMA}.quicksign_projects WHERE id = 'qs-1') AS plotted`
				)
			).rows[0] as {
				signers: string[]
				plot_fields: number
				meeting_fields: number
				plotted: boolean
			}

		it.each(["remote", "hybrid"])(
			"%s: Prepare replaces the signer rows, cascades the plot, resets it and copies nothing",
			async mode => {
				await prepare()
				await setSession(mode)
				const service = await meetingSignersFor(mode, null)
				await service.setMeetingDocumentSigners(
					{ userId: "enp-1" } as never,
					"apt-1",
					"doc-1",
					roster,
					{
						preservePlottedProject: true,
					}
				)
				const after = await state()
				expect(after.signers).toHaveLength(3)
				expect(after.signers.some(id => ["s-ada", "s-wit", "s-enp"].includes(id))).toBe(false)
				expect(after).toMatchObject({ plot_fields: 0, meeting_fields: 0, plotted: false })
			},
			120_000
		)

		it.each(["remote", "hybrid"])(
			"%s: a roster change after Send is not locked (as before T-012)",
			async mode => {
				await prepare()
				await setSession(mode)
				await client.query(
					`UPDATE ${SCHEMA}.quicksign_projects SET principal_signing_invite_sent_at = now() WHERE id = 'qs-1';
					 INSERT INTO ${SCHEMA}.meeting_signature_requests
						(appointment_id, document_file_object_id, signer_user_id, signer_role, signing_order)
					 VALUES ('apt-1', 'doc-1', 'ada', 'principal', 1), ('apt-1', 'doc-1', 'wit', 'witness', 2),
						('apt-1', 'doc-1', 'enp-1', 'notary', 3)`
				)
				const service = await meetingSignersFor(mode, new Date())
				await service.setMeetingDocumentSigners(
					{ userId: "enp-1" } as never,
					"apt-1",
					"doc-1",
					[roster[0]!],
					{ preservePlottedProject: true }
				)
				const after = await state()
				expect(after.signers).toHaveLength(2)
				expect(after).toMatchObject({ plot_fields: 0, plotted: false })
			},
			120_000
		)

		it("IEN: Prepare keeps the signer ids and the plot, and copies it to meeting scope", async () => {
			await prepare()
			const service = await meetingSignersFor("in_person", null)
			await service.setMeetingDocumentSigners(
				{ userId: "enp-1" } as never,
				"apt-1",
				"doc-1",
				roster,
				{
					preservePlottedProject: true,
				}
			)
			expect(await state()).toEqual({
				signers: ["s-ada", "s-wit", "s-enp"],
				plot_fields: 4,
				meeting_fields: 4,
				plotted: true,
			})
		}, 120_000)
	})

	describe("Round 2: the quicksign copy stays open for REN and hybrid", () => {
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

		it.each(["remote", "hybrid"])(
			"%s: a linked, plotted project still takes a quicksign-scope field replace",
			async mode => {
				await prepare()
				await setSession(mode)
				const service = await signingService()
				await expect(
					service.replaceSigningFields("enp-1", quicksignScope, fields)
				).resolves.toBeDefined()
			},
			120_000
		)

		it.each(["remote", "hybrid"])(
			"%s: the seal does not refuse a quicksign-scope context",
			async mode => {
				await prepare()
				await setSession(mode)
				const { QsignNotarizeSealService } =
					await import("../../qsign-signing/qsign-notarize-seal.service")
				const { db } = await import("@/common/database/database.client")
				const seal = new QsignNotarizeSealService({} as never, {} as never, null)
				let failure: OrpcFailure | undefined
				try {
					await db.transaction(tx =>
						seal.complete(
							{
								tx,
								scope: quicksignScope,
								signingProvider: "qsign",
								actorUserId: "enp-1",
								signedAt: new Date(),
							} as never,
							jest.fn()
						)
					)
				} catch (error) {
					failure = error as OrpcFailure
				}
				// It may fail later on this thin fixture, never on the IEN scope guard.
				expect(failure?.data?.code).not.toBe("CEREMONY_IN_MEETING_SCOPE")
			},
			120_000
		)
	})

	describe("Round 2: markPlotComplete", () => {
		async function markService() {
			const { QuicksignService } = await import("../../quicksign/quicksign.service")
			const service = Object.create(QuicksignService.prototype) as InstanceType<
				typeof QuicksignService
			>
			const project = (
				await client.query(
					`SELECT id, enp_user_id, document_file_object_id, appointment_id, signing_provider, signing_mode
					 FROM ${SCHEMA}.quicksign_projects WHERE id = 'qs-1'`
				)
			).rows[0]
			const signers = (
				await client.query(
					`SELECT id, role, user_id, signed_at FROM ${SCHEMA}.quicksign_signers ORDER BY sequence_order`
				)
			).rows.map(row => ({
				id: row.id,
				role: row.role,
				userId: row.user_id,
				signedAt: row.signed_at,
			}))
			Object.assign(service, {
				assertEnp: jest.fn().mockResolvedValue({ userId: "enp-1" }),
				assertCommissionForNotarialActs: jest.fn().mockResolvedValue(undefined),
				loadProjectForEnp: jest.fn().mockResolvedValue({
					id: project.id,
					enpUserId: project.enp_user_id,
					documentFileObjectId: project.document_file_object_id,
					appointmentId: project.appointment_id,
					signingProvider: project.signing_provider,
					signingMode: project.signing_mode,
					plotCompletedAt: null,
				}),
				loadSigners: jest.fn().mockResolvedValue(signers),
			})
			return service
		}
		const meetingFields = async () =>
			(
				await client.query(
					`SELECT count(*)::int AS n FROM ${SCHEMA}.signing_document_fields WHERE appointment_id = 'apt-1'`
				)
			).rows[0].n

		it("IEN: refuses an incomplete plot, and copies a complete one to meeting scope", async () => {
			await prepare()
			await client.query(`UPDATE ${SCHEMA}.quicksign_projects SET plot_completed_at = NULL`)
			await client.query(`DELETE FROM ${SCHEMA}.signing_document_fields WHERE id = 'f-wit'`)
			await expect((await markService()).markPlotComplete(null, "qs-1")).rejects.toMatchObject({
				code: "BAD_REQUEST",
			})
			await client.query(
				`INSERT INTO ${SCHEMA}.signing_document_fields
					(id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height)
				 VALUES ('f-wit', 'qs-1', 's-wit', 'witness', 'signature', 2, 0.4, 0.5, 0.2, 0.05)`
			)
			await (await markService()).markPlotComplete(null, "qs-1")
			expect(await meetingFields()).toBe(4)
		}, 120_000)

		it("F1: main ENP + additional ENP + client plot their own fields, and plotting completes", async () => {
			await prepare()
			await client.query(
				`INSERT INTO ${SCHEMA}.users (id, email, name) VALUES ('enp-2', 'enp2@example.com', 'Ella Second');
				 DELETE FROM ${SCHEMA}.quicksign_signers WHERE id = 's-wit';
				 INSERT INTO ${SCHEMA}.quicksign_signers (id, project_id, first_name, last_name, email, role, sequence_order, user_id)
				 VALUES ('s-enp-2', 'qs-1', 'Ella', 'Second', 'enp2@example.com', 'notary', 4, 'enp-2');
				 DELETE FROM ${SCHEMA}.signing_document_fields;
				 UPDATE ${SCHEMA}.quicksign_projects SET plot_completed_at = NULL`
			)
			const field = (
				role: SigningFieldInput["role"],
				quicksignSignerId: string,
				y: number
			): SigningFieldInput => ({
				role,
				type: "signature",
				quicksignSignerId,
				signerUserId: null,
				label: null,
				page: 1,
				x: 0.1,
				y,
				width: 0.2,
				height: 0.05,
				rotation: 0,
			})
			const scope: SigningScope = { kind: "quicksign", quicksignProjectId: "qs-1" }
			await (
				await signingService()
			).replaceSigningFields("enp-1", scope, [
				field("principal", "s-ada", 0.1),
				field("notary", "s-enp", 0.3),
				field("notary", "s-enp-2", 0.5),
			])
			const bound = await client.query(
				`SELECT quicksign_signer_id FROM ${SCHEMA}.signing_document_fields
				 WHERE role = 'notary' ORDER BY quicksign_signer_id`
			)
			// The additional ENP's field stays on its own row; the main ENP's stays on the main row.
			expect(bound.rows.map(row => row.quicksign_signer_id)).toEqual(["s-enp", "s-enp-2"])

			// Complete plotting (the IEN full-plot check) passes and the plot is copied.
			await (await markService()).markPlotComplete(null, "qs-1")
			expect(await meetingFields()).toBe(3)
			// The Finalize re-check (plot kept and materialized) passes too.
			const finalizeCheck = (await markService()) as unknown as {
				assertQsignPlotKeptAndMaterialized(
					projectId: string,
					appointmentId: string,
					documentFileObjectId: string,
					enpUserId: string
				): Promise<void>
			}
			await expect(
				finalizeCheck.assertQsignPlotKeptAndMaterialized("qs-1", "apt-1", "doc-1", "enp-1")
			).resolves.toBeUndefined()
		}, 120_000)

		it.each(["remote", "hybrid"])(
			"%s: full-plot check without meeting copy; ENP body field optional",
			async mode => {
				await prepare()
				await setSession(mode)
				await client.query(`UPDATE ${SCHEMA}.quicksign_projects SET plot_completed_at = NULL`)
				await client.query(`DELETE FROM ${SCHEMA}.signing_document_fields WHERE id = 'f-wit'`)
				await expect((await markService()).markPlotComplete(null, "qs-1")).rejects.toMatchObject({
					code: "BAD_REQUEST",
				})
				await client.query(
					`INSERT INTO ${SCHEMA}.signing_document_fields
						(id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height)
					 VALUES ('f-wit', 'qs-1', 's-wit', 'witness', 'signature', 2, 0.4, 0.5, 0.2, 0.05);
					 DELETE FROM ${SCHEMA}.signing_document_fields WHERE id = 'f-enp'`
				)
				await (await markService()).markPlotComplete(null, "qs-1")
				expect(await meetingFields()).toBe(0)
				const row = await client.query(
					`SELECT plot_completed_at IS NOT NULL AS plotted FROM ${SCHEMA}.quicksign_projects`
				)
				expect(row.rows[0].plotted).toBe(true)
			},
			120_000
		)
	})
})
