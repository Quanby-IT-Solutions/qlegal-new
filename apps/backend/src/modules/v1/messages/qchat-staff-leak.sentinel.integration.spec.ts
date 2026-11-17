/**
 * T-009 Fix A sentinel: a client never receives a super admin's email, name or user id (or
 * another desk's email) in any QChat HTTP body or socket frame; staff views are unchanged.
 * Real SQL against a disposable loopback `*_test` database (QA_PG_URL); sockets are recorded
 * by a fake EventsService. Skips without QA_PG_URL.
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

const P = `t009q${Date.now().toString(36)}`
const STAFF = {
	id: `${P}_sa`,
	name: `Sentinelname ${P}`,
	email: `sentinel.${P}@staff.example.invalid`,
}
const SALES = {
	id: `${P}_desk`,
	name: `Salesperson ${P}`,
	email: `sales.${P}@staff.example.invalid`,
}
const CLIENT = { id: `${P}_cli`, name: `Client ${P}`, email: `client.${P}@example.invalid` }
const USERS = [STAFF.id, SALES.id, CLIENT.id]
const TEAM_ID = "qlegal-tech-team"

type Emit = {
	kind: "dm-except" | "user" | "dm"
	target: string
	except?: string
	event: string
	data: unknown
}

suite("T-009 QChat staff projection sentinel (local test database)", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any

	const leaks = (value: unknown) => {
		const json = JSON.stringify(value)
		return [STAFF.id, STAFF.email, STAFF.name, SALES.email, SALES.name].filter(s =>
			json.includes(s)
		)
	}
	/**
	 * Payloads a client's sockets receive: dm-room copies not excepting the client, and its user
	 * room (the recorded routing fields are not part of what is sent).
	 */
	const clientFrames = () => clientEmits().map(e => ({ event: e.event, data: e.data }))
	const clientEmits = () =>
		emits.filter(
			e =>
				(e.kind === "dm-except" && e.except !== CLIENT.id) ||
				((e.kind === "user" || e.kind === "dm") && (e.kind === "dm" || e.target === CLIENT.id))
		)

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
		for (const [user, role] of [
			[STAFF, "super_admin"],
			[SALES, "sales"],
			[CLIENT, "none"],
		] as const) {
			await pg.query(`insert into users(id,name,email,platform_role) values($1,$2,$3,$4)`, [
				user.id,
				user.name,
				user.email,
				role,
			])
		}
		const events = {
			emitToDm: (target: string, event: string, data: unknown) =>
				emits.push({ kind: "dm", target, event, data }),
			emitToDmExcept: (target: string, except: string, event: string, data: unknown) =>
				emits.push({ kind: "dm-except", target, except, event, data }),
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

	beforeEach(() => {
		emits = []
	})

	async function wipe() {
		await pg.query(
			`delete from dm_messages where conversation_id in (select id from dm_conversations where low_user_id = any($1) or high_user_id = any($1))`,
			[USERS]
		)
		await pg.query(
			`delete from dm_conversations where low_user_id = any($1) or high_user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from audit_events where actor_user_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	it("shows one QLegal Tech Team entry with the alias id and no staff email", async () => {
		const peers = await service.listSupportPeers(CLIENT.id)
		const team = peers.filter((p: { id: string }) => p.id === TEAM_ID)
		expect(team).toHaveLength(1)
		expect(team[0]).toMatchObject({
			name: "QLegal Tech Team",
			email: null,
			supportTag: "Tech issues",
		})
		expect(
			peers.find((p: { supportTag: string }) => p.supportTag === "Sales & enterprise")
		).toMatchObject({
			email: null,
		})
		expect(leaks(peers)).toEqual([])
	})

	it("opens the team conversation by alias and never returns the staff id", async () => {
		const conv = await service.openConversation(CLIENT.id, TEAM_ID)
		expect(conv.participantIds).toEqual(expect.arrayContaining([CLIENT.id, TEAM_ID]))
		expect(leaks(conv)).toEqual([])
		// The greeting frame from the team reaches the client in the client projection only.
		expect(clientFrames().filter(frame => leaks(frame).length > 0)).toEqual([])
	})

	it("keeps the client's HTTP bodies and socket frames clean through a full exchange", async () => {
		const conv = await service.openConversation(CLIENT.id, TEAM_ID)
		const sent = await service.sendMessage(CLIENT.id, { conversationId: conv.id, content: "Hello" })
		const staffReply = await service.sendMessage(STAFF.id, {
			conversationId: conv.id,
			content: "Hi, how can we help?",
			replyToMessageId: sent.id,
		})
		await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Quoting you",
			replyToMessageId: staffReply.id,
		})
		await service.markRead(STAFF.id, conv.id)
		const bodies = [
			sent,
			await service.listConversations(CLIENT.id),
			await service.getMessages(CLIENT.id, conv.id),
			await service.getPeerProfile(CLIENT.id, TEAM_ID),
			await service.getPeerProfile(CLIENT.id, STAFF.id),
			await service.getPeerProfile(CLIENT.id, SALES.id),
			await service.searchPeers(CLIENT.id, STAFF.name.slice(0, 12)),
			await service.searchPeers(CLIENT.id, "staff.example"),
			await service.resolvePeerByEmail(CLIENT.id, STAFF.email),
		]
		expect(leaks(bodies)).toEqual([])
		expect(leaks(clientFrames())).toEqual([])

		const messages = await service.getMessages(CLIENT.id, conv.id)
		const fromTeam = messages.items.filter((m: { senderId: string }) => m.senderId === TEAM_ID)
		expect(fromTeam.length).toBeGreaterThan(0)
		expect(fromTeam.every((m: { senderName: string }) => m.senderName === "QLegal Tech Team")).toBe(
			true
		)
		const quoting = messages.items.find((m: { content: string }) => m.content === "Quoting you")
		expect(quoting.replyTo.senderId).toBe(TEAM_ID)
		const read = clientFrames().find(e => e.event === "dm:read")
		expect(read?.data).toMatchObject({ readerUserId: TEAM_ID })
		expect(await service.getPeerProfile(CLIENT.id, TEAM_ID)).toMatchObject({
			id: TEAM_ID,
			name: "QLegal Tech Team",
			email: null,
			image: null,
		})
		expect(await service.resolvePeerByEmail(CLIENT.id, STAFF.email)).toBeNull()
	})

	it("leaves the staff view as it was: real client id and email, own id on own messages", async () => {
		const conv = await service.openConversation(CLIENT.id, TEAM_ID)
		await service.sendMessage(STAFF.id, { conversationId: conv.id, content: "Staff side" })
		const staffConvs = await service.listConversations(STAFF.id)
		const mine = staffConvs.find((c: { id: string }) => c.id === conv.id)
		expect(mine.participantIds).toEqual(expect.arrayContaining([STAFF.id, CLIENT.id]))
		const messages = await service.getMessages(STAFF.id, conv.id)
		expect(messages.items.some((m: { senderId: string }) => m.senderId === STAFF.id)).toBe(true)
		const profile = await service.getPeerProfile(STAFF.id, CLIENT.id)
		expect(profile).toMatchObject({ id: CLIENT.id, email: CLIENT.email })
		const staffFrames = emits.filter(e => e.kind === "dm-except" && e.except === CLIENT.id)
		expect(
			staffFrames.some(
				e => e.event === "dm:message" && (e.data as { senderId: string }).senderId === STAFF.id
			)
		).toBe(true)
	})
})
