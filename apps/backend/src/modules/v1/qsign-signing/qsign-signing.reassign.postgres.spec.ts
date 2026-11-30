/**
 * QUA-711: correcting a mistyped signer email keeps the slot and revokes the old recipient.
 *
 * The owner's case: the ENP invited principal1@gmail.com, added the signer and plotted
 * fields, and only then learned the address should have been principal@gmail.com. The
 * correction has to keep the placed fields (they hang off quicksign_signers.id) while the
 * person at the old address loses every way back into the ceremony — even if that address
 * belongs to a real account that already opened the signing page.
 *
 * Skips unless REASSIGN_TEST_DATABASE_URL is a loopback database named qlegal_qua711.
 * Keep the password in the environment, not in this file.
 */
import { Client } from "pg"

import type { SigningScope } from "@repo/contracts"

import type * as inviteToken from "./lib/signer-invite-token"
import { signerInviteUrl } from "./lib/signer-invite-url"
import {
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
	QUICKSIGN_SIGNERS_INVITE_COLUMNS,
	SIGNING_AUDIT_EVENTS_EVENT_CHECK,
} from "./qsign-pg-fixture-schema"

const testDatabaseUrl = process.env.REASSIGN_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip

type OrpcFailure = { code?: string; message?: string; data?: { code?: string } }

type ReassignInput = {
	quicksignProjectId: string
	recipientId: string
	newEmail: string
	reason?: string | null
}

type SigningApi = {
	reassignSignerEmail(
		input: ReassignInput,
		actorUserId: string
	): Promise<{
		recipientId: string
		oldEmail: string
		newEmail: string
		accessGeneration: number
		inviteToken: string
		appointmentId: string | null
		documentFileObjectId: string
	}>
	listSigningFields(userId: string, scope: SigningScope): Promise<unknown>
	signSigningField(
		userId: string,
		input: {
			scope: SigningScope
			fieldId: string
			signatureType: "typed"
			signatureValue: string
		}
	): Promise<unknown>
}

function assertLocalTestDatabase(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (parsed.pathname !== "/qlegal_qua711") {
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
DROP TABLE IF EXISTS signing_audit_events CASCADE;
DROP TABLE IF EXISTS signing_document_fields CASCADE;
DROP TABLE IF EXISTS meeting_signature_requests CASCADE;
DROP TABLE IF EXISTS quicksign_signers CASCADE;
DROP TABLE IF EXISTS quicksign_projects CASCADE;
DROP TABLE IF EXISTS appointment_documents CASCADE;
DROP TABLE IF EXISTS appointments CASCADE;
DROP TABLE IF EXISTS file_objects CASCADE;
DROP TABLE IF EXISTS secretary_sub_org_memberships CASCADE;
DROP TABLE IF EXISTS enp_profiles CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL, name text, deleted_at timestamp);
-- secretaryCanActForEnp joins these two to decide whether a secretary covers the ENP.
CREATE TABLE enp_profiles (
	user_id text PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
	sub_org_id text,
	firm_sub_org_id text
);
CREATE TABLE secretary_sub_org_memberships (
	secretary_user_id text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	sub_org_id text NOT NULL,
	kind text NOT NULL,
	PRIMARY KEY (secretary_user_id, sub_org_id, kind)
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
	qsign_fields_confirmed_at timestamp,
	qsign_fields_confirmed_by text,
	PRIMARY KEY (appointment_id, file_object_id)
);
CREATE TABLE quicksign_projects (
	id text PRIMARY KEY,
	enp_user_id text NOT NULL REFERENCES users (id),
	document_file_object_id text NOT NULL REFERENCES file_objects (id),
	appointment_id text,
	title text NOT NULL DEFAULT '',
	signing_provider text,
	${QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN},
	status text,
	cancel_reason text,
	plot_completed_at timestamp,
	created_at timestamp NOT NULL DEFAULT now(),
	updated_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE quicksign_signers (
	id text PRIMARY KEY,
	project_id text NOT NULL REFERENCES quicksign_projects (id) ON DELETE CASCADE,
	role text NOT NULL,
	email text NOT NULL,
	first_name text NOT NULL DEFAULT '',
	last_name text NOT NULL DEFAULT '',
	sequence_order integer NOT NULL DEFAULT 1,
	user_id text REFERENCES users (id) ON DELETE SET NULL,
	signed_at timestamp,
	${QUICKSIGN_SIGNERS_INVITE_COLUMNS},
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
	updated_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT signing_document_fields_signer_chk CHECK (
		(quicksign_signer_id IS NOT NULL AND signer_user_id IS NULL)
		OR (quicksign_signer_id IS NULL AND signer_user_id IS NOT NULL)
	)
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
	created_at timestamp NOT NULL DEFAULT now(),
	CONSTRAINT signing_audit_events_event_chk CHECK (${SIGNING_AUDIT_EVENTS_EVENT_CHECK})
);
`

const WRONG_EMAIL = "principal1@example.com"
const RIGHT_EMAIL = "principal@example.com"

const standaloneScope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-free" }

suite("QSIGN signer email correction on Postgres", () => {
	let client: Client
	let SigningService: (new (files: never, ...rest: unknown[]) => SigningApi) | undefined
	let tokenLib: typeof inviteToken | undefined
	let endPool: () => Promise<void> = async () => undefined

	const files = {
		getSignedDownloadUrlById: async () => ({
			url: "https://signed.invalid",
			expiresInSeconds: 300,
		}),
		openDownloadStreamById: async () => {
			throw new Error("not used")
		},
	}

	function service(): SigningApi {
		return new SigningService!(files as never)
	}

	/**
	 * The force-out port sits last on the constructor, after attestation (QUA-712).
	 * Passing it positionally keeps the spec honest about the wiring the module does.
	 */
	function serviceWithForceOut(notifier: {
		emitSignerAccessRevoked: (args: Record<string, unknown>) => Promise<void>
	}): SigningApi {
		return new SigningService!(
			files as never,
			...(Array.from({ length: 10 }, () => undefined) as unknown[]),
			notifier
		)
	}

	async function seed() {
		await client.query(`DELETE FROM signing_audit_events`)
		await client.query(`DELETE FROM signing_document_fields`)
		await client.query(`DELETE FROM meeting_signature_requests`)
		await client.query(`DELETE FROM quicksign_signers`)
		await client.query(`DELETE FROM quicksign_projects`)
		await client.query(`DELETE FROM appointment_documents`)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, title, signing_provider, status
			) VALUES
				('project-free', 'enp-1', 'file-1', NULL, 'Special Power of Attorney', 'qsign', 'pending_signatures'),
				('project-linked', 'enp-1', 'file-2', 'appt-1', 'Deed of Sale', 'qsign', 'pending_signatures')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, first_name, last_name, sequence_order, user_id, updated_at)
			 VALUES
				('slot-wrong', 'project-free', 'principal', $1, 'Ada', 'Lovelace', 1, 'wrong-user', '2026-11-17T00:00:00.000Z'),
				('slot-witness', 'project-free', 'witness', 'witness@example.com', 'Grace', 'Hopper', 2, NULL, '2026-11-17T00:00:00.000Z'),
				('slot-notary', 'project-free', 'notary', 'enp@example.com', 'Nora', 'Reyes', 3, 'enp-1', '2026-11-17T00:00:00.000Z')`,
			[WRONG_EMAIL]
		)
		await client.query(
			`INSERT INTO signing_document_fields (
				id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height
			) VALUES
				('field-wrong', 'project-free', 'slot-wrong', 'principal', 'signature', 1, 72, 140, 160, 40),
				('field-witness', 'project-free', 'slot-witness', 'witness', 'signature', 1, 72, 240, 160, 40)`
		)
	}

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qsign-qua711-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		tokenLib = await import("./lib/signer-invite-token")
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email, name) VALUES
				('enp-1', 'enp@example.com', 'Notary Account'),
				('wrong-user', $1, 'Someone Else'),
				('right-user', $2, 'Ada Lovelace'),
				('secretary-1', 'secretary@example.com', 'Assigned Secretary'),
				('other-secretary', 'other.secretary@example.com', 'Unassigned Secretary'),
				('stranger', 'stranger@example.com', 'Stranger')`,
			[WRONG_EMAIL, RIGHT_EMAIL]
		)
		await client.query(
			`INSERT INTO enp_profiles (user_id, sub_org_id, firm_sub_org_id)
			 VALUES ('enp-1', 'sub-org-1', NULL)`
		)
		await client.query(
			`INSERT INTO secretary_sub_org_memberships (secretary_user_id, sub_org_id, kind)
			 VALUES ('secretary-1', 'sub-org-1', 'enp')`
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1'), ('file-2')`)
		await client.query(
			`INSERT INTO appointments (id, enp_user_id, session_mode, status, updated_at)
			 VALUES ('appt-1', 'enp-1', 'in_person', 'in_session', '2026-11-17T00:00:00.000Z')`
		)
	}, 60_000)

	beforeEach(async () => {
		if (!testDatabaseUrl) return
		await seed()
	})

	afterAll(async () => {
		if (!testDatabaseUrl) return
		await client?.end()
		await endPool()
	})

	it("keeps the slot and its fields, changes the address, and revokes the old account", async () => {
		const result = await service().reassignSignerEmail(
			{
				quicksignProjectId: "project-free",
				recipientId: "slot-wrong",
				newEmail: `  ${RIGHT_EMAIL.toUpperCase()} `,
				reason: "Client mistyped the address",
			},
			"enp-1"
		)
		expect(result).toMatchObject({
			recipientId: "slot-wrong",
			oldEmail: WRONG_EMAIL,
			newEmail: RIGHT_EMAIL,
			accessGeneration: 2,
		})

		const slot = await client.query(
			`SELECT email, user_id, access_generation, invite_token_hash, invite_token_issued_at
			 FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(slot.rows[0]).toMatchObject({
			email: RIGHT_EMAIL,
			user_id: null,
			access_generation: 2,
		})
		expect(slot.rows[0].invite_token_issued_at).toBeInstanceOf(Date)

		// The secret itself is never stored, and the stored hash is the current binding.
		expect(slot.rows[0].invite_token_hash).not.toContain(result.inviteToken)
		expect(
			tokenLib!.signerInviteTokenMatches(
				{
					recipientId: "slot-wrong",
					projectId: "project-free",
					email: RIGHT_EMAIL,
					accessGeneration: 2,
				},
				result.inviteToken,
				slot.rows[0].invite_token_hash
			)
		).toBe(true)

		// The placed field still belongs to the same slot, and the other signers are untouched.
		const fields = await client.query(
			`SELECT id, quicksign_signer_id, signer_user_id, signed_at FROM signing_document_fields ORDER BY id`
		)
		expect(fields.rows).toEqual([
			expect.objectContaining({ id: "field-witness", quicksign_signer_id: "slot-witness" }),
			expect.objectContaining({
				id: "field-wrong",
				quicksign_signer_id: "slot-wrong",
				signer_user_id: null,
				signed_at: null,
			}),
		])
		const others = await client.query(
			`SELECT id, email, user_id, access_generation FROM quicksign_signers
			 WHERE id <> 'slot-wrong' ORDER BY id`
		)
		expect(others.rows).toEqual([
			expect.objectContaining({
				id: "slot-notary",
				email: "enp@example.com",
				access_generation: 1,
			}),
			expect.objectContaining({
				id: "slot-witness",
				email: "witness@example.com",
				access_generation: 1,
			}),
		])
	})

	it("records the correction as one appended audit row, keeping earlier history", async () => {
		await client.query(
			`INSERT INTO signing_audit_events (quicksign_project_id, actor_user_id, event, assent_version_id, created_at)
			 VALUES ('project-free', 'wrong-user', 'assent_accepted', 'policy-v3', $1)`,
			[new Date("2026-11-17T01:00:00.000Z")]
		)
		await service().reassignSignerEmail(
			{
				quicksignProjectId: "project-free",
				recipientId: "slot-wrong",
				newEmail: RIGHT_EMAIL,
				reason: "  Client mistyped the address  ",
			},
			"enp-1"
		)
		const rows = await client.query(
			`SELECT event, actor_user_id, metadata FROM signing_audit_events ORDER BY created_at`
		)
		expect(rows.rows.map(row => row.event)).toEqual(["assent_accepted", "signer_email_corrected"])
		expect(rows.rows[1].metadata).toEqual({
			recipientId: "slot-wrong",
			oldEmail: WRONG_EMAIL,
			newEmail: RIGHT_EMAIL,
			role: "principal",
			accessGeneration: 2,
			revokedUserId: "wrong-user",
			actor: "enp",
			reason: "Client mistyped the address",
		})
		expect(rows.rows[1].actor_user_id).toBe("enp-1")
	})

	it("locks the wrong-email account out of the ceremony and lets the right one in", async () => {
		// Before the correction the mistaken account is a party: it can read the fields.
		await expect(service().listSigningFields("wrong-user", standaloneScope)).resolves.toBeDefined()

		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)

		const blocked = await failureOf(() =>
			service().listSigningFields("wrong-user", standaloneScope)
		)
		expect(blocked.code).toBe("FORBIDDEN")
		const signBlocked = await failureOf(() =>
			service().signSigningField("wrong-user", {
				scope: standaloneScope,
				fieldId: "field-wrong",
				signatureType: "typed",
				signatureValue: "Someone Else",
			})
		)
		expect(signBlocked.code).toBe("FORBIDDEN")
		const unsigned = await client.query(
			`SELECT signed_at, signature_value FROM signing_document_fields WHERE id = 'field-wrong'`
		)
		expect(unsigned.rows[0]).toMatchObject({ signed_at: null, signature_value: null })

		// The corrected address now resolves to the slot.
		await expect(service().listSigningFields("right-user", standaloneScope)).resolves.toBeDefined()
	})

	it("does not let the old account's consent satisfy the new signer", async () => {
		await client.query(
			`INSERT INTO signing_audit_events (quicksign_project_id, actor_user_id, event, assent_version_id, created_at)
			 VALUES ('project-free', 'wrong-user', 'assent_accepted', 'policy-v3', $1)`,
			[new Date("2026-11-17T01:00:00.000Z")]
		)
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		// requireRecordedAssent keys on actor_user_id, so the new signer has to accept for themselves.
		const failure = await failureOf(() =>
			service().signSigningField("right-user", {
				scope: standaloneScope,
				fieldId: "field-wrong",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		)
		expect(failure.code).toBe("BAD_REQUEST")
		expect(failure.message).toContain("Accept the electronic signing consent")
	})

	it("refuses an invite minted before the correction", async () => {
		const first = await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		const second = await service().reassignSignerEmail(
			{
				quicksignProjectId: "project-free",
				recipientId: "slot-wrong",
				newEmail: "principal2@example.com",
			},
			"enp-1"
		)
		const slot = await client.query(
			`SELECT email, access_generation, invite_token_hash FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		const binding = {
			recipientId: "slot-wrong",
			projectId: "project-free",
			email: slot.rows[0].email as string,
			accessGeneration: slot.rows[0].access_generation as number,
		}
		expect(slot.rows[0].access_generation).toBe(3)
		expect(
			tokenLib!.signerInviteTokenMatches(binding, first.inviteToken, slot.rows[0].invite_token_hash)
		).toBe(false)
		expect(
			tokenLib!.signerInviteTokenMatches(
				binding,
				second.inviteToken,
				slot.rows[0].invite_token_hash
			)
		).toBe(true)
	})

	it("refuses a signed slot, the notary's own slot, a stranger, and a closed project", async () => {
		const signed = await client.query(
			`UPDATE quicksign_signers SET signed_at = $1 WHERE id = 'slot-wrong' RETURNING id`,
			[new Date("2026-11-17T02:00:00.000Z")]
		)
		expect(signed.rowCount).toBe(1)
		const alreadySigned = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		expect(alreadySigned).toMatchObject({ code: "CONFLICT", data: { code: "ALREADY_SIGNED" } })
		await client.query(`UPDATE quicksign_signers SET signed_at = NULL WHERE id = 'slot-wrong'`)

		const notary = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-free", recipientId: "slot-notary", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		expect(notary).toMatchObject({ data: { code: "ROLE_NOT_REASSIGNABLE" } })

		const stranger = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
				"stranger"
			)
		)
		expect(stranger).toMatchObject({ code: "FORBIDDEN", data: { code: "NOT_AUTHORIZED" } })

		// Nothing above wrote anything.
		const slot = await client.query(
			`SELECT email, user_id, access_generation FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(slot.rows[0]).toMatchObject({
			email: WRONG_EMAIL,
			user_id: "wrong-user",
			access_generation: 1,
		})
		const audits = await client.query(
			`SELECT count(*)::int AS n FROM signing_audit_events WHERE event = 'signer_email_corrected'`
		)
		expect(audits.rows[0].n).toBe(0)
	})

	it("lets the ENP's assigned secretary make the correction, and records who did it", async () => {
		const result = await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"secretary-1"
		)
		expect(result.newEmail).toBe(RIGHT_EMAIL)
		const audit = await client.query(
			`SELECT actor_user_id, metadata FROM signing_audit_events WHERE event = 'signer_email_corrected'`
		)
		expect(audit.rows[0].actor_user_id).toBe("secretary-1")
		expect(audit.rows[0].metadata).toMatchObject({ actor: "secretary" })
	})

	it("emits the force-out for the revoked account only after the row is committed (QUA-712)", async () => {
		const calls: Array<Record<string, unknown>> = []
		const notifier = {
			emitSignerAccessRevoked: async (args: Record<string, unknown>) => {
				// Read through a separate connection: if this ran inside the transaction
				// it would not see the new address yet.
				const seen = await client.query(
					`SELECT email, user_id, access_generation FROM quicksign_signers WHERE id = 'slot-wrong'`
				)
				calls.push({ ...args, committed: seen.rows[0] })
			},
		}
		const result = await serviceWithForceOut(notifier).reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		expect(calls).toHaveLength(1)
		expect(calls[0]).toMatchObject({
			revokedUserId: "wrong-user",
			recipientId: "slot-wrong",
			quicksignProjectId: "project-free",
			appointmentId: null,
			accessGeneration: 2,
			committed: { email: RIGHT_EMAIL, user_id: null, access_generation: 2 },
		})
		// No secret rides along on the event.
		expect(JSON.stringify(calls[0])).not.toContain(result.inviteToken)
	})

	it("keeps the correction when the force-out cannot be delivered (QUA-712)", async () => {
		const notifier = {
			emitSignerAccessRevoked: async () => {
				throw new Error("socket gateway unavailable")
			},
		}
		// Best effort: a push that cannot be sent must not roll back the revocation,
		// because the refused refetch still locks the old recipient out.
		const result = await serviceWithForceOut(notifier).reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		expect(result.newEmail).toBe(RIGHT_EMAIL)
		const slot = await client.query(
			`SELECT email, user_id, access_generation FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(slot.rows[0]).toMatchObject({
			email: RIGHT_EMAIL,
			user_id: null,
			access_generation: 2,
		})
	})

	it("does not emit a force-out when the slot had no linked account (QUA-712)", async () => {
		const calls: unknown[] = []
		const notifier = {
			emitSignerAccessRevoked: async (args: Record<string, unknown>) => {
				calls.push(args)
			},
		}
		// slot-witness has user_id NULL: there is no account to kick.
		await serviceWithForceOut(notifier).reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-witness", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		expect(calls).toEqual([])
	})

	it("refuses every actor who is not the owning ENP or an assigned secretary (QUA-713)", async () => {
		// The mistaken signer, the corrected signer, an unrelated account and a
		// secretary who does not cover this ENP all get the same 403.
		for (const actor of ["wrong-user", "right-user", "stranger", "other-secretary"]) {
			const failure = await failureOf(() =>
				service().reassignSignerEmail(
					{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
					actor
				)
			)
			expect(failure).toMatchObject({ code: "FORBIDDEN", data: { code: "NOT_AUTHORIZED" } })
		}
		const slot = await client.query(
			`SELECT email, user_id, access_generation FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(slot.rows[0]).toMatchObject({
			email: WRONG_EMAIL,
			user_id: "wrong-user",
			access_generation: 1,
		})
	})

	it("maps each eligibility failure to a stable code the API can return (QUA-713)", async () => {
		const expectations: Array<{ code: string; status: string; run: () => Promise<unknown> }> = [
			{
				code: "EMAIL_INVALID",
				status: "BAD_REQUEST",
				run: () =>
					service().reassignSignerEmail(
						{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: "nope" },
						"enp-1"
					),
			},
			{
				code: "EMAIL_UNCHANGED",
				status: "BAD_REQUEST",
				run: () =>
					service().reassignSignerEmail(
						{
							quicksignProjectId: "project-free",
							recipientId: "slot-wrong",
							newEmail: WRONG_EMAIL,
						},
						"enp-1"
					),
			},
			{
				code: "EMAIL_IN_USE",
				status: "BAD_REQUEST",
				run: () =>
					service().reassignSignerEmail(
						{
							quicksignProjectId: "project-free",
							recipientId: "slot-wrong",
							newEmail: "witness@example.com",
						},
						"enp-1"
					),
			},
			{
				code: "RECIPIENT_NOT_FOUND",
				status: "CONFLICT",
				run: () =>
					service().reassignSignerEmail(
						{ quicksignProjectId: "project-free", recipientId: "slot-gone", newEmail: RIGHT_EMAIL },
						"enp-1"
					),
			},
			{
				code: "ROLE_NOT_REASSIGNABLE",
				status: "CONFLICT",
				run: () =>
					service().reassignSignerEmail(
						{
							quicksignProjectId: "project-free",
							recipientId: "slot-notary",
							newEmail: RIGHT_EMAIL,
						},
						"enp-1"
					),
			},
		]
		for (const expectation of expectations) {
			const failure = await failureOf(expectation.run)
			expect({ code: expectation.code, orpc: failure.code }).toEqual({
				code: expectation.code,
				orpc: expectation.status,
			})
			expect(failure.data?.code).toBe(expectation.code)
			// Every refusal names the product the same way, and none of them say
			// whether the old address belongs to a registered account.
			expect(failure.message ?? "").not.toContain("wrong-user")
			expect(failure.message ?? "").not.toContain("registered")
		}
	})

	it("returns the slot and a usable invite link for the actor (QUA-713)", async () => {
		const result = await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		// What the controller needs to build the link it hands back.
		expect(result).toMatchObject({
			recipientId: "slot-wrong",
			newEmail: RIGHT_EMAIL,
			appointmentId: null,
			documentFileObjectId: "file-1",
		})
		const url = signerInviteUrl({
			appBaseUrl: "https://app.example",
			appointmentId: result.appointmentId,
			quicksignProjectId: "project-free",
			documentFileObjectId: result.documentFileObjectId,
			recipientId: result.recipientId,
			inviteToken: result.inviteToken,
		})
		// A standalone QuickSign invite travels through signup, because the protected
		// layout runs before the page: the ceremony link rides in `redirect`.
		const parsed = new URL(url)
		const redirect = parsed.searchParams.get("redirect")
		expect(redirect).toBeTruthy()
		const presented = new URLSearchParams(redirect!.split("?")[1] ?? "").get("inviteToken")
		expect(presented).toBe(result.inviteToken)
		// The link really does carry the slot's current invite.
		const slot = await client.query(
			`SELECT email, access_generation, invite_token_hash FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(
			tokenLib!.signerInviteTokenMatches(
				{
					recipientId: "slot-wrong",
					projectId: "project-free",
					email: slot.rows[0].email as string,
					accessGeneration: slot.rows[0].access_generation as number,
				},
				presented,
				slot.rows[0].invite_token_hash
			)
		).toBe(true)
	})

	it("leaves no trace of the old address for a later turn invite to reach (QUA-715)", async () => {
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		// Turn invites address `quicksign_signers.email` read at send time, so the
		// guarantee that no further ceremony mail reaches the mistyped address is
		// that the address is simply gone from the roster.
		const roster = await client.query(
			`SELECT email FROM quicksign_signers WHERE project_id = 'project-free' ORDER BY sequence_order`
		)
		const addresses = roster.rows.map(row => row.email as string)
		expect(addresses).toContain(RIGHT_EMAIL)
		expect(addresses).not.toContain(WRONG_EMAIL)
	})

	it("refuses an address another slot on the project already uses", async () => {
		const inUse = await failureOf(() =>
			service().reassignSignerEmail(
				{
					quicksignProjectId: "project-free",
					recipientId: "slot-wrong",
					newEmail: "WITNESS@example.com",
				},
				"enp-1"
			)
		)
		expect(inUse).toMatchObject({ code: "BAD_REQUEST", data: { code: "EMAIL_IN_USE" } })
	})

	it("drops the old user's pending meeting request and parks their unsigned meeting fields", async () => {
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, sequence_order, user_id, updated_at)
			 VALUES ('slot-linked', 'project-linked', 'principal', $1, 1, 'wrong-user', '2026-11-17T00:00:00.000Z'),
			        ('slot-linked-2', 'project-linked', 'witness', 'witness2@example.com', 2, 'stranger', '2026-11-17T00:00:00.000Z')`,
			[WRONG_EMAIL]
		)
		await client.query(
			`INSERT INTO meeting_signature_requests (
				id, appointment_id, document_file_object_id, signer_user_id, signer_role, status, updated_at
			) VALUES
				('req-wrong', 'appt-1', 'file-2', 'wrong-user', 'principal', 'pending', '2026-11-17T00:00:00.000Z'),
				('req-other', 'appt-1', 'file-2', 'stranger', 'witness', 'pending', '2026-11-17T00:00:00.000Z')`
		)
		await client.query(
			`INSERT INTO signing_document_fields (
				id, appointment_id, document_file_object_id, signer_user_id, role, type, page, x, y, width, height, signed_at, signature_value
			) VALUES
				('mfield-unsigned', 'appt-1', 'file-2', 'wrong-user', 'principal', 'signature', 1, 72, 140, 160, 40, NULL, NULL),
				('mfield-other', 'appt-1', 'file-2', 'stranger', 'witness', 'signature', 1, 72, 340, 160, 40, NULL, NULL)`
		)

		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-linked", recipientId: "slot-linked", newEmail: RIGHT_EMAIL },
			"enp-1"
		)

		// The old user is no longer a signer on this meeting document; the other one is untouched.
		const requests = await client.query(
			`SELECT id, signer_user_id FROM meeting_signature_requests ORDER BY id`
		)
		expect(requests.rows).toEqual([
			expect.objectContaining({ id: "req-other", signer_user_id: "stranger" }),
		])

		// The unsigned placement survives, parked on the slot until the new signer links.
		const fields = await client.query(
			`SELECT id, quicksign_signer_id, signer_user_id FROM signing_document_fields
			 WHERE id LIKE 'mfield-%' ORDER BY id`
		)
		expect(fields.rows).toEqual([
			expect.objectContaining({
				id: "mfield-other",
				signer_user_id: "stranger",
				quicksign_signer_id: null,
			}),
			expect.objectContaining({
				id: "mfield-unsigned",
				signer_user_id: null,
				quicksign_signer_id: "slot-linked",
			}),
		])
	})

	it("refuses the correction when the slot's meeting row is already signed", async () => {
		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, sequence_order, user_id, updated_at)
			 VALUES ('slot-linked', 'project-linked', 'principal', $1, 1, 'wrong-user', '2026-11-17T00:00:00.000Z')`,
			[WRONG_EMAIL]
		)
		await client.query(
			`INSERT INTO meeting_signature_requests (
				id, appointment_id, document_file_object_id, signer_user_id, signer_role, status, signed_at, updated_at
			) VALUES ('req-signed', 'appt-1', 'file-2', 'wrong-user', 'principal', 'signed', $1, $1)`,
			[new Date("2026-11-17T02:00:00.000Z")]
		)
		const failure = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-linked", recipientId: "slot-linked", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		expect(failure).toMatchObject({ code: "CONFLICT", data: { code: "ALREADY_SIGNED" } })
		const kept = await client.query(
			`SELECT count(*)::int AS n FROM meeting_signature_requests WHERE id = 'req-signed'`
		)
		expect(kept.rows[0].n).toBe(1)
	})

	it("refuses a closed project and a cancelled appointment", async () => {
		await client.query(
			`UPDATE quicksign_projects SET status = 'completed' WHERE id = 'project-free'`
		)
		const closed = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		expect(closed).toMatchObject({ code: "CONFLICT", data: { code: "PROJECT_CLOSED" } })
		await client.query(
			`UPDATE quicksign_projects SET status = 'pending_signatures' WHERE id = 'project-free'`
		)

		await client.query(
			`INSERT INTO quicksign_signers (id, project_id, role, email, sequence_order, user_id, updated_at)
			 VALUES ('slot-linked', 'project-linked', 'principal', $1, 1, 'wrong-user', '2026-11-17T00:00:00.000Z')`,
			[WRONG_EMAIL]
		)
		await client.query(`UPDATE appointments SET status = 'cancelled' WHERE id = 'appt-1'`)
		const ended = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-linked", recipientId: "slot-linked", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		// A cancelled appointment closes the ceremony; the lock refuses before eligibility does.
		expect(ended.code).toBe("CONFLICT")
		await client.query(`UPDATE appointments SET status = 'in_session' WHERE id = 'appt-1'`)
	})

	it("serializes a concurrent sign: whichever commits first makes the other fail", async () => {
		await client.query(
			`INSERT INTO signing_audit_events (quicksign_project_id, actor_user_id, event, assent_version_id, created_at)
			 VALUES ('project-free', 'wrong-user', 'assent_accepted', 'policy-v3', $1)`,
			[new Date("2026-11-17T01:00:00.000Z")]
		)
		// The sign commits first: the slot is signed, so the correction must refuse and
		// leave the mistaken signature and the old address exactly as they are.
		await service().signSigningField("wrong-user", {
			scope: standaloneScope,
			fieldId: "field-wrong",
			signatureType: "typed",
			signatureValue: "Someone Else",
		})
		const refused = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		expect(refused).toMatchObject({ code: "CONFLICT", data: { code: "ALREADY_SIGNED" } })
		const slot = await client.query(
			`SELECT email, user_id, access_generation FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(slot.rows[0]).toMatchObject({ email: WRONG_EMAIL, access_generation: 1 })
		// The mistaken signature is still on the document, under the account that made it.
		const inked = await client.query(
			`SELECT signature_value FROM signing_document_fields WHERE id = 'field-wrong'`
		)
		expect(inked.rows[0].signature_value).toBe("Someone Else")

		// The other order: the correction commits first, and the in-flight sign under the
		// old identity is refused rather than writing a mark.
		await seed()
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-free", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		const late = await failureOf(() =>
			service().signSigningField("wrong-user", {
				scope: standaloneScope,
				fieldId: "field-wrong",
				signatureType: "typed",
				signatureValue: "Someone Else",
			})
		)
		expect(late.code).toBe("FORBIDDEN")
		const field = await client.query(
			`SELECT signed_at, signature_value FROM signing_document_fields WHERE id = 'field-wrong'`
		)
		expect(field.rows[0]).toMatchObject({ signed_at: null, signature_value: null })
	})
})
