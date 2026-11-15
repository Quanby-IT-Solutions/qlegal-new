import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	APPOINTMENT_DOCUMENTS_TABLE_SQL,
	APPOINTMENTS_SESSION_MODE_COLUMN,
	APPOINTMENTS_SESSION_MODE_MIGRATION,
	APPOINTMENTS_SESSION_MODES,
	DROP_APPOINTMENT_DOCUMENTS_SQL,
	DROP_QSIGN_DOCUMENT_ACCESS_SQL,
	migrationSql,
	QSIGN_DOCUMENT_ACCESS_MIGRATION,
	QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION,
	qsignDocumentAccessCreateSql,
} from "./qsign-pg-fixture-schema"

const SPEC_DIR = __dirname
const SCHEMA_PATH = join(__dirname, "../../../../../../packages/db/src/schema.ts")

/** Specs whose hand-built appointments table was missing session_mode. */
const APPOINTMENT_SPECS = [
	"qsign-signing.sign-all.postgres.spec.ts",
	"qsign-signing.turn.postgres.spec.ts",
	"qsign-signing.terminal.postgres.spec.ts",
	"qsign-signing.fallback-stamp.postgres.spec.ts",
	"qsign-signing.sign.concurrency.spec.ts",
	"qsign-signing.replace.concurrency.spec.ts",
	"qsign-signing.linked-decline.postgres.spec.ts",
] as const

/** Meeting paths call assertFieldsConfirmed, which reads appointment_documents. */
const MEETING_SPECS = [
	"qsign-signing.sign-all.postgres.spec.ts",
	"qsign-signing.turn.postgres.spec.ts",
	"qsign-signing.terminal.postgres.spec.ts",
	"qsign-signing.fallback-stamp.postgres.spec.ts",
	"qsign-signing.sign.concurrency.spec.ts",
	"qsign-signing.replace.concurrency.spec.ts",
] as const

const SEAL_SPEC = "qsign-notarize-seal.postgres.spec.ts"

function appointmentsBlock(schema: string): string {
	const start = schema.indexOf("export const appointments = createTable(")
	const next = schema.indexOf("\nexport const ", start + 1)
	if (start < 0 || next < 0) throw new Error("appointments table was not found in schema.ts")
	return schema.slice(start, next)
}

function documentAccessBlock(schema: string): string {
	const start = schema.indexOf(
		'export const qsignDocumentAccess = createTable(\n\t"qsign_document_access"'
	)
	const next = schema.indexOf("\nexport const ", start + 1)
	if (start < 0 || next < 0) throw new Error("qsignDocumentAccess was not found in schema.ts")
	return schema.slice(start, next)
}

function property(block: string, name: string): string {
	const match = block.match(new RegExp(`${name}:[\\s\\S]*?\\),`))
	if (!match) throw new Error(`${name} was not found`)
	return match[0]
}

describe("qsign Postgres fixture schema drift", () => {
	const schema = readFileSync(SCHEMA_PATH, "utf8")
	const appointments = appointmentsBlock(schema)
	const access = documentAccessBlock(schema)
	const sessionMigration = migrationSql(APPOINTMENTS_SESSION_MODE_MIGRATION)
	const accessMigration = migrationSql(QSIGN_DOCUMENT_ACCESS_MIGRATION)
	const accessDdl = qsignDocumentAccessCreateSql()

	it("appointments.session_mode stays text NOT NULL with no default, and the three live values", () => {
		const column = property(appointments, "sessionMode")
		expect(column).toContain('t.text("session_mode")')
		expect(column).toContain(".notNull()")
		expect(column).not.toContain(".default(")
		for (const mode of APPOINTMENTS_SESSION_MODES) {
			expect(column).toContain(`"${mode}"`)
		}
		const migrationLine = sessionMigration
			.split("\n")
			.map(line => line.trim())
			.find(line => line.startsWith('"session_mode"'))
		expect(migrationLine).toBe('"session_mode" text NOT NULL,')
		expect(APPOINTMENTS_SESSION_MODE_COLUMN).toBe("session_mode text NOT NULL")
	})

	it("the document-access fixture is the 20261115100000 table and its indexes, and matches the live columns", () => {
		expect(accessDdl).not.toContain("qsign_document_access_events")
		expect(accessDdl).toContain('CREATE TABLE IF NOT EXISTS "qsign_document_access"')
		expect(accessDdl).toContain("qsign_document_access_verification_code_uidx")
		expect(accessDdl).toContain("qsign_document_access_notarized_file_uidx")
		expect(accessDdl).toContain('REFERENCES "file_objects"("id") ON DELETE CASCADE')
		expect(accessDdl).toContain('REFERENCES "quicksign_projects"("id") ON DELETE CASCADE')
		expect(accessDdl).toContain('REFERENCES "users"("id") ON DELETE RESTRICT')
		expect(accessDdl).toContain("\"verifier_view_mode\" text DEFAULT 'always' NOT NULL")
		const viewMigration = migrationSql(QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION)
		for (const statement of accessDdl.split("\n\n")) {
			const inBase = accessMigration.includes(statement)
			const inView = viewMigration.includes(statement)
			expect(inBase || inView).toBe(true)
		}
		expect(property(access, "verifierViewMode")).toContain(".notNull()")
		expect(property(access, "verifierViewMode")).toContain('.default("always")')

		const required = [
			["verificationCode", true],
			["notarizedFileObjectId", true],
			["primaryQuicksignProjectId", true],
			["appointmentId", false],
			["documentFileObjectId", false],
			["enpUserId", true],
			["sha256", true],
			["passwordHash", true],
			["passwordCiphertext", false],
			["sealedAt", true],
			["createdAt", true],
		] as const
		for (const [name, notNull] of required) {
			const column = property(access, name)
			expect(column.includes(".notNull()")).toBe(notNull)
		}
		expect(access).toContain('uniqueIndex("qsign_document_access_verification_code_uidx")')
		expect(access).toContain('uniqueIndex("qsign_document_access_notarized_file_uidx")')
		expect(DROP_QSIGN_DOCUMENT_ACCESS_SQL).toBe(
			"DROP TABLE IF EXISTS qsign_document_access CASCADE;"
		)
	})

	it("every listed appointments fixture uses the column and seeds a real mode", () => {
		for (const file of APPOINTMENT_SPECS) {
			const source = readFileSync(join(SPEC_DIR, file), "utf8")
			expect(source).toContain("${APPOINTMENTS_SESSION_MODE_COLUMN}")
			const inserts = source.match(/INSERT INTO appointments[\s\S]*?`/g) ?? []
			expect(inserts.length).toBeGreaterThan(0)
			for (const insert of inserts) {
				expect(insert).toContain("session_mode")
				expect(insert).not.toMatch(/\bnow\(\)/i)
				const modes = insert.match(/'(remote|in_person|hybrid)'/g) ?? []
				expect(modes.length).toBeGreaterThan(0)
			}
		}
	})

	it("meeting fixtures include appointment_documents before signing reads it", () => {
		const documents = schema.slice(
			schema.indexOf("export const appointmentDocuments = createTable("),
			schema.indexOf("// DOCUMENT REVIEW REQUESTS")
		)
		for (const name of [
			"qsignFieldsSecretaryEditedAt",
			"qsignFieldsSecretaryEditedBy",
			"qsignFieldsConfirmedAt",
			"qsignFieldsConfirmedBy",
		]) {
			expect(property(documents, name)).not.toContain(".notNull()")
		}
		expect(APPOINTMENT_DOCUMENTS_TABLE_SQL).toContain("qsign_fields_secretary_edited_at timestamp")
		expect(APPOINTMENT_DOCUMENTS_TABLE_SQL).toContain("qsign_fields_confirmed_by text")
		expect(DROP_APPOINTMENT_DOCUMENTS_SQL).toBe(
			"DROP TABLE IF EXISTS appointment_documents CASCADE;"
		)
		for (const file of MEETING_SPECS) {
			const source = readFileSync(join(SPEC_DIR, file), "utf8")
			const drop = source.indexOf("${DROP_APPOINTMENT_DOCUMENTS_SQL}")
			const appointments = source.indexOf("DROP TABLE IF EXISTS appointments")
			const files = source.indexOf("DROP TABLE IF EXISTS file_objects")
			const create = source.indexOf("${APPOINTMENT_DOCUMENTS_TABLE_SQL}")
			const appointmentsCreate = source.indexOf("CREATE TABLE appointments")
			expect(drop).toBeGreaterThanOrEqual(0)
			expect(drop).toBeLessThan(appointments)
			expect(drop).toBeLessThan(files)
			expect(create).toBeGreaterThan(appointmentsCreate)
		}
	})

	it("the seal fixture drops qsign_document_access before its parent tables and creates the migrated table", () => {
		const source = readFileSync(join(SPEC_DIR, SEAL_SPEC), "utf8")
		const drop = source.indexOf("${DROP_QSIGN_DOCUMENT_ACCESS_SQL}")
		const projects = source.indexOf("DROP TABLE IF EXISTS quicksign_projects")
		const files = source.indexOf("DROP TABLE IF EXISTS file_objects")
		const users = source.indexOf("DROP TABLE IF EXISTS users")
		const create = source.indexOf("${qsignDocumentAccessCreateSql()}")
		expect(drop).toBeGreaterThanOrEqual(0)
		expect(drop).toBeLessThan(projects)
		expect(drop).toBeLessThan(files)
		expect(drop).toBeLessThan(users)
		expect(create).toBeGreaterThan(users)
	})
})
