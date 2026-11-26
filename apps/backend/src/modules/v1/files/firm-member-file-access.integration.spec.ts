/**
 * T-014 (Ken via techlead): firm membership is not access. A QR-joined client (whose session
 * subOrgIds carry the firm as their active workspace) must not list the firm's members, nor open
 * or delete another member's file by id. The uploader, the file's job parties (client / ENP /
 * secretary), the firm's admins and platform admins still can.
 *
 * Contexts mirror what SessionContextService builds: subOrgIds = owned + descendants + secretary
 * memberships + active workspace + ENP practice org; adminSubOrgIds = owned + descendants.
 *
 * Against a disposable loopback `*_test` database (QA_PG_URL); skips without it.
 */
import { randomBytes } from "node:crypto"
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

const U = {
	owner: "t14f-owner",
	uploader: "t14f-cli-a",
	other: "t14f-cli-b",
	enp: "t14f-enp",
	secretary: "t14f-sec",
	admin: "t14f-admin",
}
const USER_IDS = Object.values(U)
const FIRM = "t14f-firm"
const ENP_ORG = "t14f-enp-org"
const FILE_JOB = "t14f-file-job"
const FILE_LOOSE = "t14f-file-loose"
const FILE_ENP = "t14f-file-enp"
const APT = "t14f-apt"

type Ctx = {
	userId: string
	sessionId: string
	role: string
	subOrgIds: string[]
	adminSubOrgIds: string[]
	complianceAuditAccess: boolean
	activeContext: "personal" | "firm"
	activeSubOrgId: string | null
	availableContexts: { personal: boolean; firm: null }
}

function ctx(userId: string, role: string, subOrgIds: string[], adminSubOrgIds: string[]): Ctx {
	return {
		userId,
		sessionId: "s",
		role,
		subOrgIds,
		adminSubOrgIds,
		complianceAuditAccess: false,
		activeContext: subOrgIds.includes(FIRM) ? "firm" : "personal",
		activeSubOrgId: subOrgIds.includes(FIRM) ? FIRM : null,
		availableContexts: { personal: true, firm: null },
	}
}

suite(
	"T-014 firm members and firm files are not open to every member (local test database)",
	() => {
		let pg: Client
		let files: {
			getActiveRecordForUser: (id: string, c: Ctx) => Promise<{ id: string } | null>
			softDelete: (id: string, c: Ctx) => Promise<void>
		}
		let subOrgs: { getMembersForUser: (id: string, c: Ctx | null) => Promise<unknown[]> }

		// QR-joined clients: the firm is their active workspace; they own nothing.
		const otherClient = () => ctx(U.other, "client", [FIRM], [])
		const uploaderClient = () => ctx(U.uploader, "client", [FIRM], [])
		// Firm ENP: practice org is their own personal org; the firm is their workspace.
		const firmEnp = () => ctx(U.enp, "enp", [ENP_ORG, FIRM], [ENP_ORG])
		const secretary = () => ctx(U.secretary, "secretary", [FIRM], [])
		const firmAdmin = () => ctx(U.owner, "sub_org_admin", [FIRM], [FIRM])
		const platformAdmin = () => ctx(U.admin, "admin", [], [])

		async function wipe() {
			await pg.query(`delete from appointment_documents where appointment_id = $1`, [APT])
			await pg.query(`delete from appointments where id = $1`, [APT])
			await pg.query(`delete from file_objects where id = any($1)`, [
				[FILE_JOB, FILE_LOOSE, FILE_ENP],
			])
			await pg.query(`delete from secretary_sub_org_memberships where secretary_user_id = $1`, [
				U.secretary,
			])
			await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
			await pg.query(`delete from client_profiles where user_id = any($1)`, [USER_IDS])
			await pg.query(`delete from sub_orgs where id = any($1)`, [[FIRM, ENP_ORG]])
			await pg.query(`delete from users where id = any($1)`, [USER_IDS])
		}

		async function insertFile(id: string, subOrgId: string, owner: string) {
			await pg.query(
				`insert into file_objects (id, sub_org_id, owner_user_id, bucket, s3_key, mime, size_bytes, sha256, purpose)
			 values ($1, $2, $3, 'qlegal-documents', 'k/' || $1, 'application/pdf', 10, 'x', 'appointment_attachment')`,
				[id, subOrgId, owner]
			)
		}

		async function seed() {
			await wipe()
			for (const id of USER_IDS) {
				const role = id === U.secretary ? "secretary" : id === U.admin ? "admin" : "none"
				await pg.query(
					`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, $3, true)`,
					[id, `${id}@t014.test`, role]
				)
			}
			await pg.query(
				`insert into sub_orgs (id, owner_id, name, kind, path, status) values
				($1, $2, $1, 'firm', '/' || $1, 'active'),
				($3, $4, $3, 'personal', '/' || $3, 'active')`,
				[FIRM, U.owner, ENP_ORG, U.enp]
			)
			for (const id of [U.uploader, U.other]) {
				await pg.query(
					`insert into client_profiles (user_id, firm_sub_org_id, first_name, last_name) values ($1, $2, 'C', 'Q')`,
					[id, FIRM]
				)
			}
			await pg.query(
				`insert into enp_profiles (user_id, sub_org_id, firm_sub_org_id, first_name, last_name)
			 values ($1, $2, $3, 'Enp', 'Firm')`,
				[U.enp, ENP_ORG, FIRM]
			)
			await pg.query(
				`insert into secretary_sub_org_memberships (secretary_user_id, sub_org_id, created_by_user_id)
			 values ($1, $2, $3)`,
				[U.secretary, FIRM, U.owner]
			)
			// The uploader's job file (linked to their appointment with the ENP), a loose upload of
			// theirs in the firm org, and the ENP's own practice file.
			await insertFile(FILE_JOB, FIRM, U.uploader)
			await insertFile(FILE_LOOSE, FIRM, U.uploader)
			await insertFile(FILE_ENP, ENP_ORG, U.enp)
			await pg.query(
				`insert into appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type,
				session_mode, status, duration_minutes, appointment_purpose, workspace_sub_org_id)
			 values ($1, $2, $3, 'T014', now() + interval '2 days', 'acknowledgment', 'remote', 'confirmed', 30,
				'notarization', $4)`,
				[APT, U.uploader, U.enp, FIRM]
			)
			await pg.query(
				`insert into appointment_documents (appointment_id, file_object_id) values ($1, $2)`,
				[APT, FILE_JOB]
			)
		}

		async function deletedAt(id: string) {
			const { rows } = await pg.query(`select deleted_at from file_objects where id = $1`, [id])
			return rows[0]?.deleted_at ?? null
		}

		// Restore what beforeAll overwrites so later specs in this worker see the original env.
		const ENV_KEYS = [
			"DATABASE_URL",
			"NODE_ENV",
			"CORS_ORIGINS",
			"BETTER_AUTH_SECRET",
			"BETTER_AUTH_TRUSTED_ORIGINS",
		] as const
		const savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
		afterAll(() => {
			for (const k of ENV_KEYS) {
				if (savedEnv[k] === undefined) delete process.env[k]
				else process.env[k] = savedEnv[k]
			}
		})

		beforeAll(async () => {
			if (!qaUrl) return
			assertLocalTestUrl(qaUrl)
			process.env.DATABASE_URL = qaUrl
			process.env.NODE_ENV = "test"
			process.env.CORS_ORIGINS = "http://localhost"
			process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")
			process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
			pg = new Client({ connectionString: qaUrl })
			await pg.connect()
			await seed()
			const { FilesService } = await import("./files.service")
			const { SubOrgsService } = await import("../sub-orgs/sub-orgs.service")
			files = Object.create(FilesService.prototype) as typeof files
			subOrgs = new SubOrgsService() as unknown as typeof subOrgs
		})

		afterAll(async () => {
			if (!qaUrl) return
			await wipe()
			await pg.end()
			const { dbPool } = (await import("@/common/database/database.client")) as unknown as {
				dbPool?: { end: () => Promise<void> }
			}
			await dbPool?.end?.()
		})

		describe("v1.subOrg.members", () => {
			it("denies a QR-joined client, a firm ENP and a secretary of the firm", async () => {
				for (const c of [otherClient(), firmEnp(), secretary()]) {
					await expect(subOrgs.getMembersForUser(FIRM, c)).rejects.toMatchObject({ status: 403 })
				}
				await expect(subOrgs.getMembersForUser(FIRM, null)).rejects.toMatchObject({ status: 403 })
			})

			it("lists members for the firm's admin and a platform admin", async () => {
				const byAdmin = (await subOrgs.getMembersForUser(FIRM, firmAdmin())) as Array<{
					userId: string
				}>
				expect(byAdmin.map(m => m.userId)).toEqual(expect.arrayContaining([U.uploader, U.other]))
				await expect(subOrgs.getMembersForUser(FIRM, platformAdmin())).resolves.toEqual(
					expect.any(Array)
				)
			})
		})

		describe("opening a firm file by id", () => {
			it("a QR-joined client can't open another member's file (job-linked or loose)", async () => {
				expect(await files.getActiveRecordForUser(FILE_JOB, otherClient())).toBeNull()
				expect(await files.getActiveRecordForUser(FILE_LOOSE, otherClient())).toBeNull()
				expect(await files.getActiveRecordForUser(FILE_ENP, otherClient())).toBeNull()
			})

			it("the uploader, the job's ENP and secretary, the firm admin and its own uploader still open", async () => {
				expect(await files.getActiveRecordForUser(FILE_JOB, uploaderClient())).not.toBeNull()
				expect(await files.getActiveRecordForUser(FILE_LOOSE, uploaderClient())).not.toBeNull()
				expect(await files.getActiveRecordForUser(FILE_JOB, firmEnp())).not.toBeNull()
				expect(await files.getActiveRecordForUser(FILE_JOB, secretary())).not.toBeNull()
				expect(await files.getActiveRecordForUser(FILE_JOB, firmAdmin())).not.toBeNull()
				expect(await files.getActiveRecordForUser(FILE_LOOSE, firmAdmin())).not.toBeNull()
				// The ENP's own practice file: the ENP and their secretary.
				expect(await files.getActiveRecordForUser(FILE_ENP, firmEnp())).not.toBeNull()
				expect(await files.getActiveRecordForUser(FILE_ENP, secretary())).not.toBeNull()
			})

			it("a firm ENP and a secretary don't open a member's loose (non-job) upload", async () => {
				expect(await files.getActiveRecordForUser(FILE_LOOSE, firmEnp())).toBeNull()
				expect(await files.getActiveRecordForUser(FILE_LOOSE, secretary())).toBeNull()
			})
		})

		describe("soft-deleting a firm file by id", () => {
			it("a QR-joined client can't delete another member's file; nothing changes", async () => {
				await expect(files.softDelete(FILE_LOOSE, otherClient())).rejects.toMatchObject({
					status: 404,
				})
				await expect(files.softDelete(FILE_JOB, otherClient())).rejects.toMatchObject({
					status: 404,
				})
				expect(await deletedAt(FILE_LOOSE)).toBeNull()
				expect(await deletedAt(FILE_JOB)).toBeNull()
			})

			it("a job party who isn't the uploader may open but not delete", async () => {
				await expect(files.softDelete(FILE_JOB, firmEnp())).rejects.toMatchObject({ status: 403 })
				expect(await deletedAt(FILE_JOB)).toBeNull()
			})

			it("the firm admin and the uploader can delete", async () => {
				await files.softDelete(FILE_LOOSE, firmAdmin())
				expect(await deletedAt(FILE_LOOSE)).not.toBeNull()
				await files.softDelete(FILE_JOB, uploaderClient())
				expect(await deletedAt(FILE_JOB)).not.toBeNull()
			})
		})
	}
)
