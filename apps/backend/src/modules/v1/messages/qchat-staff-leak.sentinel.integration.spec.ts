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
const STAFF2 = {
	id: `${P}_sa2`,
	name: `Secondsentinel ${P}`,
	email: `sentinel2.${P}@staff.example.invalid`,
}
const ACC = {
	id: `${P}_acc`,
	name: `Accountant ${P}`,
	email: `acc.${P}@staff.example.invalid`,
}
const WH = {
	id: `${P}_wh`,
	name: `Warehouser ${P}`,
	email: `wh.${P}@staff.example.invalid`,
}
const CLIENT = { id: `${P}_cli`, name: `Client ${P}`, email: `client.${P}@example.invalid` }
/** T-009 L7: more staff matching a search than the LIMIT, plus one client after them. */
const SEARCH_STAFF = Array.from({ length: 9 }, (_, i) => ({
	id: `${P}_ls${i}`,
	name: `Lsearch${P} A${i}`,
	email: `ls${i}.${P}@staff.example.invalid`,
}))
const SEARCH_CLIENT = { id: `${P}_lsc`, name: `Lsearch${P} Zz`, email: `lsc.${P}@example.invalid` }
const USERS = [
	STAFF.id,
	STAFF2.id,
	SALES.id,
	ACC.id,
	WH.id,
	CLIENT.id,
	SEARCH_CLIENT.id,
	...SEARCH_STAFF.map(u => u.id),
]
const DESK_STAFF = [STAFF, STAFF2, SALES, ACC, WH]
const TEAM_ID = "qlegal-tech-team"

type Emit = {
	kind: "dm-except" | "user" | "dm"
	target: string
	staff?: boolean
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
		// T-009 M3: no desk account's id, name or email may reach a client.
		return DESK_STAFF.flatMap(u => [u.id, u.email, u.name]).filter(s => json.includes(s))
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
			[STAFF2, "super_admin"],
			[SALES, "sales"],
			[ACC, "accounting"],
			[WH, "warehouse"],
			[CLIENT, "none"],
			[SEARCH_CLIENT, "none"],
			...SEARCH_STAFF.map(u => [u, "sales"] as const),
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

	/** The super admin the team alias resolved to for this conversation (staff side). */
	async function teamStaffOf(conversationId: string): Promise<string> {
		const { rows } = await pg.query(
			`select low_user_id, high_user_id from dm_conversations where id=$1`,
			[conversationId]
		)
		const row = rows[0]
		return row.low_user_id === CLIENT.id ? row.high_user_id : row.low_user_id
	}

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
		const teamStaff = await teamStaffOf(conv.id)
		const staffReply = await service.sendMessage(teamStaff, {
			conversationId: conv.id,
			content: "Hi, how can we help?",
			replyToMessageId: sent.id,
		})
		await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Quoting you",
			replyToMessageId: staffReply.id,
		})
		await service.markRead(teamStaff, conv.id)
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
		const teamStaff = await teamStaffOf(conv.id)
		await service.sendMessage(teamStaff, { conversationId: conv.id, content: "Staff side" })
		const staffConvs = await service.listConversations(teamStaff)
		const mine = staffConvs.find((c: { id: string }) => c.id === conv.id)
		expect(mine.participantIds).toEqual(expect.arrayContaining([teamStaff, CLIENT.id]))
		const messages = await service.getMessages(teamStaff, conv.id)
		expect(messages.items.some((m: { senderId: string }) => m.senderId === teamStaff)).toBe(true)
		const profile = await service.getPeerProfile(teamStaff, CLIENT.id)
		expect(profile).toMatchObject({ id: CLIENT.id, email: CLIENT.email })
		const staffFrames = emits.filter(e => e.kind === "dm-except" && e.except === CLIENT.id)
		expect(
			staffFrames.some(
				e => e.event === "dm:message" && (e.data as { senderId: string }).senderId === teamStaff
			)
		).toBe(true)
	})

	it("M3: lists one entry per desk under its alias id, with desk names and no email", async () => {
		const peers = await service.listSupportPeers(CLIENT.id)
		const ids = peers.map((p: { id: string }) => p.id)
		for (const alias of [
			TEAM_ID,
			"qlegal-sales-desk",
			"qlegal-accounting-desk",
			"qlegal-warehouse-desk",
		]) {
			expect(ids.filter((id: string) => id === alias)).toHaveLength(1)
		}
		expect(peers.find((p: { id: string }) => p.id === "qlegal-accounting-desk")).toMatchObject({
			name: "QLegal Accounting",
			email: null,
		})
		expect(leaks(peers)).toEqual([])
	})

	it("M3: a full desk exchange (open by alias, send, reply, read) never shows the desk's id", async () => {
		const conv = await service.openConversation(CLIENT.id, "qlegal-accounting-desk")
		expect(conv.participantIds).toEqual(
			expect.arrayContaining([CLIENT.id, "qlegal-accounting-desk"])
		)
		const sent = await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Invoice?",
		})
		await service.sendMessage(ACC.id, {
			conversationId: conv.id,
			content: "Checking",
			replyToMessageId: sent.id,
		})
		const deskReply = (await service.getMessages(CLIENT.id, conv.id)).items.find(
			(m: { content: string }) => m.content === "Checking"
		)
		await service.sendMessage(CLIENT.id, {
			conversationId: conv.id,
			content: "Thanks",
			replyToMessageId: deskReply.id,
		})
		await service.markRead(ACC.id, conv.id)
		const messages = await service.getMessages(CLIENT.id, conv.id)
		expect(deskReply.senderId).toBe("qlegal-accounting-desk")
		expect(deskReply.senderName).toBe("QLegal Accounting")
		const thanks = messages.items.find((m: { content: string }) => m.content === "Thanks")
		expect(thanks.replyTo.senderId).toBe("qlegal-accounting-desk")
		const read = clientFrames().find(e => e.event === "dm:read")
		expect(read?.data).toMatchObject({ readerUserId: "qlegal-accounting-desk" })
		expect(await service.getPeerProfile(CLIENT.id, "qlegal-accounting-desk")).toMatchObject({
			id: "qlegal-accounting-desk",
			name: "QLegal Accounting",
			email: null,
			image: null,
		})
		expect(
			leaks([conv, messages, await service.listConversations(CLIENT.id), clientFrames()])
		).toEqual([])
	})

	it("M3: dm:typing frames for the client carry the desk alias (gateway audience projection)", async () => {
		const { loadDmAudiences } = await import("./lib/dm-pair-projection")
		const { projectDmUserId } = await import("./lib/staff-projection")
		const conv = await service.openConversation(CLIENT.id, "qlegal-warehouse-desk")
		const [row] = (
			await pg.query(`select low_user_id, high_user_id from dm_conversations where id=$1`, [
				conv.id,
			])
		).rows
		const audiences = await loadDmAudiences({
			lowUserId: row.low_user_id,
			highUserId: row.high_user_id,
		})
		// The desk may resolve to any active warehouse account (other suites seed some too).
		const deskUserId = row.low_user_id === CLIENT.id ? row.high_user_id : row.low_user_id
		const clientAudience = audiences.find(a => a.viewerUserId === CLIENT.id)!
		const staffAudience = audiences.find(a => a.viewerUserId === deskUserId)!
		expect(projectDmUserId(deskUserId, clientAudience.projection)).toBe("qlegal-warehouse-desk")
		expect(projectDmUserId(deskUserId, staffAudience.projection)).toBe(deskUserId)
	})

	it("L2: a real desk id behaves exactly like an unknown id for a client", async () => {
		const unknown = `${P}_nobody`
		for (const desk of [STAFF, SALES, ACC]) {
			expect(await service.getPeerProfile(CLIENT.id, desk.id)).toBeNull()
			const asDesk = await service.openConversation(CLIENT.id, desk.id).catch((e: Error) => e)
			const asUnknown = await service.openConversation(CLIENT.id, unknown).catch((e: Error) => e)
			expect(asDesk).toBeInstanceOf(Error)
			expect(asDesk.constructor).toBe(asUnknown.constructor)
			expect(asDesk.message).toBe(asUnknown.message)
			expect(leaks(asDesk.message)).toEqual([])
		}
		expect(await service.getPeerProfile(CLIENT.id, unknown)).toBeNull()
		// Staff still open real ids.
		expect(await service.getPeerProfile(STAFF.id, ACC.id)).toMatchObject({ id: ACC.id })
	})

	it("L3: two super admin threads show as ONE team conversation with the summed unread", async () => {
		const now = Date.now()
		for (const [staff, minutesAgo] of [
			[STAFF, 30],
			[STAFF2, 10],
		] as const) {
			const [low, high] = [staff.id, CLIENT.id].sort()
			const { rows } = await pg.query(
				`insert into dm_conversations(conv_key,low_user_id,high_user_id,last_message_at)
				 values($1,$2,$3,$4)
				 on conflict (conv_key) do update set last_message_at = excluded.last_message_at
				 returning id`,
				[`${low}:${high}`, low, high, new Date(now - minutesAgo * 60_000).toISOString()]
			)
			await pg.query(
				`update dm_conversations set low_user_last_read_at=null, high_user_last_read_at=null where id=$1`,
				[rows[0].id]
			)
			await pg.query(
				`insert into dm_messages(conversation_id,sender_user_id,content,created_at) values($1,$2,'unread',$3)`,
				[rows[0].id, staff.id, new Date(now - minutesAgo * 60_000).toISOString()]
			)
		}
		const list = await service.listConversations(CLIENT.id)
		const team = list.filter((c: { participantIds: string[] }) =>
			c.participantIds.includes(TEAM_ID)
		)
		expect(team).toHaveLength(1)
		expect(team[0].unreadCount).toBeGreaterThanOrEqual(2)
		const teamRow = async () =>
			(await service.listConversations(CLIENT.id)).find((c: { participantIds: string[] }) =>
				c.participantIds.includes(TEAM_ID)
			)
		// T-009 L-b: reading one desk thread never marks the other (unseen) one read. The row then
		// opens the thread that still has unread messages, so nothing is hidden.
		await service.markRead(CLIENT.id, team[0].id)
		const next = await teamRow()
		expect(next.id).not.toBe(team[0].id)
		expect(next.unreadCount).toBeGreaterThanOrEqual(1)
		const older = await service.getMessages(CLIENT.id, next.id, {})
		expect(JSON.stringify(older)).toContain("unread")
		await service.markRead(CLIENT.id, next.id)
		expect((await teamRow()).unreadCount).toBe(0)
		expect(leaks(list)).toEqual([])
	})

	it("L7: the staff filter runs before the LIMIT, so a matching client is still found", async () => {
		const results = await service.searchPeers(CLIENT.id, `Lsearch${P}`)
		expect(results.map((r: { id: string }) => r.id)).toEqual([SEARCH_CLIENT.id])
		// Staff viewers still see staff matches.
		const staffResults = await service.searchPeers(STAFF.id, `Lsearch${P}`)
		expect(staffResults.length).toBe(8)
	})

	it("L1: the mappers default to the client view (fail closed)", async () => {
		const peer = service.mapDmPeer(
			{
				id: ACC.id,
				name: ACC.name,
				email: ACC.email,
				platformRole: "accounting",
				clientIdentityStatus: null,
				enpIdentityStatus: null,
			},
			null
		)
		expect(peer).toMatchObject({
			id: "qlegal-accounting-desk",
			email: null,
			name: "QLegal Accounting",
		})
		expect(leaks(peer)).toEqual([])

		const conv = await service.openConversation(CLIENT.id, "qlegal-sales-desk")
		const { rows } = await pg.query(`select * from dm_conversations where id=$1`, [conv.id])
		const r = rows[0]
		const row = {
			...conv,
			id: r.id,
			convKey: r.conv_key,
			lowUserId: r.low_user_id,
			highUserId: r.high_user_id,
			lastMessageAt: r.last_message_at,
			superAdminArchivedAt: null,
			superAdminDeletedAt: null,
			createdAt: r.created_at,
			updatedAt: r.updated_at,
		}
		// No roles passed: it loads them and maps for the client, never as staff.
		const mapped = await service.loadAndMapConversation(
			row,
			CLIENT.id,
			new Map(),
			new Map(),
			new Map(),
			new Map()
		)
		expect(mapped.participantIds).toEqual(expect.arrayContaining([CLIENT.id, "qlegal-sales-desk"]))
		expect(leaks(mapped)).toEqual([])
		// mapConversation with no projection is the client view (no staff view by default).
		const plain = service.mapConversation(row, new Map(), new Map(), new Map(), new Map(), 0, null)
		expect(plain.participantIds).toBeDefined()
	})
})
