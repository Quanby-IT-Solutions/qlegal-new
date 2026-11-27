/**
 * Postgres proof that FEAT-008 seals once, inside the signing transaction.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is a loopback database named
 * qlegal_qua522 and DATABASE_URL is that same database. The password stays in
 * the environment. A second complete does not seal again. A failure leaves the
 * project unsigned so the ENP can retry.
 */
import { Logger } from "@nestjs/common"
import { createRequire } from "node:module"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"
import { sql } from "drizzle-orm"
import { Client } from "pg"

import type { SigningScope } from "@repo/contracts"
import type { FrameSkipReport } from "@repo/notarial-pdf"
import {
	PdfSanitizeError,
	TrustAnchorStore,
	type CertificateSource,
	type PadesLevel,
} from "@repo/signing"

import { pdfSanitizeToOrpc } from "@/common/signing/sanitize-pdf"

import {
	APPOINTMENTS_SESSION_MODE_COLUMN,
	DROP_QSIGN_DOCUMENT_ACCESS_SQL,
	qsignDocumentAccessCreateSql,
	QUICKSIGN_PROJECTS_REVISION_COLUMNS,
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
	registryActsCreateSql,
} from "./qsign-pg-fixture-schema"
import { withPriorAssent } from "./qsign-signing.assent-test-support"
import { setOpenValidEnpKeystoreForTest, type HeldEnpKeystore } from "./qsign-signing.enp"

const testDatabaseUrl = process.env.SIGNING_REPLACE_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const PASSPHRASE = "enp-passphrase-value"
const SCOPE: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }

type OrpcFailure = { code?: string; status?: number; data?: { code?: string }; message?: string }

type SigningApi = {
	completeSigning(
		userId: string,
		sessionId: string | null,
		input: {
			scope: SigningScope
			assentVersionId?: string
			p12Base64?: string
			passphrase?: string
		}
	): Promise<{ signedAt: string; frameSkips: FrameSkipReport[] }>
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

function failure(error: unknown): OrpcFailure {
	if (error instanceof ORPCError) {
		return { code: error.code, status: error.status, message: error.message, data: error.data }
	}
	if (!error || typeof error !== "object") return {}
	return error as OrpcFailure
}

function publicAnchorPem(): string {
	const requireFromSigning = createRequire(
		join(__dirname, "../../../../../../packages/signing/package.json")
	)
	const forge = requireFromSigning("node-forge") as {
		pki: {
			rsa: { generateKeyPair: (bits: number) => { privateKey: unknown; publicKey: unknown } }
			createCertificate: () => {
				publicKey: unknown
				serialNumber: string
				validity: { notBefore: Date; notAfter: Date }
				setSubject: (name: unknown) => void
				setIssuer: (name: unknown) => void
				setExtensions: (extensions: unknown) => void
				sign: (key: unknown, md: unknown) => void
			}
			certificateToPem: (certificate: unknown) => string
		}
		md: { sha256: { create: () => unknown } }
	}
	const keys = forge.pki.rsa.generateKeyPair(2048)
	const certificate = forge.pki.createCertificate()
	certificate.publicKey = keys.publicKey
	certificate.serialNumber = "01"
	certificate.validity.notBefore = new Date("2026-01-01T00:00:00.000Z")
	certificate.validity.notAfter = new Date("2028-01-01T00:00:00.000Z")
	const name = [{ shortName: "CN", value: "QUA-504 test anchor" }]
	certificate.setSubject(name)
	certificate.setIssuer(name)
	certificate.setExtensions([{ name: "basicConstraints", cA: true }])
	certificate.sign(keys.privateKey, forge.md.sha256.create())
	return forge.pki.certificateToPem(certificate)
}

const SCHEMA_SQL = `
${DROP_QSIGN_DOCUMENT_ACCESS_SQL}
DROP TABLE IF EXISTS document_review_request_files CASCADE;
DROP TABLE IF EXISTS client_profiles CASCADE;
DROP TABLE IF EXISTS signing_audit_events CASCADE;
DROP TABLE IF EXISTS signing_document_fields CASCADE;
DROP TABLE IF EXISTS quicksign_signers CASCADE;
DROP TABLE IF EXISTS registry_acts CASCADE;
DROP TABLE IF EXISTS enp_profiles CASCADE;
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

-- T-012: the IEN signal (appointments.session_mode) for a project linked by Prepare.
CREATE TABLE appointments (
	id text PRIMARY KEY,
	${APPOINTMENTS_SESSION_MODE_COLUMN},
	status text
);

CREATE TABLE quicksign_projects (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	document_file_object_id text NOT NULL REFERENCES file_objects (id),
	appointment_id text,
	signing_provider text,
	${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN},
	status text,
	title text,
	description text,
	cancel_reason text,
	notarized_file_object_id text,
	notarized_pdf_sha256 text,
	sealed_at timestamp,
	${QUICKSIGN_PROJECTS_REVISION_COLUMNS},
	completed_at timestamp,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	first_name text NOT NULL DEFAULT '',
	last_name text NOT NULL DEFAULT '',
	role text NOT NULL,
	email text NOT NULL,
	sequence_order integer NOT NULL DEFAULT 1,
	user_id text,
	signed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE signing_document_fields (
	id text PRIMARY KEY,
	quicksign_project_id text REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	appointment_id text,
	document_file_object_id text,
	quicksign_signer_id text REFERENCES quicksign_signers (id) ON DELETE CASCADE,
	signer_user_id text,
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

CREATE TABLE enp_profiles (
	user_id text PRIMARY KEY REFERENCES users (id),
	sub_org_id text NOT NULL,
	prefix text,
	first_name text NOT NULL,
	last_name text NOT NULL,
	suffix text,
	directory_base_fee_php integer NOT NULL DEFAULT 500,
	home_street text,
	barangay text,
	city_province text
);

CREATE TABLE client_profiles (
	user_id text PRIMARY KEY,
	home_street text,
	barangay text,
	city_province text
);

CREATE TABLE document_review_request_files (
	review_request_id text NOT NULL,
	file_object_id text NOT NULL,
	quicksign_project_id text,
	display_name text,
	document_type text,
	fee_php integer,
	fee_remarks text,
	edst_count integer NOT NULL DEFAULT 0,
	edst_amount_centavos integer,
	removed_at timestamp,
	created_at timestamp NOT NULL
);

${registryActsCreateSql()}

${qsignDocumentAccessCreateSql()}
`

class FakeFiles {
	uploads = 0
	stored = 0
	failUploads = 0
	deleted: string[] = []

	constructor(private readonly client: Client) {}

	async uploadNotarizedPdfBuffer(args?: {
		tx?: { execute: (query: ReturnType<typeof sql>) => Promise<unknown> }
	}): Promise<{ fileObjectId: string }> {
		this.uploads += 1
		if (this.failUploads > 0) {
			this.failUploads -= 1
			throw new Error("upload failed")
		}
		this.stored += 1
		const fileObjectId = `sealed-${this.stored}`
		if (!args?.tx) {
			throw new Error("sealed file row must be written on the signing transaction")
		}
		await args.tx.execute(sql`INSERT INTO file_objects (id) VALUES (${fileObjectId})`)
		return { fileObjectId }
	}

	async softDeleteById(fileId: string): Promise<void> {
		this.deleted.push(fileId)
		await this.client.query(`DELETE FROM file_objects WHERE id = $1`, [fileId])
	}

	async readStoredFileBuffer(): Promise<Buffer> {
		return Buffer.from("%PDF-1.4")
	}
}

class FakeBuilder {
	calls = 0
	failTimes = 0
	/** What the next compose reports as left off the package (QUA-630). */
	frameSkips: FrameSkipReport[] = []
	/** Thrown once, as is, to stand for a typed refusal from the real package builder. */
	failWith: unknown = null

	/** What the next compose reports as the PAdES level it reached. */
	padesLevel: PadesLevel = "B-B"

	async compose(): Promise<{
		bytes: Uint8Array
		frameSkips: FrameSkipReport[]
		verificationCode: string
		padesLevel: PadesLevel
		padesNotes: string[]
	}> {
		this.calls += 1
		if (this.failWith) {
			const failure = this.failWith
			this.failWith = null
			throw failure
		}
		if (this.failTimes > 0) {
			this.failTimes -= 1
			throw new Error("compose failed")
		}
		return {
			bytes: new Uint8Array(Buffer.from("%PDF-1.4\n%qua504\n%%EOF\n")),
			frameSkips: this.frameSkips,
			// A fixed canonical code; each sealed package gets its own access row.
			verificationCode: `7F3KM9D2B${this.calls % 10}`,
			padesLevel: this.padesLevel,
			padesNotes: [],
		}
	}
}

suite("qsign notarize seal on Postgres", () => {
	let client: Client
	let SigningService: new (
		files: unknown,
		stepUp?: unknown,
		nextTurn?: unknown,
		anchors?: TrustAnchorStore,
		handoff?: unknown
	) => SigningApi
	let SealService: new (
		files: FakeFiles,
		anchors: TrustAnchorStore,
		orgSeal: CertificateSource | null,
		packages: FakeBuilder
	) => { complete: SigningApi["completeSigning"] }
	let setGap: (gap: (() => Promise<void>) | null) => void
	let setUploadGap: (gap: (() => Promise<void>) | null) => void
	let anchors: TrustAnchorStore
	let files: FakeFiles
	let builder: FakeBuilder
	let releases = 0

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua504-signing-lock-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		assertLocalTestDatabase(process.env.DATABASE_URL)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		const sealModule = await import("./qsign-notarize-seal.service")
		SealService = sealModule.QsignNotarizeSealService as never
		setGap = sealModule.setNotarizeSealGapForTest
		setUploadGap = sealModule.setNotarizeUploadGapForTest
		anchors = TrustAnchorStore.fromPem([publicAnchorPem()])
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await database.dbPool.query("SELECT 1")
	}, 30_000)

	beforeEach(async () => {
		releases = 0
		files = new FakeFiles(client)
		builder = new FakeBuilder()
		setGap(null)
		setUploadGap(null)
		setOpenValidEnpKeystoreForTest(async () => held())
		await client.query(`DELETE FROM signing_audit_events`)
		await client.query(`DELETE FROM signing_document_fields`)
		await client.query(`DELETE FROM quicksign_signers`)
		await client.query(`DELETE FROM registry_acts`)
		await client.query(`DELETE FROM quicksign_projects`)
		await client.query(`DELETE FROM appointments`)
		await client.query(`DELETE FROM enp_profiles`)
		await client.query(`DELETE FROM file_objects`)
		await client.query(`DELETE FROM users`)
		await client.query(
			`INSERT INTO users (id, email) VALUES
				('enp-1', 'elena@notario.example'),
				('principal-1', 'ada@example.com')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, signing_provider, status, title, updated_at
			) VALUES (
				'project-1', 'enp-1', 'file-1', 'qsign', 'pending_signatures', 'Special Power of Attorney',
				'2026-11-01T00:00:00.000Z'
			)`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, signed_at) VALUES
				('signer-1', 'project-1', 'principal', 'ada@example.com', '2026-11-01T00:00:00.000Z'),
				('notary-1', 'project-1', 'notary', 'elena@notario.example', NULL)`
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
		await client.query(
			`INSERT INTO enp_profiles (user_id, sub_org_id, first_name, last_name)
			 VALUES ('enp-1', 'org-1', 'Elena', 'Cruz')`
		)
		await client.query(
			`INSERT INTO registry_acts (
				id, enp_user_id, act_number, act_type, title, parties, executed_at,
				storage_expires_at, description, document_url
			) VALUES (
				'act-1', 'enp-1', 'act-1', 'acknowledgment', 'Special Power of Attorney',
				'[]'::jsonb, $1, $2, 'meeting qlegal-file:file-1 instrument', NULL
			)`,
			[new Date("2026-11-01T00:00:00.000Z"), new Date("2027-01-30T00:00:00.000Z")]
		)
	})

	let registryWarn: jest.SpiedFunction<Logger["warn"]>

	beforeEach(() => {
		registryWarn = jest.spyOn(Logger.prototype, "warn")
	})

	afterEach(() => {
		const emitted = registryWarn.mock.calls.some(args =>
			args.some(
				arg => typeof arg === "string" && arg.includes("could not complete its ENB act now")
			)
		)
		registryWarn.mockRestore()
		expect(emitted).toBe(false)
		setGap?.(null)
		setUploadGap?.(null)
		setOpenValidEnpKeystoreForTest(null)
	})

	afterAll(async () => {
		setGap?.(null)
		setUploadGap?.(null)
		setOpenValidEnpKeystoreForTest(null)
		await client?.end()
	})

	it("refuses with 422 before any state change when trust anchors are unset", async () => {
		const signing = service(TrustAnchorStore.empty())
		await expect(complete(signing)).rejects.toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
			message:
				"No trusted certificate authorities are configured for this deployment, so certificate trust cannot be verified.",
		})
		expect(builder.calls).toBe(0)
		expect(files.uploads).toBe(0)
		expect(releases).toBe(1)
		expect(await projectRow()).toMatchObject({
			status: "pending_signatures",
			notarized_file_object_id: null,
			sealed_at: null,
			completed_at: null,
		})
		expect(await notarySignedAt()).toBeNull()
		expect(await auditCount()).toBe(0)
	})

	it("AC2: Complete returns every frame part the sealed package went out without, and audits it (QUA-630)", async () => {
		builder.frameSkips = [
			{
				pageNumber: 2,
				part: "footer",
				code: "PAGE_TOO_SMALL",
				reason: "page cannot hold the notarial frame",
				message: "Page 2: The seal card was left off because the page is too small to hold it.",
			},
		]
		const result = await complete(service(anchors))
		expect(result.frameSkips).toEqual(builder.frameSkips)
		// Reporting does not stop the seal.
		await expectSealed(result.signedAt)
		const audit = await client.query(
			`SELECT metadata FROM signing_audit_events WHERE event = 'sealed'`
		)
		expect(audit.rows).toHaveLength(1)
		expect(audit.rows[0].metadata.frameSkips).toEqual([
			{
				pageNumber: 2,
				part: "footer",
				code: "PAGE_TOO_SMALL",
				reason: "page cannot hold the notarial frame",
			},
		])
	})

	it("AC3: Complete reports nothing when every page got its frame", async () => {
		const result = await complete(service(anchors))
		expect(result.frameSkips).toEqual([])
		const audit = await client.query(
			`SELECT metadata FROM signing_audit_events WHERE event = 'sealed'`
		)
		expect(audit.rows[0].metadata.frameSkips).toEqual([])
	})

	it("a seal that fails reports no skips and rolls back (QUA-630 does not change that)", async () => {
		builder.frameSkips = [
			{
				pageNumber: 1,
				part: "header",
				code: "PAGE_TOO_SMALL",
				reason: "page cannot hold the notarial frame",
				message: "x",
			},
		]
		builder.failTimes = 1
		await expect(complete(service(anchors))).rejects.toMatchObject({
			data: { code: "SEAL_FAILED" },
		})
		expect(await projectRow()).toMatchObject({
			status: "pending_signatures",
			notarized_file_object_id: null,
		})
		expect(await notarySignedAt()).toBeNull()
		expect(await auditCount("sealed")).toBe(0)
		expect(await auditCount("completed")).toBe(0)
		expect(await auditCount("seal_failed")).toBe(1)
	})

	it("rolls a compose failure back and lets the ENP retry once", async () => {
		builder.failTimes = 1
		const signing = service(anchors)
		await expect(complete(signing)).rejects.toMatchObject({ data: { code: "SEAL_FAILED" } })
		expect(await projectRow()).toMatchObject({
			status: "pending_signatures",
			notarized_file_object_id: null,
		})
		expect(await notarySignedAt()).toBeNull()
		expect(await auditCount("sealed")).toBe(0)
		expect(await auditCount("seal_failed")).toBe(1)
		expect(releases).toBe(1)

		const result = await complete(signing)
		expect(builder.calls).toBe(2)
		expect(files.uploads).toBe(1)
		expect(releases).toBe(2)
		await expectSealed(result.signedAt)
	})

	it("a PDF that cannot be processed is a 400 with its message and code, and rolls back (QUA-629)", async () => {
		builder.failWith = pdfSanitizeToOrpc(new PdfSanitizeError("PDF_UNREADABLE"))
		const signing = service(anchors)
		await expect(complete(signing)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			status: 400,
			message: expect.stringMatching(/could not be read as a PDF/i),
			data: { code: "PDF_UNREADABLE" },
		})
		expect(await projectRow()).toMatchObject({
			status: "pending_signatures",
			notarized_file_object_id: null,
			sealed_at: null,
		})
		expect(await notarySignedAt()).toBeNull()
		expect(await auditCount()).toBe(0)
		expect(files.uploads).toBe(0)
		expect(releases).toBe(1)
	})

	it("rolls an upload failure back, releases the keystore, and retries", async () => {
		files.failUploads = 1
		const signing = service(anchors)
		await expect(complete(signing)).rejects.toThrow("upload failed")
		expect(await projectRow()).toMatchObject({ notarized_file_object_id: null })
		expect(await notarySignedAt()).toBeNull()
		expect(releases).toBe(1)

		const result = await complete(signing)
		expect(files.uploads).toBe(2)
		expect(files.deleted).toEqual([])
		await expectSealed(result.signedAt)
	})

	it("a second complete returns 409 and does not seal again", async () => {
		const signing = service(anchors)
		const first = await complete(signing)
		await expect(complete(signing)).rejects.toMatchObject({
			code: "CONFLICT",
			message: "This document is already notarized in Notario.PH by Qlegal.",
			data: { code: "ALREADY_NOTARIZED" },
		})
		expect(builder.calls).toBe(1)
		expect(files.uploads).toBe(1)
		expect(await auditCount("completed")).toBe(1)
		expect(await auditCount("notarized")).toBe(1)
		expect(await auditCount("sealed")).toBe(1)

		const unset = service(TrustAnchorStore.empty())
		await expect(complete(unset)).rejects.toMatchObject({ code: "CONFLICT" })
		expect(builder.calls).toBe(1)
		await expectSealed(first.signedAt)
		const stored = await client.query(`SELECT metadata::text AS metadata FROM signing_audit_events`)
		for (const row of stored.rows) {
			expect(row.metadata).not.toContain(PASSPHRASE)
			expect(row.metadata).not.toContain("BEGIN ")
		}
	})

	it("a crash after the sealed file insert leaves no servable row", async () => {
		setUploadGap(async () => {
			throw new Error("crash before commit")
		})
		const signing = service(anchors)
		await expect(complete(signing)).rejects.toThrow("crash before commit")
		const visible = await client.query<{ id: string }>(
			`SELECT id FROM file_objects WHERE id LIKE 'sealed-%'`
		)
		expect(visible.rows).toEqual([])
		expect(await projectRow()).toMatchObject({
			status: "pending_signatures",
			notarized_file_object_id: null,
			sealed_at: null,
			completed_at: null,
		})
		expect(await notarySignedAt()).toBeNull()
		expect(await auditCount()).toBe(0)
		expect(files.deleted).toEqual([])
		expect(releases).toBe(1)
	})

	// T-012 (IEN only): a live IEN project linked by Prepare with a completed plot seals its
	// meeting-scope copy. The quicksign-scope Complete is refused before anything changes.
	it("T-012: refuses a quicksign-scope seal of a prepared IEN project before any state change", async () => {
		await client.query(
			`INSERT INTO appointments (id, session_mode, status) VALUES ('appt-1', 'in_person', 'in_session');
			 UPDATE quicksign_projects SET appointment_id = 'appt-1', plot_completed_at = now()
			 WHERE id = 'project-1'`
		)
		await expect(complete(service(anchors))).rejects.toMatchObject({
			code: "CONFLICT",
			data: { code: "CEREMONY_IN_MEETING_SCOPE" },
		})
		expect(builder.calls).toBe(0)
		expect(files.uploads).toBe(0)
		expect(await projectRow()).toMatchObject({
			status: "pending_signatures",
			sealed_at: null,
			completed_at: null,
		})
		expect(await notarySignedAt()).toBeNull()
		expect(await auditCount()).toBe(0)
	})

	it.each(["remote", "hybrid"])(
		"T-012: the seal guard lets a prepared, plotted %s project seal its quicksign copy as before",
		async mode => {
			// The full linked seal needs meeting tables this fixture does not have, so this calls
			// the guard the seal runs first; the unlinked cases above cover the rest unchanged.
			await client.query(
				`INSERT INTO appointments (id, session_mode, status) VALUES ('appt-1', $1, 'in_session')`,
				[mode]
			)
			const { assertQuicksignCeremonyScopeOpen } = await import("./qsign-ceremony-scope")
			const { db } = await import("@/common/database/database.client")
			await client.query(
				`UPDATE quicksign_projects SET appointment_id = 'appt-1', plot_completed_at = now()
				 WHERE id = 'project-1'`
			)
			await expect(assertQuicksignCeremonyScopeOpen(db, SCOPE)).resolves.toBeUndefined()
		}
	)

	it("two concurrent completes produce one seal and one 409", async () => {
		setGap(async () => {
			const deadline = Date.now() + 8_000
			while (Date.now() < deadline) {
				const waiting = await client.query<{ n: number }>(
					`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted`
				)
				if (waiting.rows[0]!.n > 0) return
				await new Promise(resolve => setTimeout(resolve, 30))
			}
			throw new Error("second complete did not wait on the project lock")
		})
		const signing = service(anchors)
		const [first, second] = await Promise.allSettled([complete(signing), complete(signing)])
		const fulfilled = [first, second].filter(result => result.status === "fulfilled")
		const rejected = [first, second].filter(result => result.status === "rejected")
		expect(fulfilled).toHaveLength(1)
		expect(rejected).toHaveLength(1)
		expect(failure(rejected[0]?.status === "rejected" ? rejected[0].reason : undefined).code).toBe(
			"CONFLICT"
		)
		expect(builder.calls).toBe(1)
		expect(files.uploads).toBe(1)
		expect(await auditCount("sealed")).toBe(1)
		expect(await auditCount("completed")).toBe(1)
		expect(releases).toBe(2)
	}, 30_000)

	function held(): HeldEnpKeystore {
		return {
			signingKey: {
				certificatePem: "",
				chainPem: [],
				algorithm: "RSA-2048",
				sign: () => Promise.resolve(new Uint8Array()),
			},
			certificate: {
				subjectCommonName: "Elena Cruz Santos",
				subjectDistinguishedName: "CN=Elena Cruz Santos",
				issuerCommonName: "QUA-504 test anchor",
				issuerDistinguishedName: "CN=QUA-504 test anchor",
				serialNumber: "01",
				validFrom: new Date("2026-01-01T00:00:00.000Z"),
				validTo: new Date("2028-01-01T00:00:00.000Z"),
				keyAlgorithm: "RSA-2048",
				fingerprintSha256: "AA",
				ocspUrls: [],
				crlUrls: [],
				allowsDigitalSignature: true,
			},
			release: () => {
				releases += 1
			},
		}
	}

	function service(store: TrustAnchorStore): SigningApi {
		const seal = new SealService(files, store, null, builder)
		return withPriorAssent(new SigningService(files, undefined, undefined, store, seal))
	}

	function complete(signing: SigningApi) {
		return signing.completeSigning("enp-1", null, {
			scope: SCOPE,
			assentVersionId: "assent-1",
			p12Base64: "AAAA-p12-bytes",
			passphrase: PASSPHRASE,
		})
	}

	async function projectRow() {
		const result = await client.query(
			`SELECT status, notarized_file_object_id, notarized_pdf_sha256, sealed_at, completed_at
			 FROM quicksign_projects WHERE id = 'project-1'`
		)
		return result.rows[0] as {
			status: string
			notarized_file_object_id: string | null
			notarized_pdf_sha256: string | null
			sealed_at: Date | null
			completed_at: Date | null
		}
	}

	async function notarySignedAt(): Promise<Date | null> {
		const result = await client.query(
			`SELECT signed_at FROM quicksign_signers WHERE id = 'notary-1'`
		)
		return result.rows[0]?.signed_at ?? null
	}

	async function auditCount(event?: string): Promise<number> {
		const result = event
			? await client.query(`SELECT count(*)::int AS n FROM signing_audit_events WHERE event = $1`, [
					event,
				])
			: await client.query(
					`SELECT count(*)::int AS n FROM signing_audit_events WHERE event <> 'assent_accepted'`
				)
		return result.rows[0]?.n ?? 0
	}

	async function expectSealed(signedAtIso: string) {
		const row = await projectRow()
		expect(row.status).toBe("completed")
		expect(row.notarized_file_object_id).toBe("sealed-1")
		expect(row.notarized_pdf_sha256).toMatch(/^[0-9a-f]{64}$/)
		expect(row.sealed_at?.toISOString()).toBe(signedAtIso)
		expect(row.completed_at?.toISOString()).toBe(signedAtIso)
		expect(await notarySignedAt()).not.toBeNull()
		expect(await auditCount("notarized")).toBe(1)
		expect(await auditCount("sealed")).toBe(1)
		const act = await client.query(`SELECT document_url FROM registry_acts WHERE id = 'act-1'`)
		expect(act.rows[0]?.document_url).toBe("/api/v1/quicksign/project-1/notarized-pdf")
	}
})
