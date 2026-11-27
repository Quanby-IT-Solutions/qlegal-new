/**
 * T-015 MED-1 / L4 on a real Postgres: a sealed package shared by a primary and a linked
 * QuickSign project, plus the SC re-upload compare-and-swap.
 *
 * Skips unless QA_PG_URL is a loopback database whose name ends in `_test` and DATABASE_URL is
 * that same database. Every row is keyed by a per-run prefix and removed afterwards.
 */

import "@/test-support/signing-spec-env"

import { randomBytes, randomUUID } from "node:crypto"
import { Client } from "pg"

import type { RevisionDiff } from "@repo/contracts"
import { generateVerificationCode } from "@repo/notarial-pdf"

import {
	projectIdsForQsignDocumentAccess,
	type QsignDocumentAccessRow,
} from "@/modules/v1/qsign-document-access/lib/qsign-document-access.lookup"
import { writeScUploadOutcome } from "@/modules/v1/registry/lib/sc-reupload-guard"

import { parseRenderInput, serializeRenderInput } from "./lib/render-snapshot"
import { RevisionDeliveryService } from "./lib/revision-delivery.service"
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
	enb: { docNo: 15, pageNo: 2, book: "IX", series: "MMXXVI", display: "Doc 15 / Page 2 / Book IX" },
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
	textOverlays: { added: 0, removed: 0, changed: 0, items: [] },
	system: [],
}

suite("T-015 linked (shared) package + SC re-upload CAS (postgres)", () => {
	let pg: Client
	const p = `t015l-${randomBytes(4).toString("hex")}`
	const title = `${p} Shared SPA`
	const ids = {
		admin: `${p}-admin`,
		enp: `${p}-enp`,
		subOrg: `${p}-org`,
		docFile: `${p}-doc`,
		sealedFile: `${p}-sealed`,
		primary: `${p}-primary`,
		linked: `${p}-linked`,
		access: `${p}-access`,
		act: `${p}-act`,
		casAct: `${p}-cas-act`,
	}
	const emails = {
		enp: `${p}-enp@example.test`,
		primaryPrincipal: `${p}-pa@example.test`,
		linkedPrincipal: `${p}-lb@example.test`,
		linkedWitness: `${p}-lw@example.test`,
	}
	let fileCounter = 0
	let revisionId = ""

	const service = new NotarizedRevisionsService(
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		null
	)
	const sendNotarizedRevisionNotice = jest.fn().mockResolvedValue(undefined)
	const postDocumentRevisionSystemMessage = jest.fn().mockResolvedValue(true)
	const delivery = new RevisionDeliveryService(
		{ sendNotarizedRevisionNotice } as never,
		{
			readStoredFileBuffer: jest.fn().mockResolvedValue(Buffer.from("%PDF-1.7 corrected")),
		} as never,
		{ postDocumentRevisionSystemMessage } as never
	)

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

	beforeAll(async () => {
		assertLocalTestUrl(url!)
		pg = new Client({ connectionString: url })
		await pg.connect()
		await pg.query(
			`insert into users (id, name, email) values ($1, 'Admin', $2), ($3, 'Elena', $4)`,
			[ids.admin, `${p}-admin@example.test`, ids.enp, emails.enp]
		)
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind) values ($1, $2, 'T-015', 'individual')`,
			[ids.subOrg, ids.enp]
		)
		await pg.query(
			`insert into enp_profiles (user_id, sub_org_id, first_name, last_name) values ($1, $2, 'Elena', 'Santos')`,
			[ids.enp, ids.subOrg]
		)
		await pg.query(
			`insert into file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 values ($1, $3, $4, 'local', $1, 'application/pdf', 10, 'a', 'quicksign_document'),
			        ($2, $3, $4, 'local', $2, 'application/pdf', 10, 'b', 'notarized_document')`,
			[ids.docFile, ids.sealedFile, ids.subOrg, ids.enp]
		)
		// Primary and linked project share one sealed package (same notarized file).
		await pg.query(
			`insert into quicksign_projects (id, title, document_file_object_id, enp_user_id, status, signing_provider, notarized_file_object_id, original_notarized_file_object_id, notarized_pdf_sha256, sealed_at)
			 values ($1, $3, $4, $5, 'completed', 'qsign', $6, $6, 'b', now()),
			        ($2, $3, $4, $5, 'completed', 'qsign', $6, $6, 'b', now())`,
			[ids.primary, ids.linked, title, ids.docFile, ids.enp, ids.sealedFile]
		)
		await pg.query(
			`insert into quicksign_signers (project_id, first_name, last_name, email, role)
			 values ($1, 'Pat', 'Primary', $3, 'principal'),
			        ($2, 'Lee', 'Linked', $4, 'principal'),
			        ($2, 'Wes', 'Witness', $5, 'witness')`,
			[
				ids.primary,
				ids.linked,
				emails.primaryPrincipal,
				emails.linkedPrincipal,
				emails.linkedWitness,
			]
		)
		await pg.query(
			`insert into qsign_document_access (id, verification_code, notarized_file_object_id, primary_quicksign_project_id, enp_user_id, sha256, password_hash, sealed_at)
			 values ($1, $2, $3, $4, $5, 'b', 'not-a-real-hash', now())`,
			[ids.access, generateVerificationCode(), ids.sealedFile, ids.primary, ids.enp]
		)
		await pg.query(
			`insert into qsign_render_snapshots (access_id, primary_quicksign_project_id, source, render_input, layout_version, signer_count, notarized_at)
			 values ($1, $2, 'seal', $3, 11, 1, now())`,
			[ids.access, ids.primary, JSON.stringify(serializeRenderInput(RENDER_INPUT))]
		)
		await pg.query(
			`insert into registry_acts (id, enp_user_id, parties, act_type, act_number, executed_at, storage_expires_at, title, description, sc_status, sc_upload_status)
			 values ($1, $2, '[]', 'acknowledgment', '15', now(), now() + interval '10 years', 'SPA', $3, 'synced', 'uploaded'),
			        ($4, $2, '[]', 'acknowledgment', '16', now(), now() + interval '10 years', 'SPA', $5, 'pending_upload', 'reupload_pending')`,
			[
				ids.act,
				ids.enp,
				`QuickSign qlegal-file:${ids.docFile}`,
				ids.casAct,
				`QuickSign qlegal-file:${p}-cas`,
			]
		)
	})

	afterAll(async () => {
		if (!pg) return
		const like = `${p}%`
		const projects = [ids.primary, ids.linked]
		await pg.query(`delete from signing_audit_events where quicksign_project_id = any($1)`, [
			projects,
		])
		await pg.query(
			`delete from notarized_document_revisions where primary_quicksign_project_id = any($1)`,
			[projects]
		)
		await pg.query(
			`delete from qsign_render_snapshots where primary_quicksign_project_id = any($1)`,
			[projects]
		)
		await pg.query(
			`update qsign_document_access set superseded_by_access_id = null, root_access_id = null where primary_quicksign_project_id = any($1)`,
			[projects]
		)
		await pg.query(
			`delete from qsign_document_access where primary_quicksign_project_id = any($1)`,
			[projects]
		)
		await pg.query(`delete from quicksign_signers where project_id = any($1)`, [projects])
		await pg.query(`delete from registry_acts where id like $1`, [like])
		await pg.query(`delete from quicksign_projects where id like $1`, [like])
		await pg.query(`delete from file_objects where id like $1`, [like])
		await pg.query(`delete from enp_profiles where user_id like $1`, [like])
		await pg.query(`delete from sub_orgs where id like $1`, [like])
		await pg.query(`delete from users where id like $1`, [like])
		await pg.end()
		const { dbPool } = await import("@/common/database/database.client")
		await dbPool?.end?.()
	})

	it("lists the shared package once, under its primary project", async () => {
		const result = await service.list({ q: title, page: 1, limit: 20 } as never)
		expect(result.items.map(item => item.projectId)).toEqual([ids.primary])
		expect(result.total).toBe(1)
	})

	it("opening the linked project operates on the canonical (primary) package", async () => {
		const head = await (
			service as unknown as {
				revisableHead(id: string): Promise<{ project: { id: string }; access: { id: string } }>
			}
		).revisableHead(ids.linked)
		expect(head.project.id).toBe(ids.primary)
		expect(head.access.id).toBe(ids.access)
	})

	it("publish repoints every project in the package", async () => {
		const base = await access(ids.access)
		revisionId = randomUUID()
		await pg.query(
			`insert into notarized_document_revisions (id, base_access_id, created_by_user_id, revision_number, primary_quicksign_project_id, status, draft_version)
			 values ($1, $2, $3, 1, $4, 'draft', 1)`,
			[revisionId, base.id, ids.admin, ids.primary]
		)
		const fileObjectId = await newFile()
		const input = {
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
			primaryProjectId: ids.primary,
			enpUserId: ids.enp,
			documentFileObjectId: ids.docFile,
			revisionNumber: 1,
			verificationCode: generateVerificationCode(),
			fileObjectId,
			sha256: randomBytes(32).toString("hex"),
			password: "reused-verify-password-1",
			effectiveInput: RENDER_INPUT,
			layoutVersion: 11,
			fieldTextRendered: false,
			platformSealed: false,
			padesLevel: null,
			now: new Date(),
		} satisfies PublishCommit
		const result = await commitRevisionPublish(input)
		expect(result.projectIds).toEqual([ids.linked, ids.primary].sort())
		const { rows } = await pg.query(
			`select id, notarized_file_object_id, original_notarized_file_object_id from quicksign_projects where id = any($1) order by id`,
			[[ids.primary, ids.linked]]
		)
		for (const row of rows) {
			expect(row.notarized_file_object_id).toBe(fileObjectId)
			expect(row.original_notarized_file_object_id).toBe(ids.sealedFile)
		}
	})

	it("the superseded code still resolves every project (party access + History for linked signers)", async () => {
		const original = await access(ids.access)
		expect(original.supersededAt).not.toBeNull()
		expect(await projectIdsForQsignDocumentAccess(original)).toEqual(
			[ids.linked, ids.primary].sort()
		)
		const head = await access(original.supersededByAccessId!)
		expect(await projectIdsForQsignDocumentAccess(head)).toEqual([ids.linked, ids.primary].sort())
	})

	it("delivers the notice to every project's parties, once each", async () => {
		expect(await delivery.deliverOnce(revisionId, new Set())).toBe("done")
		const sent = sendNotarizedRevisionNotice.mock.calls.map(([to]) => String(to).toLowerCase())
		expect(sent.sort()).toEqual(
			[emails.enp, emails.primaryPrincipal, emails.linkedPrincipal, emails.linkedWitness].sort()
		)
		const byTo = new Map(
			sendNotarizedRevisionNotice.mock.calls.map(([to, mail]) => [
				String(to),
				mail as { text: string },
			])
		)
		// L7: the ENP is never told to ask their notary; principals are; witnesses get no password line.
		expect(byTo.get(emails.enp)!.text).not.toContain("Ask your notary")
		expect(byTo.get(emails.linkedPrincipal)!.text).toContain("Ask your notary")
		expect(byTo.get(emails.linkedWitness)!.text).not.toMatch(/password/i)
		expect(postDocumentRevisionSystemMessage).toHaveBeenCalledTimes(2)
		const { rows } = await pg.query(
			`select delivered_at from notarized_document_revisions where id = $1`,
			[revisionId]
		)
		expect(rows[0].delivered_at).not.toBeNull()
	})

	it("L4: a stale re-upload outcome never clobbers a newer reupload_pending (CAS)", async () => {
		const { db } = await import("@/common/database/database.client")
		const { registryActs } = await import("@repo/db/schema")
		const { eq } = await import("drizzle-orm")
		const read = async () =>
			(await db.select().from(registryActs).where(eq(registryActs.id, ids.casAct)))[0]!

		// Row as the rev-N upload read it (default now() has microseconds; the CAS still matches).
		const stale = await read()
		// Revision N+1 publishes meanwhile and flags the act again.
		await pg.query(
			`update registry_acts set sc_upload_status = 'reupload_pending', updated_at = updated_at + interval '2 seconds' where id = $1`,
			[ids.casAct]
		)
		const skipped = await writeScUploadOutcome(
			db,
			stale,
			{ scUploadStatus: "uploaded", scUploadError: null, updatedAt: new Date() },
			{ compareAndSwap: true }
		)
		expect(skipped).toBe(false)
		expect((await read()).scUploadStatus).toBe("reupload_pending")

		const fresh = await read()
		const written = await writeScUploadOutcome(
			db,
			fresh,
			{ scUploadStatus: "uploaded", scUploadError: null, updatedAt: new Date() },
			{ compareAndSwap: true }
		)
		expect(written).toBe(true)
		expect((await read()).scUploadStatus).toBe("uploaded")
	})
})
