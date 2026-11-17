/**
 * T-008 QA blocker: opening a team-thread attachment (`GET /v1/files/:id`, plain and
 * `?variant=signed`) goes through `FileObjectTenancyGuard`. Whoever may see the team thread now
 * (the firm sub_org_admin customer, current team staff) gets 200; an admin, a demoted staff
 * participant, a non-participant of a direct thread, and an attachment never posted to a team
 * thread keep the 403. Real guard, service and controller against a disposable loopback
 * `*_test` database (QA_PG_URL); storage is mocked.
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"

const qaUrl = process.env.QA_PG_URL
// Before anything imports the db client (see staff-file-name-leak.integration.spec.ts).
if (qaUrl) process.env.DATABASE_URL = qaUrl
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

const P = `t008o${Date.now().toString(36)}`
const U = {
	sa1: `${P}_sa1`,
	sa2: `${P}_sa2`,
	ops: `${P}_ops`,
	soa: `${P}_soa`,
	adm: `${P}_adm`,
	cli: `${P}_cli`,
	soa2: `${P}_soa2`,
}
const ROLES: Record<string, string> = {
	[U.sa1]: "super_admin",
	[U.sa2]: "super_admin",
	[U.ops]: "maxwell",
	[U.soa]: "sub_org_admin",
	[U.adm]: "admin",
	[U.cli]: "none",
	[U.soa2]: "sub_org_admin",
}
const SESSION_ROLE: Record<string, string> = { ...ROLES, [U.cli]: "client" }
const USERS = Object.values(U)
const OPS_SUB = `${P}_osub`
const TEAM = `${P}_team`
const DIRECT = `${P}_direct`
const TEAM_FILE = `${P}_tfile`
const DIRECT_FILE = `${P}_dfile`
const LOOSE_FILE = `${P}_lfile`

suite("T-008 team-thread attachment open through FileObjectTenancyGuard", () => {
	let pg: Client
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let guard: any
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let controller: any

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await wipe()
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, ROLES[id]]
			)
		}
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'docs','personal')`, [
			OPS_SUB,
			U.ops,
		])
		for (const file of [TEAM_FILE, DIRECT_FILE, LOOSE_FILE]) {
			await pg.query(
				`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
				 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x','dm_attachment')`,
				[
					file,
					OPS_SUB,
					U.ops,
					`QuanbyLegal/QLegal/Team/documents/${OPS_SUB}/${file}/attachment.pdf`,
				]
			)
		}
		const [tl, th] = [U.soa, U.sa1].sort()
		const [dl, dh] = [U.ops, U.cli].sort()
		await pg.query(
			`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
			 values($1,$2,$3,$4,'team',$5),($6,$7,$8,$9,'direct',null)`,
			[TEAM, `${tl}:${th}`, tl, th, U.soa, DIRECT, `${dl}:${dh}`, dl, dh]
		)
		await pg.query(
			`insert into dm_messages(conversation_id,sender_user_id,content,file_url,type,customer_file_name)
			 values($1,$2,'notes.pdf',$3,'file','attachment.pdf'),($4,$2,'d.pdf',$5,'file',null)`,
			[
				TEAM,
				U.ops,
				`http://localhost:3001/api/v1/files/${TEAM_FILE}`,
				DIRECT,
				`http://localhost:3001/api/v1/files/${DIRECT_FILE}`,
			]
		)

		const { FilesService } = await import("./files.service")
		const { FilesController } = await import("./files.controller")
		const { FileObjectTenancyGuard } = await import("@/shared/guards/file-object-tenancy.guard")
		const storage = {
			getSignedGetUrl: async (a: { key: string }) => `https://storage.invalid/${a.key}`,
			openReadStream: async () => ({
				stream: { pipe: () => undefined },
				contentType: "application/pdf",
				contentLength: 10,
			}),
		}
		const noop = new Proxy({}, { get: () => () => undefined })
		const files = new (FilesService as unknown as new (...a: unknown[]) => object)(
			storage,
			noop,
			noop
		)
		guard = new FileObjectTenancyGuard(files as never)
		controller = new FilesController(files as never, {} as never)
	})

	afterAll(async () => {
		if (!qaUrl) return
		await wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
	})

	async function wipe() {
		await pg.query(`delete from dm_messages where conversation_id = any($1)`, [[TEAM, DIRECT]])
		await pg.query(`delete from dm_conversations where id = any($1)`, [[TEAM, DIRECT]])
		await pg.query(`delete from file_objects where id = any($1)`, [
			[TEAM_FILE, DIRECT_FILE, LOOSE_FILE],
		])
		await pg.query(`delete from sub_orgs where id=$1`, [OPS_SUB])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	/** One `GET /v1/files/:id` through the guard and the controller: the HTTP status and body. */
	async function open(userId: string, fileId: string, variant?: "signed") {
		const req = {
			params: { id: fileId },
			query: variant ? { variant } : {},
			qlegalSessionContext: qlegalSessionFallback({
				userId,
				role: SESSION_ROLE[userId] as never,
				subOrgIds: [],
			}),
		}
		const context = { switchToHttp: () => ({ getRequest: () => req }) }
		try {
			await guard.canActivate(context)
		} catch (error) {
			return {
				status: (error as { status?: number }).status ?? 500,
				body: (error as Error).message,
			}
		}
		let status = 200
		let body: unknown = "stream"
		const res = {
			setHeader: () => undefined,
			status: (code: number) => {
				status = code
				return { json: (b: unknown) => (body = b) }
			},
		}
		await controller.download(fileId, req, res)
		return { status, body }
	}

	it.each([
		["firm sub_org_admin customer", U.soa],
		["super_admin team-side participant", U.sa1],
		["another current super_admin", U.sa2],
		["Operations Admin (uploader)", U.ops],
	])(
		"opens a team-thread attachment for the %s (plain and ?variant=signed)",
		async (_l, userId) => {
			expect(await open(userId, TEAM_FILE)).toEqual({ status: 200, body: "stream" })
			const signed = await open(userId, TEAM_FILE, "signed")
			expect(signed.status).toBe(200)
		}
	)

	it("still streams (no signed URL or key) to the firm customer", async () => {
		expect(await open(U.soa, TEAM_FILE, "signed")).toEqual({ status: 200, body: { url: null } })
	})

	it("refuses an admin (not team staff)", async () => {
		expect(await open(U.adm, TEAM_FILE)).toEqual({
			status: 403,
			body: "Sub-organization access denied",
		})
		expect((await open(U.adm, TEAM_FILE, "signed")).status).toBe(403)
	})

	it("refuses the team-side participant once demoted", async () => {
		await pg.query(`update users set platform_role='none' where id=$1`, [U.sa1])
		try {
			expect((await open(U.sa1, TEAM_FILE)).status).toBe(403)
			expect((await open(U.sa1, TEAM_FILE, "signed")).status).toBe(403)
		} finally {
			await pg.query(`update users set platform_role='super_admin' where id=$1`, [U.sa1])
		}
	})

	it("doesn't loosen anything else: direct-thread outsiders and unposted files stay 403", async () => {
		// A direct-thread attachment: its participant opens it, an outsider (even a super admin or
		// another firm admin) does not.
		expect((await open(U.cli, DIRECT_FILE)).status).toBe(200)
		expect((await open(U.soa2, DIRECT_FILE)).status).toBe(403)
		expect((await open(U.sa2, DIRECT_FILE)).status).toBe(403)
		// A staff file never posted to any thread.
		expect((await open(U.soa, LOOSE_FILE)).status).toBe(403)
		expect((await open(U.sa2, LOOSE_FILE)).status).toBe(403)
		// The team customer of one thread can't open another thread's file.
		expect((await open(U.soa, DIRECT_FILE)).status).toBe(403)
	})
})
