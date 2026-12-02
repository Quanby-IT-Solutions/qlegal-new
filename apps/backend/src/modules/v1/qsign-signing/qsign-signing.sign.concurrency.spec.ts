/**
 * Real Postgres proof that a signer write of signature_value / signed_at takes
 * the same parent-row lock as replaceSigningFields.
 *
 * Skips unless SIGNING_REPLACE_TEST_DATABASE_URL is a loopback database named
 * qlegal_qua522 and DATABASE_URL is that same database. The service loads
 * inside the suite. Keep the password in the environment, not in this file.
 * The lock log is written only when QUA502_WRITE_LOCK_ARTIFACT=1.
 *
 * The failing variant skips the lock (test-only) and delays replace after its
 * signed check. The passing variant delays the signer while that lock is held.
 * Uninstrumented trials use neither delay.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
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

const testDatabaseUrl = process.env.SIGNING_REPLACE_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip
const UNINSTRUMENTED_TRIALS = Number(process.env.QUA502_UNINSTRUMENTED_TRIALS ?? "20")
const GAP_MS = 700
const SIGNATURE = "Ada Lovelace"

const lines: string[] = []

type SigningApi = {
	replaceSigningFields(
		userId: string,
		scope: SigningScope,
		fields: SigningFieldInput[]
	): Promise<unknown>
	signSigningField(
		userId: string,
		input: {
			scope: SigningScope
			fieldId: string
			signatureType: "typed"
			signatureValue: string
		},
		options?: { skipScopeLock?: boolean }
	): Promise<{ signed: boolean }>
}

type SetSigningGaps = (gaps: {
	replace?: (() => Promise<void>) | null
	write?: (() => Promise<void>) | null
}) => void

function log(line: string) {
	lines.push(line)
	console.log(line)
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
	appointment_id text,
	signing_provider text,
	${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN},
	status text,
	doconchain_project_uuid text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	role text NOT NULL,
	email text NOT NULL,
	user_id text,
	signed_at timestamp
);

CREATE TABLE meeting_signature_requests (
	id text PRIMARY KEY,
	appointment_id text NOT NULL REFERENCES appointments (id) ON DELETE CASCADE,
	document_file_object_id text NOT NULL REFERENCES file_objects (id) ON DELETE CASCADE,
	signer_user_id text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	signer_role text NOT NULL,
	signing_order integer NOT NULL DEFAULT 1,
	signing_provider text,
	status text,
	scheduled_at timestamp,
	signed_at timestamp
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

suite("sign field lock vs replace on Postgres", () => {
	let client: Client
	let pdfBytes: Uint8Array
	let SigningService: (new (files: never) => SigningApi) | undefined
	let setGaps: SetSigningGaps | undefined
	let endPool: () => Promise<void> = async () => undefined
	let phase = "idle"

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qua502-signing-lock-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const serviceUrl = process.env.DATABASE_URL
		if (!serviceUrl) throw new Error("DATABASE_URL is not set")
		assertLocalTestDatabase(serviceUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service"))
			.QsignSigningService as unknown as new (files: never) => SigningApi
		setGaps = (await import("./qsign-signing.lock")).setSigningGapsForTest as SetSigningGaps
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email) VALUES ('enp-1', 'enp@example.com'), ('principal-1', 'ada@example.com')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
		await client.query(
			`INSERT INTO quicksign_projects (id, enp_user_id, document_file_object_id, signing_provider)
			 VALUES ('project-1', 'enp-1', 'file-1', 'qsign')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email)
			 VALUES ('signer-1', 'project-1', 'principal', 'ada@example.com')`
		)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode) VALUES ('appt-1', 'enp-1', 'in_person')`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests
				(id, appointment_id, document_file_object_id, signer_user_id, signer_role, signing_provider, status)
			 VALUES ('req-1', 'appt-1', 'file-1', 'principal-1', 'principal', 'qsign', 'pending')`
		)
		const pdf = await PDFDocument.create()
		pdf.addPage([612, 792])
		pdfBytes = await pdf.save()
	}, 30_000)

	afterAll(async () => {
		if (process.env.QUA502_WRITE_LOCK_ARTIFACT === "1") {
			const artifact = join(process.cwd(), "../../scripts/qua502/artifacts/lock-concurrency.txt")
			mkdirSync(join(artifact, ".."), { recursive: true })
			writeFileSync(artifact, `${lines.join("\n")}\n`)
		}
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		phase = "idle"
		setGaps?.({ replace: null, write: null })
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM signing_document_fields")
		await client.query(
			`INSERT INTO signing_audit_events (
				quicksign_project_id, appointment_id, document_file_object_id,
				actor_user_id, event, assent_version_id, metadata, created_at
			) VALUES
				('project-1', NULL, NULL, 'principal-1', 'assent_accepted', 'policy-v3', '{}'::jsonb, '2020-01-01'),
				(NULL, 'appt-1', 'file-1', 'principal-1', 'assent_accepted', 'policy-v3', '{}'::jsonb, '2020-01-01')`
		)
	})

	function service() {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from(pdfBytes)]) }),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		return new SigningService(files as never)
	}

	function replacement(scope: SigningScope): SigningFieldInput {
		return {
			role: "principal",
			type: "signature",
			quicksignSignerId: scope.kind === "quicksign" ? "signer-1" : null,
			signerUserId: scope.kind === "meeting" ? "principal-1" : null,
			label: "Replacement",
			page: 1,
			x: 72,
			y: 140,
			width: 160,
			height: 40,
			rotation: 0,
		}
	}

	async function seedField(scope: SigningScope) {
		if (scope.kind === "quicksign") {
			await client.query(
				`INSERT INTO signing_document_fields (
					id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height, rotation, label
				) VALUES ('field-keep', 'project-1', 'signer-1', 'principal', 'signature', 1, 72, 140, 160, 40, 0, 'Keep')`
			)
			return
		}
		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height, rotation, label
			) VALUES (
				'field-keep', 'appt-1', 'file-1', 'principal-1', 'principal', 'signature', 1, 72, 140, 160, 40, 0, 'Keep'
			)`
		)
	}

	function signInput(scope: SigningScope) {
		return {
			scope,
			fieldId: "field-keep",
			signatureType: "typed" as const,
			signatureValue: SIGNATURE,
		}
	}

	async function readSignature() {
		const rows = await client.query<{
			id: string
			signature_value: string | null
			signed: boolean
		}>(
			`SELECT id, signature_value, signed_at IS NOT NULL AS signed
			 FROM signing_document_fields WHERE id = 'field-keep'`
		)
		return rows.rows[0] ?? null
	}

	function sleepGap(name: string) {
		return async () => {
			phase = name
			await new Promise(resolve => setTimeout(resolve, GAP_MS))
		}
	}

	async function waitPhase(name: string) {
		const started = Date.now()
		while (phase !== name) {
			if (Date.now() - started > 5_000) throw new Error(`timed out waiting for ${name}`)
			await new Promise(resolve => setTimeout(resolve, 20))
		}
	}

	const quicksignScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
	const meetingScope: SigningScope = {
		kind: "meeting",
		appointmentId: "appt-1",
		documentFileObjectId: "file-1",
	}

	async function wipedWithoutLock(scope: SigningScope) {
		await seedField(scope)
		phase = "idle"
		setGaps?.({ replace: sleepGap("replace-gap"), write: null })
		const signing = service()
		const replacePromise = signing.replaceSigningFields("enp-1", scope, [replacement(scope)])
		await waitPhase("replace-gap")
		const signPromise = signing.signSigningField("principal-1", signInput(scope), {
			skipScopeLock: true,
		})
		const [replaced, signed] = await Promise.allSettled([replacePromise, signPromise])
		const row = await readSignature()
		const wiped = signed.status === "fulfilled" && row?.signature_value !== SIGNATURE
		log(
			`QUA502_TRIAL mode=injected lock=off scope=${scope.kind} sign=${signed.status} replace=${replaced.status} kept=${row?.signature_value ?? "gone"} wiped=${wiped}`
		)
		return { wiped, signed, replaced, row }
	}

	async function keptWithLock(scope: SigningScope) {
		await seedField(scope)
		phase = "idle"
		setGaps?.({ replace: null, write: sleepGap("write-gap") })
		const signing = service()
		const signPromise = signing.signSigningField("principal-1", signInput(scope))
		await waitPhase("write-gap")
		const replacePromise = signing.replaceSigningFields("enp-1", scope, [replacement(scope)])
		const [signed, replaced] = await Promise.allSettled([signPromise, replacePromise])
		const row = await readSignature()
		const kept = signed.status === "fulfilled" && row?.signature_value === SIGNATURE && row.signed
		log(
			`QUA502_TRIAL mode=injected lock=on scope=${scope.kind} sign=${signed.status} replace=${replaced.status} kept=${row?.signature_value ?? "gone"} survives=${kept}`
		)
		return { kept, signed, replaced, row }
	}

	async function uninstrumented(scope: SigningScope, skipScopeLock: boolean) {
		let wipes = 0
		let kept = 0
		let replaceWon = 0
		for (let trial = 1; trial <= UNINSTRUMENTED_TRIALS; trial += 1) {
			await client.query("DELETE FROM signing_audit_events")
			await client.query("DELETE FROM signing_document_fields")
			await seedField(scope)
			setGaps?.({ replace: null, write: null })
			const signing = service()
			const [signed, replaced] = await Promise.allSettled([
				signing.signSigningField(
					"principal-1",
					signInput(scope),
					skipScopeLock ? { skipScopeLock: true } : undefined
				),
				signing.replaceSigningFields("enp-1", scope, [replacement(scope)]),
			])
			const row = await readSignature()
			const signOk = signed.status === "fulfilled"
			const wiped = signOk && row?.signature_value !== SIGNATURE
			if (wiped) wipes += 1
			else if (signOk && row?.signature_value === SIGNATURE) kept += 1
			else replaceWon += 1
			log(
				`QUA502_TRIAL mode=uninstrumented lock=${skipScopeLock ? "off" : "on"} scope=${scope.kind} trial=${trial} sign=${signed.status} replace=${replaced.status} kept=${row?.signature_value ?? "gone"}`
			)
		}
		log(
			`QUA502_RESULT mode=uninstrumented lock=${skipScopeLock ? "off" : "on"} scope=${scope.kind} trials=${UNINSTRUMENTED_TRIALS} wipes=${wipes} kept=${kept} replaceWon=${replaceWon}`
		)
		return { wipes, kept, replaceWon }
	}

	it("quicksign scope, injected gap wipes a signature written without the lock", async () => {
		const result = await wipedWithoutLock(quicksignScope)
		expect(result.signed.status).toBe("fulfilled")
		expect(result.replaced.status).toBe("fulfilled")
		expect(result.wiped).toBe(true)
		log("QUA502_RESULT mode=injected lock=off scope=quicksign wiped=1")
	}, 20_000)

	it("meeting scope, injected gap wipes a signature written without the lock", async () => {
		const result = await wipedWithoutLock(meetingScope)
		expect(result.signed.status).toBe("fulfilled")
		expect(result.replaced.status).toBe("fulfilled")
		expect(result.wiped).toBe(true)
		log("QUA502_RESULT mode=injected lock=off scope=meeting wiped=1")
	}, 20_000)

	it("quicksign scope, injected gap keeps a signature written under the lock", async () => {
		const result = await keptWithLock(quicksignScope)
		expect(result.signed.status).toBe("fulfilled")
		expect(result.replaced.status).toBe("rejected")
		expect(result.kept).toBe(true)
		log("QUA502_RESULT mode=injected lock=on scope=quicksign wiped=0")
	}, 20_000)

	it("meeting scope, injected gap keeps a signature written under the lock", async () => {
		const result = await keptWithLock(meetingScope)
		expect(result.signed.status).toBe("fulfilled")
		expect(result.replaced.status).toBe("rejected")
		expect(result.kept).toBe(true)
		log("QUA502_RESULT mode=injected lock=on scope=meeting wiped=0")
	}, 20_000)

	it("quicksign scope, uninstrumented locked trials do not wipe a completed sign", async () => {
		const result = await uninstrumented(quicksignScope, false)
		expect(result.wipes).toBe(0)
	}, 60_000)

	it("meeting scope, uninstrumented locked trials do not wipe a completed sign", async () => {
		const result = await uninstrumented(meetingScope, false)
		expect(result.wipes).toBe(0)
	}, 60_000)

	it("quicksign scope, uninstrumented unlocked trials are logged", async () => {
		const result = await uninstrumented(quicksignScope, true)
		expect(result.wipes + result.kept + result.replaceWon).toBe(UNINSTRUMENTED_TRIALS)
	}, 60_000)

	it("meeting scope, uninstrumented unlocked trials are logged", async () => {
		const result = await uninstrumented(meetingScope, true)
		expect(result.wipes + result.kept + result.replaceWon).toBe(UNINSTRUMENTED_TRIALS)
	}, 60_000)
})
