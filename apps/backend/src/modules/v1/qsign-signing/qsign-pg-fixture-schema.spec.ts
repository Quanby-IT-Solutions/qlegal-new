import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	APPOINTMENT_DOCUMENTS_TABLE_SQL,
	APPOINTMENTS_SESSION_MODE_COLUMN,
	APPOINTMENTS_SESSION_MODE_MIGRATION,
	APPOINTMENTS_SESSION_MODES,
	assertColumnNullability,
	assertQuicksignProjectsSigningMode,
	createTableColumnNotNull,
	DROP_APPOINTMENT_DOCUMENTS_SQL,
	DROP_QSIGN_DOCUMENT_ACCESS_SQL,
	migrationSql,
	QSIGN_DOCUMENT_ACCESS_MIGRATION,
	QSIGN_DOCUMENT_ACCESS_PASSWORD_NULLABLE_MIGRATION,
	QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION,
	QSIGN_NOTARIZED_REVISIONS_MIGRATION,
	QSIGN_SIGNER_EMAIL_REASSIGN_MIGRATION,
	qsignDocumentAccessCreateSql,
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
	QUICKSIGN_PROJECTS_SIGNING_MODE_MIGRATION,
	QUICKSIGN_SIGNERS_INVITE_COLUMNS,
	registryActsCreateSql,
	SIGNING_AUDIT_EVENTS_EVENT_CHECK,
	SIGNING_AUDIT_EVENTS_EVENTS,
	SIGNING_SEAL_FAILED_EVENT_MIGRATION,
} from "./qsign-pg-fixture-schema"

const T015_EVENTS = new Set<string>(["revision_published", "revision_discarded", "superseded"])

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

/** Hand-built quicksign_projects tables. Pushed-schema suites are not in this list. */
const SIGNING_MODE_FIXTURES = [
	"qsign-signing.terminal.postgres.spec.ts",
	"qsign-signing.linked-decline.postgres.spec.ts",
	"qsign-signing.sign-all.postgres.spec.ts",
	"qsign-signing.meeting-sync.postgres.spec.ts",
	"qsign-signing.turn.postgres.spec.ts",
	"qsign-signing.sign.concurrency.spec.ts",
	"qsign-signing.replace.concurrency.spec.ts",
	"qsign-signing.fallback-stamp.postgres.spec.ts",
	"qsign-notarize-seal.postgres.spec.ts",
	"../registry/lib/registry-acts-missing-columns.postgres.spec.ts",
] as const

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

function sqlName(propertyText: string): string {
	const match = propertyText.match(/"([a-z0-9_]+)"/)
	if (!match?.[1]) throw new Error(`no column name in ${propertyText}`)
	return match[1]
}

const ACCESS_REQUIRED = [
	["verificationCode", true],
	["notarizedFileObjectId", true],
	["primaryQuicksignProjectId", true],
	["appointmentId", false],
	["documentFileObjectId", false],
	["enpUserId", true],
	["sha256", true],
	["passwordHash", false],
	["passwordCiphertext", false],
	["sealedAt", true],
	["createdAt", true],
] as const

function schemaTableBlock(schema: string, exportName: string): string {
	const start = schema.indexOf(`export const ${exportName} = createTable(`)
	const next = schema.indexOf("\nexport const ", start + 1)
	if (start < 0 || next < 0) throw new Error(`${exportName} was not found in schema.ts`)
	return schema.slice(start, next)
}

function columnFromSchema(block: string, wanted: string) {
	const names = [...block.matchAll(/^\t\t([A-Za-z]+):/gm)].map(match => match[1]!)
	for (const name of names) {
		const text = property(block, name)
		if (sqlName(text) !== wanted) continue
		return {
			sqlName: wanted,
			schemaNotNull: text.includes(".notNull()") || text.includes(".primaryKey()"),
		}
	}
	throw new Error(`${wanted} was not found in the schema block`)
}

/** Every column the seal fixture added for the completion select, checked against schema.ts. */
function assertWidenedFixture(schema: string, fixtureSql: string) {
	const tables: { exportName: string; table: string; only?: readonly string[] }[] = [
		{ exportName: "enpProfiles", table: "enp_profiles" },
		{ exportName: "clientProfiles", table: "client_profiles" },
		{ exportName: "documentReviewRequestFiles", table: "document_review_request_files" },
		{
			exportName: "quicksignSigners",
			table: "quicksign_signers",
			only: ["first_name", "last_name", "sequence_order"],
		},
		{ exportName: "quicksignProjects", table: "quicksign_projects", only: ["description"] },
	]
	for (const entry of tables) {
		const block = schemaTableBlock(schema, entry.exportName)
		const declared = [...createTableColumnNotNull(fixtureSql, entry.table).keys()]
		const wanted = entry.only ?? declared
		assertColumnNullability({
			createSql: fixtureSql,
			table: entry.table,
			columns: wanted.map(name => columnFromSchema(block, name)),
		})
	}
}

function accessNullabilityColumns(schemaBlock: string) {
	return ACCESS_REQUIRED.map(([name, notNull]) => {
		const text = property(schemaBlock, name)
		if (text.includes(".notNull()") !== notNull) {
			throw new Error(`${name} schema nullability no longer matches the guard list`)
		}
		return { sqlName: sqlName(text), schemaNotNull: notNull }
	})
}

describe("qsign Postgres fixture schema drift", () => {
	// Normalize CRLF so Windows checkouts still match LF needles in the helpers.
	const schema = readFileSync(SCHEMA_PATH, "utf8").replace(/\r\n/g, "\n")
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
		const revisionsMigration = migrationSql(QSIGN_NOTARIZED_REVISIONS_MIGRATION)
		const passwordNullableMigration = migrationSql(
			QSIGN_DOCUMENT_ACCESS_PASSWORD_NULLABLE_MIGRATION
		)
		for (const statement of accessDdl.split("\n\n")) {
			const inBase = accessMigration.includes(statement)
			const inView = viewMigration.includes(statement)
			// T-015: the supersede-chain columns and indexes.
			const inRevisions = revisionsMigration.includes(statement)
			const inPasswordNullable = passwordNullableMigration.includes(statement)
			expect(inBase || inView || inRevisions || inPasswordNullable).toBe(true)
		}
		expect(accessDdl).toContain(
			'ALTER TABLE "qsign_document_access" ALTER COLUMN "password_hash" DROP NOT NULL'
		)
		expect(property(access, "verifierViewMode")).toContain(".notNull()")
		expect(property(access, "verifierViewMode")).toContain('.default("always")')

		assertColumnNullability({
			createSql: accessDdl,
			table: "qsign_document_access",
			columns: accessNullabilityColumns(access),
		})
		for (const [name, notNull] of ACCESS_REQUIRED) {
			const column = property(access, name)
			expect(column.includes(".notNull()")).toBe(notNull)
		}
		expect(access).toContain('uniqueIndex("qsign_document_access_verification_code_uidx")')
		expect(access).toContain('uniqueIndex("qsign_document_access_notarized_file_uidx")')
		expect(DROP_QSIGN_DOCUMENT_ACCESS_SQL).toBe(
			"DROP TABLE IF EXISTS qsign_document_access CASCADE;"
		)
	})

	it("fails when sha256 NOT NULL is dropped inside the existing document-access migration", () => {
		const mutated = accessMigration.replace('"sha256" text NOT NULL', '"sha256" text')
		expect(mutated).not.toContain('"sha256" text NOT NULL')
		expect(() =>
			assertColumnNullability({
				createSql: mutated,
				table: "qsign_document_access",
				columns: accessNullabilityColumns(access),
			})
		).toThrow(/sha256 nullability drifted/)
	})

	it("rejects a document-access migration that drops or duplicates a statement", () => {
		const withoutIndex = accessMigration.replace(
			/CREATE UNIQUE INDEX IF NOT EXISTS "qsign_document_access_notarized_file_uidx"[\s\S]*?;/,
			""
		)
		expect(() => qsignDocumentAccessCreateSql({ access: withoutIndex })).toThrow(/found 4 and 6/)
		const extra = `${accessMigration}\n--> statement-breakpoint\nCREATE INDEX IF NOT EXISTS "qsign_document_access_enp_user_id_idx" ON "qsign_document_access" ("enp_user_id");`
		expect(() => qsignDocumentAccessCreateSql({ access: extra })).toThrow(/found 6 and 6/)
	})

	it("registry_acts fixture columns match the live schema nullability", () => {
		const start = schema.indexOf('export const registryActs = createTable(\n\t"registry_acts"')
		const next = schema.indexOf("\nexport const ", start + 1)
		expect(start).toBeGreaterThanOrEqual(0)
		const block = schema.slice(start, next)
		const names = [...block.matchAll(/^\t\t([A-Za-z]+):/gm)].map(match => match[1]!)
		expect(names.length).toBeGreaterThan(10)
		const ddl = registryActsCreateSql()
		assertColumnNullability({
			createSql: ddl,
			table: "registry_acts",
			columns: names.map(name => {
				const text = property(block, name)
				return {
					sqlName: sqlName(text),
					schemaNotNull: text.includes(".notNull()") || text.includes(".primaryKey()"),
				}
			}),
		})
		expect(ddl).toContain("\"completion_status\" text DEFAULT 'completed' NOT NULL")
		expect(readFileSync(join(SPEC_DIR, SEAL_SPEC), "utf8").replace(/\r\n/g, "\n")).toContain("${registryActsCreateSql()}")
	})

	it("widened seal fixture columns match schema.ts nullability", () => {
		assertWidenedFixture(schema, readFileSync(join(SPEC_DIR, SEAL_SPEC), "utf8").replace(/\r\n/g, "\n"))
	})

	it("fails when enp_profiles.first_name loses NOT NULL in the seal fixture", () => {
		const fixture = readFileSync(join(SPEC_DIR, SEAL_SPEC), "utf8")
			.replace(/\r\n/g, "\n")
			.replace(
				"prefix text,\n\tfirst_name text NOT NULL,\n\tlast_name text NOT NULL,",
				"prefix text,\n\tfirst_name text,\n\tlast_name text NOT NULL,"
			)
		expect(() => assertWidenedFixture(schema, fixture)).toThrow(/first_name nullability drifted/)
	})

	it("quicksign_projects.signing_mode stays text NOT NULL default live, in schema and the migration", () => {
		const block = schemaTableBlock(schema, "quicksignProjects")
		const column = property(block, "signingMode")
		expect(column).toContain('t.text("signing_mode")')
		expect(column).toContain(".notNull()")
		expect(column).toContain('.default("live")')
		expect(migrationSql(QUICKSIGN_PROJECTS_SIGNING_MODE_MIGRATION)).toContain(
			`ALTER TABLE "quicksign_projects" ADD COLUMN IF NOT EXISTS "signing_mode" text DEFAULT 'live' NOT NULL;`
		)
		expect(QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN).toBe("signing_mode text NOT NULL DEFAULT 'live'")
	})

	it("the QUA-711 invite columns match schema.ts and the migration that adds them", () => {
		const block = schemaTableBlock(schema, "quicksignSigners")
		expect(property(block, "accessGeneration")).toContain('t.integer("access_generation")')
		expect(property(block, "accessGeneration")).toContain(".notNull()")
		expect(property(block, "accessGeneration")).toContain(".default(1)")
		expect(property(block, "inviteTokenHash")).toContain('t.text("invite_token_hash")')
		expect(property(block, "inviteTokenIssuedAt")).toContain(
			't.timestamp("invite_token_issued_at")'
		)

		const sql = migrationSql(QSIGN_SIGNER_EMAIL_REASSIGN_MIGRATION)
		expect(sql).toContain(`ADD COLUMN IF NOT EXISTS "access_generation" integer NOT NULL DEFAULT 1`)
		expect(sql).toContain(`ADD COLUMN IF NOT EXISTS "invite_token_hash" text`)
		expect(sql).toContain(`ADD COLUMN IF NOT EXISTS "invite_token_issued_at" timestamp`)

		// The fixture fragment keeps the migration's nullability and default.
		expect(QUICKSIGN_SIGNERS_INVITE_COLUMNS).toContain(
			"access_generation integer NOT NULL DEFAULT 1"
		)
		expect(QUICKSIGN_SIGNERS_INVITE_COLUMNS).toContain("invite_token_hash text")
		expect(QUICKSIGN_SIGNERS_INVITE_COLUMNS).toContain("invite_token_issued_at timestamp")
	})

	it("the audit-event fixture check admits exactly the live event list, including the QUA-711 one", () => {
		const block = schemaTableBlock(schema, "signingAuditEvents")
		for (const event of SIGNING_AUDIT_EVENTS_EVENTS) {
			expect(block).toContain(`"${event}"`)
			expect(SIGNING_AUDIT_EVENTS_EVENT_CHECK).toContain(`'${event}'`)
			// T-015 re-creates the check with its three events; older ones are in both.
			if (!T015_EVENTS.has(event)) {
				expect(migrationSql(SIGNING_SEAL_FAILED_EVENT_MIGRATION)).toContain(`'${event}'`)
			}
			expect(migrationSql(QSIGN_NOTARIZED_REVISIONS_MIGRATION)).toContain(`'${event}'`)
		}
		// The live check constraint and the fixture list the same number of values.
		const live = block.match(/signing_audit_events_event_chk[\s\S]*?\)\n/)?.[0] ?? ""
		expect(live).toContain("signer_email_corrected")
		expect(live).toContain("seal_failed")
		expect(migrationSql(QSIGN_SIGNER_EMAIL_REASSIGN_MIGRATION)).toContain(
			"'signer_email_corrected'"
		)
		expect(live.match(/'/g)?.length).toBe(SIGNING_AUDIT_EVENTS_EVENTS.length * 2)
	})

	it("every listed quicksign_projects fixture uses the signing_mode fragment", () => {
		expect(SIGNING_MODE_FIXTURES).toHaveLength(10)
		for (const file of SIGNING_MODE_FIXTURES) {
			const source = readFileSync(join(SPEC_DIR, file), "utf8").replace(/\r\n/g, "\n")
			expect(source).toContain("${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN}")
			expect(() => assertQuicksignProjectsSigningMode(source)).not.toThrow()
		}
	})

	it("fails when a listed fixture drops signing_mode or changes its type, nullability, or default", () => {
		const source = readFileSync(join(SPEC_DIR, "qsign-signing.terminal.postgres.spec.ts"), "utf8").replace(/\r\n/g, "\n")
		const missing = source.replace(/\$\{QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN\},?\n/, "")
		expect(missing).not.toContain("${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN}")
		expect(() => assertQuicksignProjectsSigningMode(missing)).toThrow(/signing_mode is missing/)
		const drifted = source.replace(
			"${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN}",
			"signing_mode integer DEFAULT 'pending'"
		)
		expect(() => assertQuicksignProjectsSigningMode(drifted)).toThrow(
			/signing_mode (type|nullability|default) drifted/
		)
	})

	it("every listed appointments fixture uses the column and seeds a real mode", () => {
		for (const file of APPOINTMENT_SPECS) {
			const source = readFileSync(join(SPEC_DIR, file), "utf8").replace(/\r\n/g, "\n")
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
			const source = readFileSync(join(SPEC_DIR, file), "utf8").replace(/\r\n/g, "\n")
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
		const source = readFileSync(join(SPEC_DIR, SEAL_SPEC), "utf8").replace(/\r\n/g, "\n")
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
