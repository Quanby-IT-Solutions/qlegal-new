/**
 * T-007 scope addition: a superadmin uploads a commission certificate for a user and it is
 * approved at once. Against a disposable loopback `*_test` database: approve-on-upload, the audit
 * row in the same transaction, the replace flag and its 409s, the race with a concurrent change,
 * the revoked lineage, the refusals, the one notice email, and that the strict notarial guard
 * still pauses notarization when Roll, NPN or validity are missing.
 *
 * Skips unless QA_PG_URL is set. Storage is mocked (the file row is inserted directly); no email
 * provider is called.
 */
import { randomBytes } from "node:crypto"
import { existsSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Client } from "pg"

const qaUrl = process.env.QA_PG_URL
jest.setTimeout(240_000)
const suite = qaUrl ? describe : describe.skip

function assertLocalTestUrl(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!/^\/[A-Za-z0-9_]+_test$/.test(parsed.pathname)) {
		throw new Error(`Refusing database ${parsed.pathname}`)
	}
}

const P = `t007u${Date.now().toString(36)}`
const IDS = {
	superAdmin: `${P}_sa`,
	lawyer: `${P}_law`,
	plainClient: `${P}_cli`,
	staff: `${P}_staff`,
	gone: `${P}_gone`,
	org: `${P}_org`,
}
const USERS = [IDS.superAdmin, IDS.lawyer, IDS.plainClient, IDS.staff, IDS.gone]

type FilesServiceLike = {
	uploadMultipart: (args: unknown) => Promise<{ fileObjectId: string }>
	adminUploadEnpCommissionCertificateForUser: (args: {
		actorUserId: string
		file: Express.Multer.File
		fields: {
			userId: string
			replace: boolean
			clearRevocation: boolean
			expectedRevision?: string
		}
	}) => Promise<{ certificate: Record<string, unknown>; replaced: boolean }>
	uploadEnpCommissionCertificate: (args: {
		userId: string
		file: Express.Multer.File
	}) => Promise<unknown>
}

suite("T-007 superadmin upload on behalf (local test database)", () => {
	let pg: Client
	let files: FilesServiceLike
	let uploadSpy: jest.SpyInstance
	let sentEmails: { to: string; template: string; vars: Record<string, string> }[]
	let failNextEmail = false
	let duringUpload: (() => Promise<void>) | null = null
	let assertGuard: (userId: string) => Promise<{ ok: boolean }>
	let formatReason: (gaps: unknown) => string | null
	let gapsOf: (input: unknown) => unknown
	let deletedObjects: string[] = []
	let lastFile: Express.Multer.File | null = null
	/** A real multer-style temp file: the service sniffs its bytes and deletes it afterwards. */
	const freshFile = (content = "%PDF-1.4 certificate", mimetype = "application/pdf") => {
		const path = join(tmpdir(), `t007u-${randomBytes(6).toString("hex")}.upload`)
		writeFileSync(path, content)
		lastFile = {
			path,
			mimetype,
			size: 1024,
			originalname: "certificate.pdf",
		} as Express.Multer.File
		return lastFile
	}

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.TZ = "UTC"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()

		const { FilesService } = await import("@/modules/v1/files/files.service")
		const email = {
			sendTransactional: async (to: string, template: string, vars: Record<string, string>) => {
				if (failNextEmail) {
					failNextEmail = false
					throw new Error("provider down")
				}
				sentEmails.push({ to, template, vars })
			},
		}
		const noop = new Proxy({}, { get: () => () => undefined })
		const storage = {
			deleteObject: async ({ bucket, key }: { bucket: string; key: string }) => {
				deletedObjects.push(`${bucket}/${key}`)
			},
		}
		files = new FilesService(
			storage as never,
			noop as never,
			noop as never,
			email as never
		) as unknown as FilesServiceLike
		// Storage is mocked: record a file row for the target and hand back its id.
		uploadSpy = jest.spyOn(files, "uploadMultipart").mockImplementation(async raw => {
			const args = raw as { subOrgId: string; userId: string; rawPurpose: string }
			if (duringUpload) await duringUpload()
			const { rows } = await pg.query(
				`insert into file_objects(sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
				 values($1,$2,'qlegal-documents',$3,'application/pdf',1024,'x',$4) returning id`,
				[args.subOrgId, args.userId, `${P}/${randomBytes(4).toString("hex")}`, args.rawPurpose]
			)
			return { fileObjectId: rows[0].id as string }
		})
		;({ assertEnpCommissionAllowsNotarialActs: assertGuard } =
			await import("@/modules/v1/auth-profile/lib/assert-enp-commission-active"))
		const contracts = await import("@repo/contracts")
		formatReason = contracts.formatCannotNotarizeReason as never
		gapsOf = contracts.commissionNotarizationGaps as never
		await seed()
	})

	afterAll(async () => {
		if (!qaUrl) return
		await pg.query("DROP TRIGGER IF EXISTS qa_fail_t007u_audit ON audit_events")
		await pg.query("DROP FUNCTION IF EXISTS qa_fail_t007u_audit()")
		await wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
	})

	beforeEach(async () => {
		if (!qaUrl) return
		sentEmails = []
		failNextEmail = false
		duringUpload = null
		deletedObjects = []
		lastFile = null
		uploadSpy.mockClear()
		await resetLawyer("none", 0)
	})

	async function wipe() {
		await pg.query(`delete from audit_events where target_id = any($1)`, [USERS])
		await pg.query(
			`update enp_profiles set commission_certificate_file_object_id=null where user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from file_objects where s3_key like $1`, [`${P}/%`])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where id = $1`, [IDS.org])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function seed() {
		await wipe()
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role,deleted_at) values($1,$1,$1||'@example.invalid',$2,$3)`,
				[
					id,
					id === IDS.superAdmin ? "super_admin" : id === IDS.staff ? "admin" : "none",
					id === IDS.gone ? new Date() : null,
				]
			)
		}
		await pg.query(
			`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'T007u solo','personal')`,
			[IDS.org, IDS.lawyer]
		)
		// A course-complete lawyer with no Roll, NPN or validity on file.
		await pg.query(
			`insert into enp_profiles(user_id,sub_org_id,first_name,last_name,certificate_status,
				course_completed_at,services_provided,city_province)
			 values($1,$2,'Lito','Reyes','certified',now() - interval '1 year','[]'::jsonb,'Makati')`,
			[IDS.lawyer, IDS.org]
		)
	}

	async function resetLawyer(status: string, revision: number) {
		await pg.query(
			`update enp_profiles set commission_certificate_status=$2, commission_certificate_revision=$3,
				commission_certificate_file_object_id=null, commission_certificate_reviewed_at=null,
				commission_certificate_reviewed_by_user_id=null, commission_certificate_uploaded_by_user_id=null,
				commission_certificate_revoked_at=null, commission_certificate_revoked_by_user_id=null,
				commission_certificate_revocation_reason=null
			 where user_id=$1`,
			[IDS.lawyer, status, revision]
		)
		await pg.query(`delete from audit_events where target_id=$1`, [IDS.lawyer])
	}

	async function row() {
		const { rows } = await pg.query(
			`select commission_certificate_status as status, commission_certificate_revision as revision,
				commission_certificate_file_object_id as file_id, commission_certificate_reviewed_by_user_id as reviewed_by,
				commission_certificate_reviewed_at as reviewed_at, commission_certificate_uploaded_by_user_id as uploaded_by,
				commission_certificate_revoked_at as revoked_at
			 from enp_profiles where user_id = $1`,
			[IDS.lawyer]
		)
		return rows[0]
	}

	async function audits() {
		const { rows } = await pg.query(
			`select actor_user_id, target_id, payload from audit_events
			 where event_type = 'admin_enp_commission_certificate_uploaded_for_user' and target_id = $1`,
			[IDS.lawyer]
		)
		return rows
	}

	const upload = (
		fields: {
			userId?: string
			replace?: boolean
			clearRevocation?: boolean
			expectedRevision?: string
		} = {},
		file: Express.Multer.File = freshFile()
	) =>
		files.adminUploadEnpCommissionCertificateForUser({
			actorUserId: IDS.superAdmin,
			file,
			fields: { userId: IDS.lawyer, replace: false, clearRevocation: false, ...fields },
		})

	it("approves on upload, with the reviewer, the audit row and one notice email", async () => {
		const result = await upload()
		expect(result.replaced).toBe(false)
		expect(result.certificate).toMatchObject({
			status: "approved",
			uploadedByEmail: `${IDS.superAdmin}@example.invalid`,
		})

		const current = await row()
		expect(current).toMatchObject({
			status: "approved",
			revision: 1,
			reviewed_by: IDS.superAdmin,
			uploaded_by: IDS.superAdmin,
		})
		expect(current.reviewed_at).toBeInstanceOf(Date)
		expect(current.file_id).toBeTruthy()

		const [audit, ...extra] = await audits()
		expect(extra).toHaveLength(0)
		expect(audit.actor_user_id).toBe(IDS.superAdmin)
		expect(audit.payload).toMatchObject({
			actorId: IDS.superAdmin,
			targetUserId: IDS.lawyer,
			fileObjectId: current.file_id,
			oldStatus: "none",
			newStatus: "approved",
			replaced: false,
			revision: 1,
		})

		expect(sentEmails).toEqual([
			{
				to: `${IDS.lawyer}@example.invalid`,
				template: "enp_commission_certificate_uploaded_for_you",
				vars: expect.objectContaining({
					name: "Lito",
					missing: "Roll number, NPN number, Validity date",
				}),
			},
		])
	})

	it("keeps notarization paused under the strict guard and says why on the admin row", async () => {
		const result = await upload()
		await expect(assertGuard(IDS.lawyer)).resolves.toMatchObject({ ok: false })
		expect(formatReason(gapsOf(result.certificate))).toBe(
			"Can't notarize: missing Roll number, NPN number, Validity date"
		)
	})

	it.each(["pending", "approved"])(
		"refuses to replace a %s certificate without the replace flag, before storing anything",
		async status => {
			await resetLawyer(status, 3)
			await expect(upload()).rejects.toMatchObject({
				status: 409,
				response: expect.objectContaining({ code: "commission_certificate_replace_required" }),
			})
			expect(uploadSpy).not.toHaveBeenCalled()
			expect(await row()).toMatchObject({ status, revision: 3 })
			expect(await audits()).toHaveLength(0)
			expect(sentEmails).toHaveLength(0)
		}
	)

	it("replaces a pending certificate when the flag is set", async () => {
		await resetLawyer("pending", 3)
		const result = await upload({ replace: true, expectedRevision: "3" })
		expect(result.replaced).toBe(true)
		expect(await row()).toMatchObject({ status: "approved", revision: 4 })
		const [audit] = await audits()
		expect(audit.payload).toMatchObject({
			oldStatus: "pending",
			replaced: true,
			previousRevision: 3,
		})
	})

	it("refuses a stale expected revision with a 409", async () => {
		await resetLawyer("approved", 5)
		await expect(upload({ replace: true, expectedRevision: "4" })).rejects.toMatchObject({
			status: 409,
			response: expect.objectContaining({ code: "commission_certificate_changed" }),
		})
		expect(uploadSpy).not.toHaveBeenCalled()
	})

	it("loses to a change that lands while the file uploads", async () => {
		await resetLawyer("none", 0)
		duringUpload = async () => {
			await pg.query(
				`update enp_profiles set commission_certificate_status='pending', commission_certificate_revision=1 where user_id=$1`,
				[IDS.lawyer]
			)
		}
		await expect(upload()).rejects.toMatchObject({ status: 409 })
		expect(await row()).toMatchObject({ status: "pending", revision: 1, uploaded_by: null })
		expect(await audits()).toHaveLength(0)
		expect(sentEmails).toHaveLength(0)
		// The stored object and its file row are cleaned up; nothing points at them.
		const { fileObjectId } = (await uploadSpy.mock.results[0]!.value) as { fileObjectId: string }
		const { rows } = await pg.query(`select count(*)::int as n from file_objects where id = $1`, [
			fileObjectId,
		])
		expect(rows[0].n).toBe(0)
		expect(deletedObjects).toEqual([
			expect.stringMatching(new RegExp(`^qlegal-documents/${P}/[0-9a-f]{8}$`)),
			expect.stringMatching(/\.original$/),
		])
		expect(existsSync(lastFile!.path)).toBe(false)
	})

	it("deletes the temp file when it refuses before storing", async () => {
		await revokeLawyer("revoked", 3)
		const file = freshFile()
		await expect(upload({}, file)).rejects.toMatchObject({ status: 409 })
		expect(uploadSpy).not.toHaveBeenCalled()
		expect(existsSync(file.path)).toBe(false)
	})

	it("refuses bytes that are not a PDF or image, whatever the client type says", async () => {
		const file = freshFile("<html><script>alert(1)</script></html>", "application/pdf")
		await expect(upload({}, file)).rejects.toMatchObject({ status: 400 })
		expect(uploadSpy).not.toHaveBeenCalled()
		expect(await row()).toMatchObject({ status: "none" })
		expect(existsSync(file.path)).toBe(false)
	})

	it("stores the sniffed type, not the client's", async () => {
		await upload({}, freshFile("%PDF-1.7 real pdf", "image/png"))
		expect(uploadSpy.mock.calls[0]![0]).toMatchObject({ file: { mimetype: "application/pdf" } })
	})

	it("rolls the approval back when its audit row can't be written", async () => {
		await pg.query(`
			CREATE OR REPLACE FUNCTION qa_fail_t007u_audit() RETURNS trigger AS $fn$
			BEGIN
				IF NEW.event_type = 'admin_enp_commission_certificate_uploaded_for_user' THEN
					RAISE EXCEPTION 'injected audit failure';
				END IF;
				RETURN NEW;
			END
			$fn$ LANGUAGE plpgsql
		`)
		await pg.query(`CREATE TRIGGER qa_fail_t007u_audit BEFORE INSERT ON audit_events
			FOR EACH ROW EXECUTE FUNCTION qa_fail_t007u_audit()`)
		try {
			await expect(upload()).rejects.toThrow(/injected audit failure|Failed query/)
		} finally {
			await pg.query("DROP TRIGGER IF EXISTS qa_fail_t007u_audit ON audit_events")
			await pg.query("DROP FUNCTION IF EXISTS qa_fail_t007u_audit()")
		}
		expect(await row()).toMatchObject({ status: "none", revision: 0, uploaded_by: null })
		expect(sentEmails).toHaveLength(0)
	})

	async function revokeLawyer(status: string, revision: number) {
		await resetLawyer(status, revision)
		await pg.query(
			`update enp_profiles set commission_certificate_revoked_at=now(), commission_certificate_revoked_by_user_id=$2,
				commission_certificate_revocation_reason='x' where user_id=$1`,
			[IDS.lawyer, IDS.superAdmin]
		)
	}

	it.each([
		["revoked", {}],
		["pending", { replace: true }],
		["rejected", {}],
	] as const)(
		"refuses to clear an active revocation (%s) without clearRevocation, before storing anything",
		async (status, flags) => {
			await revokeLawyer(status, 7)
			await expect(upload(flags)).rejects.toMatchObject({
				status: 409,
				response: expect.objectContaining({
					code: "commission_certificate_revocation_clear_required",
					currentStatus: status,
					currentRevision: "7",
				}),
			})
			expect(uploadSpy).not.toHaveBeenCalled()
			expect(await row()).toMatchObject({ status, revision: 7 })
			expect((await row()).revoked_at).toBeInstanceOf(Date)
			expect(await audits()).toHaveLength(0)
			expect(sentEmails).toHaveLength(0)
		}
	)

	it("clears a revocation whose replacement is pending when both flags are set", async () => {
		await revokeLawyer("pending", 7)
		const result = await upload({ replace: true, clearRevocation: true })
		expect(result.replaced).toBe(true)
		expect(await row()).toMatchObject({ status: "approved", revision: 8, revoked_at: null })
	})

	it("ends an active revocation, like a superadmin re-approval", async () => {
		await revokeLawyer("revoked", 7)
		await upload({ clearRevocation: true })
		expect(await row()).toMatchObject({ status: "approved", revision: 8, revoked_at: null })
		const [audit] = await audits()
		expect(audit.payload).toMatchObject({ oldStatus: "revoked", revocationCleared: true })
	})

	it("keeps the approval when the notice email fails", async () => {
		failNextEmail = true
		await upload()
		expect(await row()).toMatchObject({ status: "approved" })
		expect(await audits()).toHaveLength(1)
	})

	it.each([
		[IDS.plainClient, 400],
		[IDS.staff, 403],
		[IDS.gone, 404],
		[`${P}_missing`, 404],
	])("refuses %s with %s before storing anything", async (userId, status) => {
		await expect(upload({ userId })).rejects.toMatchObject({ status })
		expect(uploadSpy).not.toHaveBeenCalled()
	})

	it("forgets the uploader when the user uploads a replacement themselves", async () => {
		await upload()
		await files.uploadEnpCommissionCertificate({ userId: IDS.lawyer, file: freshFile() })
		expect(await row()).toMatchObject({ status: "approved", uploaded_by: null })
	})
})
