/**
 * T-008 reviewer MED / Guard HIGH: a QChat attachment is tied to its upload.
 * - sendMessage accepts only the sender's own QChat upload for this thread (or a document the
 *   sender owns or may already open), persists nothing otherwise, and maps a malformed or
 *   missing file to 400 and someone else's or another thread's file to 403.
 * - Chat grants access only to a QChat upload posted by its uploader: a notarial, recording or
 *   foreign file named by a (legacy or forged) message stays 403 for direct and team participants.
 * - softDelete is the uploader's (or the owning sub-org's), not every participant's.
 * - The client/ENA pair rule still applies to direct threads.
 * Real services, guard and controller against a disposable loopback `*_test` DB (QA_PG_URL).
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

import type { DmAttachmentFixture } from "./dm-attachment.integration-fixture"

const qaUrl = process.env.QA_PG_URL
const originalDatabaseUrl = process.env.DATABASE_URL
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

suite("T-008 QChat attachments are tied to their upload", () => {
	let pg: Client
	let fx: DmAttachmentFixture

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		const { setupDmAttachmentFixture } = await import("./dm-attachment.integration-fixture")
		fx = await setupDmAttachmentFixture(pg, `t008a${Date.now().toString(36)}`)
	})

	afterAll(async () => {
		if (!qaUrl) return
		await fx?.wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
		process.env.DATABASE_URL = originalDatabaseUrl
	})

	async function messagesNaming(fileUrl: string): Promise<number> {
		const { rows } = await pg.query<{ n: string }>(
			`select count(*) n from dm_messages where file_url=$1`,
			[fileUrl]
		)
		return Number(rows[0]!.n)
	}

	/** sendMessage with a raw URL: the error code it threw, and that nothing was stored. */
	async function refused(userId: string, conversationId: string, fileUrl: string) {
		const before = await messagesNaming(fileUrl)
		let code: string | undefined
		try {
			await fx.messages.sendMessage(
				userId,
				{ conversationId, content: "x.pdf", type: "file", fileUrl },
				fx.ctx(userId)
			)
		} catch (error) {
			code = (error as { code?: string }).code
		}
		expect(await messagesNaming(fileUrl)).toBe(before)
		return code
	}

	/** A file row of any purpose, inserted directly (a legacy or forged reference). */
	async function insertFile(ownerUserId: string, purpose: string) {
		const id = `${ownerUserId}_${purpose}_${Math.random().toString(36).slice(2, 8)}`
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
			 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x',$5)`,
			[id, `${ownerUserId}_sub`, ownerUserId, `k/${id}`, purpose]
		)
		return id
	}

	describe("send", () => {
		it("rejects a malformed link and a forged or deleted file id (400), saving nothing", async () => {
			const { U, DIRECT } = fx
			expect(await refused(U.ops, DIRECT, "https://evil.invalid/files/abc")).toBe("BAD_REQUEST")
			expect(await refused(U.ops, DIRECT, fx.fileUrl("no-such-file"))).toBe("BAD_REQUEST")
			const gone = await fx.upload(U.ops, DIRECT)
			await pg.query(`update file_objects set deleted_at=now() where id=$1`, [gone])
			expect(await refused(U.ops, DIRECT, fx.fileUrl(gone))).toBe("BAD_REQUEST")
		})

		it("rejects another user's QChat upload (403), saving nothing", async () => {
			const { U, DIRECT, TEAM } = fx
			const clientsUpload = await fx.upload(U.cli, DIRECT)
			expect(await refused(U.ops, DIRECT, fx.fileUrl(clientsUpload))).toBe("FORBIDDEN")
			// A teammate's upload is not yours either.
			const teammates = await fx.upload(U.sa1, TEAM)
			expect(await refused(U.sa2, TEAM, fx.fileUrl(teammates))).toBe("FORBIDDEN")
		})

		it("rejects an upload already posted to another conversation (403), saving nothing", async () => {
			const { U, DIRECT, TEAM } = fx
			const mine = await fx.upload(U.ops, DIRECT)
			await fx.post(U.ops, DIRECT, mine)
			expect(await refused(U.ops, TEAM, fx.fileUrl(mine))).toBe("FORBIDDEN")
		})

		it.each([
			["a direct-thread client", "cli", "DIRECT"],
			["maxwell in a direct thread", "ops", "DIRECT"],
			["the firm team customer", "soa", "TEAM"],
			["team-side super_admin (stored participant)", "sa1", "TEAM"],
			["team-side super_admin (not the stored participant)", "sa2", "TEAM"],
			["team-side maxwell", "ops", "TEAM"],
		] as const)("accepts the sender's own upload: %s", async (_l, who, thread) => {
			const userId = fx.U[who]
			const conversationId = fx[thread]
			const fileId = await fx.upload(userId, conversationId)
			await fx.post(userId, conversationId, fileId)
			// The same file again in the same thread is fine; with ?variant it parses the same.
			await fx.messages.sendMessage(
				userId,
				{
					conversationId,
					content: "again",
					type: "file",
					fileUrl: `${fx.fileUrl(fileId)}?variant=signed`,
				},
				fx.ctx(userId)
			)
			expect(await messagesNaming(fx.fileUrl(fileId))).toBe(1)
		})

		it("keeps the team-side neutral file name for a staff upload", async () => {
			const { U, TEAM } = fx
			const fileId = await fx.upload(U.sa1, TEAM)
			await fx.post(U.sa1, TEAM, fileId)
			const { rows } = await pg.query<{ customer_file_name: string | null }>(
				`select customer_file_name from dm_messages where file_url=$1`,
				[fx.fileUrl(fileId)]
			)
			expect(rows[0]!.customer_file_name).toMatch(/^QLegal-document-.*\.pdf$/)
		})

		it("shares a document the sender owns (secretary-style share), but chat grants no access to it", async () => {
			const { U, DIRECT } = fx
			const doc = await insertFile(U.cli, "appointment_attachment")
			await fx.messages.sendMessage(
				U.cli,
				{ conversationId: DIRECT, content: "doc", type: "file", fileUrl: fx.fileUrl(doc) },
				fx.ctx(U.cli)
			)
			expect(await messagesNaming(fx.fileUrl(doc))).toBe(1)
			expect((await fx.open(U.ops, doc)).status).toBe(403)
		})

		it("rejects a document the sender neither owns nor may open (403)", async () => {
			const { U, DIRECT } = fx
			const notarial = await insertFile(U.out, "qs_original")
			expect(await refused(U.ops, DIRECT, fx.fileUrl(notarial))).toBe("FORBIDDEN")
		})
	})

	describe("chat-based access", () => {
		it.each(["qs_original", "session_recording", "registry_pdf"])(
			"a %s file named by a legacy or forged message stays 403 for direct and team participants",
			async purpose => {
				const { U, DIRECT, TEAM } = fx
				const fileId = await insertFile(U.out, purpose)
				await pg.query(
					`insert into dm_messages(conversation_id,sender_user_id,content,file_url,type)
					 values($1,$2,'x',$3,'file'),($4,$5,'x',$3,'file')`,
					[DIRECT, U.ops, fx.fileUrl(fileId), TEAM, U.soa]
				)
				for (const userId of [U.ops, U.cli, U.soa, U.sa1, U.sa2]) {
					expect((await fx.open(userId, fileId)).status).toBe(403)
					expect(await fx.files.getActiveRecordForUser(fileId, fx.ctx(userId))).toBeNull()
				}
			}
		)

		it("someone else's QChat upload named by a forged message grants nothing", async () => {
			const { U, DIRECT, TEAM } = fx
			const foreign = await insertFile(U.out, "dm_attachment")
			await pg.query(
				`insert into dm_messages(conversation_id,sender_user_id,content,file_url,type)
				 values($1,$2,'x',$3,'file'),($4,$5,'x',$3,'file')`,
				[DIRECT, U.ops, fx.fileUrl(foreign), TEAM, U.sa1]
			)
			for (const userId of [U.ops, U.cli, U.soa, U.sa2]) {
				expect((await fx.open(userId, foreign)).status).toBe(403)
			}
		})

		it("matches the exact id segment, not a prefix", async () => {
			const { U, DIRECT } = fx
			const fileId = await fx.upload(U.ops, DIRECT)
			const longer = `${fileId}x`
			await pg.query(
				`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
				 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x','dm_attachment')`,
				[longer, `${U.ops}_sub`, U.ops, `k/${longer}`]
			)
			await fx.post(U.ops, DIRECT, longer)
			// Only `${fileId}x` was posted; `${fileId}` must not open through it.
			expect((await fx.open(U.cli, longer)).status).toBe(200)
			expect((await fx.open(U.cli, fileId)).status).toBe(403)
		})
	})

	describe("softDelete", () => {
		it("refuses a participant who can open the file, and lets the uploader delete it", async () => {
			const { U, DIRECT } = fx
			const fileId = await fx.upload(U.ops, DIRECT)
			await fx.post(U.ops, DIRECT, fileId)
			expect((await fx.open(U.cli, fileId)).status).toBe(200)
			await expect(fx.files.softDelete(fileId, fx.ctx(U.cli))).rejects.toMatchObject({
				status: 403,
			})
			await fx.files.softDelete(fileId, fx.ctx(U.ops))
			const { rows } = await pg.query(`select deleted_at from file_objects where id=$1`, [fileId])
			expect(rows[0]!.deleted_at).not.toBeNull()
		})
	})

	describe("pair gate", () => {
		it("still refuses a client/ENA direct thread", async () => {
			const { U, PAIR } = fx
			await expect(
				fx.messages.sendMessage(U.cli, { conversationId: PAIR, content: "hi", type: "text" })
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		})

		it("keeps the secretary limit in team threads (unchanged from dev)", async () => {
			const { U } = fx
			const sec = `${U.out}_sec`
			const conv = `${U.out}_secteam`
			const [low, high] = [sec, U.sa1].sort()
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid','secretary')`,
				[sec]
			)
			await pg.query(
				`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
				 values($1,$2,$3,$4,'team',$5)`,
				[conv, `${low}:${high}`, low, high, sec]
			)
			try {
				await expect(
					fx.messages.sendMessage(sec, { conversationId: conv, content: "hi", type: "text" })
				).rejects.toMatchObject({ code: "FORBIDDEN" })
			} finally {
				await pg.query(`delete from dm_messages where conversation_id=$1`, [conv])
				await pg.query(`delete from dm_conversations where id=$1`, [conv])
				await pg.query(`delete from users where id=$1`, [sec])
			}
		})
	})
})
