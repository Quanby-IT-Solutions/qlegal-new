/**
 * QUA-695: the eight registry_acts columns that schema.ts selects and no earlier
 * migration SQL created. Skips unless QUA695_TEST_DATABASE_URL (and, for the
 * db:push no-op, QUA695_PUSH_DATABASE_URL) is a loopback database whose name
 * ends in _test. Never a shared, staging, or qlegal_local database.
 */
import { Logger } from "@nestjs/common"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "pg"

import { QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN } from "../../qsign-signing/qsign-pg-fixture-schema"
import { AWAITING_NOTARIZATION_REASON } from "./registry-act-populate-guard"

const migrateUrl = process.env.QUA695_TEST_DATABASE_URL
const pushUrl = process.env.QUA695_PUSH_DATABASE_URL
const migrateSuite = migrateUrl ? describe : describe.skip
const pushSuite = pushUrl ? describe : describe.skip

const MIGRATION_PATH = join(
	__dirname,
	"../../../../../../../packages/db/src/migrations/20261116000000_registry_acts_missing_columns/migration.sql"
)
const FK_NAME = "registry_acts_void_requested_by_user_id_users_id_fkey"
const INDEXES = [
	"registry_acts_entry_number_idx",
	"registry_acts_completion_status_idx",
	"registry_acts_void_requested_at_idx",
] as const
const EXECUTED_AT = new Date("2026-11-01T00:00:00.000Z")
const STORAGE_EXPIRES_AT = new Date("2027-01-30T00:00:00.000Z")

function assertThrowawayDatabase(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	const name = parsed.pathname.replace(/^\/+/, "")
	if (name === "qlegal_local" || !name.endsWith("_test")) {
		throw new Error(`Refusing non-throwaway database ${parsed.pathname}`)
	}
}

function migrationStatements(): string[] {
	return readFileSync(MIGRATION_PATH, "utf8")
		.split("--> statement-breakpoint")
		.map(statement => statement.trim())
		.filter(statement => statement.length > 0)
}

async function applyMigration(client: Client) {
	for (const statement of migrationStatements()) {
		await client.query(statement)
	}
}

async function columnFacts(client: Client) {
	const result = await client.query<{
		column_name: string
		data_type: string
		is_nullable: string
		column_default: string | null
	}>(
		`SELECT column_name, data_type, is_nullable, column_default
		 FROM information_schema.columns
		 WHERE table_schema = 'public' AND table_name = 'registry_acts'
		   AND column_name = ANY($1::text[])
		 ORDER BY column_name`,
		[
			[
				"entry_number",
				"completion_status",
				"incomplete_reason",
				"incomplete_circumstances",
				"void_request_reason",
				"void_requested_at",
				"void_requested_by_user_id",
				"void_reason",
			],
		]
	)
	return result.rows
}

async function constraintFacts(client: Client) {
	const result = await client.query<{ name: string; definition: string }>(
		`SELECT constraint_row.conname AS name, pg_get_constraintdef(constraint_row.oid) AS definition
		 FROM pg_constraint AS constraint_row
		 WHERE constraint_row.conrelid = 'public.registry_acts'::regclass
		 ORDER BY 1, 2`
	)
	return result.rows
}

async function indexFacts(client: Client) {
	const result = await client.query<{ name: string; definition: string }>(
		`SELECT indexname AS name, indexdef AS definition
		 FROM pg_indexes
		 WHERE schemaname = 'public' AND tablename = 'registry_acts'
		 ORDER BY 1`
	)
	return result.rows
}

describe("QUA-695 migration sql", () => {
	it("does not call now()", () => {
		expect(readFileSync(MIGRATION_PATH, "utf8").toLowerCase()).not.toMatch(/\bnow\s*\(/)
	})
})

migrateSuite("QUA-695 registry_acts columns on a migration-shaped table", () => {
	let client: Client

	beforeAll(async () => {
		if (!migrateUrl) return
		assertThrowawayDatabase(migrateUrl)
		client = new Client({ connectionString: migrateUrl })
		await client.connect()
		await client.query("DROP TABLE IF EXISTS document_review_request_files CASCADE")
		await client.query("DROP TABLE IF EXISTS client_profiles CASCADE")
		await client.query("DROP TABLE IF EXISTS enp_profiles CASCADE")
		await client.query("DROP TABLE IF EXISTS quicksign_signers CASCADE")
		await client.query("DROP TABLE IF EXISTS quicksign_projects CASCADE")
		await client.query("DROP TABLE IF EXISTS registry_acts CASCADE")
		await client.query("DROP TABLE IF EXISTS file_objects CASCADE")
		await client.query("DROP TABLE IF EXISTS users CASCADE")
		await client.query(
			`CREATE TABLE users (
				id text PRIMARY KEY,
				name text,
				email text NOT NULL
			)`
		)
		await client.query(
			`CREATE TABLE registry_acts (
				id text PRIMARY KEY,
				enp_user_id text NOT NULL REFERENCES users (id),
				appointment_id text,
				act_number text NOT NULL,
				act_type text NOT NULL,
				title text NOT NULL,
				parties jsonb NOT NULL,
				executed_at timestamp NOT NULL,
				document_url text,
				book_no text,
				page_no text,
				fee_php integer,
				fee_remarks text,
				description text,
				sc_status text NOT NULL DEFAULT 'draft',
				sc_submitted_at timestamp,
				sc_synced_at timestamp,
				sc_rejection_reason text,
				sc_external_ref text,
				sc_environment text,
				sc_upload_status text,
				sc_upload_error text,
				sc_uploaded_at timestamp,
				sc_uploaded_file_keys text[],
				void_request_attachment_file_id text,
				storage_expires_at timestamp NOT NULL,
				created_at timestamp NOT NULL,
				updated_at timestamp NOT NULL
			)`
		)
		await client.query(
			`INSERT INTO users (id, name, email) VALUES ('enp-1', 'Elena Cruz', 'enp@example.com')`
		)
		await client.query(
			`INSERT INTO registry_acts (
				id, enp_user_id, act_number, act_type, title, parties, executed_at,
				storage_expires_at, description, created_at, updated_at
			) VALUES (
				'act-1', 'enp-1', 'act-1', 'acknowledgment', 'Special Power of Attorney',
				'[]'::jsonb, $1, $2, 'qlegal-file:file-1', $1, $1
			)`,
			[EXECUTED_AT, STORAGE_EXPIRES_AT]
		)
	})

	afterAll(async () => {
		await client?.end()
	})

	it("adds the eight columns, backfill, foreign key and three indexes", async () => {
		await applyMigration(client)
		const columns = await columnFacts(client)
		expect(columns).toEqual([
			{
				column_name: "completion_status",
				data_type: "text",
				is_nullable: "NO",
				column_default: "'completed'::text",
			},
			{
				column_name: "entry_number",
				data_type: "text",
				is_nullable: "YES",
				column_default: null,
			},
			{
				column_name: "incomplete_circumstances",
				data_type: "text",
				is_nullable: "YES",
				column_default: null,
			},
			{
				column_name: "incomplete_reason",
				data_type: "text",
				is_nullable: "YES",
				column_default: null,
			},
			{
				column_name: "void_reason",
				data_type: "text",
				is_nullable: "YES",
				column_default: null,
			},
			{
				column_name: "void_request_reason",
				data_type: "text",
				is_nullable: "YES",
				column_default: null,
			},
			{
				column_name: "void_requested_at",
				data_type: "timestamp without time zone",
				is_nullable: "YES",
				column_default: null,
			},
			{
				column_name: "void_requested_by_user_id",
				data_type: "text",
				is_nullable: "YES",
				column_default: null,
			},
		])
		const filled = await client.query<{ completion_status: string }>(
			`SELECT completion_status FROM registry_acts WHERE id = 'act-1'`
		)
		expect(filled.rows[0]?.completion_status).toBe("completed")
		const constraints = await constraintFacts(client)
		expect(constraints.filter(row => row.name === FK_NAME)).toEqual([
			{
				name: FK_NAME,
				definition:
					"FOREIGN KEY (void_requested_by_user_id) REFERENCES users(id) ON DELETE SET NULL",
			},
		])
		const indexes = await indexFacts(client)
		for (const name of INDEXES) {
			expect(indexes.filter(row => row.name === name)).toHaveLength(1)
		}
	})

	it("applies a second time without duplicating columns, constraints or indexes", async () => {
		const before = {
			columns: await columnFacts(client),
			constraints: await constraintFacts(client),
			indexes: await indexFacts(client),
		}
		await applyMigration(client)
		expect(await columnFacts(client)).toEqual(before.columns)
		expect(await constraintFacts(client)).toEqual(before.constraints)
		expect(await indexFacts(client)).toEqual(before.indexes)
		expect(before.constraints.filter(row => row.name === FK_NAME)).toHaveLength(1)
		for (const name of INDEXES) {
			expect(before.indexes.filter(row => row.name === name)).toHaveLength(1)
		}
	})

	it("completes the ENB act through the seal path without the missing-column warning", async () => {
		await client.query(
			`UPDATE registry_acts
			 SET completion_status = 'incomplete',
			     incomplete_reason = $1,
			     document_url = NULL
			 WHERE id = 'act-1'`,
			[AWAITING_NOTARIZATION_REASON]
		)
		await client.query(`CREATE TABLE file_objects (id text PRIMARY KEY)`)
		await client.query(
			`CREATE TABLE quicksign_projects (
				id text PRIMARY KEY,
				enp_user_id text NOT NULL,
				document_file_object_id text NOT NULL,
				title text,
				description text,
				${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN}
			)`
		)
		await client.query(
			`CREATE TABLE quicksign_signers (
				id text PRIMARY KEY,
				project_id text NOT NULL,
				first_name text NOT NULL,
				last_name text NOT NULL,
				email text NOT NULL,
				role text NOT NULL DEFAULT 'principal',
				sequence_order integer NOT NULL DEFAULT 1,
				user_id text,
				signed_at timestamp,
				created_at timestamp NOT NULL,
				updated_at timestamp NOT NULL
			)`
		)
		await client.query(
			`CREATE TABLE enp_profiles (
				user_id text PRIMARY KEY,
				prefix text,
				first_name text NOT NULL,
				last_name text NOT NULL,
				suffix text,
				directory_base_fee_php integer NOT NULL DEFAULT 500,
				home_street text,
				barangay text,
				city_province text
			)`
		)
		await client.query(
			`CREATE TABLE client_profiles (
				user_id text PRIMARY KEY,
				home_street text,
				barangay text,
				city_province text
			)`
		)
		await client.query(
			`CREATE TABLE document_review_request_files (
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
			)`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO quicksign_projects (id, enp_user_id, document_file_object_id, title, description)
			 VALUES ('project-1', 'enp-1', 'file-1', 'Special Power of Attorney', NULL)`
		)
		await client.query(
			`INSERT INTO quicksign_signers (
				id, project_id, first_name, last_name, email, role, sequence_order, created_at, updated_at
			) VALUES ('signer-1', 'project-1', 'Ada', 'Lovelace', 'ada@example.com', 'principal', 1, $1, $1)`,
			[EXECUTED_AT]
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, first_name, last_name)
			 VALUES ('enp-1', 'Elena', 'Cruz')`
		)

		process.env.DATABASE_URL = migrateUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua695-registry-acts-columns-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		const { db } = await import("@/common/database/database.client")
		const { QsignNotarizeSealService } =
			await import("@/modules/v1/qsign-signing/qsign-notarize-seal.service")
		const signedAt = new Date("2026-11-14T02:00:00.000Z")
		const warn = jest.spyOn(Logger.prototype, "warn")
		const seal = new QsignNotarizeSealService({} as never, undefined as never, null, {} as never)
		await (
			seal as unknown as {
				completeRegistryAct: (
					tx: typeof db,
					project: {
						id: string
						enpUserId: string
						documentFileObjectId: string
						title: string
						status: string
						signingProvider: string | null
						notarizedFileObjectId: string | null
						sealedAt: Date | null
						appointmentId: string | null
					},
					signedAt: Date
				) => Promise<void>
			}
		).completeRegistryAct(
			db,
			{
				id: "project-1",
				enpUserId: "enp-1",
				documentFileObjectId: "file-1",
				title: "Special Power of Attorney",
				status: "completed",
				signingProvider: "qsign",
				notarizedFileObjectId: "sealed-1",
				sealedAt: signedAt,
				appointmentId: null,
			},
			signedAt
		)
		const warned = warn.mock.calls.some(args =>
			args.some(
				arg => typeof arg === "string" && arg.includes("could not complete its ENB act now")
			)
		)
		warn.mockRestore()
		expect(warned).toBe(false)
		const act = await client.query<{ completion_status: string; incomplete_reason: string | null }>(
			`SELECT completion_status, incomplete_reason FROM registry_acts WHERE id = 'act-1'`
		)
		expect(act.rows[0]).toEqual({ completion_status: "completed", incomplete_reason: null })
		const { dbPool } = await import("@/common/database/database.client")
		await dbPool.end()
	})
})

pushSuite("QUA-695 migration is a no-op on a db:push database", () => {
	let client: Client

	beforeAll(async () => {
		if (!pushUrl) return
		assertThrowawayDatabase(pushUrl)
		client = new Client({ connectionString: pushUrl })
		await client.connect()
	})

	afterAll(async () => {
		await client?.end()
	})

	it("does not change registry_acts columns, defaults, constraints, indexes or rows", async () => {
		const before = {
			columns: await columnFacts(client),
			constraints: await constraintFacts(client),
			indexes: await indexFacts(client),
			checksum: (
				await client.query<{ sum: string }>(
					`SELECT md5(coalesce(string_agg(registry_acts::text, '' ORDER BY id), '')) AS sum FROM registry_acts`
				)
			).rows[0]?.sum,
		}
		await applyMigration(client)
		const after = {
			columns: await columnFacts(client),
			constraints: await constraintFacts(client),
			indexes: await indexFacts(client),
			checksum: (
				await client.query<{ sum: string }>(
					`SELECT md5(coalesce(string_agg(registry_acts::text, '' ORDER BY id), '')) AS sum FROM registry_acts`
				)
			).rows[0]?.sum,
		}
		expect(after.columns).toEqual(before.columns)
		expect(after.constraints).toEqual(before.constraints)
		expect(after.indexes).toEqual(before.indexes)
		expect(after.checksum).toBe(before.checksum)
		expect(after.constraints.filter(row => row.name === FK_NAME)).toHaveLength(1)
		for (const name of INDEXES) {
			expect(after.indexes.filter(row => row.name === name)).toHaveLength(1)
		}
	})
})
