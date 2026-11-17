/**
 * T-008 (Guard MED, Ken): once the pair's staff member in a team thread loses their team role,
 * they get no `dm:conversation-updated` preview and no `dm:read` receipt in their user room.
 * Current staff still get both, and the customer side is unaffected. Real SQL against a
 * disposable loopback `*_test` database (QA_PG_URL); sockets recorded by a fake EventsService.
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

const P = `t008d${Date.now().toString(36)}`
const SA1 = { id: `${P}_sa1`, role: "super_admin" }
const SA2 = { id: `${P}_sa2`, role: "super_admin" }
const OPS = { id: `${P}_ops`, role: "maxwell" }
const CUS = { id: `${P}_cus`, role: "none" }
const ALL = [SA1, SA2, OPS, CUS]
const USERS = ALL.map(u => u.id)
const CONV = `${P}_conv`

type Emit = { kind: string; target: string; staff?: boolean; event: string; data: unknown }

suite("T-008 demoted pair staff get no team-thread previews or receipts", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any

	const toUser = (userId: string, event: string) =>
		emits.filter(e => e.kind === "user" && e.target === userId && e.event === event)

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
		await wipe()
		for (const u of ALL) {
			await pg.query(`insert into users(id,name,email,platform_role) values($1,$1,$2,$3)`, [
				u.id,
				`${u.id}@example.invalid`,
				u.role,
			])
		}
		const events = {
			emitToDm: (target: string, event: string, data: unknown) =>
				emits.push({ kind: "dm", target, event, data }),
			emitToDmAudience: (
				target: string,
				staff: boolean,
				_e: string,
				event: string,
				data: unknown
			) => emits.push({ kind: "dm-except", target, staff, event, data }),
			emitToUser: (target: string, event: string, data: unknown) =>
				emits.push({ kind: "user", target, event, data }),
		}
		const contentFilter = {
			scan: (text: string) => ({ blocked: [], maskedText: text }),
			getActiveTerms: () => [],
		}
		const { MessagesService } = await import("./messages.service")
		service = new MessagesService(events as never, contentFilter as never)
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

	beforeEach(async () => {
		if (!qaUrl) return
		emits = []
		await pg.query(`update users set platform_role='super_admin' where id=$1`, [SA1.id])
		await pg.query(`delete from dm_messages where conversation_id=$1`, [CONV])
		await pg.query(`delete from dm_conversations where id=$1`, [CONV])
		const [low, high] = [CUS.id, SA1.id].sort()
		await pg.query(
			`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
			 values($1,$2,$3,$4,'team',$5)`,
			[CONV, `${low}:${high}`, low, high, CUS.id]
		)
	})

	async function wipe() {
		await pg.query(`delete from dm_messages where conversation_id=$1`, [CONV])
		await pg.query(`delete from dm_conversations where id=$1`, [CONV])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	it("treats a failed access re-check as no access, logged, never thrown (hardening)", async () => {
		const warn = jest.spyOn(service.logger, "warn").mockImplementation(() => undefined)
		const [conv] = (await pg.query(`select * from dm_conversations where id=$1`, [CONV])).rows
		// A NUL byte makes Postgres reject the role lookup: a real DB error.
		await expect(
			service.stillHasAccess("bad\u0000id", {
				kind: conv.kind,
				lowUserId: conv.low_user_id,
				highUserId: conv.high_user_id,
				customerUserId: conv.customer_user_id,
				mergedIntoConversationId: conv.merged_into_conversation_id,
			})
		).resolves.toBe(false)
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("access re-check failed"))
		warn.mockRestore()
	})

	it("sends the pair's staff member both while they are still staff (control)", async () => {
		await service.sendMessage(CUS.id, { conversationId: CONV, content: "Hello" })
		expect(toUser(SA1.id, "dm:conversation-updated")).not.toHaveLength(0)
		emits = []
		await service.markRead(CUS.id, CONV)
		expect(toUser(SA1.id, "dm:read")).toHaveLength(1)
	})

	it.each(["none", "admin"])(
		"sends a pair staff member demoted to '%s' nothing; current staff and the customer are unaffected",
		async role => {
			await pg.query(`update users set platform_role=$2 where id=$1`, [SA1.id, role])

			// A customer post.
			emits = []
			await service.sendMessage(CUS.id, { conversationId: CONV, content: "Still there?" })
			expect(emits.filter(e => e.kind === "user" && e.target === SA1.id)).toEqual([])
			for (const staff of [SA2, OPS]) {
				expect(toUser(staff.id, "dm:conversation-updated")).toEqual([
					expect.objectContaining({
						data: expect.objectContaining({
							conversationId: CONV,
							lastMessagePreview: "Still there?",
						}),
					}),
				])
			}
			expect(toUser(CUS.id, "dm:conversation-updated")).toHaveLength(1)
			expect(
				emits.filter(e => e.kind === "dm-except" && e.event === "dm:message" && e.staff === true)
			).toHaveLength(1)

			// The customer reads: the receipt goes to the staff room only, never to the demoted user.
			emits = []
			await service.markRead(CUS.id, CONV)
			expect(emits.filter(e => e.kind === "user" && e.target === SA1.id)).toEqual([])
			expect(
				emits.filter(e => e.kind === "dm-except" && e.event === "dm:read" && e.staff === true)
			).toHaveLength(1)

			// Current staff read: the customer still gets their receipt (as the team).
			emits = []
			await service.markRead(SA2.id, CONV)
			expect(emits.filter(e => e.kind === "user" && e.target === SA1.id)).toEqual([])
			const customerRead = toUser(CUS.id, "dm:read")
			expect(customerRead).toHaveLength(1)
			expect(customerRead[0]!.data).toMatchObject({ readerUserId: "qlegal-tech-team" })
		}
	)
})
