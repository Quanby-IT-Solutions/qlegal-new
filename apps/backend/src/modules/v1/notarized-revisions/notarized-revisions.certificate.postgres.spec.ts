/**
 * T-015b certificate details on a real Postgres: an act-switch publish leaves the Notarial Book
 * entry (ENB numbers, act type, title) unchanged, writes the certificate audit, keeps party
 * History to field names, guards the ENP identity, and verifies the new and old codes (AC-1).
 *
 * Skips unless QA_PG_URL is a loopback database whose name ends in `_test` and DATABASE_URL is
 * that same database. Every row is keyed by a per-run prefix and removed afterwards. No SC call
 * is made (the publish only flags `reupload_pending`).
 */

import "@/test-support/signing-spec-env"

import { randomBytes, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { Client } from "pg"

import { CertificateOverridesSchema, type RevisionDiff } from "@repo/contracts"
import { generateVerificationCode } from "@repo/notarial-pdf"

import { documentRevisionInfo } from "@/modules/v1/qsign-document-access/lib/document-revision-info"
import {
	findQsignDocumentAccessByCode,
	findQsignDocumentAccessBySha256,
	type QsignDocumentAccessRow,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { revisionEventDetail } from "@/modules/v1/qsign-document-access/lib/signing-event-labels"

import {
	applyCertificateOverrides,
	computeCertificateDiff,
	scMetadataMismatch,
} from "./lib/certificate-overrides"
import { BASE, RECORDS } from "./lib/certificate-test-fixture"
import { parseRenderInput, serializeRenderInput } from "./lib/render-snapshot"
import { commitRevisionPublish, type PublishCommit } from "./lib/revision-publish"
import { NotarizedRevisionsService } from "./notarized-revisions.service"

const url = process.env.QA_PG_URL
const sameDb = Boolean(url && process.env.DATABASE_URL === url)
const suite = url && sameDb ? describe : describe.skip

function assertLocalTestUrl(value: string) {
	const parsed = new URL(value)
	if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!/_test$/.test(parsed.pathname))
		throw new Error(`Refusing non-test database ${parsed.pathname}`)
}

jest.setTimeout(60_000)

const ENB_COLUMNS =
	"act_number, act_type, title, parties, executed_at, book_no, page_no, entry_number, completion_status, description, sc_status, sc_external_ref"

suite("T-015b certificate details (postgres)", () => {
	let pg: Client
	const p = `t015b-${randomBytes(4).toString("hex")}`
	const ids = {
		admin: `${p}-admin`,
		enp: `${p}-enp`,
		otherEnp: `${p}-enp2`,
		subOrg: `${p}-org`,
		docFile: `${p}-doc`,
		sealedFile: `${p}-sealed`,
		project: `${p}-project`,
		access: `${p}-access`,
		act: `${p}-act`,
	}
	let fileCounter = 0

	async function newFile(): Promise<string> {
		const id = `${p}-file-${++fileCounter}`
		await pg.query(
			`insert into file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 values ($1, $2, $3, 'local', $1, 'application/pdf', 10, $4, 'notarized_document')`,
			[id, ids.subOrg, ids.enp, randomBytes(32).toString("hex")]
		)
		return id
	}

	async function access(id: string): Promise<QsignDocumentAccessRow> {
		const { db } = await import("@/common/database/database.client")
		const { qsignDocumentAccess } = await import("@repo/db/schema")
		const { eq } = await import("drizzle-orm")
		const [row] = await db.select().from(qsignDocumentAccess).where(eq(qsignDocumentAccess.id, id))
		return row!
	}

	async function openDraft(baseAccessId: string, revisionNumber: number): Promise<string> {
		const id = randomUUID()
		await pg.query(
			`insert into notarized_document_revisions (id, base_access_id, created_by_user_id, revision_number, primary_quicksign_project_id, status, draft_version)
			 values ($1, $2, $3, $4, $5, 'draft', 1)`,
			[id, baseAccessId, ids.admin, revisionNumber, ids.project]
		)
		return id
	}

	async function enbRow() {
		const { rows } = await pg.query(`select ${ENB_COLUMNS} from registry_acts where id = $1`, [
			ids.act,
		])
		return rows[0]
	}

	const certificate = CertificateOverridesSchema.parse({
		v: 1,
		baseActType: "ACKNOWLEDGMENT",
		fields: { "actType": "JURAT", "enp.ptrNumber": "PTR-2" },
		acknowledged: ["actType"],
	})

	async function commitInput(
		revisionId: string,
		base: QsignDocumentAccessRow,
		extra: Partial<PublishCommit> = {}
	) {
		const certDiff = computeCertificateDiff({
			base: BASE,
			certificate,
			records: RECORDS,
			sealCardPages: 0,
		})
		const diff: RevisionDiff = {
			affiants: [],
			sealCards: [],
			textOverlays: { added: 0, removed: 0, changed: 0 },
			system: certDiff.system,
			certificate: certDiff.certificate,
		}
		const sha256 = randomBytes(32).toString("hex")
		return {
			revisionId,
			draftVersion: 1,
			reason: "The certificate printed the wrong notarial act",
			diff,
			overrides: { affiants: [], sealCards: {}, textOverlays: [], certificate },
			actorUserId: ids.admin,
			base,
			primaryProjectId: ids.project,
			enpUserId: ids.enp,
			documentFileObjectId: ids.docFile,
			revisionNumber: base.revisionNumber + 1,
			verificationCode: generateVerificationCode(),
			fileObjectId: await newFile(),
			sha256,
			password: "reused-verify-password-1",
			effectiveInput: applyCertificateOverrides(BASE, certificate),
			layoutVersion: 11,
			fieldTextRendered: false,
			platformSealed: false,
			padesLevel: null,
			certificateAudit: {
				certificateOverridesVersion: 1,
				certificateFieldsChanged: certDiff.certificate.map(entry => entry.key),
				acknowledged: certificate.acknowledged,
				actTypeChange: { from: "ACKNOWLEDGMENT", to: "JURAT" },
				clauseCustom: false,
				scMetadataMismatch: scMetadataMismatch(
					applyCertificateOverrides(BASE, certificate),
					RECORDS
				),
			},
			now: new Date(),
			...extra,
		} satisfies PublishCommit
	}

	beforeAll(async () => {
		assertLocalTestUrl(url!)
		pg = new Client({ connectionString: url })
		await pg.connect()
		await pg.query(
			`insert into users (id, name, email) values ($1, 'Admin', $2), ($3, 'Elena', $4), ($5, 'Other', $6)`,
			[
				ids.admin,
				`${p}-admin@example.test`,
				ids.enp,
				`${p}-enp@example.test`,
				ids.otherEnp,
				`${p}-enp2@example.test`,
			]
		)
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind) values ($1, $2, 'T-015b', 'individual')`,
			[ids.subOrg, ids.enp]
		)
		await pg.query(
			`insert into enp_profiles (user_id, sub_org_id, first_name, last_name, roll_no, npn_commission_no)
			 values ($1, $3, 'Elena', 'Santos', 'ENP-88421', 'HOST-77'), ($2, $3, 'Other', 'Notary', $4, $5)`,
			[ids.enp, ids.otherEnp, ids.subOrg, `${p}-ROLL`, `${p}-COMM`]
		)
		await pg.query(
			`insert into file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 values ($1, $3, $4, 'local', $1, 'application/pdf', 10, 'a', 'quicksign_document'),
			        ($2, $3, $4, 'local', $2, 'application/pdf', 10, 'b', 'notarized_document')`,
			[ids.docFile, ids.sealedFile, ids.subOrg, ids.enp]
		)
		await pg.query(
			`insert into quicksign_projects (id, title, document_file_object_id, enp_user_id, status, signing_provider, notarized_file_object_id, original_notarized_file_object_id, notarized_pdf_sha256)
			 values ($1, 'Special Power of Attorney', $2, $3, 'completed', 'qsign', $4, $4, 'b')`,
			[ids.project, ids.docFile, ids.enp, ids.sealedFile]
		)
		await pg.query(
			`insert into qsign_document_access (id, verification_code, notarized_file_object_id, primary_quicksign_project_id, enp_user_id, sha256, password_hash, sealed_at)
			 values ($1, $2, $3, $4, $5, $6, 'not-a-real-hash', now())`,
			[
				ids.access,
				generateVerificationCode(),
				ids.sealedFile,
				ids.project,
				ids.enp,
				randomBytes(32).toString("hex"),
			]
		)
		await pg.query(
			`insert into qsign_render_snapshots (access_id, primary_quicksign_project_id, source, render_input, layout_version, signer_count, notarized_at)
			 values ($1, $2, 'seal', $3, 11, 1, now())`,
			[ids.access, ids.project, JSON.stringify(serializeRenderInput(BASE))]
		)
		await pg.query(
			`insert into registry_acts (id, enp_user_id, parties, act_type, act_number, book_no, page_no, executed_at, storage_expires_at, title, description, sc_status, sc_upload_status)
			 values ($1, $2, '[]', 'acknowledgment', '14', 'IX', '2', now(), now() + interval '10 years', 'SPA', $3, 'synced', 'uploaded')`,
			[ids.act, ids.enp, `QuickSign qlegal-file:${ids.docFile}`]
		)
	})

	afterAll(async () => {
		if (!pg) return
		const like = `${p}%`
		await pg.query(`delete from signing_audit_events where quicksign_project_id = $1`, [
			ids.project,
		])
		await pg.query(
			`delete from notarized_document_revisions where primary_quicksign_project_id = $1`,
			[ids.project]
		)
		await pg.query(`delete from qsign_render_snapshots where primary_quicksign_project_id = $1`, [
			ids.project,
		])
		await pg.query(
			`update qsign_document_access set superseded_by_access_id = null, root_access_id = null where primary_quicksign_project_id = $1`,
			[ids.project]
		)
		await pg.query(`delete from qsign_document_access where primary_quicksign_project_id = $1`, [
			ids.project,
		])
		await pg.query(`delete from registry_acts where id like $1`, [like])
		await pg.query(`delete from quicksign_projects where id like $1`, [like])
		await pg.query(`delete from enp_profiles where user_id like $1`, [like])
		await pg.query(`delete from file_objects where id like $1`, [like])
		await pg.query(`delete from sub_orgs where id like $1`, [like])
		await pg.query(`delete from users where id like $1`, [like])
		await pg.end()
		const { dbPool } = await import("@/common/database/database.client")
		await dbPool?.end?.()
	})

	let firstAccessId = ""
	let firstCode = ""
	let firstSha = ""

	it("an act-switch publish never writes the ENB entry (numbers, act type, title)", async () => {
		const before = await enbRow()
		const base = await access(ids.access)
		const input = await commitInput(await openDraft(base.id, 1), base)
		firstCode = input.verificationCode
		firstSha = input.sha256
		const result = await commitRevisionPublish(input)
		firstAccessId = result.accessId

		expect(await enbRow()).toEqual(before)
		const { rows } = await pg.query(`select sc_upload_status from registry_acts where id = $1`, [
			ids.act,
		])
		// The corrected PDF still re-uploads to SC (flag only; no SC call here).
		expect(rows[0].sc_upload_status).toBe("reupload_pending")

		const snapshot = await pg.query(
			`select render_input from qsign_render_snapshots where access_id = $1`,
			[result.accessId]
		)
		const stored = parseRenderInput(snapshot.rows[0].render_input)
		expect(stored.actType).toBe("JURAT")
		expect(stored.enb).toEqual(BASE.enb)
		expect(stored.enp.ptrNumber).toBe("PTR-2")
	})

	it("writes the certificate audit; party History lists field names, never values", async () => {
		const { rows } = await pg.query(
			`select metadata from signing_audit_events where quicksign_project_id = $1 and event = 'revision_published'`,
			[ids.project]
		)
		const metadata = rows[0].metadata
		expect(metadata).toMatchObject({
			certificateOverridesVersion: 1,
			certificateFieldsChanged: ["actType", "enp.ptrNumber"],
			acknowledged: ["actType"],
			actTypeChange: { from: "ACKNOWLEDGMENT", to: "JURAT" },
			scMetadataMismatch: ["actType"],
			actorRole: "super_admin",
		})
		const detail = revisionEventDetail(metadata)
		expect(detail).toBe(
			"Certificate details corrected: Act type, PTR No. Reason: The certificate printed the wrong notarial act"
		)
		expect(detail).not.toContain("PTR-2")
		expect(detail).not.toMatch(/maxwell/i)
	})

	it("AC-1: the new QS code and the corrected bytes verify; the old code points to the new one", async () => {
		const byCode = await findQsignDocumentAccessByCode(firstCode)
		expect(byCode?.id).toBe(firstAccessId)
		expect(byCode?.supersededAt ?? null).toBeNull()
		expect((await findQsignDocumentAccessBySha256(firstSha))?.id).toBe(firstAccessId)

		const old = await findQsignDocumentAccessByCode((await access(ids.access)).verificationCode)
		expect(old?.supersededByAccessId).toBe(firstAccessId)
		const info = await documentRevisionInfo(old!)
		expect(info?.supersededByCode?.replace(/-/g, "")).toBe(`QS${firstCode}`)
		expect(info?.currentCode?.replace(/-/g, "")).toBe(`QS${firstCode}`)
	})

	it("AC-1 across a chain: every older code points to the chain head", async () => {
		const head = await access(firstAccessId)
		const input = await commitInput(await openDraft(head.id, 2), head, {
			overrides: { affiants: [], sealCards: {}, textOverlays: [], certificate },
		})
		const result = await commitRevisionPublish(input)
		expect((await findQsignDocumentAccessByCode(input.verificationCode))?.id).toBe(result.accessId)
		for (const id of [ids.access, firstAccessId]) {
			const info = await documentRevisionInfo(await access(id))
			expect(info?.currentCode?.replace(/-/g, "")).toBe(`QS${input.verificationCode}`)
		}
		expect(await enbRow()).toMatchObject({
			act_type: "acknowledgment",
			book_no: "IX",
			page_no: "2",
			act_number: "14",
		})
	})

	it("refuses a roll or commission number that belongs to another ENP (ENP_IDENTITY_CHANGE)", async () => {
		const svc = new NotarizedRevisionsService(
			{} as never,
			{} as never,
			{} as never,
			{} as never,
			null
		)
		const ctx = {
			base: { project: { enpUserId: ids.enp }, snapshot: { input: BASE, layoutVersion: 11 } },
		}
		const normalize = (fields: Record<string, string>) =>
			(
				svc as unknown as { normalizeCertificate: (c: unknown, o: unknown) => Promise<unknown> }
			).normalizeCertificate(ctx, {
				affiants: [],
				sealCards: {},
				textOverlays: [],
				certificate: { v: 1, baseActType: "ACKNOWLEDGMENT", fields, acknowledged: [] },
			})
		for (const [key, value] of [
			["enp.rollNumber", `${p}-roll`],
			["enp.commissionNumber", ` ${p}-COMM `],
		] as const) {
			try {
				await normalize({ [key]: value })
				throw new Error("expected ENP_IDENTITY_CHANGE")
			} catch (error) {
				expect(error).toBeInstanceOf(ORPCError)
				expect((error as ORPCError<string, unknown>).data).toMatchObject({
					code: "ENP_IDENTITY_CHANGE",
					fieldKey: key,
				})
			}
		}
		// A typo fix that is nobody else's number passes.
		await expect(normalize({ "enp.rollNumber": "ENP-88412" })).resolves.toBeTruthy()
	})
})
