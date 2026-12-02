/**
 * Contract Affecting Land: the certificate's fields are placed for the ENP once, on real
 * Postgres. No database mocks.
 *
 * Skips unless LAND_FIELDS_TEST_DATABASE_URL names a loopback database whose name ends in
 * `_test`, and DATABASE_URL is that same database (the service uses the shared client). Keep
 * any password in the environment, not in this file. Fixture people are fake.
 */
import "@/test-support/signing-spec-env"

import { Readable } from "node:stream"
import { PDFDocument } from "pdf-lib"
import { Client } from "pg"

import type { SigningFieldInput, SigningScope } from "@repo/contracts"
import { certificateLayout, type CertificateLayout } from "@repo/notarial-pdf"

import {
	APPOINTMENT_DOCUMENTS_TABLE_SQL,
	APPOINTMENTS_SESSION_MODE_COLUMN,
	DROP_APPOINTMENT_DOCUMENTS_SQL,
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
} from "./qsign-pg-fixture-schema"
import type { QsignSigningService } from "./qsign-signing.service"

// The field save sizes the certificate page from the act's clause; the land act is the fixture.
jest.mock("@/common/notarial/qlegal-notarial-render-adapter", () => ({
	certificatePrefillForPlacement: async () => ({
		clause: "ACKNOWLEDGMENT_LAND",
		signerCount: 2,
		prefill: {},
	}),
}))

const testDatabaseUrl = process.env.LAND_FIELDS_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!/_test$/.test(parsed.pathname)) {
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
	email text NOT NULL,
	name text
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

type FieldRow = {
	id: string
	role: string
	type: string
	label: string | null
	quicksign_signer_id: string | null
	signer_user_id: string | null
	page: number
	x: number
	y: number
	width: number
	height: number
	rotation: number
}

const LAND = "ACKNOWLEDGMENT_LAND" as const
const CONTENT_PAGES = 2

suite("Contract Affecting Land certificate fields are placed once, on Postgres", () => {
	let client: Client
	let SigningService: typeof import("./qsign-signing.service").QsignSigningService | undefined
	let endPool: () => Promise<void> = async () => undefined
	let pdfBytes: Uint8Array

	beforeAll(async () => {
		const pdf = await PDFDocument.create()
		for (let page = 0; page < CONTENT_PAGES; page++) pdf.addPage([595, 842])
		pdfBytes = await pdf.save()
		if (!testDatabaseUrl) return
		assertLocalTestDatabase(testDatabaseUrl)
		const serviceUrl = process.env.DATABASE_URL
		if (!serviceUrl) throw new Error("DATABASE_URL is not set")
		assertLocalTestDatabase(serviceUrl)
		if (new URL(serviceUrl).pathname !== new URL(testDatabaseUrl).pathname) {
			throw new Error(
				"DATABASE_URL must be the same test database as LAND_FIELDS_TEST_DATABASE_URL"
			)
		}
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
	}, 30_000)

	afterAll(async () => {
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		await client.query(
			`TRUNCATE signing_audit_events, signing_document_fields, meeting_signature_requests,
				quicksign_signers, quicksign_projects, appointment_documents, appointments, file_objects, users
				CASCADE`
		)
		await client.query(
			`INSERT INTO users (id, email, name) VALUES
				('enp-1', 'enp@example.com', 'Elena Santos'),
				('principal-1', 'pedro@example.com', 'Pedro Santos'),
				('principal-2', 'maria@example.com', 'Maria Cruz'),
				('principal-3', 'juan@example.com', 'Juan Cruz'),
				('witness-1', 'ana@example.com', 'Ana Reyes'),
				('witness-2', 'liza@example.com', 'Liza Reyes')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1'), ('file-2')`)
		await client.query(
			`INSERT INTO quicksign_projects (id, enp_user_id, document_file_object_id, signing_provider)
			 VALUES ('project-1', 'enp-1', 'file-1', 'qsign')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, user_id) VALUES
				('notary-1', 'project-1', 'notary', 'enp@example.com', 'enp-1'),
				('signer-1', 'project-1', 'principal', 'pedro@example.com', 'principal-1'),
				('signer-2', 'project-1', 'principal', 'maria@example.com', 'principal-2'),
				('signer-w', 'project-1', 'witness', 'ana@example.com', 'witness-1')`
		)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode, status)
			 VALUES ('appt-1', 'enp-1', 'remote', 'scheduled')`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests
				(id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_provider)
			 VALUES
				('req-n', 'appt-1', 'file-2', 'enp-1', 'notary', 'qsign'),
				('req-1', 'appt-1', 'file-2', 'principal-1', 'principal', 'qsign'),
				('req-w', 'appt-1', 'file-2', 'witness-1', 'witness', 'qsign')`
		)
	})

	const quicksign: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
	const meeting: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-2",
	}

	function service(): QsignSigningService {
		if (!SigningService) throw new Error("Signing service was not loaded")
		const files = {
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from(pdfBytes)]) }),
		}
		return new SigningService(files as never)
	}

	type Internals = {
		loadDocument: (scope: SigningScope) => Promise<{
			enpUserId: string
			signers: Array<{ id: string; role: string; email: string | null; userId: string | null }>
		}>
		ensureLandCertificateFields: (input: {
			scope: SigningScope
			userId: string
			party: unknown
			contentPageCount: number
			certificatePageCount: number
			layout: CertificateLayout
			prefill: unknown
		}) => Promise<number>
	}

	async function place(scope: SigningScope, principals = 2): Promise<number> {
		const signing = service() as unknown as Internals
		const party = await signing.loadDocument(scope)
		const layout = certificateLayout(11, principals, LAND)
		return signing.ensureLandCertificateFields({
			scope,
			userId: "enp-1",
			party,
			contentPageCount: CONTENT_PAGES,
			certificatePageCount: layout.pageCount,
			layout,
			prefill: {
				signers: [],
				signedStamp: "",
				ipLocation: "",
				edstDetails: [],
				edstLabel: "",
				enbEntry: "",
				swornDate: "",
				notary: null,
				verifyBaseUrl: "https://verify.example",
				clauseFacts: { totalPages: 3, parcels: 1, signerCount: principals },
			},
		})
	}

	async function fields(scope: SigningScope): Promise<FieldRow[]> {
		const where =
			scope.kind === "quicksign"
				? ["quicksign_project_id = $1", [scope.quicksignProjectId]]
				: [
						"appointment_id = $1 AND document_file_object_id = $2",
						[scope.appointmentId, scope.documentFileObjectId],
					]
		const result = await client.query<FieldRow>(
			`SELECT id, role, type, label, quicksign_signer_id, signer_user_id, page, x, y, width, height, rotation
			 FROM signing_document_fields WHERE ${where[0] as string} ORDER BY role, type, y, x`,
			where[1] as string[]
		)
		return result.rows
	}

	function asInput(row: FieldRow): SigningFieldInput {
		return {
			role: row.role as SigningFieldInput["role"],
			type: row.type as SigningFieldInput["type"],
			quicksignSignerId: row.quicksign_signer_id,
			signerUserId: row.signer_user_id,
			label: row.label,
			page: row.page,
			x: row.x,
			y: row.y,
			width: row.width,
			height: row.height,
			rotation: row.rotation as SigningFieldInput["rotation"],
		}
	}

	it("places the four blank text fields for the ENP and a margin signature per principal and witness", async () => {
		expect(await place(quicksign)).toBe(7)
		const rows = await fields(quicksign)
		const text = rows.filter(row => row.type === "text")
		expect(text).toHaveLength(4)
		for (const row of text) {
			expect(row).toMatchObject({
				role: "notary",
				quicksign_signer_id: "notary-1",
				page: 3,
				rotation: 0,
			})
		}
		expect(text.map(row => row.label).sort()).toEqual([
			"Number of pages (figure)",
			"Number of pages (in words)",
			"Number of parcels (figure)",
			"Number of parcels (in words)",
		])
		const margin = rows.filter(row => row.type === "signature")
		// Principals first, then the witness. The ENP gets none.
		expect(margin.map(row => row.quicksign_signer_id)).toEqual(["signer-1", "signer-2", "signer-w"])
		expect(margin.map(row => row.role)).toEqual(["principal", "principal", "witness"])
		for (const row of margin) {
			expect(row).toMatchObject({ page: 3, rotation: 270 })
			expect(row.x + row.width).toBeLessThan(80)
			expect(row.height).toBeGreaterThan(row.width)
		}
		expect(margin[0]!.y).toBeLessThan(margin[2]!.y)
		const audits = await client.query<{ metadata: Record<string, unknown> }>(
			`SELECT metadata FROM signing_audit_events WHERE quicksign_project_id = 'project-1' AND event = 'field_placed'`
		)
		expect(audits.rows.map(row => row.metadata.autoPlaced).sort()).toEqual([
			"land:margin:signer-1",
			"land:margin:signer-2",
			"land:margin:signer-w",
			"land:pages_number",
			"land:pages_text",
			"land:parcels_number",
			"land:parcels_text",
		])
	})

	it("never duplicates, never moves back an edited field, never restores a removed one", async () => {
		await place(quicksign)
		expect(await place(quicksign)).toBe(0)
		const placed = await fields(quicksign)
		expect(placed).toHaveLength(7)
		// The ENP widens one blank's field, moves a margin signature and removes another blank's field.
		const [removed, widened, ...rest] = placed.filter(row => row.type === "text")
		const moved = placed.find(row => row.type === "signature")!
		const kept = placed.filter(row => row !== removed && row !== widened && row !== moved)
		await service().replaceSigningFields("enp-1", quicksign, [
			...kept.map(asInput),
			{ ...asInput(widened!), width: widened!.width + 30, height: widened!.height + 4 },
			{ ...asInput(moved), x: moved.x + 2, y: moved.y + 40 },
		])
		expect(rest.length).toBe(2)
		expect(await place(quicksign)).toBe(0)
		const after = await fields(quicksign)
		expect(after).toHaveLength(6)
		expect(after.filter(row => row.label === removed!.label)).toHaveLength(0)
		expect(after.find(row => row.label === widened!.label)!.width).toBeCloseTo(widened!.width + 30)
		const movedAfter = after.find(
			row => row.type === "signature" && row.quicksign_signer_id === moved.quicksign_signer_id
		)!
		expect(movedAfter.y).toBeCloseTo(moved.y + 40)
	})

	it("a principal or witness added later gets only their own margin signature", async () => {
		await place(quicksign)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, user_id)
			 VALUES ('signer-3', 'project-1', 'principal', 'juan@example.com', 'principal-3')`
		)
		expect(await place(quicksign, 3)).toBe(1)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, user_id)
			 VALUES ('signer-w2', 'project-1', 'witness', 'liza@example.com', 'witness-2')`
		)
		expect(await place(quicksign, 3)).toBe(1)
		const margin = (await fields(quicksign)).filter(row => row.type === "signature")
		expect(margin.map(row => [row.quicksign_signer_id, row.role])).toEqual([
			["signer-1", "principal"],
			["signer-2", "principal"],
			["signer-3", "principal"],
			["signer-w", "witness"],
			["signer-w2", "witness"],
		])
	})

	it("places nothing once a field is signed or the plot is sent", async () => {
		await client.query(
			`UPDATE quicksign_projects SET plot_completed_at = now() WHERE id = 'project-1'`
		)
		expect(await place(quicksign)).toBe(0)
		await client.query(
			`UPDATE quicksign_projects SET plot_completed_at = NULL WHERE id = 'project-1'`
		)
		await client.query(
			`INSERT INTO signing_document_fields
				(id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, signed_at)
			 VALUES ('signed-1', 'project-1', 'signer-1', 'principal', 'signature', 1, 10, 10, 50, 20, now())`
		)
		expect(await place(quicksign)).toBe(0)
		expect(await fields(quicksign)).toHaveLength(1)
	})

	it("binds a meeting's fields to the ENP's, each principal's and each witness's account", async () => {
		expect(await place(meeting, 1)).toBe(6)
		const rows = await fields(meeting)
		expect(
			rows.filter(row => row.type === "text").every(row => row.signer_user_id === "enp-1")
		).toBe(true)
		expect(
			rows.filter(row => row.type === "signature").map(row => [row.signer_user_id, row.role])
		).toEqual([
			["principal-1", "principal"],
			["witness-1", "witness"],
		])
		expect(await place(meeting, 1)).toBe(0)
	})
})
