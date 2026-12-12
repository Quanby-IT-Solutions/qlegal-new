/**
 * T-015b AC-1.6 through the real `NotarizedRevisionsService.publish` on a real Postgres: draft
 * saved with `saveDraft`, then composed, sealed (the platform seal is mocked; the unsigned fallback
 * is the real no-seal path), stored and committed. The SC re-upload is mocked (no SC call). Then
 * the public verify endpoints (code and SHA-256 lookups) on the new, superseded and chained codes:
 * - an act switch with custom wording on an SC-synced act (scMetadataMismatch), unsigned;
 * - SC re-upload `reupload_pending` and `reupload_failed` (verify still says verified);
 * - a second correction, platform-sealed, that keeps the earlier wording (L-4);
 * and the ENB entry on every revised certificate equals the original's.
 *
 * Skips unless QA_PG_URL is a loopback database whose name ends in `_test` and DATABASE_URL is
 * that same database. Every row is keyed by a per-run prefix and removed afterwards.
 */

import "@/test-support/signing-spec-env"

import { createHash, randomBytes, randomUUID } from "node:crypto"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { Client } from "pg"

import {
	RevisionOverridesSchema,
	type DocumentVerificationResult,
	type RevisionOverridesInput,
} from "@repo/contracts"
import {
	formatCertificateEnb,
	formatManilaSwornDate,
	formatVerificationCode,
	generateVerificationCode,
	juratSnapshotFromNotarialRenderInput,
} from "@repo/notarial-pdf"
import { measurePdfStyleAllPages } from "@repo/notarial-pdf/testing"

import { QsignDocumentVerificationService } from "@/modules/v1/qsign-document-access/qsign-document-verification.service"
import * as notarizePackage from "@/modules/v1/qsign-signing/qsign-notarize-package"

import { BASE } from "./lib/certificate-test-fixture"
import { parseRenderInput, revisionDiffHash, serializeRenderInput } from "./lib/render-snapshot"
import { NotarizedRevisionsService } from "./notarized-revisions.service"

jest.mock("@/modules/v1/qsign-signing/qsign-notarize-package", () => {
	const actual = jest.requireActual("@/modules/v1/qsign-signing/qsign-notarize-package")
	return { ...actual, sealRevisionPackage: jest.fn(actual.sealRevisionPackage) }
})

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

jest.setTimeout(180_000)

const ACTOR = { userId: "", role: "super_admin" } as { userId: string; role: "super_admin" }
const ENB_COLUMNS =
	"act_number, act_type, title, parties, executed_at, book_no, page_no, entry_number, completion_status, description, sc_status, sc_external_ref"
const WORDING =
	"SUBSCRIBED AND SWORN to before me on {{date}} by the affiant named below, who exhibited competent evidence of identity."

// The sealed snapshot carries the ENP's signature ink (a 1x1 PNG), as a real seal does, and a
// numeric ENB entry (Doc 14, Page 2, Month 4, Series 2026).
const SEALED = {
	...BASE,
	enb: { docNo: 14, pageNo: 2, book: "4", series: "2026", display: "Doc 14 / Page 2 / Book 4" },
	enp: {
		...BASE.enp,
		signatureImage:
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
	},
}

const PRINTED_ENB = formatCertificateEnb(juratSnapshotFromNotarialRenderInput(SEALED).enb)

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
/** The certificate page's text (last page), whitespace collapsed. */
async function certificateText(bytes: Uint8Array) {
	const pages = await measurePdfStyleAllPages(bytes)
	return pages
		.at(-1)!
		.runs.map(run => run.text)
		.join(" ")
		.replace(/\s+/g, " ")
}

const req = () =>
	({ headers: {}, socket: { remoteAddress: "127.0.0.1" }, qlegalSessionContext: null }) as never

suite("T-015b AC-1.6 publish through the service (postgres)", () => {
	let pg: Client
	const p = `t015bp-${randomBytes(4).toString("hex")}`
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
	ACTOR.userId = ids.admin
	const originalCode = generateVerificationCode()
	const originalSha = randomBytes(32).toString("hex")
	const stored = new Map<string, Buffer>()
	let originalPdf: Uint8Array
	let uploads = 0

	const files = {
		readStoredFileBuffer: jest.fn(async (id: string) => {
			if (id === ids.docFile) return Buffer.from(originalPdf)
			const bytes = stored.get(id)
			if (!bytes) throw new Error(`No stored file ${id}`)
			return bytes
		}),
		uploadNotarizedPdfBuffer: jest.fn(
			async (input: { subOrgId: string; ownerUserId: string; buffer: Buffer }) => {
				const id = `${p}-upload-${++uploads}`
				stored.set(id, input.buffer)
				await pg.query(
					`insert into file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
					 values ($1, $2, $3, 'local', $1, 'application/pdf', $4, $5, 'notarized_document')`,
					[id, input.subOrgId, input.ownerUserId, input.buffer.length, sha(input.buffer)]
				)
				return { fileObjectId: id }
			}
		),
		discardOrphanUpload: jest.fn(async () => undefined),
	}
	// SC upload mocked: the publish only kicks it; the status is set by the commit.
	const registry = { reuploadCorrectedActDocuments: jest.fn(async () => undefined) }
	const accessLog = { append: jest.fn(async () => undefined) }
	const delivery = { schedule: jest.fn() }
	const svc = new NotarizedRevisionsService(
		files as never,
		registry as never,
		accessLog as never,
		delivery as never,
		null
	)
	const verifier = new QsignDocumentVerificationService({
		check: jest.fn(async () => undefined),
	} as never)
	const seal = notarizePackage.sealRevisionPackage as jest.MockedFunction<
		typeof notarizePackage.sealRevisionPackage
	>

	async function openDraft(baseAccessId: string, revisionNumber: number): Promise<string> {
		const id = randomUUID()
		await pg.query(
			`insert into notarized_document_revisions (id, base_access_id, created_by_user_id, revision_number, primary_quicksign_project_id, status, draft_version)
			 values ($1, $2, $3, $4, $5, 'draft', 1)`,
			[id, baseAccessId, ids.admin, revisionNumber, ids.project]
		)
		return id
	}

	async function publish(
		baseAccessId: string,
		revisionNumber: number,
		raw: RevisionOverridesInput
	) {
		const revisionId = await openDraft(baseAccessId, revisionNumber)
		const saved = await svc.saveDraft(
			{ revisionId, draftVersion: 1, overrides: RevisionOverridesSchema.parse(raw) },
			ACTOR
		)
		const result = await svc.publish(
			{
				revisionId,
				draftVersion: saved.draftVersion,
				reason: "The certificate printed the wrong notarial act",
				expectedBaseAccessId: baseAccessId,
				confirmDiffHash: revisionDiffHash(saved.diff),
			},
			ACTOR
		)
		return { revisionId, saved, result }
	}

	async function enbRow() {
		const { rows } = await pg.query(`select ${ENB_COLUMNS} from registry_acts where id = $1`, [
			ids.act,
		])
		return rows[0]
	}

	async function snapshotOf(accessId: string) {
		const { rows } = await pg.query(
			`select render_input from qsign_render_snapshots where access_id = $1`,
			[accessId]
		)
		return parseRenderInput(rows[0].render_input)
	}

	async function auditOf(revisionId: string) {
		const { rows } = await pg.query(
			`select metadata from signing_audit_events where quicksign_project_id = $1 and event = 'revision_published' and metadata->>'revisionId' = $2`,
			[ids.project, revisionId]
		)
		return rows[0].metadata as Record<string, unknown>
	}

	async function verifyCode(code: string) {
		const result = (await verifier.verify(
			code,
			req(),
			"manual_entry"
		)) as DocumentVerificationResult
		expect(result.status).toBe("verified")
		return result as Extract<DocumentVerificationResult, { status: "verified" }>
	}

	async function lookupSha(sha256: string) {
		const result = await verifier.lookupByHash(sha256, req())
		expect(result.status).toBe("matched")
		return (result as { verificationCode: string }).verificationCode
	}

	beforeAll(async () => {
		assertLocalTestUrl(url!)
		const doc = await PDFDocument.create()
		const page = doc.addPage([595.28, 841.89])
		page.drawText("Special Power of Attorney", {
			x: 72,
			y: 760,
			size: 14,
			font: await doc.embedFont(StandardFonts.TimesRoman),
		})
		originalPdf = await doc.save()

		pg = new Client({ connectionString: url })
		await pg.connect()
		await pg.query(
			`insert into users (id, name, email) values ($1, 'Admin', $2), ($3, 'Elena', $4)`,
			[ids.admin, `${p}-admin@example.test`, ids.enp, `${p}-enp@example.test`]
		)
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind) values ($1, $2, 'T-015b', 'individual')`,
			[ids.subOrg, ids.enp]
		)
		await pg.query(
			`insert into enp_profiles (user_id, sub_org_id, first_name, last_name, roll_no, npn_commission_no)
			 values ($1, $2, 'Elena', 'Santos', 'ENP-88421', 'HOST-77')`,
			[ids.enp, ids.subOrg]
		)
		await pg.query(
			`insert into file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 values ($1, $3, $4, 'local', $1, 'application/pdf', $5, $6, 'quicksign_document'),
			        ($2, $3, $4, 'local', $2, 'application/pdf', 10, $7, 'notarized_document')`,
			[
				ids.docFile,
				ids.sealedFile,
				ids.subOrg,
				ids.enp,
				originalPdf.length,
				sha(originalPdf),
				originalSha,
			]
		)
		await pg.query(
			`insert into quicksign_projects (id, title, document_file_object_id, enp_user_id, status, signing_provider, notarized_file_object_id, original_notarized_file_object_id, notarized_pdf_sha256, sealed_at)
			 values ($1, 'Special Power of Attorney', $2, $3, 'completed', 'qsign', $4, $4, $5, now())`,
			[ids.project, ids.docFile, ids.enp, ids.sealedFile, originalSha]
		)
		await pg.query(
			`insert into qsign_document_access (id, verification_code, notarized_file_object_id, primary_quicksign_project_id, enp_user_id, sha256, password_hash, sealed_at)
			 values ($1, $2, $3, $4, $5, $6, 'not-a-real-hash', now())`,
			[ids.access, originalCode, ids.sealedFile, ids.project, ids.enp, originalSha]
		)
		await pg.query(
			`insert into qsign_render_snapshots (access_id, primary_quicksign_project_id, source, render_input, layout_version, signer_count, notarized_at)
			 values ($1, $2, 'seal', $3, 11, 1, now())`,
			[ids.access, ids.project, JSON.stringify(serializeRenderInput(SEALED))]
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
		await pg.query(
			`delete from qsign_verification_events where access_id in (select id from qsign_document_access where primary_quicksign_project_id = $1)`,
			[ids.project]
		)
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

	let first: Awaited<ReturnType<typeof publish>>
	let enbBefore: unknown

	it("act switch + custom wording, unsigned fallback: real publish, SC re-upload kicked, ENB unchanged", async () => {
		enbBefore = await enbRow()
		first = await publish(ids.access, 1, {
			affiants: [],
			sealCards: {},
			textOverlays: [],
			certificate: {
				v: 1,
				baseActType: "ACKNOWLEDGMENT",
				fields: { "actType": "JURAT", "clause.text": WORDING },
				clauseForAct: "JURAT",
				acknowledged: ["actType", "clause.text"],
			},
		})
		const { result, revisionId } = first
		expect(seal).toHaveBeenCalledTimes(1)
		expect(result).toMatchObject({ revisionNumber: 1, platformSealed: false, scReupload: true })
		expect(registry.reuploadCorrectedActDocuments).toHaveBeenCalledWith([ids.act])
		expect(delivery.schedule).toHaveBeenCalledWith(revisionId)

		// The stored bytes are what was sealed, and their SHA is the one returned.
		const uploaded = stored.get(`${p}-upload-1`)!
		expect(sha(uploaded)).toBe(result.sha256)
		// The revised certificate prints the original ENB entry, the new act and the wording.
		const printed = await certificateText(uploaded)
		expect(PRINTED_ENB).toBe("14 - 2 - 4 - 2026")
		expect(printed).toContain(PRINTED_ENB)
		expect(printed).toContain("JURAT")
		expect(printed).toContain("SUBSCRIBED AND SWORN to before me on 15th day of April, 2026")

		expect(await enbRow()).toEqual(enbBefore)
		const { rows } = await pg.query(`select sc_upload_status from registry_acts where id = $1`, [
			ids.act,
		])
		expect(rows[0].sc_upload_status).toBe("reupload_pending")

		const snapshot = await snapshotOf(result.accessId)
		expect(snapshot.actType).toBe("JURAT")
		expect(snapshot.enb).toEqual(SEALED.enb)
		expect(Object.values(snapshot.clauseText ?? {})).toEqual([
			WORDING.replace("{{date}}", formatManilaSwornDate(BASE.notarizedAt)),
		])

		const audit = await auditOf(revisionId)
		expect(audit).toMatchObject({
			certificateFieldsChanged: ["actType", "clause.text"],
			acknowledged: ["actType", "clause.text"],
			actTypeChange: { from: "ACKNOWLEDGMENT", to: "JURAT" },
			clauseCustom: true,
			scMetadataMismatch: ["actType", "clause.text"],
			platformSeal: false,
			padesLevel: null,
		})
		expect(
			(audit.diff as { certificate: Array<{ key: string }> }).certificate.map(e => e.key)
		).toEqual(["actType", "clause.text"])
	})

	it("AC-1: the new code and the corrected bytes verify; reupload_pending shows no failure", async () => {
		const verified = await verifyCode(first.result.verificationCode)
		expect(verified.verificationCode).toBe(first.result.verificationCode)
		expect(verified.revision).toMatchObject({
			number: 1,
			originalCode: formatVerificationCode(originalCode),
			supersededAt: null,
		})
		expect(verified.entryVoided).toBe(false)
		expect(await lookupSha(first.result.sha256)).toBe(first.result.verificationCode)
	})

	it("AC-1: the superseded code and an upload of the superseded PDF (SHA) point to the new copy", async () => {
		expect(await lookupSha(originalSha)).toBe(formatVerificationCode(originalCode))
		const old = await verifyCode(originalCode)
		expect(old.revision).toMatchObject({
			number: 0,
			supersededByCode: first.result.verificationCode,
			currentCode: first.result.verificationCode,
		})
		expect(old.revision?.supersededAt).toBeTruthy()
	})

	it("reupload_failed: verify still says verified; SC record differs is on the admin detail only", async () => {
		await pg.query(
			`update registry_acts set sc_upload_status = 'reupload_failed', sc_upload_error = 'stub failure' where id = $1`,
			[ids.act]
		)
		const verified = await verifyCode(first.result.verificationCode)
		expect(JSON.stringify(verified)).not.toMatch(/reupload|record differs|scRecordDiffers/i)
		expect(await lookupSha(first.result.sha256)).toBe(first.result.verificationCode)

		const detail = await svc.get(ids.project, ACTOR)
		expect(detail.scRecordDiffers).toMatchObject({
			recordActType: "Acknowledgment",
			copyActType: "Jurat",
			actTypeDiffers: true,
			clauseCustom: true,
		})
	})

	it("a second correction, platform-sealed (mocked seal), keeps the wording; the chain verifies", async () => {
		seal.mockImplementationOnce(async input => ({
			bytes: new Uint8Array([...input.bytes, ...Buffer.from("\n% mocked platform seal\n")]),
			platformSealed: true,
			padesLevel: "B-B",
			padesNotes: [],
		}))
		const second = await publish(first.result.accessId, 2, {
			affiants: [],
			sealCards: {},
			textOverlays: [],
			certificate: {
				v: 1,
				baseActType: "JURAT",
				fields: { "enp.ptrNumber": "PTR-2" },
				acknowledged: [],
			},
		})
		expect(second.result).toMatchObject({ revisionNumber: 2, platformSealed: true })
		const { rows } = await pg.query(
			`select platform_sealed, pades_level from notarized_document_revisions where id = $1`,
			[second.revisionId]
		)
		expect(rows[0]).toEqual({ platform_sealed: true, pades_level: "B-B" })

		// L-4: only the PTR changed in this diff, but the copy still prints the earlier act and
		// wording, so the SC record still differs.
		const audit = await auditOf(second.revisionId)
		expect(audit).toMatchObject({
			certificateFieldsChanged: ["enp.ptrNumber"],
			actTypeChange: null,
			clauseCustom: true,
			scMetadataMismatch: ["actType", "clause.text"],
			platformSeal: true,
		})

		const printed = await certificateText(stored.get(`${p}-upload-2`)!)
		expect(printed).toContain(PRINTED_ENB)
		expect(printed).toContain("PTR No.: PTR-2")
		const snapshot = await snapshotOf(second.result.accessId)
		expect(snapshot.enb).toEqual(SEALED.enb)
		expect(snapshot.enp.ptrNumber).toBe("PTR-2")
		expect(snapshot.actType).toBe("JURAT")
		expect(await enbRow()).toEqual(enbBefore)

		// Every code and every PDF still resolves; the older ones point to the chain head.
		expect(await lookupSha(second.result.sha256)).toBe(second.result.verificationCode)
		expect(await lookupSha(first.result.sha256)).toBe(first.result.verificationCode)
		expect(await lookupSha(originalSha)).toBe(formatVerificationCode(originalCode))
		const head = await verifyCode(second.result.verificationCode)
		expect(head.revision).toMatchObject({ number: 2, supersededAt: null })
		for (const code of [originalCode, first.result.verificationCode]) {
			const older = await verifyCode(code)
			expect(older.revision?.currentCode).toBe(second.result.verificationCode)
		}
	})
})
