/**
 * T-009 M2: a client must never learn a staff member's name from a file's storage key.
 * - New staff QChat uploads use neutral folder labels and a neutral file name in the key.
 * - A non-staff caller asking `?variant=signed` for a staff-owned file gets no signed URL (the
 *   controller streams it instead), so no key reaches them. Staff and owners are unchanged.
 * Disposable loopback `*_test` database (QA_PG_URL); storage is mocked.
 */
// The pure suite imports files.controller, which reaches @repo/auth's env schema, and turbo's
// test task forwards only DATABASE_URL. Existing values win, so the DATABASE_URL juggling below
// is unaffected.
import "@/test-support/signing-spec-env"

import { randomBytes } from "node:crypto"
import { Client } from "pg"

import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"

import {
	buildDocumentStorageKey,
	neutralStaffStorageFileName,
	STAFF_STORAGE_LABELS,
} from "./document-storage-key"

const qaUrl = process.env.QA_PG_URL
const originalDatabaseUrl = process.env.DATABASE_URL
// The pure suite below imports the controller (and so the db client) before the DB suite's
// beforeAll runs, so the service must point at the test database from the start; otherwise it
// reads an ambient DATABASE_URL while the fixture is written to QA_PG_URL.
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

const SENTINEL = "Zebulon Quartermaine"
const P = `t009m2${Date.now().toString(36)}`
const IDS = { staff: `${P}_sa`, desk: `${P}_acc`, client: `${P}_cli` }
const USERS = Object.values(IDS)
const SUB = `${P}_sub`
const CLIENT_SUB = `${P}_csub`
const FILE = `${P}_file`
const CLIENT_FILE = `${P}_cfile`
const CONV = `${P}_conv`

describe("T-009 M2 neutral staff storage keys (pure)", () => {
	it("builds a key with no person name and a neutral file name", () => {
		const key = buildDocumentStorageKey({
			...STAFF_STORAGE_LABELS,
			subOrgId: "sub1",
			objectId: "obj1",
			originalName: neutralStaffStorageFileName(`${SENTINEL} ID.PDF`),
		})
		expect(key).toBe("QuanbyLegal/QLegal/Team/documents/sub1/obj1/attachment.pdf")
		expect(key).not.toContain("Zebulon")
		expect(neutralStaffStorageFileName("no extension")).toBe("attachment")
	})

	function controllerHarness(signed: { url: string } | null) {
		const piped: unknown[] = []
		const json = jest.fn()
		const service = {
			getSignedDownloadUrl: jest.fn(async () => signed),
			openDownloadStream: jest.fn(async () => ({
				stream: { pipe: (res: unknown) => piped.push(res) },
				contentType: "image/png",
				contentLength: 10,
			})),
		}
		const res = {
			headers: {} as Record<string, string>,
			setHeader(k: string, v: string) {
				this.headers[k] = v
			},
			status: jest.fn(() => ({ json })),
		}
		return { piped, json, service, res }
	}

	it("L-c: ?variant=signed answers JSON { url: null } (no stream) when the URL is withheld", async () => {
		const { FilesController } = await import("./files.controller")
		const { piped, json, service, res } = controllerHarness(null)
		const controller = new FilesController(service as never, {} as never, {} as never)
		await controller.download(
			"f1",
			{ query: { variant: "signed" }, qlegalSessionContext: { userId: "u" } } as never,
			res as never
		)
		expect(res.status).toHaveBeenCalledWith(200)
		expect(json).toHaveBeenCalledWith({ url: null })
		expect(service.openDownloadStream).not.toHaveBeenCalled()
		expect(piped).toEqual([])
	})

	it("L-c: the plain download route still streams the file to that viewer", async () => {
		const { FilesController } = await import("./files.controller")
		const { piped, service, res } = controllerHarness(null)
		const controller = new FilesController(service as never, {} as never, {} as never)
		await controller.download(
			"f1",
			{ query: {}, qlegalSessionContext: { userId: "u" } } as never,
			res as never
		)
		expect(service.getSignedDownloadUrl).not.toHaveBeenCalled()
		expect(piped).toEqual([res])
		expect(JSON.stringify(res.headers)).not.toContain("QuanbyLegal")
	})
})

suite("T-009 M2 staff file name leak (local test database)", () => {
	let pg: Client
	type Svc = {
		getSignedDownloadUrl: (
			id: string,
			ctx: ReturnType<typeof qlegalSessionFallback>,
			s: number
		) => Promise<{ url: string } | null>
		uploadDmAttachment: (a: {
			conversationId: string
			userId: string
			file: unknown
		}) => Promise<unknown>
		uploadMultipart: (a: Record<string, unknown>) => Promise<unknown>
		resolveUploaderSubOrgId: (id: string) => Promise<string>
		getSignedDownloadUrlById: (
			id: string,
			s: number,
			opts?: { viewerUserId?: string }
		) => Promise<{ url: string }>
	}
	let service: Svc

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
			getSignedGetUrl: async (a: { key: string }) => `https://storage.invalid/${a.key}?sig=1`,
		}
		const noop = new Proxy({}, { get: () => () => undefined })
		service = new (FilesService as unknown as new (...a: unknown[]) => Svc)(storage, noop, noop)
		await wipe()
		const roles: Record<string, string> = {
			[IDS.staff]: "super_admin",
			[IDS.desk]: "accounting",
			[IDS.client]: "none",
		}
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$2,$1||'@example.invalid',$3)`,
				[id, id === IDS.staff ? SENTINEL : id, roles[id]]
			)
		}
		await pg.query(
			`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,$3,'personal'),($4,$5,'client docs','personal')`,
			[SUB, IDS.staff, `${SENTINEL} documents`, CLIENT_SUB, IDS.client]
		)
		const legacyKey = `QuanbyLegal/${SENTINEL} documents/${SENTINEL}/documents/${SUB}/${FILE}/x.png`
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
			 values($1,$2,$3,'qlegal-documents',$4,'image/png',10,'x','dm_attachment'),
			       ($5,$6,$7,'qlegal-documents',$8,'image/png',10,'y','dm_attachment')`,
			[
				FILE,
				SUB,
				IDS.staff,
				legacyKey,
				CLIENT_FILE,
				CLIENT_SUB,
				IDS.client,
				`QuanbyLegal/c/${CLIENT_FILE}/c.png`,
			]
		)
		const [low, high] = [IDS.staff, IDS.client].sort()
		await pg.query(
			`insert into dm_conversations(id,conv_key,low_user_id,high_user_id) values($1,$2,$3,$4)`,
			[CONV, `${low}:${high}`, low, high]
		)
		await pg.query(
			`insert into dm_messages(conversation_id,sender_user_id,content,file_url,type)
			 values($1,$2,'x.png',$3,'file'),($1,$4,'c.png',$5,'file')`,
			[CONV, IDS.staff, `/v1/files/${FILE}`, IDS.client, `/v1/files/${CLIENT_FILE}`]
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
		process.env.DATABASE_URL = originalDatabaseUrl
	})

	async function wipe() {
		await pg.query(`delete from dm_messages where conversation_id=$1`, [CONV])
		await pg.query(`delete from dm_conversations where id=$1`, [CONV])
		await pg.query(`delete from file_objects where id = any($1)`, [[FILE, CLIENT_FILE]])
		await pg.query(`delete from sub_orgs where id = any($1)`, [[SUB, CLIENT_SUB]])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	const clientCtx = () =>
		qlegalSessionFallback({ userId: IDS.client, role: "client", subOrgIds: [CLIENT_SUB] })

	it("gives a client no signed URL (stream instead) for a staff DM attachment", async () => {
		const result = await service.getSignedDownloadUrl(FILE, clientCtx(), 3600)
		expect(result).toBeNull()
	})

	it("still signs for the staff owner, and for the client's own file", async () => {
		const staff = await service.getSignedDownloadUrl(
			FILE,
			qlegalSessionFallback({ userId: IDS.staff, role: "super_admin", subOrgIds: [SUB] }),
			3600
		)
		expect(staff?.url).toContain("storage.invalid")
		const own = await service.getSignedDownloadUrl(CLIENT_FILE, clientCtx(), 3600)
		expect(own?.url).toContain(CLIENT_FILE)
	})

	it.each([
		["super admin", IDS.staff, true],
		["desk (accounting)", IDS.desk, true],
		["client", IDS.client, false],
	])("a %s DM upload uses neutral storage labels: %s", async (_l, userId, neutral) => {
		const calls: Record<string, unknown>[] = []
		service.uploadMultipart = async a => {
			calls.push(a)
			return { fileObjectId: "f" }
		}
		service.resolveUploaderSubOrgId = async () => SUB
		if (userId === IDS.desk) {
			const [low, high] = [IDS.desk, IDS.client].sort()
			await pg.query(
				`insert into dm_conversations(id,conv_key,low_user_id,high_user_id) values($1,$2,$3,$4) on conflict do nothing`,
				[`${CONV}d`, `${low}:${high}`, low, high]
			)
		}
		await service.uploadDmAttachment({
			conversationId: userId === IDS.desk ? `${CONV}d` : CONV,
			userId,
			file: { size: 10, originalname: `${SENTINEL}.png` },
		})
		await pg.query(`delete from dm_conversations where id=$1`, [`${CONV}d`])
		expect(calls[0]?.neutralStorageKey).toBe(neutral)
	})

	it("L-d: getSignedDownloadUrlById refuses a non-staff viewer a staff-owned file", async () => {
		await expect(
			service.getSignedDownloadUrlById(FILE, 300, { viewerUserId: IDS.client })
		).rejects.toMatchObject({ status: 403, message: "This file can't be opened here." })
		// Staff viewers, the owner, and a non-staff viewer of a non-staff file still get a URL.
		for (const [file, viewer] of [
			[FILE, IDS.desk],
			[FILE, IDS.staff],
			[CLIENT_FILE, IDS.client],
			[CLIENT_FILE, IDS.desk],
		] as const) {
			const signed = await service.getSignedDownloadUrlById(file, 300, { viewerUserId: viewer })
			expect(signed.url).toContain("storage.invalid")
		}
	})

	it("L-d: every user-reachable caller passes the viewer (source check)", () => {
		const { readFileSync } = require("node:fs") as typeof import("node:fs")
		const { join } = require("node:path") as typeof import("node:path")
		const root = join(__dirname, "..")
		const callers = [
			"compliance-audit/compliance-audit.service.ts",
			"legal-templates/legal-templates.service.ts",
			"tokens/external-token-purchase.service.ts",
			"appointments/recording-access-extension.service.ts",
			"appointments/appointments.service.ts",
		]
		for (const rel of callers) {
			const src = readFileSync(join(root, rel), "utf8")
			const calls = src.match(/getSignedDownloadUrlById\([^)]*\)/gs) ?? []
			expect(calls.length).toBeGreaterThan(0)
			for (const call of calls) expect(`${rel}: ${call}`).toMatch(/viewerUserId/)
		}
	})
})
