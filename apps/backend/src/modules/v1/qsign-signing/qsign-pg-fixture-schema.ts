import { readFileSync } from "node:fs"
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

export const APPOINTMENTS_SESSION_MODES = ["remote", "in_person", "hybrid"] as const

export const APPOINTMENTS_SESSION_MODE_MIGRATION = "20260503045149_harsh_pestilence"

export const QSIGN_DOCUMENT_ACCESS_MIGRATION = "20261115100000_qsign_document_access"

/**
 * Drizzle inserts every column on the live table, including these, because they
 * have defaults. The seal path does not write qsign_document_access_events.
 */
export const QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION = "20261115500000_qsign_verifier_view_setting"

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
 * 20261115500000. Events stay out: no exercised path inserts them.
 */
export function qsignDocumentAccessCreateSql(): string {
	const created = accessTableStatements(migrationSql(QSIGN_DOCUMENT_ACCESS_MIGRATION))
	const view = accessTableStatements(migrationSql(QSIGN_DOCUMENT_ACCESS_VIEW_MIGRATION))
	if (created.length !== 5 || view.length !== 6) {
		throw new Error(
			`Expected 5 access statements and 6 verifier-view statements, found ${created.length} and ${view.length}`
		)
	}
	return [...created, ...view].join("\n\n")
}
