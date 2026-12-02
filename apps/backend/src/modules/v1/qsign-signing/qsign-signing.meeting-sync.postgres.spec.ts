/**
 * When a signer completes on a QuickSign project that is linked to a meeting, the matching
 * meeting_signature_requests row must be marked signed in the same transaction. Otherwise
 * assertNotaryLast still sees the principal as pending and the ENP gets 409 NOTARY_SIGNS_LAST.
 *
 * The inverse (QUA-657): a meeting-scope Complete stamps the linked project's QuickSign signer
 * through quicksign_signers.user_id, in the same transaction, so the ceremony opened from the
 * ENP review card's "Sign as notary" is not stuck on "Waiting for signers". Never by email.
 *
 * Skips unless MEETSYNC_TEST_DATABASE_URL is a loopback database named qlegal_meetsync and
 * DATABASE_URL is that same database. Keep the password in the environment, not in this file.
 */
import { Readable } from "node:stream"
import { Client } from "pg"

import type { SigningScope } from "@repo/contracts"

import { QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN } from "./qsign-pg-fixture-schema"
import { withPriorAssent } from "./qsign-signing.assent-test-support"

const testDatabaseUrl = process.env.MEETSYNC_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip

type OrpcFailure = {
	code?: string
	message?: string
	data?: { code?: string; waitingFor?: string[] }
}

type SigningApi = {
	signSigningField(
		userId: string,
		input: {
			scope: SigningScope
			fieldId: string
			signatureType: "typed"
			signatureValue: string
		}
	): Promise<unknown>
	completeSigning(
		userId: string,
		sessionId: string | null,
		input: {
			scope: SigningScope
			assentVersionId?: string
			p12Base64?: string
			passphrase?: string
		}
	): Promise<{ signedAt: string; role: string }>
}

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_meetsync") {
		throw new Error(`Refusing non-test database ${parsed.pathname}`)
	}
}

async function failureOf(run: () => Promise<unknown>): Promise<OrpcFailure> {
	try {
		await run()
	} catch (error) {
		return error as OrpcFailure
	}
	throw new Error("Expected the call to be rejected")
}

const SCHEMA_SQL = `
DROP TABLE IF EXISTS audit_events CASCADE;
DROP TABLE IF EXISTS livekit_participant_sessions CASCADE;
DROP TABLE IF EXISTS ceremony_commit_log CASCADE;
DROP TABLE IF EXISTS document_review_request_files CASCADE;
DROP TABLE IF EXISTS document_review_requests CASCADE;
DROP TABLE IF EXISTS signing_audit_events CASCADE;
DROP TABLE IF EXISTS signing_document_fields CASCADE;
DROP TABLE IF EXISTS meeting_signature_requests CASCADE;
DROP TABLE IF EXISTS quicksign_signers CASCADE;
DROP TABLE IF EXISTS quicksign_projects CASCADE;
DROP TABLE IF EXISTS appointment_documents CASCADE;
DROP TABLE IF EXISTS appointments CASCADE;
DROP TABLE IF EXISTS file_objects CASCADE;
DROP TABLE IF EXISTS client_profiles CASCADE;
DROP TABLE IF EXISTS enp_profiles CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL, name text);
CREATE TABLE client_profiles (user_id text PRIMARY KEY, first_name text NOT NULL, last_name text NOT NULL);
CREATE TABLE enp_profiles (
	user_id text PRIMARY KEY,
	prefix text,
	first_name text,
	last_name text,
	suffix text
);
CREATE TABLE file_objects (id text PRIMARY KEY);
CREATE TABLE appointments (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	session_mode text,
	status text,
	decline_reason text,
	updated_at timestamp
);
CREATE TABLE appointment_documents (
	appointment_id text NOT NULL REFERENCES appointments (id) ON DELETE CASCADE,
	file_object_id text NOT NULL REFERENCES file_objects (id) ON DELETE RESTRICT,
	qsign_fields_secretary_edited_at timestamp,
	qsign_fields_secretary_edited_by text,
	qsign_fields_confirmed_at timestamp,
	qsign_fields_confirmed_by text,
	PRIMARY KEY (appointment_id, file_object_id)
);
CREATE TABLE quicksign_projects (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	document_file_object_id text NOT NULL REFERENCES file_objects (id),
	appointment_id text,
	signing_provider text,
	${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN},
	status text,
	cancel_reason text,
	doconchain_project_uuid text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	sealed_at timestamp,
	notarized_pdf_sha256 text,
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	role text NOT NULL,
	email text NOT NULL,
	user_id text REFERENCES users (id) ON DELETE SET NULL,
	signed_at timestamp,
	updated_at timestamp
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
	signed_at timestamp,
	updated_at timestamp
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
	updated_at timestamp NOT NULL DEFAULT now()
);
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
	created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE document_review_requests (
	id text PRIMARY KEY,
	status text,
	active_quicksign_project_id text,
	decline_reason text,
	approved_path text,
	updated_at timestamp
);
CREATE TABLE document_review_request_files (review_request_id text, quicksign_project_id text);
-- T-012: a meeting-scope sign reads the signer's session_location_verify row from here.
CREATE TABLE audit_events (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	actor_user_id text,
	sub_org_id text,
	event_type text NOT NULL,
	target_table text,
	target_id text,
	payload jsonb,
	occurred_at timestamp NOT NULL DEFAULT now()
);
-- T-012: a REN/hybrid meeting-scope sign needs the ENP in the call (assertNotaryPresent).
CREATE TABLE livekit_participant_sessions (
	id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	appointment_id text NOT NULL,
	participant_role text,
	participant_user_id text,
	open boolean NOT NULL DEFAULT true
);
`

const linkedScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-linked" }
const freeScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-free" }
const meetingScope: SigningScope = {
	kind: "meeting",
	appointmentId: "appt-1",
	documentFileObjectId: "file-1",
}

suite("QSIGN linked meeting request sync on Postgres", () => {
	let client: Client
	let SigningService: (new (files: never, ...rest: unknown[]) => SigningApi) | undefined
	let setKeystore: ((fn: (() => Promise<void>) | null) => void) | undefined
	let endPool: () => Promise<void> = async () => undefined

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qsign-meetsync-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		setKeystore = (await import("./qsign-signing.enp")).setOpenValidEnpKeystoreForTest
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email, name) VALUES
				('enp-1', 'enp@example.com', 'Notary Account'),
				('principal-1', 'ada@example.com', 'Ada Lovelace'),
				('juan', 'juan@example.com', 'Juan Cruz')`
		)
		await client.query(
			`INSERT INTO client_profiles (user_id, first_name, last_name) VALUES
				('principal-1', 'Ada', 'Lovelace'),
				('juan', 'Juan', 'Cruz')`
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, prefix, first_name, last_name)
			 VALUES ('enp-1', 'Atty.', 'Nora', 'Reyes')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1'), ('file-2')`)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode, status, updated_at)
			 VALUES ('appt-1', 'enp-1', 'in_person', 'pending', '2026-11-01T00:00:00.000Z')`
		)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, signing_provider, status
			) VALUES
				('project-linked', 'enp-1', 'file-1', 'appt-1', 'qsign', 'pending_signatures'),
				('project-free', 'enp-1', 'file-2', NULL, 'qsign', 'pending_signatures')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, user_id) VALUES
				('signer-principal', 'project-linked', 'principal', 'ada@example.com', 'principal-1'),
				('signer-witness', 'project-linked', 'witness', 'juan@example.com', 'juan'),
				('signer-notary', 'project-linked', 'notary', 'enp@example.com', 'enp-1'),
				('signer-free', 'project-free', 'principal', 'ada@example.com', NULL)`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests (
				id, appointment_id, document_file_object_id, signer_user_id, signer_role,
				signing_order, signing_provider, status
			) VALUES
				('req-principal', 'appt-1', 'file-1', 'principal-1', 'principal', 1, 'qsign', 'pending'),
				('req-witness', 'appt-1', 'file-1', 'juan', 'witness', 2, 'qsign', 'pending'),
				('req-notary', 'appt-1', 'file-1', 'enp-1', 'notary', 3, 'qsign', 'pending')`
		)
	}, 30_000)

	afterAll(async () => {
		setKeystore?.(null)
		await client?.end().catch(() => undefined)
		await endPool().catch(() => undefined)
	})

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		setKeystore?.(async () => undefined)
		await client.query("DELETE FROM signing_audit_events")
		await client.query("DELETE FROM audit_events")
		await client.query("DELETE FROM livekit_participant_sessions")
		await client.query("DELETE FROM signing_document_fields")
		await client.query(`DELETE FROM quicksign_signers`)
		await client.query(`DELETE FROM meeting_signature_requests`)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, user_id) VALUES
				('signer-principal', 'project-linked', 'principal', 'ada@example.com', 'principal-1'),
				('signer-witness', 'project-linked', 'witness', 'juan@example.com', 'juan'),
				('signer-notary', 'project-linked', 'notary', 'enp@example.com', 'enp-1'),
				('signer-free', 'project-free', 'principal', 'ada@example.com', NULL)`
		)
		await client.query(
			`INSERT INTO meeting_signature_requests (
				id, appointment_id, document_file_object_id, signer_user_id, signer_role,
				signing_order, signing_provider, status
			) VALUES
				('req-principal', 'appt-1', 'file-1', 'principal-1', 'principal', 1, 'qsign', 'pending'),
				('req-witness', 'appt-1', 'file-1', 'juan', 'witness', 2, 'qsign', 'pending'),
				('req-notary', 'appt-1', 'file-1', 'enp-1', 'notary', 3, 'qsign', 'pending')`
		)
		await client.query(
			`UPDATE appointments SET status = 'pending', decline_reason = NULL, session_mode = 'in_person'
			 WHERE id = 'appt-1'`
		)
		await client.query(
			`UPDATE quicksign_projects
			 SET status = 'pending_signatures', cancel_reason = NULL, plot_completed_at = NULL
			 WHERE id IN ('project-linked', 'project-free')`
		)
	})

	function service(nextTurn?: unknown) {
		const files = {
			getSignedDownloadUrlById: async () => ({
				url: "https://signed.example/object",
				expiresInSeconds: 300,
			}),
			openDownloadStreamById: async () => ({ stream: Readable.from([Buffer.from("%PDF")]) }),
		}
		if (!SigningService) throw new Error("Signing service was not loaded")
		const handoff = {
			complete: async (
				_ctx: unknown,
				persistCeremony: () => Promise<void>
			): Promise<{ frameSkips: never[] }> => {
				await persistCeremony()
				return { frameSkips: [] }
			},
		}
		// files, stepUp, nextTurn, anchors, enpHandoff
		return withPriorAssent(
			new SigningService(files as never, undefined, nextTurn as never, undefined, handoff)
		)
	}

	async function insertQuicksignField(args: {
		id: string
		projectId: string
		signerId: string
		role: string
		signed?: boolean
	}) {
		await client.query(
			`INSERT INTO signing_document_fields (
				id, quicksign_project_id, quicksign_signer_id, role, type,
				page, x, y, width, height, rotation, label, signature_value, signature_type, signed_at
			) VALUES (
				$1, $2, $3, $4, 'signature', 1, 72, 140, 160, 40, 0, 'Sign',
				$5, $6, $7
			)`,
			[
				args.id,
				args.projectId,
				args.signerId,
				args.role,
				args.signed ? "Ada Lovelace" : null,
				args.signed ? "typed" : null,
				args.signed ? "2026-11-14T00:00:00.000Z" : null,
			]
		)
	}

	async function insertMeetingField(args: { id: string; userId: string; role: string }) {
		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type,
				page, x, y, width, height, rotation, label
			) VALUES ($1, 'appt-1', 'file-1', $2, $3, 'signature', 1, 72, 140, 160, 40, 0, 'Sign')`,
			[args.id, args.userId, args.role]
		)
	}

	async function signerState() {
		const quicksign = await client.query<{ id: string; signed_at: string | null }>(
			`SELECT id, signed_at::text AS signed_at FROM quicksign_signers ORDER BY id`
		)
		const meeting = await client.query<{
			id: string
			status: string
			signed_at: string | null
		}>(
			`SELECT id, status, signed_at::text AS signed_at
			 FROM meeting_signature_requests
			 ORDER BY signing_order`
		)
		return { quicksign: quicksign.rows, meeting: meeting.rows }
	}

	it("signs both stores on a linked QuickSign complete, then lets the ENP complete", async () => {
		await client.query(`DELETE FROM meeting_signature_requests WHERE id = 'req-witness'`)
		await client.query(`DELETE FROM quicksign_signers WHERE id = 'signer-witness'`)
		await insertQuicksignField({
			id: "qs-principal",
			projectId: "project-linked",
			signerId: "signer-principal",
			role: "principal",
			signed: true,
		})
		await insertQuicksignField({
			id: "qs-notary",
			projectId: "project-linked",
			signerId: "signer-notary",
			role: "notary",
			signed: true,
		})
		const api = service()

		const blocked = await failureOf(() =>
			api.completeSigning("enp-1", null, {
				scope: linkedScope,
				assentVersionId: "assent-1",
				p12Base64: "QUJD",
				passphrase: "phrase-value",
			})
		)
		expect(blocked.code).toBe("CONFLICT")
		expect(blocked.data?.code).toBe("NOTARY_SIGNS_LAST")

		const completed = await api.completeSigning("principal-1", null, {
			scope: linkedScope,
			assentVersionId: "assent-1",
		})
		expect(completed.role).toBe("principal")
		expect(completed.signedAt).toEqual(expect.any(String))

		const afterPrincipal = await signerState()
		expect(
			afterPrincipal.quicksign.find(row => row.id === "signer-principal")?.signed_at
		).not.toBeNull()
		expect(afterPrincipal.meeting.find(row => row.id === "req-principal")).toMatchObject({
			status: "signed",
			signed_at: expect.any(String),
		})
		expect(afterPrincipal.meeting.find(row => row.id === "req-notary")?.status).toBe("pending")

		const sealed = await api.completeSigning("enp-1", null, {
			scope: linkedScope,
			assentVersionId: "assent-1",
			p12Base64: "QUJD",
			passphrase: "phrase-value",
		})
		expect(sealed.role).toBe("notary")
		expect(sealed.signedAt).toEqual(expect.any(String))
		const afterEnp = await signerState()
		expect(afterEnp.meeting.find(row => row.id === "req-notary")?.status).toBe("signed")
		expect(afterEnp.quicksign.find(row => row.id === "signer-notary")?.signed_at).not.toBeNull()
	})

	it("treats the principal as done for the next signer's turn after a linked QuickSign complete", async () => {
		await insertQuicksignField({
			id: "qs-principal",
			projectId: "project-linked",
			signerId: "signer-principal",
			role: "principal",
			signed: true,
		})
		await insertMeetingField({ id: "meet-witness", userId: "juan", role: "witness" })
		const api = service()

		const before = await failureOf(() =>
			api.signSigningField("juan", {
				scope: meetingScope,
				fieldId: "meet-witness",
				signatureType: "typed",
				signatureValue: "Juan Cruz",
			})
		)
		expect(before.data?.code).toBe("NOT_YOUR_TURN")

		await api.completeSigning("principal-1", null, {
			scope: linkedScope,
			assentVersionId: "assent-1",
		})

		await api.signSigningField("juan", {
			scope: meetingScope,
			fieldId: "meet-witness",
			signatureType: "typed",
			signatureValue: "Juan Cruz",
		})
		const signed = await client.query(
			`SELECT signed_at::text AS signed_at FROM signing_document_fields WHERE id = 'meet-witness'`
		)
		expect(signed.rows[0]?.signed_at).not.toBeNull()
	})

	it("leaves meeting rows untouched when an unlinked QuickSign signer completes", async () => {
		await insertQuicksignField({
			id: "qs-free",
			projectId: "project-free",
			signerId: "signer-free",
			role: "principal",
			signed: true,
		})
		await service().completeSigning("principal-1", null, {
			scope: freeScope,
			assentVersionId: "assent-1",
		})
		const after = await signerState()
		expect(after.quicksign.find(row => row.id === "signer-free")?.signed_at).not.toBeNull()
		expect(after.quicksign.find(row => row.id === "signer-principal")?.signed_at).toBeNull()
		expect(after.meeting.every(row => row.status === "pending" && row.signed_at === null)).toBe(
			true
		)
	})

	async function completePrincipalOnMeeting(api: SigningApi) {
		await insertMeetingField({ id: "meet-principal", userId: "principal-1", role: "principal" })
		await api.signSigningField("principal-1", {
			scope: meetingScope,
			fieldId: "meet-principal",
			signatureType: "typed",
			signatureValue: "Ada Lovelace",
		})
		await api.completeSigning("principal-1", null, {
			scope: meetingScope,
			assentVersionId: "assent-1",
		})
	}

	it("stamps the linked QuickSign signer by its user link when the principal completes on meeting scope", async () => {
		await completePrincipalOnMeeting(service())
		const after = await signerState()
		expect(after.meeting.find(row => row.id === "req-principal")).toMatchObject({
			status: "signed",
			signed_at: expect.any(String),
		})
		expect(after.quicksign.find(row => row.id === "signer-principal")?.signed_at).not.toBeNull()
		// Only the caller's own linked row moves. The roster behind it does not.
		expect(after.quicksign.find(row => row.id === "signer-witness")?.signed_at).toBeNull()
		expect(after.quicksign.find(row => row.id === "signer-notary")?.signed_at).toBeNull()
		expect(after.meeting.find(row => row.id === "req-witness")?.status).toBe("pending")
	})

	it("matches by user link only: a same-email row with no link, or on an unlinked project, stays unsigned", async () => {
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, user_id)
			 VALUES ('signer-decoy', 'project-linked', 'principal', 'ada@example.com', NULL)`
		)
		await client.query(
			`UPDATE quicksign_signers SET user_id = 'principal-1' WHERE id = 'signer-free'`
		)
		await completePrincipalOnMeeting(service())
		const after = await signerState()
		expect(after.quicksign.find(row => row.id === "signer-principal")?.signed_at).not.toBeNull()
		expect(after.quicksign.find(row => row.id === "signer-decoy")?.signed_at).toBeNull()
		expect(after.quicksign.find(row => row.id === "signer-free")?.signed_at).toBeNull()
	})

	it("keeps an earlier QuickSign signedAt instead of overwriting it", async () => {
		await client.query(
			`UPDATE quicksign_signers SET signed_at = '2026-11-14T00:00:00.000Z' WHERE id = 'signer-principal'`
		)
		await completePrincipalOnMeeting(service())
		const after = await signerState()
		expect(after.quicksign.find(row => row.id === "signer-principal")?.signed_at).toMatch(
			/^2026-11-14 00:00:00/
		)
	})

	// T-012 (Ken): REN and hybrid keep the pre-T-012 behaviour (QUA-657): the ceremony opened from
	// "Sign as notary" signs and seals the quicksign copy after a meeting-scope complete.
	it.each(["remote", "hybrid"])(
		"%s: lets the ceremony opened from Sign as notary sign and complete after a meeting-scope complete, with no email match",
		async mode => {
			// The principal signs on the meeting copy, which needs a live session.
			await client.query(
				`UPDATE appointments SET session_mode = $1, status = 'in_session' WHERE id = 'appt-1'`,
				[mode]
			)
			// The ENP sent the fields, and is in the call (a video session needs them present).
			await client.query(
				`UPDATE quicksign_projects SET plot_completed_at = now() WHERE id = 'project-linked'`
			)
			await client.query(
				`INSERT INTO livekit_participant_sessions (appointment_id, participant_role, participant_user_id)
				 VALUES ('appt-1', 'enp', 'enp-1')`
			)
			await client.query(`DELETE FROM meeting_signature_requests WHERE id = 'req-witness'`)
			await client.query(`DELETE FROM quicksign_signers WHERE id = 'signer-witness'`)
			// The QuickSign row's email no longer equals the account email, so only the link can
			// connect the two stores.
			await client.query(
				`UPDATE quicksign_signers SET email = 'ada.old@example.net' WHERE id = 'signer-principal'`
			)
			await insertQuicksignField({
				id: "qs-notary",
				projectId: "project-linked",
				signerId: "signer-notary",
				role: "notary",
			})
			const api = service()
			const sealInput = {
				scope: linkedScope,
				assentVersionId: "assent-1",
				p12Base64: "QUJD",
				passphrase: "phrase-value",
			}
			await completePrincipalOnMeeting(api)

			await api.signSigningField("enp-1", {
				scope: linkedScope,
				fieldId: "qs-notary",
				signatureType: "typed",
				signatureValue: "Nora Reyes",
			})
			const sealed = await api.completeSigning("enp-1", null, sealInput)
			expect(sealed.role).toBe("notary")
			const after = await signerState()
			expect(after.meeting.find(row => row.id === "req-notary")?.status).toBe("signed")
			expect(after.quicksign.find(row => row.id === "signer-notary")?.signed_at).not.toBeNull()
		}
	)

	// T-012 (review HIGH 1, IEN only): this used to let the ENP seal the quicksign copy after the
	// principal completed on the meeting copy (QUA-657). The seal merges ink from the scope it runs
	// in only, so that sealed a PDF without the principal's signature. The stamp itself is still
	// covered above; on IEN the notary must now seal the copy the parties signed.
	it("IEN: blocks the notary on the quicksign copy after the principal completed only on the meeting copy", async () => {
		// IEN (the fixture's in_person appointment), in session so the meeting-copy sign is real.
		await client.query(
			`UPDATE appointments SET session_mode = 'in_person', status = 'in_session' WHERE id = 'appt-1'`
		)
		// The ENP sent the fields (Prepare), so the meeting copy is the one to sign.
		await client.query(
			`UPDATE quicksign_projects SET plot_completed_at = now() WHERE id = 'project-linked'`
		)
		await client.query(`DELETE FROM meeting_signature_requests WHERE id = 'req-witness'`)
		await client.query(`DELETE FROM quicksign_signers WHERE id = 'signer-witness'`)
		// The QuickSign row's email no longer equals the account email, so only the link can
		// connect the two stores.
		await client.query(
			`UPDATE quicksign_signers SET email = 'ada.old@example.net' WHERE id = 'signer-principal'`
		)
		await insertQuicksignField({
			id: "qs-notary",
			projectId: "project-linked",
			signerId: "signer-notary",
			role: "notary",
		})
		const api = service()
		await completePrincipalOnMeeting(api)
		const notarySign = () =>
			failureOf(() =>
				api.signSigningField("enp-1", {
					scope: linkedScope,
					fieldId: "qs-notary",
					signatureType: "typed",
					signatureValue: "Nora Reyes",
				})
			)
		const notarySeal = () =>
			failureOf(() =>
				api.completeSigning("enp-1", null, {
					scope: linkedScope,
					assentVersionId: "assent-1",
					p12Base64: "QUJD",
					passphrase: "phrase-value",
				})
			)

		// The scope guard refuses the quicksign copy of a prepared IEN project first.
		expect((await notarySign()).data?.code).toBe("CEREMONY_IN_MEETING_SCOPE")
		expect((await notarySeal()).data?.code).toBe("CEREMONY_IN_MEETING_SCOPE")

		// Without the plot stamp the scope guard lets the quicksign copy through, so this reaches
		// the per-scope notary-last check: the principal completed only on the meeting copy.
		await client.query(
			`UPDATE quicksign_projects SET plot_completed_at = NULL WHERE id = 'project-linked'`
		)
		expect((await notarySign()).data?.code).toBe("NOTARY_SIGNS_LAST")
		expect((await notarySeal()).data?.code).toBe("NOTARY_SIGNS_LAST")
		const after = await signerState()
		expect(after.meeting.find(row => row.id === "req-notary")?.status).toBe("pending")
		expect(after.quicksign.find(row => row.id === "signer-notary")?.signed_at).toBeNull()
	})

	it("still blocks the notary on a quicksign ceremony while an unlinked, email-drifted signer is pending", async () => {
		await client.query(`DELETE FROM meeting_signature_requests WHERE id = 'req-witness'`)
		await client.query(`DELETE FROM quicksign_signers WHERE id = 'signer-witness'`)
		await client.query(
			`UPDATE quicksign_signers SET email = 'ada.old@example.net', user_id = NULL WHERE id = 'signer-principal'`
		)
		await insertQuicksignField({
			id: "qs-notary",
			projectId: "project-linked",
			signerId: "signer-notary",
			role: "notary",
			signed: true,
		})
		const api = service()
		await completePrincipalOnMeeting(api)
		const blocked = await failureOf(() =>
			api.completeSigning("enp-1", null, {
				scope: linkedScope,
				assentVersionId: "assent-1",
				p12Base64: "QUJD",
				passphrase: "phrase-value",
			})
		)
		expect(blocked.data?.code).toBe("NOTARY_SIGNS_LAST")
		const after = await signerState()
		expect(after.quicksign.find(row => row.id === "signer-principal")?.signed_at).toBeNull()
	})

	it("QUA-659: a 400 for the missing ENP signing location commits nothing", async () => {
		await insertMeetingField({ id: "meet-principal", userId: "principal-1", role: "principal" })
		await client.query(
			`UPDATE signing_document_fields SET signature_value = 'Ada Lovelace', signature_type = 'typed',
			 signed_at = '2026-11-14T00:00:00.000Z' WHERE id = 'meet-principal'`
		)
		const assertLocation = jest.fn().mockRejectedValue({
			code: "BAD_REQUEST",
			message: "Set the ENP signing location before sending IEN signing links.",
		})
		const sendInvites = jest.fn().mockResolvedValue(undefined)
		const api = service({
			assertEnpLocationReadyForInvites: assertLocation,
			sendSequentialIenInvitesIfDue: sendInvites,
		})
		const before = await signerState()

		const failed = await failureOf(() =>
			api.completeSigning("principal-1", null, {
				scope: meetingScope,
				assentVersionId: "assent-1",
			})
		)
		expect(failed.code).toBe("BAD_REQUEST")
		expect(failed.message).toContain("Set the ENP signing location")
		expect(assertLocation).toHaveBeenCalledWith("project-linked")
		expect(sendInvites).not.toHaveBeenCalled()
		expect(await signerState()).toEqual(before)
		const audits = await client.query<{ event: string; actor_user_id: string }>(
			`SELECT event, actor_user_id FROM signing_audit_events ORDER BY event, actor_user_id`
		)
		expect(audits.rows).toEqual([{ event: "assent_accepted", actor_user_id: "principal-1" }])
		expect(audits.rows.some(row => row.event === "field_signed" || row.event === "completed")).toBe(
			false
		)

		// With the location set, the same Complete goes through and the invite round runs.
		assertLocation.mockResolvedValue(undefined)
		await api.completeSigning("principal-1", null, {
			scope: meetingScope,
			assentVersionId: "assent-1",
		})
		expect(sendInvites).toHaveBeenCalledWith("project-linked")
		expect((await signerState()).meeting.find(row => row.id === "req-principal")?.status).toBe(
			"signed"
		)
	})
})
