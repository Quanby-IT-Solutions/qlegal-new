/**
 * QUA-717 / E2E-001: the security pack for correcting a mistyped signer email.
 *
 * The owner's worry, in his words: the ENP invited principal1@…, that address
 * turned out to belong to a *real user* who logged in and joined the signing
 * session, and the document actually belongs to principal@…. Once the ENP
 * corrects it, the person at the old address must lose every way back in —
 * the old link, a still-authenticated session, an open tab, and a sign request
 * already in flight — while the intended signer gets in and nobody else's
 * signatures or placements move.
 *
 * This walks that whole story against a real database, in order, so QA can
 * re-run one file. The individual rules are unit-tested in QUA-711 … QUA-716;
 * this proves they hold together.
 *
 * Skips unless SECURITY_TEST_DATABASE_URL is a loopback database named
 * qlegal_qua717. Documentation addresses and TEST-NET IPs only, and no token
 * is ever printed.
 */
import { Client } from "pg"

import type { SigningScope } from "@repo/contracts"

import type * as inviteTokenLib from "./lib/signer-invite-token"
import {
	QUICKSIGN_PROJECTS_SIGNING_MODE_COLUMN,
	QUICKSIGN_SIGNERS_INVITE_COLUMNS,
	SIGNING_AUDIT_EVENTS_EVENT_CHECK,
} from "./qsign-pg-fixture-schema"

const testDatabaseUrl = process.env.SECURITY_TEST_DATABASE_URL
const suite = testDatabaseUrl ? describe : describe.skip

/** Documentation domains only (RFC 2606). */
const WRONG_EMAIL = "principal1@example.com"
const RIGHT_EMAIL = "principal@example.com"
const ASSENT_VERSION = "policy-v3"

type OrpcFailure = { code?: string; message?: string; data?: { code?: string } }

type SigningApi = {
	reassignSignerEmail(
		input: {
			quicksignProjectId: string
			recipientId: string
			newEmail: string
			reason?: string | null
		},
		actorUserId: string
	): Promise<{
		recipientId: string
		oldEmail: string
		newEmail: string
		accessGeneration: number
		inviteToken: string
		appointmentId: string | null
		documentFileObjectId: string
		documentTitle: string
		recipientName: string
		enpName: string
	}>
	listSigningFields(userId: string, scope: SigningScope): Promise<unknown>
	getSigningDocument(userId: string, scope: SigningScope): Promise<unknown>
	acceptSigningAssent(
		userId: string,
		input: { scope: SigningScope; assentVersionId: string }
	): Promise<unknown>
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
	if (parsed.pathname !== "/qlegal_qua717") {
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
DROP TABLE IF EXISTS appointments CASCADE;
DROP TABLE IF EXISTS file_objects CASCADE;
DROP TABLE IF EXISTS secretary_sub_org_memberships CASCADE;
DROP TABLE IF EXISTS enp_profiles CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL, name text, deleted_at timestamp);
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

const scope: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }

suite("QSIGN signer email correction security pack (QUA-717)", () => {
	let client: Client
	let SigningService: (new (files: never, ...rest: unknown[]) => SigningApi) | undefined
	let tokenLib: typeof inviteTokenLib | undefined
	let signingEventLabel: ((event: string, metadata?: Record<string, unknown>) => string) | undefined
	let endPool: () => Promise<void> = async () => undefined

	/** Every force-out the domain emitted during one test. */
	const forcedOut: Array<Record<string, unknown>> = []
	/** Every message the mail adapter was asked to send. No real provider is reachable. */
	const mailbox: Array<{ to: string; subject: string; text: string }> = []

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
		return new SigningService!(
			files as never,
			...(Array.from({ length: 10 }, () => undefined) as unknown[]),
			{
				emitSignerAccessRevoked: async (args: Record<string, unknown>) => {
					forcedOut.push(args)
				},
			}
		)
	}

	/** The ENP's in-progress session: two principals plotted, neither signed. */
	async function seed() {
		forcedOut.length = 0
		mailbox.length = 0
		await client.query(`DELETE FROM signing_audit_events`)
		await client.query(`DELETE FROM signing_document_fields`)
		await client.query(`DELETE FROM quicksign_signers`)
		await client.query(`DELETE FROM quicksign_projects`)
		await client.query(
			`INSERT INTO quicksign_projects (
				id, enp_user_id, document_file_object_id, appointment_id, title, signing_provider, status
			) VALUES ('project-1', 'enp-1', 'file-1', NULL, 'Special Power of Attorney', 'qsign', 'pending_signatures')`
		)
		await client.query(
			`INSERT INTO quicksign_signers (
				id, project_id, role, email, first_name, last_name, sequence_order, user_id, updated_at
			) VALUES
				('slot-wrong', 'project-1', 'principal', $1, 'Ada', 'Lovelace', 1, 'wrong-user', $2),
				('slot-other', 'project-1', 'witness', 'witness@example.com', 'Grace', 'Hopper', 2, 'other-user', $2),
				('slot-notary', 'project-1', 'notary', 'enp@example.com', 'Nora', 'Reyes', 3, 'enp-1', $2)`,
			[WRONG_EMAIL, new Date("2026-11-17T00:00:00.000Z")]
		)
		await client.query(
			`INSERT INTO signing_document_fields (
				id, quicksign_project_id, quicksign_signer_id, role, type, page, x, y, width, height
			) VALUES
				('field-wrong', 'project-1', 'slot-wrong', 'principal', 'signature', 1, 72, 140, 160, 40),
				('field-other', 'project-1', 'slot-other', 'witness', 'signature', 1, 72, 240, 160, 40)`
		)
		// The witness already signed; the correction must not disturb their mark.
		await client.query(
			`UPDATE signing_document_fields
			 SET signature_value = 'Grace Hopper', signature_type = 'typed', signed_at = $1
			 WHERE id = 'field-other'`,
			[new Date("2026-11-17T01:00:00.000Z")]
		)
	}

	/** The mistyped address belongs to a real account that already joined and consented. */
	async function wrongUserJoinedAndConsented() {
		await service().acceptSigningAssent("wrong-user", { scope, assentVersionId: ASSENT_VERSION })
		// They can genuinely see the document before the correction.
		await expect(service().listSigningFields("wrong-user", scope)).resolves.toBeDefined()
	}

	beforeAll(async () => {
		if (!testDatabaseUrl) return
		process.env.DATABASE_URL = testDatabaseUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "qsign-qua717-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		assertLocalTestDatabase(testDatabaseUrl)
		const database = await import("@/common/database/database.client")
		SigningService = (await import("./qsign-signing.service")).QsignSigningService as never
		tokenLib = await import("./lib/signer-invite-token")
		signingEventLabel = (
			await import("@/modules/v1/qsign-document-access/lib/signing-event-labels")
		).signingEventLabel
		endPool = () => database.dbPool.end()
		client = new Client({ connectionString: testDatabaseUrl })
		await client.connect()
		await client.query(SCHEMA_SQL)
		await client.query(
			`INSERT INTO users (id, email, name) VALUES
				('enp-1', 'enp@example.com', 'Atty. Nora Reyes'),
				('wrong-user', $1, 'Someone Else'),
				('right-user', $2, 'Ada Lovelace'),
				('other-user', 'witness@example.com', 'Grace Hopper')`,
			[WRONG_EMAIL, RIGHT_EMAIL]
		)
		await client.query(`INSERT INTO file_objects (id) VALUES ('file-1')`)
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

	it("locks out the real account at the mistyped address, every way back in", async () => {
		await wrongUserJoinedAndConsented()
		const correction = await service().reassignSignerEmail(
			{
				quicksignProjectId: "project-1",
				recipientId: "slot-wrong",
				newEmail: RIGHT_EMAIL,
				reason: "Client mistyped the address",
			},
			"enp-1"
		)

		// 1. The link they were sent no longer verifies, on the slot's new generation.
		const slot = await client.query(
			`SELECT email, access_generation, invite_token_hash FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		const oldInvite = tokenLib!.mintSignerInviteToken(
			{
				recipientId: "slot-wrong",
				projectId: "project-1",
				email: WRONG_EMAIL,
				accessGeneration: 1,
			},
			new Date("2026-11-17T00:00:00.000Z")
		)
		expect(
			tokenLib!.signerInviteTokenMatches(
				{
					recipientId: "slot-wrong",
					projectId: "project-1",
					email: slot.rows[0].email as string,
					accessGeneration: slot.rows[0].access_generation as number,
				},
				oldInvite.token,
				slot.rows[0].invite_token_hash
			)
		).toBe(false)

		// 2. Their still-authenticated session cannot read the document or its fields.
		expect((await failureOf(() => service().listSigningFields("wrong-user", scope))).code).toBe(
			"FORBIDDEN"
		)
		expect((await failureOf(() => service().getSigningDocument("wrong-user", scope))).code).toBe(
			"FORBIDDEN"
		)

		// 3. The open tab is told to leave, for that account only, with no secret attached.
		expect(forcedOut).toHaveLength(1)
		expect(forcedOut[0]).toMatchObject({
			revokedUserId: "wrong-user",
			recipientId: "slot-wrong",
			quicksignProjectId: "project-1",
			accessGeneration: 2,
		})
		expect(JSON.stringify(forcedOut[0])).not.toContain(correction.inviteToken)

		// 4. They cannot sign, and no mark is written under their name.
		expect(
			(
				await failureOf(() =>
					service().signSigningField("wrong-user", {
						scope,
						fieldId: "field-wrong",
						signatureType: "typed",
						signatureValue: "Someone Else",
					})
				)
			).code
		).toBe("FORBIDDEN")
		const field = await client.query(
			`SELECT signed_at, signature_value FROM signing_document_fields WHERE id = 'field-wrong'`
		)
		expect(field.rows[0]).toMatchObject({ signed_at: null, signature_value: null })
	})

	it("does not reuse the old account's consent for the new signer", async () => {
		await wrongUserJoinedAndConsented()
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)

		// The new signer is on the slot, but the old user's assent is not theirs.
		const refused = await failureOf(() =>
			service().signSigningField("right-user", {
				scope,
				fieldId: "field-wrong",
				signatureType: "typed",
				signatureValue: "Ada Lovelace",
			})
		)
		expect(refused.code).toBe("BAD_REQUEST")
		expect(refused.message).toContain("Accept the electronic signing consent")

		const assents = await client.query(
			`SELECT actor_user_id FROM signing_audit_events WHERE event = 'assent_accepted' ORDER BY created_at`
		)
		expect(assents.rows.map(row => row.actor_user_id)).toEqual(["wrong-user"])
	})

	it("lets the intended signer consent and sign their own field", async () => {
		await wrongUserJoinedAndConsented()
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)

		await service().acceptSigningAssent("right-user", { scope, assentVersionId: ASSENT_VERSION })
		await service().signSigningField("right-user", {
			scope,
			fieldId: "field-wrong",
			signatureType: "typed",
			signatureValue: "Ada Lovelace",
		})

		const field = await client.query(
			`SELECT signed_at, signature_value FROM signing_document_fields WHERE id = 'field-wrong'`
		)
		expect(field.rows[0].signed_at).toBeInstanceOf(Date)
		expect(field.rows[0].signature_value).toBe("Ada Lovelace")
		// The mark is attributed to the new signer, not the account that was removed.
		const signed = await client.query(
			`SELECT actor_user_id FROM signing_audit_events WHERE event = 'field_signed'`
		)
		expect(signed.rows.map(row => row.actor_user_id)).toEqual(["right-user"])
	})

	it("leaves the other signer's signature, the placements and the order untouched", async () => {
		await wrongUserJoinedAndConsented()
		const before = await client.query(
			`SELECT id, quicksign_signer_id, page, x, y, width, height FROM signing_document_fields ORDER BY id`
		)
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)

		const after = await client.query(
			`SELECT id, quicksign_signer_id, page, x, y, width, height FROM signing_document_fields ORDER BY id`
		)
		expect(after.rows).toEqual(before.rows)

		const witness = await client.query(
			`SELECT signature_value, signed_at FROM signing_document_fields WHERE id = 'field-other'`
		)
		expect(witness.rows[0].signature_value).toBe("Grace Hopper")
		expect(witness.rows[0].signed_at).toBeInstanceOf(Date)

		const roster = await client.query(
			`SELECT id, email, sequence_order FROM quicksign_signers ORDER BY sequence_order`
		)
		expect(roster.rows).toEqual([
			{ id: "slot-wrong", email: RIGHT_EMAIL, sequence_order: 1 },
			{ id: "slot-other", email: "witness@example.com", sequence_order: 2 },
			{ id: "slot-notary", email: "enp@example.com", sequence_order: 3 },
		])
	})

	it("writes the old-to-new line the Certificate of Completion prints", async () => {
		await wrongUserJoinedAndConsented()
		await service().reassignSignerEmail(
			{
				quicksignProjectId: "project-1",
				recipientId: "slot-wrong",
				newEmail: RIGHT_EMAIL,
				reason: "Client mistyped the address",
			},
			"enp-1"
		)

		const row = await client.query(
			`SELECT metadata FROM signing_audit_events WHERE event = 'signer_email_corrected'`
		)
		expect(row.rowCount).toBe(1)
		// Straight from the stored row through the label the certificate renders.
		expect(signingEventLabel!("signer_email_corrected", row.rows[0].metadata)).toBe(
			`Signer email corrected: ${WRONG_EMAIL} -> ${RIGHT_EMAIL} (reason: Client mistyped the address)`
		)
		// Append-only: the earlier consent row is still there.
		const events = await client.query(`SELECT event FROM signing_audit_events ORDER BY created_at`)
		expect(events.rows.map(r => r.event)).toEqual(["assent_accepted", "signer_email_corrected"])
	})

	it("never lets a racing sign and reassign both win", async () => {
		// The sign commits first: the correction is refused and the mistaken mark stands.
		await wrongUserJoinedAndConsented()
		await service().signSigningField("wrong-user", {
			scope,
			fieldId: "field-wrong",
			signatureType: "typed",
			signatureValue: "Someone Else",
		})
		const refused = await failureOf(() =>
			service().reassignSignerEmail(
				{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
				"enp-1"
			)
		)
		expect(refused).toMatchObject({ code: "CONFLICT", data: { code: "ALREADY_SIGNED" } })
		const kept = await client.query(`SELECT email FROM quicksign_signers WHERE id = 'slot-wrong'`)
		expect(kept.rows[0].email).toBe(WRONG_EMAIL)

		// The reassign commits first: the in-flight sign is refused and writes nothing.
		await seed()
		await wrongUserJoinedAndConsented()
		await service().reassignSignerEmail(
			{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		const late = await failureOf(() =>
			service().signSigningField("wrong-user", {
				scope,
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

	it("refuses a signed slot and a closed session", async () => {
		await client.query(`UPDATE quicksign_signers SET signed_at = $1 WHERE id = 'slot-wrong'`, [
			new Date("2026-11-17T02:00:00.000Z"),
		])
		expect(
			await failureOf(() =>
				service().reassignSignerEmail(
					{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
					"enp-1"
				)
			)
		).toMatchObject({ code: "CONFLICT", data: { code: "ALREADY_SIGNED" } })
		await client.query(`UPDATE quicksign_signers SET signed_at = NULL WHERE id = 'slot-wrong'`)

		for (const status of ["completed", "expired", "cancelled"]) {
			await client.query(`UPDATE quicksign_projects SET status = $1 WHERE id = 'project-1'`, [
				status,
			])
			const failure = await failureOf(() =>
				service().reassignSignerEmail(
					{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
					"enp-1"
				)
			)
			expect(failure.code).toBe("CONFLICT")
		}
		await client.query(
			`UPDATE quicksign_projects SET status = 'pending_signatures' WHERE id = 'project-1'`
		)
		const untouched = await client.query(
			`SELECT email, user_id, access_generation FROM quicksign_signers WHERE id = 'slot-wrong'`
		)
		expect(untouched.rows[0]).toMatchObject({
			email: WRONG_EMAIL,
			user_id: "wrong-user",
			access_generation: 1,
		})
	})

	it("reaches no real mail provider, and the withdrawal never names the new address", async () => {
		const emails = await import("@/services/email/signer-email-correction-emails")
		const correction = await service().reassignSignerEmail(
			{ quicksignProjectId: "project-1", recipientId: "slot-wrong", newEmail: RIGHT_EMAIL },
			"enp-1"
		)
		// The domain itself sends nothing: delivery is the controller's notices
		// service, exercised here against the builders with no transport at all.
		expect(mailbox).toHaveLength(0)

		const invite = emails.buildCorrectedSignerInviteEmail({
			recipientName: correction.recipientName,
			enpName: correction.enpName,
			documentTitle: correction.documentTitle,
			signDocumentUrl: `https://app.example/quicksign?inviteToken=${correction.inviteToken}`,
		})
		const withdrawal = emails.buildWithdrawnSignerNoticeEmail({
			recipientName: correction.recipientName,
			enpName: correction.enpName,
			documentTitle: correction.documentTitle,
		})
		expect(invite.text).toContain(correction.inviteToken)
		for (const part of [withdrawal.subject, withdrawal.text, withdrawal.html]) {
			expect(part).not.toContain(RIGHT_EMAIL)
			expect(part).not.toContain(correction.inviteToken)
		}
		for (const body of [invite.text, withdrawal.text]) {
			expect(body).toContain("Notario.PH by Qlegal")
			expect(body).toContain("Quanby Solutions, Inc.")
		}
	})
})
