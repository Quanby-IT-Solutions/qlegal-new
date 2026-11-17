/**
 * T-008 (Ken, 2026-11-17): a firm `sub_org_admin` or `secretary` who is the customer of a team
 * thread is the customer audience for a teammate's attachment too: no signed URL (so no storage
 * key), the controller streams it. Direct threads keep T-009 M1 (they still get a signed URL).
 * Disposable loopback `*_test` database (QA_PG_URL); storage is mocked.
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

const P = `t008ff${Date.now().toString(36)}`
const IDS = { sa: `${P}_sa`, soa: `${P}_soa`, sec: `${P}_sec`, dsoa: `${P}_dsoa` }
const ROLES: Record<string, string> = {
	[IDS.sa]: "super_admin",
	[IDS.soa]: "sub_org_admin",
	[IDS.sec]: "secretary",
	[IDS.dsoa]: "sub_org_admin",
}
const USERS = Object.values(IDS)
const SA_SUB = `${P}_sasub`
const SENTINEL = "Zebulon Quartermaine"
// One teammate file per thread: two team threads (firm customers) and one direct thread.
const THREADS = [
	{ viewer: IDS.soa, kind: "team", conv: `${P}_tsoa`, file: `${P}_fsoa` },
	{ viewer: IDS.sec, kind: "team", conv: `${P}_tsec`, file: `${P}_fsec` },
	{ viewer: IDS.dsoa, kind: "direct", conv: `${P}_dsoa`, file: `${P}_fdsoa` },
] as const

suite("T-008 firm-account team-thread attachments (local test database)", () => {
	let pg: Client
	type Ctx = ReturnType<typeof qlegalSessionFallback>
	type Svc = {
		getSignedDownloadUrl: (id: string, ctx: Ctx, s: number) => Promise<{ url: string } | null>
		getSignedDownloadUrlById: (
			id: string,
			s: number,
			o: { viewerUserId?: string }
		) => Promise<{ url: string }>
		openDownloadStream: (id: string, ctx: Ctx) => Promise<{ contentType: string }>
	}
	let service: Svc
	const signedKeys: string[] = []

	const ctxFor = (userId: string) =>
		qlegalSessionFallback({ userId, role: "client" as never, subOrgIds: [] })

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
		const storage = {
			getSignedGetUrl: async (a: { key: string }) => {
				signedKeys.push(a.key)
				return `https://storage.invalid/${a.key}`
			},
			openReadStream: async () => ({
				stream: {},
				contentType: "application/octet-stream",
				contentLength: 10,
			}),
		}
		const noop = new Proxy({}, { get: () => () => undefined })
		service = new (FilesService as unknown as new (...a: unknown[]) => Svc)(storage, noop, noop)
		await wipe()
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, ROLES[id]]
			)
		}
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'docs','personal')`, [
			SA_SUB,
			IDS.sa,
		])
		for (const t of THREADS) {
			// A legacy staff key that still carries the uploader's name.
			await pg.query(
				`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
				 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x','dm_attachment')`,
				[t.file, SA_SUB, IDS.sa, `QuanbyLegal/${SENTINEL}/${t.file}/${SENTINEL} notes.pdf`]
			)
			const [low, high] = [t.viewer, IDS.sa].sort()
			await pg.query(
				`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
				 values($1,$2,$3,$4,$5,$6)`,
				[t.conv, `${low}:${high}`, low, high, t.kind, t.kind === "team" ? t.viewer : null]
			)
			await pg.query(
				`insert into dm_messages(conversation_id,sender_user_id,content,file_url,type,customer_file_name)
				 values($1,$2,$3,$4,'file','attachment.pdf')`,
				[t.conv, IDS.sa, `${SENTINEL} notes.pdf`, `/v1/files/${t.file}`]
			)
		}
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
		const convs = THREADS.map(t => t.conv)
		await pg.query(`delete from dm_messages where conversation_id = any($1)`, [convs])
		await pg.query(`delete from dm_conversations where id = any($1)`, [convs])
		await pg.query(`delete from file_objects where id = any($1)`, [THREADS.map(t => t.file)])
		await pg.query(`delete from sub_orgs where id=$1`, [SA_SUB])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	it.each(THREADS.filter(t => t.kind === "team"))(
		"streams a teammate's file to a firm team-thread customer ($viewer), never a signed URL",
		async ({ viewer, file }) => {
			signedKeys.length = 0
			expect(await service.getSignedDownloadUrl(file, ctxFor(viewer), 60)).toBeNull()
			await expect(
				service.getSignedDownloadUrlById(file, 60, { viewerUserId: viewer })
			).rejects.toThrow()
			await expect(service.openDownloadStream(file, ctxFor(viewer))).resolves.toMatchObject({
				contentType: "application/pdf",
			})
			expect(signedKeys).toEqual([])
			// Staff are unchanged.
			const staff = await service.getSignedDownloadUrl(file, ctxFor(IDS.sa), 60)
			expect(staff?.url).toContain(file)
		}
	)

	it("keeps T-009 M1 in a direct thread: the firm account still gets a signed URL", async () => {
		const direct = THREADS.find(t => t.kind === "direct")!
		const signed = await service.getSignedDownloadUrl(direct.file, ctxFor(direct.viewer), 60)
		expect(signed?.url).toContain(direct.file)
	})
})
