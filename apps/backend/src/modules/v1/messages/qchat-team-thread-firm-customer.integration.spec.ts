/**
 * T-008 (Ken, 2026-11-17): a firm `sub_org_admin` or `secretary` who is the customer of a team
 * thread sees exactly what any client sees: "QLegal Tech Team", the neutral file name, and no
 * staff names, emails or ids, over HTTP and on sockets (customer audience room). Direct threads
 * keep T-009 M1 (they still count as staff there). Real SQL against a disposable loopback
 * `*_test` database (QA_PG_URL); sockets recorded by a fake EventsService.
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

const P = `t008f${Date.now().toString(36)}`
const SA1 = {
	id: `${P}_sa1`,
	name: `Firmsentinel Staff ${P}`,
	email: `sa1.${P}@staff.example.invalid`,
}
const OPS = {
	id: `${P}_ops`,
	name: `Firmsentinel Ops ${P}`,
	email: `ops.${P}@staff.example.invalid`,
}
const SOA = { id: `${P}_soa`, name: `Firm Admin ${P}`, email: `soa.${P}@firm.example.invalid` }
const SEC = { id: `${P}_sec`, name: `Firm Secretary ${P}`, email: `sec.${P}@firm.example.invalid` }
const USERS = [SA1.id, OPS.id, SOA.id, SEC.id]
const VIEWERS = [
	{ label: "sub_org_admin", user: SOA, conv: `${P}_team_soa` },
	{ label: "secretary", user: SEC, conv: `${P}_team_sec` },
]
const DIRECT = `${P}_direct_soa`

type Emit = {
	kind: string
	target: string
	staff?: boolean
	except?: string
	event: string
	data: unknown
}

suite("T-008 firm-account customers in team threads (local test database)", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any
	let loadDmSocketAccess: (
		userId: string,
		conversationId: string
	) => Promise<{ allowed: boolean; viewerIsStaff: boolean }>
	let dmAudienceRoom: (conversationId: string, viewerIsStaff: boolean) => string
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let loadDmAudiences: (conv: any, alsoInFrame?: string[]) => Promise<any[]>

	const staffLeaks = (value: unknown) => {
		const json = JSON.stringify(value)
		return [SA1, OPS]
			.flatMap(u => [u.id, u.email, u.name])
			.filter(s => json.includes(s))
			.concat(json.toLowerCase().includes("maxwell") ? ["maxwell"] : [])
	}
	/** What `viewer`'s sockets receive: customer-room copies, both-room copies, their user room. */
	const framesFor = (viewer: string) =>
		emits
			.filter(
				e =>
					(e.kind === "dm-except" && e.staff === false && e.except !== viewer) ||
					e.kind === "dm" ||
					(e.kind === "user" && e.target === viewer)
			)
			.map(e => ({ event: e.event, data: e.data }))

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
			[SA1, "super_admin"],
			[OPS, "maxwell"],
			[SOA, "sub_org_admin"],
			[SEC, "secretary"],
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
		;({ loadDmSocketAccess } = await import("../events/lib/dm-membership"))
		;({ dmAudienceRoom } = await import("../events/events-ws.rooms"))
		;({ loadDmAudiences } = await import("./lib/dm-pair-projection"))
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

	/** Reviewer MED: an attachment must be the sender's own QChat upload, so record one. */
	async function ownUpload(ownerId: string, fileId: string) {
		await pg.query(
			`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'docs','personal') on conflict (id) do nothing`,
			[`${ownerId}_sub`, ownerId]
		)
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose)
			 values($1,$2,$3,'qlegal-documents',$4,'application/pdf',10,'x','dm_attachment')
			 on conflict (id) do nothing`,
			[fileId, `${ownerId}_sub`, ownerId, `k/${fileId}`]
		)
		return `https://api.example.test/v1/files/${fileId}`
	}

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
		await pg.query(`delete from file_objects where owner_user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	describe.each(VIEWERS)("a $label customer", ({ user: V, conv: CONV }) => {
		// Secretary DM limits (assert-client-ena-dm-allowed) refuse any secretary <-> staff send; that
		// rule is unchanged and out of scope, so it is stubbed here to exercise what a secretary sees.
		beforeEach(() => {
			if (V === SEC) jest.spyOn(service, "assertDirectPeerAllowed").mockResolvedValue(undefined)
		})
		afterEach(() => jest.restoreAllMocks())

		it("sees only the team and the neutral file name in list, preview, messages and quotes", async () => {
			const RAW = `Internalstaffsheet-${P}.pdf`
			await service.sendMessage(OPS.id, { conversationId: CONV, content: "We are on it" })
			const file = await service.sendMessage(OPS.id, {
				conversationId: CONV,
				content: RAW,
				fileUrl: await ownUpload(OPS.id, `${P}-${V.id}`),
			})
			const { rows } = await pg.query(`select customer_file_name from dm_messages where id=$1`, [
				file.id,
			])
			const clientName: string = rows[0].customer_file_name
			expect(clientName).not.toContain("Internalstaffsheet")

			const listed = (await service.listConversations(V.id)).find(
				(c: { id: string }) => c.id === CONV
			)
			// Secretary DM limits (unchanged) keep a staff peer out of a secretary's list.
			if (V === SEC) expect(listed).toBeUndefined()
			else expect(listed).toMatchObject({ kind: "team", lastMessagePreview: clientName })
			const [convRow] = (await pg.query(`select * from dm_conversations where id=$1`, [CONV])).rows
			const mapped = await service.loadAndMapConversation(
				{
					id: convRow.id,
					convKey: convRow.conv_key,
					lowUserId: convRow.low_user_id,
					highUserId: convRow.high_user_id,
					kind: convRow.kind,
					customerUserId: convRow.customer_user_id,
					lastMessageAt: convRow.last_message_at,
					lastMessagePreview: convRow.last_message_preview,
					createdAt: convRow.created_at,
					updatedAt: convRow.updated_at,
				},
				V.id,
				new Map(),
				new Map(),
				new Map(),
				new Map()
			)
			for (const row of [listed, mapped].filter(Boolean)) {
				expect(row).toMatchObject({ kind: "team", lastMessagePreview: clientName })
				expect(staffLeaks(row)).toEqual([])
				expect(JSON.stringify(row)).not.toContain("Internalstaffsheet")
			}

			const reply = await service.sendMessage(V.id, {
				conversationId: CONV,
				content: "Thanks, got it",
				replyToMessageId: file.id,
			})
			expect(reply.replyTo).toMatchObject({ content: clientName })
			expect(reply.replyTo).not.toHaveProperty("customerFileName")

			const page = await service.getMessages(V.id, CONV)
			const text = page.items.find((m: { content: string }) => m.content === "We are on it")
			expect(text.senderId).toBe("qlegal-tech-team")
			expect(text.senderName).toBe("QLegal Tech Team")
			expect(text.staffSender).toBeUndefined()
			const quoted = page.items.find((m: { id: string }) => m.id === reply.id)
			expect(quoted.replyTo).toMatchObject({ content: clientName })
			expect(quoted.replyTo).not.toHaveProperty("customerFileName")
			expect(page.items.some((m: { staffSender?: unknown }) => m.staffSender)).toBe(false)
			expect(staffLeaks(page)).toEqual([])
			expect(JSON.stringify(page)).not.toContain("Internalstaffsheet")

			// Staff still see who replied and the raw file name (unchanged).
			const staffPage = await service.getMessages(SA1.id, CONV)
			expect(
				staffPage.items.find((m: { content: string }) => m.content === "We are on it").staffSender
			).toMatchObject({ name: OPS.name })
			expect(staffPage.items.find((m: { id: string }) => m.id === reply.id).replyTo).toMatchObject({
				content: RAW,
			})
		})

		it("joins the customer room and gets only customer frames", async () => {
			expect(await loadDmSocketAccess(V.id, CONV)).toEqual({ allowed: true, viewerIsStaff: false })
			expect(dmAudienceRoom(CONV, false)).toBe(`dm:${CONV}:customer`)
			expect(await loadDmSocketAccess(SA1.id, CONV)).toEqual({ allowed: true, viewerIsStaff: true })
			expect(await loadDmSocketAccess(OPS.id, CONV)).toEqual({
				allowed: true,
				viewerIsStaff: true,
			})

			// Typing (the gateway selects these four fields) and every message frame.
			const [typingAudience] = (
				await loadDmAudiences(
					{
						lowUserId: [V.id, SA1.id].sort()[0],
						highUserId: [V.id, SA1.id].sort()[1],
						kind: "team",
						customerUserId: V.id,
					},
					[OPS.id]
				)
			).filter((a: { viewerUserId: string }) => a.viewerUserId === V.id)
			expect(typingAudience.projection.viewerIsStaff).toBe(false)

			emits = []
			await service.sendMessage(OPS.id, {
				conversationId: CONV,
				content: `Internalstaffsheet-${P}-2.pdf`,
				fileUrl: await ownUpload(OPS.id, `${P}-${V.id}-2`),
			})
			await service.sendMessage(SA1.id, { conversationId: CONV, content: "Room split" })
			await service.sendMessage(V.id, { conversationId: CONV, content: "Hello team" })
			await service.markRead(OPS.id, CONV)
			const frames = emits.filter(e => e.kind === "dm-except" && e.event === "dm:message")
			const staffCopies = frames.filter(e => e.staff === true)
			expect(staffCopies.length).toBeGreaterThan(0)
			for (const copy of staffCopies) expect(copy.except).toBe(V.id)
			expect(frames.filter(e => e.staff === false).length).toBeGreaterThan(0)
			expect(staffLeaks(framesFor(V.id))).toEqual([])
			expect(JSON.stringify(framesFor(V.id))).not.toContain("Internalstaffsheet")
			expect(JSON.stringify(framesFor(V.id))).toContain("QLegal Tech Team")
		})
	})

	it("keeps T-009 M1 in direct threads: a firm account is still the staff audience", async () => {
		const [low, high] = [SOA.id, SA1.id].sort()
		await pg.query(
			`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind)
			 values($1,$2,$3,$4,'direct')`,
			[DIRECT, `${low}:${high}:d`, low, high]
		)
		expect(await loadDmSocketAccess(SOA.id, DIRECT)).toEqual({
			allowed: true,
			viewerIsStaff: true,
		})
		const [audience] = (
			await loadDmAudiences({ lowUserId: low, highUserId: high, kind: "direct" })
		).filter((a: { viewerUserId: string }) => a.viewerUserId === SOA.id)
		expect(audience.projection.viewerIsStaff).toBe(true)
	})
})
