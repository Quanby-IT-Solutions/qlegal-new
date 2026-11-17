/**
 * T-008 (Ken, 2026-11-17): the customer side of a team thread (a normal client or a firm
 * `sub_org_admin`) only ever meets "QLegal Tech Team": the peer profile is the team's, and every
 * team-side sender shows the team name in messages, reply quotes, participantNames and socket
 * frames, keyed on the thread side, not the current role (a teammate demoted to 'none' too).
 * Staff viewers still see real names. Real SQL against a disposable loopback `*_test` database
 * (QA_PG_URL); sockets recorded by a fake EventsService.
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
const TEAM_NAME = "QLegal Tech Team"
const P = `t008i${Date.now().toString(36)}`
const SA1 = { id: `${P}_sa1`, name: `Identsentinel One ${P}`, role: "super_admin" }
const SA2 = { id: `${P}_sa2`, name: `Identsentinel Two ${P}`, role: "super_admin" }
const CUS = { id: `${P}_cus`, name: `Client ${P}`, role: "none" }
const SOA = { id: `${P}_soa`, name: `Firm Admin ${P}`, role: "sub_org_admin" }
const ALL = [SA1, SA2, CUS, SOA]
const USERS = ALL.map(u => u.id)
const VIEWERS = [
	{ label: "normal client", user: CUS, conv: `${P}_tcus` },
	{ label: "firm sub_org_admin", user: SOA, conv: `${P}_tsoa` },
]

type Emit = { kind: string; staff?: boolean; event: string; data: unknown }

suite("T-008 team-thread customers only meet the team (local test database)", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any

	const staffLeaks = (value: unknown) => {
		const json = JSON.stringify(value)
		return [SA1, SA2]
			.flatMap(u => [u.id, u.name, `${u.id}@example.invalid`])
			.filter(s => json.includes(s))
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
			emitToDmAudience: (_t: string, staff: boolean, _e: string, event: string, data: unknown) =>
				emits.push({ kind: "dm-except", staff, event, data }),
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
		await pg.query(`update users set platform_role='super_admin' where id = any($1)`, [
			[SA1.id, SA2.id],
		])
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
		it("gets the team profile, never the staff member's", async () => {
			for (const requested of [TEAM_ID, SA1.id]) {
				const profile = await service.getPeerProfile(V.id, requested)
				// A normal client asking by a real desk id gets nothing at all (T-009 L2).
				if (profile === null && V === CUS && requested === SA1.id) continue
				expect(profile).toMatchObject({
					id: TEAM_ID,
					name: TEAM_NAME,
					email: null,
					image: null,
					joinedAt: null,
					isVerified: false,
				})
				expect(staffLeaks(profile)).toEqual([])
			}
			// Staff still see the real profile.
			expect(await service.getPeerProfile(SA2.id, SA1.id)).toMatchObject({ id: SA1.id })
		})

		it("shows a teammate demoted to 'none' as the team everywhere", async () => {
			const note = await service.sendMessage(SA1.id, { conversationId: CONV, content: "Team note" })
			await pg.query(`update users set platform_role='none' where id=$1`, [SA1.id])

			emits = []
			const reply = await service.sendMessage(V.id, {
				conversationId: CONV,
				content: "Quoting the team",
				replyToMessageId: note.id,
			})
			// HTTP response.
			expect(reply.replyTo).toMatchObject({ senderId: TEAM_ID, senderName: TEAM_NAME })
			expect(staffLeaks(reply)).toEqual([])
			// Socket frame: the customer-room copy.
			const frame = emits.find(
				e =>
					e.kind === "dm-except" &&
					e.staff === false &&
					e.event === "dm:message" &&
					(e.data as { id: string }).id === reply.id
			)
			expect(frame).toBeDefined()
			expect((frame!.data as { replyTo: unknown }).replyTo).toMatchObject({
				senderId: TEAM_ID,
				senderName: TEAM_NAME,
			})
			expect(staffLeaks(emits.filter(e => e.staff === false))).toEqual([])

			// Messages and reply quotes.
			const page = await service.getMessages(V.id, CONV)
			const msg = page.items.find((m: { id: string }) => m.id === note.id)
			expect(msg).toMatchObject({ senderId: TEAM_ID, senderName: TEAM_NAME })
			const quoted = page.items.find((m: { id: string }) => m.id === reply.id)
			expect(quoted.replyTo).toMatchObject({ senderId: TEAM_ID, senderName: TEAM_NAME })
			expect(staffLeaks(page)).toEqual([])

			// participantNames, from the list and from a single conversation.
			const listed = (await service.listConversations(V.id)).find(
				(c: { id: string }) => c.id === CONV
			)
			const [convRow] = (await pg.query(`select * from dm_conversations where id=$1`, [CONV])).rows
			const mapped = await service.loadAndMapConversation(
				{
					...convRow,
					convKey: convRow.conv_key,
					lowUserId: convRow.low_user_id,
					highUserId: convRow.high_user_id,
					customerUserId: convRow.customer_user_id,
					mergedIntoConversationId: convRow.merged_into_conversation_id,
					lastMessageAt: convRow.last_message_at,
					createdAt: convRow.created_at,
					updatedAt: convRow.updated_at,
				},
				V.id,
				new Map([
					[SA1.id, SA1.name],
					[V.id, V.name],
				]),
				new Map(),
				new Map(),
				new Map()
			)
			for (const row of [listed, mapped].filter(Boolean)) {
				const names = row.participantNames as string[]
				expect(names).toContain(TEAM_NAME)
				expect(names).toContain(V.name)
				expect(staffLeaks(row)).toEqual([])
			}
			expect(listed ?? mapped).toBeDefined()

			// Staff viewers still see the real name.
			const staffPage = await service.getMessages(SA2.id, CONV)
			const staffMsg = staffPage.items.find((m: { id: string }) => m.id === note.id)
			expect(staffMsg.senderName).toBe(SA1.name)
			expect(
				staffPage.items.find((m: { id: string }) => m.id === reply.id).replyTo.senderName
			).toBe(SA1.name)
		})
	})
})
