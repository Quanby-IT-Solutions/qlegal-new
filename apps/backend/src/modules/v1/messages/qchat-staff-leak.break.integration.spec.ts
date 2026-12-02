/**
 * T-009 Fix A break probes. A non-staff viewer must not receive a staff member's email,
 * personal name, user id, or avatar on QChat HTTP bodies or socket frames (messages,
 * reply quotes, typing, read receipts, notification messages). Real SQL on QA_PG_URL.
 * Skips without that local *_test database. External services are not called.
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

import { deskAliasForRole } from "./lib/staff-projection"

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

const P = `t009b${Date.now().toString(36)}`
const avatar = (who: string) => `https://avatars.example.invalid/${P}/${who}.png`
const STAFF = {
	id: `${P}_sa`,
	name: `Sentinelname ${P}`,
	email: `sentinel.${P}@staff.example.invalid`,
	image: avatar("sa"),
}
const STAFF2 = {
	id: `${P}_sa2`,
	name: `Secondstaff ${P}`,
	email: `second.${P}@staff.example.invalid`,
	image: avatar("sa2"),
}
const SALES = {
	id: `${P}_sales`,
	name: `Salesperson ${P}`,
	email: `sales.${P}@staff.example.invalid`,
	image: avatar("sales"),
}
const ACCOUNTING = {
	id: `${P}_acct`,
	name: `Bookkeeper ${P}`,
	email: `books.${P}@staff.example.invalid`,
	image: avatar("acct"),
}
const WAREHOUSE = {
	id: `${P}_wh`,
	name: `Stockkeeper ${P}`,
	email: `stock.${P}@staff.example.invalid`,
	image: avatar("wh"),
}
const ENA = {
	id: `${P}_ena`,
	name: `Notaryadmin ${P}`,
	email: `ena.${P}@staff.example.invalid`,
	image: avatar("ena"),
}
const SECRETARY = {
	id: `${P}_sec`,
	name: `Desksecretary ${P}`,
	email: `secretary.${P}@staff.example.invalid`,
	image: avatar("sec"),
}
const CLIENT = {
	id: `${P}_cli`,
	name: `Client ${P}`,
	email: `client.${P}@example.invalid`,
	image: avatar("cli"),
}
const STAFF_USERS = [STAFF, STAFF2, SALES, ACCOUNTING, WAREHOUSE, ENA, SECRETARY]
const USERS = [...STAFF_USERS.map(user => user.id), CLIENT.id]
const TEAM_ID = "qlegal-tech-team"
const PERSONAL_NEEDLES = STAFF_USERS.flatMap(user => [user.name, user.email, user.image])
const SUPER_ID_NEEDLES = [STAFF.id, STAFF2.id]
const OTHER_ID_NEEDLES = [SALES.id, ACCOUNTING.id, WAREHOUSE.id, ENA.id, SECRETARY.id]

type Emit = {
	kind: "dm-except" | "user" | "dm"
	target: string
	staff?: boolean
	except?: string
	event: string
	data: unknown
}

function hits(value: unknown, needles: string[]) {
	const json = JSON.stringify(value)
	return needles.filter(needle => json.includes(`"${needle}"`))
}

suite("T-009 QChat staff identity break probes (local test database)", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let gateway: any

	const clientFrames = () =>
		emits
			.filter(
				event =>
					(event.kind === "dm-except" && event.except !== CLIENT.id) ||
					((event.kind === "user" || event.kind === "dm") &&
						(event.kind === "dm" || event.target === CLIENT.id))
			)
			.map(event => ({ event: event.event, data: event.data }))

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost:3001"
		process.env.BETTER_AUTH_URL = "http://localhost:3001"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await wipe()
		const rows: Array<[(typeof STAFF_USERS)[number] | typeof CLIENT, string]> = [
			[STAFF, "super_admin"],
			[STAFF2, "super_admin"],
			[SALES, "sales"],
			[ACCOUNTING, "accounting"],
			[WAREHOUSE, "warehouse"],
			[ENA, "admin"],
			[SECRETARY, "secretary"],
			[CLIENT, "none"],
		]
		for (const [user, role] of rows) {
			await pg.query(
				`insert into users(id,name,email,image,platform_role) values($1,$2,$3,$4,$5)`,
				[user.id, user.name, user.email, user.image, role]
			)
		}
		await pg.query(
			`insert into client_profiles(user_id, first_name, last_name) values($1,'Client','Person')`,
			[CLIENT.id]
		)
		emits = []
		const events = {
			emitToDm: (target: string, event: string, data: unknown) =>
				emits.push({ kind: "dm", target, event, data }),
			emitToDmAudience: (
				target: string,
				staff: boolean,
				except: string,
				event: string,
				data: unknown
			) => emits.push({ kind: "dm-except", target, staff, except, event, data }),
			emitToUser: (target: string, event: string, data: unknown) =>
				emits.push({ kind: "user", target, event, data }),
		}
		const contentFilter = {
			scan: (text: string) => ({ blocked: [], maskedText: text }),
			getActiveTerms: () => [],
		}
		const { MessagesService } = await import("./messages.service")
		const { EventsGateway } = await import("../events/events.gateway")
		service = new MessagesService(events as never, contentFilter as never)
		gateway = new EventsGateway(events as never, {} as never, {} as never)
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
		emits = []
		if (!qaUrl) return
		await pg.query(
			`delete from dm_messages where conversation_id in (
				select id from dm_conversations where low_user_id = any($1) or high_user_id = any($1)
			)`,
			[USERS]
		)
		await pg.query(
			`delete from dm_conversations where low_user_id = any($1) or high_user_id = any($1)`,
			[USERS]
		)
	})

	async function wipe() {
		await pg.query(
			`delete from dm_messages where conversation_id in (
				select id from dm_conversations where low_user_id = any($1) or high_user_id = any($1)
			)`,
			[USERS]
		)
		await pg.query(
			`delete from dm_conversations where low_user_id = any($1) or high_user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from client_profiles where user_id = any($1)`, [USERS])
		await pg.query(`delete from audit_events where actor_user_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function teamPeerId(conversationId: string) {
		const { rows } = await pg.query(
			`select low_user_id, high_user_id from dm_conversations where id=$1`,
			[conversationId]
		)
		const row = rows[0] as { low_user_id: string; high_user_id: string }
		return row.low_user_id === CLIENT.id ? row.high_user_id : row.low_user_id
	}

	async function clientPayloads() {
		const conv = await service.openConversation(CLIENT.id, TEAM_ID)
		const teamPeer = await teamPeerId(conv.id)
		const sent = await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Hello team",
		})
		const staffReply = await service.sendMessage(teamPeer, {
			conversationId: conv.id,
			content: "We can help",
			replyToMessageId: sent.id,
		})
		const quoted = await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Quoting the team",
			replyToMessageId: staffReply.id,
		})
		await service.sendMessage(teamPeer, {
			conversationId: conv.id,
			content: "Notice from the desk",
			type: "notification",
		})
		await service.markRead(teamPeer, conv.id)
		// T-009 M3/L2 (FAIL 1 adjustment): a client reaches a desk by its alias; a raw desk id
		// behaves like an unknown id.
		const salesConv = await service.openConversation(CLIENT.id, deskAliasForRole("sales")!)
		// The alias may resolve to any active sales account (other suites seed some too).
		const salesPeer = await teamPeerId(salesConv.id)
		await service.sendMessage(salesPeer, { conversationId: salesConv.id, content: "Sales hello" })
		await gateway.handleDmTyping(
			{ data: { userId: teamPeer }, emit() {} },
			{ conversationId: conv.id, isTyping: true }
		)
		await gateway.handleDmTyping(
			{ data: { userId: salesPeer }, emit() {} },
			{ conversationId: salesConv.id, isTyping: true }
		)
		const [low, high] = [CLIENT.id, SECRETARY.id].sort()
		const key = `${low}:${high}`
		const inserted = await pg.query(
			`insert into dm_conversations(conv_key, low_user_id, high_user_id)
			 values($1,$2,$3) returning id`,
			[key, low, high]
		)
		const secretaryConversationId = inserted.rows[0].id as string
		await pg.query(
			`insert into dm_messages(conversation_id, sender_user_id, type, content)
			 values($1,$2,'text','Secretary note')`,
			[secretaryConversationId, SECRETARY.id]
		)
		let secretaryMessages: unknown = null
		try {
			secretaryMessages = await service.getMessages(CLIENT.id, secretaryConversationId)
		} catch (error) {
			secretaryMessages = error instanceof Error ? error.message : String(error)
		}
		const bodies = [
			conv,
			sent,
			quoted,
			salesConv,
			await service.listConversations(CLIENT.id),
			await service.getMessages(CLIENT.id, conv.id),
			await service.getMessages(CLIENT.id, salesConv.id),
			secretaryMessages,
			await service.getPeerProfile(CLIENT.id, TEAM_ID),
			await service.getPeerProfile(CLIENT.id, STAFF.id),
			await service.getPeerProfile(CLIENT.id, STAFF2.id),
			await service.getPeerProfile(CLIENT.id, SALES.id),
			await service.getPeerProfile(CLIENT.id, ENA.id),
			await service.getPeerProfile(CLIENT.id, SECRETARY.id),
			await service.listSupportPeers(CLIENT.id),
			await service.searchPeers(CLIENT.id, STAFF.name.slice(0, 12)),
			await service.searchPeers(CLIENT.id, "STAFF.EXAMPLE"),
			await service.searchPeers(CLIENT.id, STAFF.email.toUpperCase()),
			await service.searchPeers(CLIENT.id, SALES.name),
			await service.resolvePeerByEmail(CLIENT.id, `  ${STAFF.email.toUpperCase()}  `),
			await service.resolvePeerByEmail(CLIENT.id, SALES.email),
			await service.resolvePeerByEmail(CLIENT.id, SECRETARY.email),
		]
		return { conv, salesConv, bodies, frames: clientFrames() }
	}

	it("lets a client open the team thread and exchange messages under the alias", async () => {
		const conv = await service.openConversation(CLIENT.id, TEAM_ID)
		expect(conv.participantIds).toEqual(expect.arrayContaining([CLIENT.id, TEAM_ID]))
		const teamPeer = await teamPeerId(conv.id)
		const sent = await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Can you hear me?",
		})
		expect(sent.senderId).toBe(CLIENT.id)
		const reply = await service.sendMessage(teamPeer, {
			conversationId: conv.id,
			content: "Yes",
		})
		expect(reply.senderId).toBe(teamPeer)
		const seen = await service.getMessages(CLIENT.id, conv.id)
		const fromTeam = seen.items.filter((item: { senderId: string }) => item.senderId === TEAM_ID)
		expect(fromTeam.length).toBeGreaterThan(0)
		expect(
			fromTeam.every((item: { senderName: string }) => item.senderName === "QLegal Tech Team")
		).toBe(true)
		expect(hits(seen, [teamPeer, STAFF.email, STAFF.name, STAFF2.email, STAFF2.name])).toEqual([])
	})

	it("keeps personal names, emails, avatars, and super-admin ids out of client JSON and sockets", async () => {
		const { bodies, frames } = await clientPayloads()
		expect(hits(bodies, PERSONAL_NEEDLES)).toEqual([])
		expect(hits(frames, PERSONAL_NEEDLES)).toEqual([])
		expect(hits(bodies, SUPER_ID_NEEDLES)).toEqual([])
		expect(hits(frames, SUPER_ID_NEEDLES)).toEqual([])
		const messages = await service.getMessages(
			CLIENT.id,
			(await service.openConversation(CLIENT.id, TEAM_ID)).id
		)
		const quoting = messages.items.find(
			(item: { content: string }) => item.content === "Quoting the team"
		)
		expect(quoting.replyTo.senderId).toBe(TEAM_ID)
		expect(quoting.replyTo.senderName).toBe("QLegal Tech Team")
		const typing = frames.filter(frame => frame.event === "dm:typing")
		const teamTyping = typing.find(
			frame => (frame.data as { conversationId?: string }).conversationId !== undefined
		)
		expect(
			typing.some(frame => (frame.data as { senderUserId: string }).senderUserId === TEAM_ID)
		).toBe(true)
		expect(teamTyping).toBeDefined()
		const read = frames.find(frame => frame.event === "dm:read")
		expect(read?.data).toMatchObject({ readerUserId: TEAM_ID })
		expect(await service.getPeerProfile(CLIENT.id, TEAM_ID)).toMatchObject({
			id: TEAM_ID,
			name: "QLegal Tech Team",
			email: null,
			image: null,
		})
		const peers = await service.listSupportPeers(CLIENT.id)
		expect(peers.filter((peer: { id: string }) => peer.id === TEAM_ID)).toHaveLength(1)
	})

	it("hides every other staff user id from the client as well", async () => {
		const { bodies, frames } = await clientPayloads()
		expect({
			http: hits(bodies, OTHER_ID_NEEDLES),
			socket: hits(frames, OTHER_ID_NEEDLES),
		}).toEqual({ http: [], socket: [] })
		const peers = await service.listSupportPeers(CLIENT.id)
		const ids = peers.map((peer: { id: string }) => peer.id)
		// T-009 M3 (Ken): every desk is masked by its own stable alias, not only the tech team.
		const DESK_ALIASES = [
			TEAM_ID,
			"qlegal-ena-desk",
			"qlegal-sales-desk",
			"qlegal-accounting-desk",
			"qlegal-warehouse-desk",
		]
		expect(ids.every((id: string) => DESK_ALIASES.includes(id) || id === CLIENT.id)).toBe(true)
		expect(new Set(ids).size).toBe(ids.length)
	})

	it("still shows the staff member the real client identity", async () => {
		const conv = await service.openConversation(CLIENT.id, TEAM_ID)
		const teamPeer = await teamPeerId(conv.id)
		const staffConvs = await service.listConversations(teamPeer)
		const mine = staffConvs.find((row: { id: string }) => row.id === conv.id)
		expect(mine.participantIds).toEqual(expect.arrayContaining([teamPeer, CLIENT.id]))
		const profile = await service.getPeerProfile(teamPeer, CLIENT.id)
		expect(profile).toMatchObject({ id: CLIENT.id, email: CLIENT.email, name: CLIENT.name })
		await service.sendMessage(teamPeer, { conversationId: conv.id, content: "Staff side" })
		const staffFrames = emits.filter(
			event => event.kind === "dm-except" && event.except === CLIENT.id
		)
		expect(
			staffFrames.some(
				event =>
					event.event === "dm:message" && (event.data as { senderId: string }).senderId === teamPeer
			)
		).toBe(true)
	})
})
