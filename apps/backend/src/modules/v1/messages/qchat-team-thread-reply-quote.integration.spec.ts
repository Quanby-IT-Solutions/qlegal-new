/**
 * T-008 (Ken, 2026-11-17): a customer-audience viewer of a team thread (a normal client or a
 * firm `sub_org_admin`) quoting a teammate sees the team id in `replyTo.senderId`, never the
 * teammate's real id: in the HTTP response, the socket frame and the message list. That holds
 * for a teammate outside the pair and one whose role has since changed. Real SQL against a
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

const TEAM_ID = "qlegal-tech-team"
const P = `t008r${Date.now().toString(36)}`
const SA1 = { id: `${P}_sa1`, name: `Quotesentinel One ${P}`, role: "super_admin" }
const SA2 = { id: `${P}_sa2`, name: `Quotesentinel Two ${P}`, role: "super_admin" }
const OPS = { id: `${P}_ops`, name: `Quotesentinel Ops ${P}`, role: "maxwell" }
const CUS = { id: `${P}_cus`, name: `Client ${P}`, role: "none" }
const SOA = { id: `${P}_soa`, name: `Firm Admin ${P}`, role: "sub_org_admin" }
const ALL = [SA1, SA2, OPS, CUS, SOA]
const USERS = ALL.map(u => u.id)
const VIEWERS = [
	{ label: "normal client", user: CUS, conv: `${P}_tcus` },
	{ label: "firm sub_org_admin", user: SOA, conv: `${P}_tsoa` },
]

type Emit = { kind: string; staff?: boolean; except?: string; event: string; data: unknown }

suite("T-008 team-thread reply quotes never carry a teammate's id (local test database)", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any

	const staffIds = (value: unknown) => {
		const json = JSON.stringify(value)
		return [SA1, SA2, OPS].flatMap(u => [u.id, u.name]).filter(s => json.includes(s))
	}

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
			await pg.query(`insert into users(id,name,email,platform_role) values($1,$2,$3,$4)`, [
				u.id,
				u.name,
				`${u.id}@example.invalid`,
				u.role,
			])
		}
		const events = {
			emitToDm: (_t: string, event: string, data: unknown) =>
				emits.push({ kind: "dm", event, data }),
			emitToDmAudience: (
				_t: string,
				staff: boolean,
				except: string,
				event: string,
				data: unknown
			) => emits.push({ kind: "dm-except", staff, except, event, data }),
			emitToUser: (_t: string, event: string, data: unknown) =>
				emits.push({ kind: "user", event, data }),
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
		await wipeConversations()
		for (const { user, conv } of VIEWERS) {
			const [low, high] = [user.id, SA1.id].sort()
			await pg.query(
				`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
				 values($1,$2,$3,$4,'team',$5)`,
				[conv, `${low}:${high}`, low, high, user.id]
			)
		}
	})

	async function wipeConversations() {
		await pg.query(
			`delete from dm_messages where conversation_id in (select id from dm_conversations where low_user_id = any($1) or high_user_id = any($1))`,
			[USERS]
		)
		await pg.query(
			`delete from dm_conversations where low_user_id = any($1) or high_user_id = any($1)`,
			[USERS]
		)
	}

	async function wipe() {
		await wipeConversations()
		await pg.query(`delete from audit_events where actor_user_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	describe.each(VIEWERS)("a $label customer", ({ user: V, conv: CONV }) => {
		it("sees the team id for a quoted teammate in the response, the frame and the list", async () => {
			const ops = await service.sendMessage(OPS.id, { conversationId: CONV, content: "Ops note" })
			const sa2 = await service.sendMessage(SA2.id, { conversationId: CONV, content: "SA2 note" })
			// SA2's role changes afterwards (not a team or desk-team role any more).
			await pg.query(`update users set platform_role='admin' where id=$1`, [SA2.id])
			try {
				for (const quoted of [ops, sa2]) {
					emits = []
					const reply = await service.sendMessage(V.id, {
						conversationId: CONV,
						content: `Re ${quoted.id}`,
						replyToMessageId: quoted.id,
					})
					// HTTP response.
					expect(reply.replyTo.senderId).toBe(TEAM_ID)
					expect(staffIds(reply)).toEqual([])
					// Socket frame: the customer-room copy of the reply (not the automatic acknowledgement).
					const frames = emits.filter(
						e =>
							e.kind === "dm-except" &&
							e.event === "dm:message" &&
							e.staff === false &&
							(e.data as { id: string }).id === reply.id
					)
					expect(frames).toHaveLength(1)
					expect(frames[0]!.except).not.toBe(V.id)
					expect((frames[0]!.data as { replyTo: { senderId: string } }).replyTo.senderId).toBe(
						TEAM_ID
					)
					expect(staffIds(frames[0]!.data)).toEqual([])
				}

				// Message list.
				const page = await service.getMessages(V.id, CONV)
				const quotes = page.items.filter((m: { replyTo: unknown }) => m.replyTo)
				expect(quotes).toHaveLength(2)
				for (const m of quotes) expect(m.replyTo.senderId).toBe(TEAM_ID)
				expect(staffIds(page)).toEqual([])

				// Staff still see who was quoted (unchanged).
				const staffPage = await service.getMessages(SA1.id, CONV)
				const staffQuotes = staffPage.items
					.filter((m: { replyTo: unknown }) => m.replyTo)
					.map((m: { replyTo: { senderId: string } }) => m.replyTo.senderId)
				expect(staffQuotes.sort()).toEqual([OPS.id, SA2.id].sort())
			} finally {
				await pg.query(`update users set platform_role='super_admin' where id=$1`, [SA2.id])
			}
		})
	})
})
