/**
 * T-015 publish transaction on a real Postgres (full schema, both T-015 migrations applied).
 *
 * Skips unless QA_PG_URL is a loopback database whose name ends in `_test` and DATABASE_URL is
 * that same database. Every row is keyed by a per-run prefix and removed afterwards.
 */

import "@/test-support/signing-spec-env"

import { randomBytes, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { Client } from "pg"

import type { RevisionDiff } from "@repo/contracts"
import { generateVerificationCode } from "@repo/notarial-pdf"

import { documentRevisionInfo } from "@/modules/v1/qsign-document-access/lib/document-revision-info"
import type { QsignDocumentAccessRow } from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"

import { parseRenderInput, serializeRenderInput } from "./lib/render-snapshot"
import { commitRevisionPublish, type PublishCommit } from "./lib/revision-publish"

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

// A short lock wait so the busy-document test does not sit for the 30 s default.
jest.mock("@/common/signing/pdf-limits", () => {
	const actual = jest.requireActual("@/common/signing/pdf-limits")
	return { ...actual, pdfLimits: () => ({ ...actual.pdfLimits(), lockWaitMs: 300 }) }
})

const RENDER_INPUT = parseRenderInput({
	enp: {
		fullName: "Elena Cruz Santos",
		rollNumber: "ENP-88421",
		commissionNumber: "HOST-77",
		commissionValidUntil: "2028-12-31",
		ptrNumber: "PTR-1",
		ptrDate: "2026-01-15",
		ptrPlace: "Cebu City",
		ibpNumber: "IBP-1",
		ibpDate: "2026-01-15",
		ibpChapter: "Cebu",
		email: "elena@notario.example",
		businessAddress: "1 Host Street, Cebu",
		mcleComplianceNumber: "MCLE-1",
		mcleComplianceDate: "2026-01-15",
		ulasCompliance: null,
		signatureImage: null,
	},
	enb: { docNo: 14, pageNo: 2, book: "IX", series: "MMXXVI", display: "Doc 14 / Page 2 / Book IX" },
	edst: { status: "PAID", reference: "BIR-1", amount: "PHP 250.00", dsCode: "DS", docType: "SPA" },
	affiants: [
		{
			fullName: "Pedro Alvarez",
			competentEvidence: {
				idType: "UMID",
				idNumber: "UM-1",
				issuedOn: "2019-03-01",
				issuedPlace: "Cebu",
			},
		},
	],
	actType: "ACKNOWLEDGMENT",
	clauseText: { acknowledgment: "Acknowledged before the officer." },
	verifyUrl: "https://verify.example/act",
	qrPayload: "https://verify.example/act/1",
	notarizedAt: "2026-04-15T02:00:00.000Z",
	ipLocation: "Cebu City",
	mode: "IEN",
})

const DIFF: RevisionDiff = {
	affiants: [{ index: 0, field: "fullName", before: "Pedro Alvarez", after: "Pedro Álvarez" }],
	sealCards: [],
	textOverlays: { added: 0, removed: 0, changed: 0 },
	system: [],
}

suite("T-015 commitRevisionPublish (postgres)", () => {
	let pg: Client
	const p = `t015-${randomBytes(4).toString("hex")}`
	const ids = {
		admin: `${p}-admin`,
		enp: `${p}-enp`,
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

	function newCode(): string {
		return generateVerificationCode()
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

	async function commitInput(
		revisionId: string,
		base: QsignDocumentAccessRow,
		extra: Partial<PublishCommit> = {}
	) {
		return {
			revisionId,
			draftVersion: 1,
			reason: "Corrected the principal's name spelling",
			diff: DIFF,
			overrides: {
				affiants: [{ index: 0, fullName: "Pedro Álvarez" }],
				sealCards: {},
				textOverlays: [],
			},
			actorUserId: ids.admin,
			base,
			primaryProjectId: ids.project,
			enpUserId: ids.enp,
			documentFileObjectId: ids.docFile,
			revisionNumber: base.revisionNumber + 1,
			verificationCode: newCode(),
			fileObjectId: await newFile(),
			sha256: randomBytes(32).toString("hex"),
			password: "reused-verify-password-1",
			effectiveInput: RENDER_INPUT,
			layoutVersion: 11,
			fieldTextRendered: false,
			platformSealed: false,
			padesLevel: null,
			now: new Date(),
			...extra,
		} satisfies PublishCommit
	}

	async function code(promise: Promise<unknown>): Promise<string | undefined> {
		try {
			await promise
		} catch (error) {
			if (error instanceof ORPCError) return (error.data as { code?: string })?.code
			throw error
		}
		return undefined
	}

	beforeAll(async () => {
		assertLocalTestUrl(url!)
		pg = new Client({ connectionString: url })
		await pg.connect()
		await pg.query(
			`insert into users (id, name, email) values ($1, 'Admin', $2), ($3, 'Elena', $4)`,
			[ids.admin, `${p}-admin@example.test`, ids.enp, `${p}-enp@example.test`]
		)
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind) values ($1, $2, 'T-015', 'individual')`,
			[ids.subOrg, ids.enp]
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
			 values ($1, $2, $3, $4, $5, 'b', 'not-a-real-hash', now())`,
			[ids.access, newCode(), ids.sealedFile, ids.project, ids.enp]
		)
		await pg.query(
			`insert into qsign_render_snapshots (access_id, primary_quicksign_project_id, source, render_input, layout_version, signer_count, notarized_at)
			 values ($1, $2, 'seal', $3, 11, 1, now())`,
			[ids.access, ids.project, JSON.stringify(serializeRenderInput(RENDER_INPUT))]
		)
		await pg.query(
			`insert into registry_acts (id, enp_user_id, parties, act_type, act_number, executed_at, storage_expires_at, title, description, sc_status, sc_upload_status)
			 values ($1, $2, '[]', 'acknowledgment', '14', now(), now() + interval '10 years', 'SPA', $3, 'synced', 'uploaded')`,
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
		await pg.query(`delete from file_objects where id like $1`, [like])
		await pg.query(`delete from sub_orgs where id like $1`, [like])
		await pg.query(`delete from users where id like $1`, [like])
		await pg.end()
		const { dbPool } = await import("@/common/database/database.client")
		await dbPool?.end?.()
	})

	it("a failure inside the transaction rolls every row back", async () => {
		const base = await access(ids.access)
		const revisionId = await openDraft(base.id, 1)
		const input = await commitInput(revisionId, base, {
			// The password inside the reason trips the audit secret check after every write ran.
			reason: "Leaked reused-verify-password-1 here",
		})
		await expect(commitRevisionPublish(input)).rejects.toThrow(/secret/)
		const after = await access(ids.access)
		expect(after.supersededAt).toBeNull()
		const { rows } = await pg.query(
			`select status from notarized_document_revisions where id = $1`,
			[revisionId]
		)
		expect(rows[0].status).toBe("draft")
		const project = await pg.query(
			`select notarized_file_object_id, current_revision_number from quicksign_projects where id = $1`,
			[ids.project]
		)
		expect(project.rows[0]).toEqual({
			notarized_file_object_id: ids.sealedFile,
			current_revision_number: 0,
		})
		const count = await pg.query(
			`select count(*)::int as n from qsign_document_access where primary_quicksign_project_id = $1`,
			[ids.project]
		)
		expect(count.rows[0].n).toBe(1)
		await pg.query(`update notarized_document_revisions set status = 'discarded' where id = $1`, [
			revisionId,
		])
	})

	it("refuses a stale draft version", async () => {
		const base = await access(ids.access)
		const revisionId = await openDraft(base.id, 1)
		expect(
			await code(commitRevisionPublish(await commitInput(revisionId, base, { draftVersion: 7 })))
		).toBe("DRAFT_STALE")
		await pg.query(`update notarized_document_revisions set status = 'discarded' where id = $1`, [
			revisionId,
		])
	})

	let firstAccessId = ""
	let firstCode = ""

	it("publishes: new QS code on the same ENB entry, original immutable, chain linked, SC re-upload flagged", async () => {
		const base = await access(ids.access)
		const revisionId = await openDraft(base.id, 1)
		const input = await commitInput(revisionId, base)
		firstCode = input.verificationCode
		const result = await commitRevisionPublish(input)
		firstAccessId = result.accessId
		expect(result.projectIds).toEqual([ids.project])
		expect(result.scReuploadActIds).toEqual([ids.act])

		const original = await access(ids.access)
		expect(original.notarizedFileObjectId).toBe(ids.sealedFile)
		expect(original.sha256).toBe("b")
		expect(original.supersededByAccessId).toBe(result.accessId)
		expect(original.supersedeReason).toBe(input.reason)

		const next = await access(result.accessId)
		expect(next.revisionNumber).toBe(1)
		expect(next.rootAccessId).toBe(ids.access)
		expect(next.notarizedFileObjectId).toBe(input.fileObjectId)

		const project = await pg.query(
			`select notarized_file_object_id, original_notarized_file_object_id, current_revision_number from quicksign_projects where id = $1`,
			[ids.project]
		)
		expect(project.rows[0]).toEqual({
			notarized_file_object_id: input.fileObjectId,
			original_notarized_file_object_id: ids.sealedFile,
			current_revision_number: 1,
		})
		const act = await pg.query(
			`select sc_upload_status, parties, title from registry_acts where id = $1`,
			[ids.act]
		)
		expect(act.rows[0]).toEqual({ sc_upload_status: "reupload_pending", parties: [], title: "SPA" })

		const audits = await pg.query(
			`select event, metadata from signing_audit_events where quicksign_project_id = $1 order by event`,
			[ids.project]
		)
		expect(audits.rows.map(row => row.event)).toEqual(["revision_published", "superseded"])
		expect(JSON.stringify(audits.rows)).not.toContain("reused-verify-password-1")

		const snapshot = await pg.query(
			`select source from qsign_render_snapshots where access_id = $1`,
			[result.accessId]
		)
		expect(snapshot.rows[0].source).toBe("revision")

		const revision = await pg.query(
			`select status, result_access_id from notarized_document_revisions where id = $1`,
			[revisionId]
		)
		expect(revision.rows[0]).toEqual({ status: "published", result_access_id: result.accessId })
	})

	it("the verify chain: old code says superseded by the new one; the new one names the original", async () => {
		const old = await documentRevisionInfo(await access(ids.access))
		expect(old?.supersededByCode?.replace(/-/g, "")).toBe(`QS${firstCode}`)
		expect(old?.currentCode?.replace(/-/g, "")).toBe(`QS${firstCode}`)
		const head = await documentRevisionInfo(await access(firstAccessId))
		expect(head?.number).toBe(1)
		expect(head?.currentCode).toBeNull()
		expect(head?.originalCode).toBeTruthy()
		expect(JSON.stringify(head)).not.toContain("Corrected the principal")
	})

	it("a draft opened on the superseded copy is refused (REVISION_BASE_STALE)", async () => {
		const stale = await access(ids.access)
		const revisionId = await openDraft(stale.id, 2)
		expect(await code(commitRevisionPublish(await commitInput(revisionId, stale)))).toBe(
			"REVISION_BASE_STALE"
		)
		await pg.query(`update notarized_document_revisions set status = 'discarded' where id = $1`, [
			revisionId,
		])
	})

	it("a voided ENB entry cannot be corrected (ENTRY_VOIDED)", async () => {
		await pg.query(`update registry_acts set completion_status = 'void' where id = $1`, [ids.act])
		const head = await access(firstAccessId)
		const revisionId = await openDraft(head.id, 2)
		expect(await code(commitRevisionPublish(await commitInput(revisionId, head)))).toBe(
			"ENTRY_VOIDED"
		)
		await pg.query(`update notarized_document_revisions set status = 'discarded' where id = $1`, [
			revisionId,
		])
		await pg.query(`update registry_acts set completion_status = 'completed' where id = $1`, [
			ids.act,
		])
	})

	it("another transaction holding the document answers REVISION_BUSY, not a hang", async () => {
		const head = await access(firstAccessId)
		const revisionId = await openDraft(head.id, 2)
		const holder = new Client({ connectionString: url })
		await holder.connect()
		try {
			await holder.query("begin")
			await holder.query("select id from quicksign_projects where id = $1 for update", [
				ids.project,
			])
			expect(await code(commitRevisionPublish(await commitInput(revisionId, head)))).toBe(
				"REVISION_BUSY"
			)
		} finally {
			await holder.query("rollback")
			await holder.end()
		}
		await pg.query(`update notarized_document_revisions set status = 'discarded' where id = $1`, [
			revisionId,
		])
	})

	it("a second correction chains to the same root", async () => {
		const head = await access(firstAccessId)
		const revisionId = await openDraft(head.id, 2)
		const result = await commitRevisionPublish(await commitInput(revisionId, head))
		const second = await access(result.accessId)
		expect(second.revisionNumber).toBe(2)
		expect(second.rootAccessId).toBe(ids.access)
		const original = await documentRevisionInfo(await access(ids.access))
		expect(original?.currentCode?.replace(/-/g, "")).toContain(second.verificationCode)
	})
})
