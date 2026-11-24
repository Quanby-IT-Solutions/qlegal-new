/**
 * T-008 review M3: QChat attachments follow the conversation's access rule (plan §6.1).
 * In a team thread every current super admin and Operations Admin can upload and open files,
 * other staff cannot, and a staff participant who is demoted loses access at once (DB role,
 * read per request). Disposable loopback `*_test` database (QA_PG_URL); storage is mocked.
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"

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

const P = `t008m3${Date.now().toString(36)}`
const IDS = { sa: `${P}_sa`, ops: `${P}_ops`, adm: `${P}_adm`, cus: `${P}_cus` }
const ROLES: Record<string, string> = {
	[IDS.sa]: "super_admin",
	[IDS.ops]: "maxwell",
	[IDS.adm]: "admin",
	[IDS.cus]: "none",
}
const USERS = Object.values(IDS)
const CUS_SUB = `${P}_csub`
const FILE = `${P}_file`
const CONV = `${P}_conv`

suite("T-008 M3 team-thread attachments (local test database)", () => {
	let pg: Client
	type Ctx = ReturnType<typeof qlegalSessionFallback>
	type Svc = {
		userCanAccessFile: (id: string, ctx: Ctx) => Promise<boolean>
		uploadDmAttachment: (a: {
			conversationId: string
			userId: string
			file: unknown
		}) => Promise<unknown>
		uploadMultipart: (a: Record<string, unknown>) => Promise<unknown>
		resolveUploaderSubOrgId: (id: string) => Promise<string>
	}
	let service: Svc

	const ctxFor = (userId: string, role: string) =>
		qlegalSessionFallback({ userId, role: role as never, subOrgIds: [] })

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		const { FilesService } = await import("./files.service")
		const storage = { getSignedGetUrl: async () => "https://storage.invalid/x" }
		const noop = new Proxy({}, { get: () => () => undefined })
		service = new (FilesService as unknown as new (...a: unknown[]) => Svc)(storage, noop, noop)
		service.uploadMultipart = async () => ({ fileObjectId: "new-file" })
		service.resolveUploaderSubOrgId = async () => CUS_SUB
		await wipe()
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, ROLES[id]]
			)
		}
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'docs','personal')`, [
			CUS_SUB,
			IDS.cus,
		])
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
			 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x','dm_attachment')`,
			[FILE, CUS_SUB, IDS.cus, `QuanbyLegal/c/${FILE}/c.pdf`]
		)
		const [low, high] = [IDS.cus, IDS.sa].sort()
		await pg.query(
			`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
			 values($1,$2,$3,$4,'team',$5)`,
			[CONV, `${low}:${high}`, low, high, IDS.cus]
		)
		await pg.query(
			`insert into dm_messages(conversation_id,sender_user_id,content,file_url,type)
			 values($1,$2,'c.pdf',$3,'file')`,
			[CONV, IDS.cus, `/v1/files/${FILE}`]
		)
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
		await pg.query(`delete from dm_messages where conversation_id=$1`, [CONV])
		await pg.query(`delete from dm_conversations where id=$1`, [CONV])
		await pg.query(`delete from file_objects where id=$1`, [FILE])
		await pg.query(`delete from sub_orgs where id=$1`, [CUS_SUB])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function asDemoted<T>(userId: string, fn: () => Promise<T>): Promise<T> {
		await pg.query(`update users set platform_role='admin' where id=$1`, [userId])
		try {
			return await fn()
		} finally {
			await pg.query(`update users set platform_role=$2 where id=$1`, [userId, ROLES[userId]])
		}
	}

	const upload = (userId: string) =>
		service.uploadDmAttachment({
			conversationId: CONV,
			userId,
			file: { size: 10, originalname: "note.pdf" },
		})

	it("lets the customer, the staff participant and the Operations Admin open the file", async () => {
		expect(await service.userCanAccessFile(FILE, ctxFor(IDS.cus, "client"))).toBe(true)
		expect(await service.userCanAccessFile(FILE, ctxFor(IDS.sa, "super_admin"))).toBe(true)
		expect(await service.userCanAccessFile(FILE, ctxFor(IDS.ops, "maxwell"))).toBe(true)
	})

	it("refuses staff outside the team (admin)", async () => {
		expect(await service.userCanAccessFile(FILE, ctxFor(IDS.adm, "admin"))).toBe(false)
		await expect(upload(IDS.adm)).rejects.toThrow(/not a participant/)
	})

	it("lets the Operations Admin and the staff participant upload; the customer too", async () => {
		await expect(upload(IDS.ops)).resolves.toEqual({ fileObjectId: "new-file" })
		await expect(upload(IDS.sa)).resolves.toEqual({ fileObjectId: "new-file" })
		await expect(upload(IDS.cus)).resolves.toEqual({ fileObjectId: "new-file" })
	})

	it("drops a demoted staff participant's access, even with a stale session role", async () => {
		await asDemoted(IDS.sa, async () => {
			expect(await service.userCanAccessFile(FILE, ctxFor(IDS.sa, "super_admin"))).toBe(false)
			await expect(upload(IDS.sa)).rejects.toThrow(/not a participant/)
		})
		await asDemoted(IDS.ops, async () => {
			expect(await service.userCanAccessFile(FILE, ctxFor(IDS.ops, "maxwell"))).toBe(false)
		})
	})
})
