/**
 * T-008 §6 (M2 runtime): a shared "QLegal Tech Team" thread. Every current super admin and
 * Operations Admin can read and reply; the customer never sees which staff member (id, name,
 * email or role) replied; unread is per staff member; archive is team-wide, audited and cleared
 * by the next customer message; no ticket linking. Real SQL against a disposable loopback
 * `*_test` database (QA_PG_URL) with M2 applied; sockets recorded by a fake EventsService.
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

const P = `t008q${Date.now().toString(36)}`
const SA1 = {
	id: `${P}_sa1`,
	name: `Teamsentinel One ${P}`,
	email: `sa1.${P}@staff.example.invalid`,
}
const SA2 = {
	id: `${P}_sa2`,
	name: `Teamsentinel Two ${P}`,
	email: `sa2.${P}@staff.example.invalid`,
}
const OPS = { id: `${P}_ops`, name: `Opssentinel ${P}`, email: `ops.${P}@staff.example.invalid` }
const ADM = { id: `${P}_adm`, name: `Admin ${P}`, email: `adm.${P}@staff.example.invalid` }
const CUS = { id: `${P}_cus`, name: `Customer ${P}`, email: `cus.${P}@example.invalid` }
const USERS = [SA1.id, SA2.id, OPS.id, ADM.id, CUS.id]
const CONV = `${P}_conv`

type Emit = {
	kind: string
	target: string
	staff?: boolean
	except?: string
	event: string
	data: unknown
}

suite("T-008 shared QChat team thread (local test database)", () => {
	let pg: Client
	let emits: Emit[]
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any

	const staffLeaks = (value: unknown) => {
		const json = JSON.stringify(value)
		return [SA1, SA2, OPS].flatMap(u => [u.id, u.email, u.name]).filter(s => json.includes(s))
	}
	/**
	 * What the customer's sockets receive: customer-room copies not excepting them, every copy
	 * broadcast to both rooms, and their user room (T-008 review M2).
	 */
	const customerFrames = () =>
		emits
			.filter(
				e =>
					(e.kind === "dm-except" && e.staff === false && e.except !== CUS.id) ||
					e.kind === "dm" ||
					(e.kind === "user" && e.target === CUS.id)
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
			[SA2, "super_admin"],
			[OPS, "maxwell"],
			[ADM, "admin"],
			[CUS, "none"],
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

	beforeEach(async () => {
		if (!qaUrl) return
		emits = []
		await pg.query(`delete from dm_messages where conversation_id=$1`, [CONV])
		await pg.query(`delete from dm_conversations where id=$1`, [CONV])
		await pg.query(`delete from audit_events where actor_user_id = any($1)`, [USERS])
		const [low, high] = [CUS.id, SA1.id].sort()
		await pg.query(
			`insert into dm_conversations(id,conv_key,low_user_id,high_user_id,kind,customer_user_id)
			 values($1,$2,$3,$4,'team',$5)`,
			[CONV, `${low}:${high}`, low, high, CUS.id]
		)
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
		await pg.query(`delete from file_objects where owner_user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	const unread = async (viewer: string) => {
		const list = await service.listConversations(viewer)
		return list.find((c: { id: string }) => c.id === CONV)?.unreadCount
	}

	it("lets every super admin and the Operations Admin read and reply; others are refused", async () => {
		await service.sendMessage(CUS.id, { conversationId: CONV, content: "Hello team" })
		for (const staff of [SA1, SA2, OPS]) {
			const page = await service.getMessages(staff.id, CONV)
			expect(page.items.map((m: { content: string }) => m.content)).toContain("Hello team")
		}
		await expect(service.getMessages(ADM.id, CONV)).rejects.toThrow(/not a participant/)
		await expect(
			service.sendMessage(ADM.id, { conversationId: CONV, content: "x" })
		).rejects.toThrow(/not a participant/)

		const list = await service.listConversations(OPS.id)
		expect(list.find((c: { id: string }) => c.id === CONV)).toMatchObject({ kind: "team" })
		expect(
			(await service.listConversations(ADM.id)).find((c: { id: string }) => c.id === CONV)
		).toBeUndefined()
	})

	it("stores staff snapshots; staff see who replied; the customer sees only the team", async () => {
		emits = []
		await service.sendMessage(OPS.id, { conversationId: CONV, content: "We are on it" })
		const { rows } = await pg.query(
			`select sender_name_snapshot, sender_email_snapshot, sender_role_snapshot, sender_kind
			 from dm_messages where conversation_id=$1 and sender_user_id=$2`,
			[CONV, OPS.id]
		)
		expect(rows[0]).toEqual({
			sender_name_snapshot: OPS.name,
			sender_email_snapshot: OPS.email,
			sender_role_snapshot: "maxwell",
			sender_kind: "human",
		})

		const staffPage = await service.getMessages(SA2.id, CONV)
		const staffMsg = staffPage.items.find((m: { content: string }) => m.content === "We are on it")
		expect(staffMsg.staffSender).toEqual({
			name: OPS.name,
			email: OPS.email,
			roleLabel: "Operations Admin",
		})
		expect(JSON.stringify(staffPage).toLowerCase()).not.toContain("maxwell")

		const customerPage = await service.getMessages(CUS.id, CONV)
		const customerMsg = customerPage.items.find(
			(m: { content: string }) => m.content === "We are on it"
		)
		expect(customerMsg.senderId).toBe("qlegal-tech-team")
		expect(customerMsg.senderName).toBe("QLegal Tech Team")
		expect(customerMsg.staffSender).toBeUndefined()
		expect(staffLeaks(customerPage)).toEqual([])
		expect(staffLeaks(customerFrames())).toEqual([])
		expect(JSON.stringify(customerFrames()).toLowerCase()).not.toContain("maxwell")
	})

	it("keeps unread per staff member and the customer's cursor separate", async () => {
		await service.sendMessage(CUS.id, { conversationId: CONV, content: "One" })
		await service.sendMessage(CUS.id, { conversationId: CONV, content: "Two" })
		expect(await unread(OPS.id)).toBe(2)
		expect(await unread(SA2.id)).toBe(2)
		emits = []
		await service.markRead(OPS.id, CONV)
		expect(await unread(OPS.id)).toBe(0)
		expect(await unread(SA2.id)).toBe(2)
		// A teammate's reply is never unread for staff (the customer also has the automatic ack).
		const customerBefore = await unread(CUS.id)
		await service.sendMessage(SA2.id, { conversationId: CONV, content: "Reply" })
		expect(await unread(OPS.id)).toBe(0)
		expect(await unread(CUS.id)).toBe(customerBefore + 1)
		// The customer learns "the team read it", never which staff member.
		expect(staffLeaks(customerFrames())).toEqual([])
		const customerPage = await service.getMessages(CUS.id, CONV)
		const mine = customerPage.items.filter((m: { content: string }) => m.content === "One")
		expect(mine[0].isRead).toBe(true)
	})

	it("archives team-wide with an audit; the next customer message clears it", async () => {
		await service.setConversationArchive(OPS.id, CONV, true)
		const archived = await pg.query(
			`select team_archived_at, team_archived_by_user_id, super_admin_archived_at from dm_conversations where id=$1`,
			[CONV]
		)
		expect(archived.rows[0].team_archived_at).not.toBeNull()
		expect(archived.rows[0].team_archived_by_user_id).toBe(OPS.id)
		expect(archived.rows[0].super_admin_archived_at).toBeNull()
		const sa2View = (await service.listConversations(SA2.id)).find(
			(c: { id: string }) => c.id === CONV
		)
		expect(sa2View.superAdminArchivedAt).not.toBeNull()
		const audit = await pg.query(
			`select event_type, payload from audit_events where actor_user_id=$1 and target_id=$2`,
			[OPS.id, CONV]
		)
		expect(audit.rows).toEqual([
			{
				event_type: "qchat_team_thread_archived",
				payload: { actorRole: "maxwell", archived: true },
			},
		])
		await expect(service.setConversationArchive(ADM.id, CONV, true)).rejects.toThrow()

		await service.sendMessage(CUS.id, { conversationId: CONV, content: "Still need help" })
		const after = await pg.query(`select team_archived_at from dm_conversations where id=$1`, [
			CONV,
		])
		expect(after.rows[0].team_archived_at).toBeNull()
	})

	it("won't archive or audit a merged team thread (T-008 review)", async () => {
		await pg.query(`update dm_conversations set merged_into_conversation_id=$1 where id=$1`, [CONV])
		await expect(service.setConversationArchive(OPS.id, CONV, true)).rejects.toThrow(/not found/)
		const audit = await pg.query(`select 1 from audit_events where target_id=$1`, [CONV])
		expect(audit.rows).toEqual([])
		const row = await pg.query(`select team_archived_at from dm_conversations where id=$1`, [CONV])
		expect(row.rows[0].team_archived_at).toBeNull()
	})

	it("refuses ticket links in team threads (AC-20)", async () => {
		await expect(
			service.sendMessage(SA1.id, { conversationId: CONV, content: "See ticket", ticketId: 1 })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
	})

	it("never shows the customer a staff file name in previews, socket updates or reply quotes", async () => {
		const RAW = `Internalstaffsheet-${P}.pdf`
		emits = []
		const sent = await service.sendMessage(OPS.id, {
			conversationId: CONV,
			content: RAW,
			fileUrl: await ownUpload(OPS.id, `${P}-f1`),
		})
		const { rows } = await pg.query(`select customer_file_name from dm_messages where id=$1`, [
			sent.id,
		])
		const clientName: string = rows[0].customer_file_name
		expect(clientName).toMatch(/\.pdf$/)
		expect(clientName).not.toContain("Internalstaffsheet")

		const preview = async (viewer: string) =>
			(await service.listConversations(viewer)).find((c: { id: string }) => c.id === CONV)
				?.lastMessagePreview
		expect(await preview(CUS.id)).toBe(clientName)
		expect(await preview(SA2.id)).toBe(RAW)
		expect(JSON.stringify(customerFrames())).not.toContain("Internalstaffsheet")
		const staffUpdate = emits.find(
			e => e.kind === "user" && e.target === SA2.id && e.event === "dm:conversation-updated"
		)
		expect(staffUpdate?.data).toMatchObject({ lastMessagePreview: RAW })
		const stored = await pg.query(`select last_message_preview from dm_conversations where id=$1`, [
			CONV,
		])
		expect(stored.rows[0].last_message_preview).toBe(clientName)

		emits = []
		const reply = await service.sendMessage(CUS.id, {
			conversationId: CONV,
			content: "Thanks, got it",
			replyToMessageId: sent.id,
		})
		expect(reply.replyTo).toMatchObject({ content: clientName })
		expect(reply.replyTo).not.toHaveProperty("customerFileName")
		expect(JSON.stringify(customerFrames())).not.toContain("Internalstaffsheet")

		const customerPage = await service.getMessages(CUS.id, CONV)
		expect(JSON.stringify(customerPage)).not.toContain("Internalstaffsheet")
		const quoted = customerPage.items.find((m: { id: string }) => m.id === reply.id)
		expect(quoted.replyTo).toMatchObject({ content: clientName })
		expect(quoted.replyTo).not.toHaveProperty("customerFileName")

		const staffPage = await service.getMessages(SA2.id, CONV)
		const staffQuoted = staffPage.items.find((m: { id: string }) => m.id === reply.id)
		expect(staffQuoted.replyTo).toMatchObject({ content: RAW })
		expect(staffQuoted.replyTo).not.toHaveProperty("customerFileName")
	})

	it("sends each audience room only its own copy: one staff copy, one customer copy (M2)", async () => {
		emits = []
		await service.sendMessage(OPS.id, { conversationId: CONV, content: "Room split" })
		const frames = emits.filter(e => e.kind === "dm-except" && e.event === "dm:message")
		expect(frames.filter(e => e.staff === true)).toHaveLength(1)
		expect(frames.filter(e => e.staff === false)).toHaveLength(1)
		const staffCopy = frames.find(e => e.staff === true)!
		const customerCopy = frames.find(e => e.staff === false)!
		expect(staffCopy.except).toBe(CUS.id)
		expect(JSON.stringify(staffCopy.data)).toContain(OPS.name)
		expect(staffLeaks(customerCopy.data)).toEqual([])
	})

	it("drops access the moment a staff member is demoted", async () => {
		await pg.query(`update users set platform_role='admin' where id=$1`, [SA2.id])
		try {
			await expect(service.getMessages(SA2.id, CONV)).rejects.toThrow(/not a participant/)
		} finally {
			await pg.query(`update users set platform_role='super_admin' where id=$1`, [SA2.id])
		}
	})
})
