import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Hand-built qsign Postgres specs do not run migrations. These fragments are the
 * columns those specs must keep in step with the live schema and the migrations
 * that introduced them.
 *
 * appointments.session_mode is `text NOT NULL` with no default, from
 * 20260503045149_harsh_pestilence. The live appointments column allows
 * remote | in_person | hybrid.
 *
 * qsign_document_access is the table complete() inserts through
 * createQsignDocumentAccess, from 20261115100000_qsign_document_access.
 * Table DEFAULTs (including now()) are the migration's. Specs must not write now().
 */

export const APPOINTMENTS_SESSION_MODE_COLUMN = "session_mode text NOT NULL"

/**
 * quicksign_projects.signing_mode, from schema.ts and
 * 20260618024917_magical_orphan. Text, NOT NULL, default `live`.
 * The migration writes DEFAULT before NOT NULL; Postgres treats that the same.
 */
export const QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN = "signing_mode text NOT NULL DEFAULT 'live'"

export const QUICKSIGN_PROJECTS_SIGNING_MODE_MIGRATION = "20260618024917_magical_orphan"

export const APPOINTMENTS_SESSION_MODES = ["remote", "in_person", "hybrid"] as const

export const APPOINTMENTS_SESSION_MODE_MIGRATION = "20260503045149_harsh_pestilence"

export const QSIGN_DOCUMENT_ACCESS_MIGRATION = "20261115100000_qsign_document_access"

/**
 * Drizzle inserts every column on the live table, including these, because they
 * have defaults. The seal path does not write qsign_document_access_events.
 */
export const QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION = "20261115500000_qsign_verifier_view_setting"

/** New seals are passwordless: password_hash may be null. */
export const QSIGN_DOCUMENT_ACCESS_PASSWORD_NULLABLE_MIGRATION =
	"20261213230000_qsign_document_access_password_hash_nullable"

/** Drop before quicksign_projects, file_objects and users. The access row references all three. */
export const DROP_QSIGN_DOCUMENT_ACCESS_SQL = "DROP TABLE IF EXISTS qsign_document_access CASCADE;"

/** Drop before appointments and file_objects. Meeting sign reads this table. */
export const DROP_APPOINTMENT_DOCUMENTS_SQL = "DROP TABLE IF EXISTS appointment_documents CASCADE;"

/** Columns read by assertFieldsConfirmed. Nullable, matching the live schema. */
export const APPOINTMENT_DOCUMENTS_TABLE_SQL = `CREATE TABLE appointment_documents (
	appointment_id text NOT NULL REFERENCES appointments (id) ON DELETE CASCADE,
	file_object_id text NOT NULL REFERENCES file_objects (id) ON DELETE RESTRICT,
	qsign_fields_secretary_edited_at timestamp,
	qsign_fields_secretary_edited_by text,
	qsign_fields_confirmed_at timestamp,
	qsign_fields_confirmed_by text,
	PRIMARY KEY (appointment_id, file_object_id)
);`

const REPO_ROOT = join(__dirname, "../../../../../../")

export function migrationSql(folder: string): string {
	return readFileSync(
		join(REPO_ROOT, "packages/db/src/migrations", folder, "migration.sql"),
		"utf8"
	)
}

function sqlStatements(source: string): string[] {
	return source
		.split("--> statement-breakpoint")
		.map(statement =>
			statement
				.split("\n")
				.filter(line => !line.trim().startsWith("--"))
				.join("\n")
				.trim()
		)
		.filter(statement => statement.length > 0)
}

function accessTableStatements(source: string): string[] {
	return sqlStatements(source).filter(
		statement =>
			statement.includes("qsign_document_access") &&
			!statement.includes("qsign_document_access_events")
	)
}

/**
 * The access table from 20261115100000, then the verifier-view columns from
 * 20261115500000, then password_hash nullable. Events stay out: no exercised path inserts them.
 */
export function qsignDocumentAccessCreateSql(sources?: {
	access?: string
	view?: string
	revisions?: string
	passwordNullable?: string
}): string {
	const created = accessTableStatements(
		sources?.access ?? migrationSql(QSIGN_DOCUMENT_ACCESS_MIGRATION)
	)
	const view = accessTableStatements(
		sources?.view ?? migrationSql(QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION)
	)
	if (created.length !== 5 || view.length !== 6) {
		throw new Error(
			`Expected 5 access statements and 6 verifier-view statements, found ${created.length} and ${view.length}`
		)
	}
	const revisions = qsignDocumentAccessRevisionStatements(
		sources?.revisions ?? migrationSql(QSIGN_NOTARIZED_REVISIONS_MIGRATION)
	)
	const passwordNullable = sqlStatements(
		sources?.passwordNullable ?? migrationSql(QSIGN_DOCUMENT_ACCESS_PASSWORD_NULLABLE_MIGRATION)
	)
	if (passwordNullable.length !== 1) {
		throw new Error(
			`Expected 1 password_hash nullable statement, found ${passwordNullable.length}`
		)
	}
	return [...created, ...view, ...revisions, ...passwordNullable].join("\n\n")
}

/** T-015: corrected copies (qsign_render_snapshots, revisions, the supersede chain). */
export const QSIGN_NOTARIZED_REVISIONS_MIGRATION = "20261127120000_qsign_notarized_revisions"

/**
 * T-015 columns on quicksign_projects, from 20261127120000_qsign_notarized_revisions. The seal
 * writes `original_notarized_file_object_id`, so a hand-built quicksign_projects that seals needs
 * them.
 */
export const QUICKSIGN_PROJECTS_REVISION_COLUMNS =
	"original_notarized_file_object_id text, current_revision_number integer NOT NULL DEFAULT 0, revised_at timestamp"

/**
 * The supersede-chain columns and indexes T-015 adds to qsign_document_access. Drizzle writes
 * every column of the live table, so a hand-built access table needs them too.
 */
function qsignDocumentAccessRevisionStatements(source: string): string[] {
	const statements = sqlStatements(source).filter(
		statement =>
			/^ALTER TABLE "qsign_document_access"/.test(statement) ||
			/ON "qsign_document_access" /.test(statement)
	)
	if (statements.length !== 3) {
		throw new Error(`Expected 3 T-015 access statements, found ${statements.length}`)
	}
	return statements
}

/**
 * The qsign_render_snapshots table from 20261127120000. A hand-built spec that seals with a
 * real builder writes one row per sealed version (inside a savepoint; a failure never fails the
 * seal).
 */
export function qsignRenderSnapshotsCreateSql(source?: string): string {
	const statements = sqlStatements(
		source ?? migrationSql(QSIGN_NOTARIZED_REVISIONS_MIGRATION)
	).filter(statement => statement.includes("qsign_render_snapshots"))
	if (statements.length !== 5) {
		throw new Error(`Expected 5 qsign_render_snapshots statements, found ${statements.length}`)
	}
	return statements.join("\n\n")
}

/** Column nullability inside one CREATE TABLE statement. `NOT NULL` or `PRIMARY KEY` counts. */
export function createTableColumnNotNull(sql: string, table: string): Map<string, boolean> {
	const marker = new RegExp(`CREATE TABLE(?: IF NOT EXISTS)? (?:"${table}"|${table})\\s*\\(`, "i")
	const found = marker.exec(sql)
	if (!found) throw new Error(`CREATE TABLE "${table}" was not found`)
	const open = found.index + found[0].length - 1
	let depth = 0
	let end = open
	for (let index = open; index < sql.length; index += 1) {
		const char = sql[index]
		if (char === "(") depth += 1
		else if (char === ")") {
			depth -= 1
			if (depth === 0) {
				end = index
				break
			}
		}
	}
	const body = sql.slice(open + 1, end)
	const columns = new Map<string, boolean>()
	for (const part of splitSqlComma(body)) {
		const trimmed = part.trim()
		const match = trimmed.match(/^(?:"([a-z0-9_]+)"|([a-z0-9_]+))\s+([\s\S]*)$/i)
		const name = match?.[1] ?? match?.[2]
		const rest = match?.[3]
		if (!name || !rest || /^(constraint|primary|unique|check|foreign)$/i.test(name)) continue
		columns.set(name, /\bNOT NULL\b/i.test(rest) || /\bPRIMARY KEY\b/i.test(rest))
	}
	return columns
}

/**
 * A hand-built quicksign_projects CREATE must keep signing_mode aligned with
 * schema.ts and 20260618024917_magical_orphan: text, NOT NULL, default live.
 * The shared fragment may still be unexpanded in the spec source.
 */
export function assertQuicksignProjectsSigningMode(fixtureSql: string): void {
	const expanded = fixtureSql.replaceAll(
		"${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN}",
		QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN
	)
	const definition = createTableColumnClause(expanded, "quicksign_projects", "signing_mode")
	const problems: string[] = []
	if (!definition) {
		problems.push('signing_mode is missing from CREATE TABLE "quicksign_projects"')
	} else {
		if (!/\btext\b/i.test(definition)) problems.push("signing_mode type drifted: expected text")
		if (!/\bNOT NULL\b/i.test(definition)) {
			problems.push("signing_mode nullability drifted: expected NOT NULL")
		}
		if (!/DEFAULT\s+'live'/i.test(definition)) {
			problems.push("signing_mode default drifted: expected 'live'")
		}
	}
	if (problems.length > 0) throw new Error(problems.join("\n"))
}

function createTableColumnClause(sql: string, table: string, column: string): string | null {
	const marker = new RegExp(`CREATE TABLE(?: IF NOT EXISTS)? (?:"${table}"|${table})\\s*\\(`, "i")
	const found = marker.exec(sql)
	if (!found) return null
	const open = found.index + found[0].length - 1
	let depth = 0
	let end = open
	for (let index = open; index < sql.length; index += 1) {
		const char = sql[index]
		if (char === "(") depth += 1
		else if (char === ")") {
			depth -= 1
			if (depth === 0) {
				end = index
				break
			}
		}
	}
	for (const part of splitSqlComma(sql.slice(open + 1, end))) {
		const trimmed = part.trim().replace(/,$/, "")
		const match = trimmed.match(/^(?:"([a-z0-9_]+)"|([a-z0-9_]+))\s+[\s\S]*$/i)
		const name = match?.[1] ?? match?.[2]
		if (name === column) return trimmed
	}
	return null
}

export function assertColumnNullability(input: {
	createSql: string
	table: string
	columns: readonly { sqlName: string; schemaNotNull: boolean }[]
}): void {
	const parsed = createTableColumnNotNull(input.createSql, input.table)
	// Expand migrations may DROP NOT NULL after CREATE; treat those as nullable.
	const dropNotNull = new RegExp(
		`ALTER TABLE\\s+"?${input.table}"?\\s+ALTER COLUMN\\s+"?([a-z0-9_]+)"?\\s+DROP NOT NULL`,
		"gi"
	)
	for (const match of input.createSql.matchAll(dropNotNull)) {
		const column = match[1]
		if (column) parsed.set(column, false)
	}
	const problems: string[] = []
	for (const column of input.columns) {
		const migrationNotNull = parsed.get(column.sqlName)
		if (migrationNotNull === undefined) {
			problems.push(`${column.sqlName} is missing from CREATE TABLE "${input.table}"`)
		} else if (migrationNotNull !== column.schemaNotNull) {
			problems.push(
				`${column.sqlName} nullability drifted: migration is ${migrationNotNull ? "NOT NULL" : "nullable"}, schema.ts is ${column.schemaNotNull ? "NOT NULL" : "nullable"}`
			)
		}
	}
	if (problems.length > 0) throw new Error(problems.join("\n"))
}

function splitSqlComma(body: string): string[] {
	const parts: string[] = []
	let depth = 0
	let start = 0
	for (let index = 0; index < body.length; index += 1) {
		const char = body[index]
		if (char === "(") depth += 1
		else if (char === ")") depth -= 1
		else if (char === "," && depth === 0) {
			parts.push(body.slice(start, index))
			start = index + 1
		}
	}
	parts.push(body.slice(start))
	return parts
}

export const QSIGN_SIGNER_EMAIL_REASSIGN_MIGRATION = "20261117120000_qsign_signer_email_reassign"
export const SIGNING_SEAL_FAILED_EVENT_MIGRATION = "20261118230000_signing_seal_failed_event"

/**
 * quicksign_signers invite / revocation columns from QUA-711 and
 * 20261117120000_qsign_signer_email_reassign. Only the reassign specs need them;
 * every other hand-built fixture predates the columns and never selects them.
 * access_generation carries the migration's NOT NULL DEFAULT 1 so a seeded row
 * starts on generation 1, exactly as a migrated row does.
 */
export const QUICKSIGN_SIGNERS_INVITE_COLUMNS = [
	"access_generation integer NOT NULL DEFAULT 1",
	"invite_token_hash text",
	"invite_token_issued_at timestamp",
].join(",\n\t")

/**
 * The live `signing_audit_events_event_chk` values, so a fixture that recreates the
 * constraint admits exactly what schema.ts does — including `signer_email_corrected`.
 */
export const SIGNING_AUDIT_EVENTS_EVENTS = [
	"field_placed",
	"field_signed",
	"field_cleared",
	"fields_batch_signed",
	"assent_accepted",
	"declined",
	"completed",
	"notarized",
	"sealed",
	"fields_confirmed",
	"seal_failed",
	"signer_email_corrected",
	"revision_published",
	"revision_discarded",
	"superseded",
] as const

export const SIGNING_AUDIT_EVENTS_EVENT_CHECK = `event IN (${SIGNING_AUDIT_EVENTS_EVENTS.map(
	event => `'${event}'`
).join(", ")})`

export const REGISTRY_ACTS_MIGRATION = "20260503183000_e7_registry_acts"

/**
 * Columns the live schema selects that no migration file adds. Drizzle's
 * `select()` from `registryActs` names every one of them.
 */
const REGISTRY_ACTS_SCHEMA_ONLY = [
	'"entry_number" text',
	"\"completion_status\" text DEFAULT 'completed' NOT NULL",
	'"incomplete_reason" text',
	'"incomplete_circumstances" text',
	'"void_request_reason" text',
	'"void_requested_at" timestamp',
	'"void_requested_by_user_id" text',
	'"void_reason" text',
] as const

type RegistryColumn = { name: string; definition: string }

function migrationSqlFiles(): string[] {
	const root = join(REPO_ROOT, "packages/db/src/migrations")
	const files: string[] = []
	const walk = (dir: string) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, entry.name)
			if (entry.isDirectory()) {
				if (entry.name === "repair") continue
				walk(path)
			} else if (entry.name.endsWith(".sql")) files.push(path)
		}
	}
	walk(root)
	return files.sort()
}

function registryColumnName(definition: string): string | null {
	return definition.trim().match(/^"([a-z0-9_]+)"/i)?.[1] ?? null
}

/** CREATE TABLE plus later ADD COLUMN / SET DEFAULT / SET NOT NULL, then the schema-only columns. No foreign keys. */
export function registryActsCreateSql(): string {
	const columns: RegistryColumn[] = []
	const index = new Map<string, number>()
	const add = (definition: string) => {
		const name = registryColumnName(definition)
		if (!name || index.has(name)) return
		index.set(name, columns.length)
		columns.push({ name, definition: definition.trim().replace(/,$/, "") })
	}
	for (const file of migrationSqlFiles()) {
		const source = readFileSync(file, "utf8")
		if (source.includes('CREATE TABLE "registry_acts"')) {
			for (const [name, notNull] of createTableColumnNotNull(source, "registry_acts")) {
				const definition = columnDefinition(source, "registry_acts", name, notNull)
				if (definition) add(definition)
			}
		}
		for (const match of source.matchAll(
			/ALTER TABLE "registry_acts" ADD COLUMN IF NOT EXISTS ("[a-z0-9_]+" [^;]+);/gi
		)) {
			add(match[1]!)
		}
		for (const match of source.matchAll(
			/ALTER TABLE "registry_acts" ALTER COLUMN "([a-z0-9_]+)" SET DEFAULT ([^;]+);/gi
		)) {
			const at = index.get(match[1]!)
			const column = at === undefined ? undefined : columns[at]
			if (!column || /\bDEFAULT\b/i.test(column.definition)) continue
			const fallback = match[2]!.trim()
			column.definition = /\bNOT NULL\b/i.test(column.definition)
				? column.definition.replace(/\s+NOT NULL\b/i, ` DEFAULT ${fallback} NOT NULL`)
				: `${column.definition} DEFAULT ${fallback}`
		}
		for (const match of source.matchAll(
			/ALTER TABLE "registry_acts" ALTER COLUMN "([a-z0-9_]+)" SET NOT NULL/gi
		)) {
			const at = index.get(match[1]!)
			const column = at === undefined ? undefined : columns[at]
			if (column && !/\bNOT NULL\b/i.test(column.definition)) {
				column.definition = `${column.definition} NOT NULL`
			}
		}
	}
	for (const definition of REGISTRY_ACTS_SCHEMA_ONLY) add(definition)
	if (columns.length === 0) throw new Error("registry_acts migrations produced no columns")
	return `CREATE TABLE "registry_acts" (\n${columns.map(column => `\t${column.definition}`).join(",\n")}\n);`
}

function columnDefinition(
	sql: string,
	table: string,
	name: string,
	notNull: boolean
): string | null {
	const columns = createTableColumnNotNull(sql, table)
	if (!columns.has(name)) return null
	const marker = new RegExp(`CREATE TABLE(?: IF NOT EXISTS)? "${table}"\\s*\\(`, "i")
	const found = marker.exec(sql)
	if (!found) return null
	const open = found.index + found[0].length - 1
	let depth = 0
	let end = open
	for (let index = open; index < sql.length; index += 1) {
		const char = sql[index]
		if (char === "(") depth += 1
		else if (char === ")") {
			depth -= 1
			if (depth === 0) {
				end = index
				break
			}
		}
	}
	for (const part of splitSqlComma(sql.slice(open + 1, end))) {
		const trimmed = part.trim().replace(/,$/, "")
		if (trimmed.startsWith(`"${name}"`)) {
			const definition = trimmed.replace(/\bREFERENCES\b[\s\S]*$/i, "").trim()
			return notNull && !/\bNOT NULL\b/i.test(definition) ? `${definition} NOT NULL` : definition
		}
	}
	return null
}
