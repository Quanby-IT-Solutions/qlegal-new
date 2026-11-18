/**
 * Shared "QLegal Tech Team" QChat, opened the way the app opens it: a customer picks Tech
 * Support (desk alias), staff open the customer, and booking flows create QChat contacts
 * (`ensureDirectContact`). Regression for the dev 500s where `isTeamPlatformRole` was used by
 * `ensureConversationForUsers`, `openConversation` and `sendMessage` without being imported, which
 * broke QChat Tech Support and every booking / notarization request that creates a QChat contact.
 * Real SQL against a disposable loopback `*_test` database (QA_PG_URL) with the T-008 schema.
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

const P = `ttopen${Date.now().toString(36)}`
const SA = { id: `${P}_sa`, name: `Superopen ${P}`, email: `sa.${P}@staff.example.invalid` }
const OPS = { id: `${P}_ops`, name: `Opsopen ${P}`, email: `ops.${P}@staff.example.invalid` }
const CUS = { id: `${P}_cus`, name: `Customer ${P}`, email: `cus.${P}@example.invalid` }
const CUS2 = { id: `${P}_cus2`, name: `Customer Two ${P}`, email: `cus2.${P}@example.invalid` }
const CUS3 = { id: `${P}_cus3`, name: `Customer Three ${P}`, email: `cus3.${P}@example.invalid` }
const ENP = { id: `${P}_enp`, name: `Notary ${P}`, email: `enp.${P}@example.invalid` }
const USERS = [SA.id, OPS.id, CUS.id, CUS2.id, CUS3.id, ENP.id]

suite("QLegal Tech Team QChat opened from the app (local test database)", () => {
	let pg: Client
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let service: any

	const staffLeaks = (value: unknown) => {
		const json = JSON.stringify(value)
		return [SA, OPS].flatMap(u => [u.id, u.email, u.name]).filter(s => json.includes(s))
	}

	async function wipe() {
		await pg.query(
			`delete from dm_messages where conversation_id in (select id from dm_conversations where low_user_id = any($1) or high_user_id = any($1) or customer_user_id = any($1))`,
			[USERS]
		)
		await pg.query(
			`delete from dm_conversations where low_user_id = any($1) or high_user_id = any($1) or customer_user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	const teamThreads = async (customerId: string) =>
		(
			await pg.query(
				`select id from dm_conversations where kind='team' and customer_user_id=$1 and merged_into_conversation_id is null`,
				[customerId]
			)
		).rows as { id: string }[]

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
			[SA, "super_admin"],
			[OPS, "maxwell"],
			[CUS, "none"],
			[CUS2, "none"],
			[CUS3, "none"],
			[ENP, "none"],
		] as const) {
			await pg.query(`insert into users(id,name,email,platform_role) values($1,$2,$3,$4)`, [
				user.id,
				user.name,
				user.email,
				role,
			])
		}
		const events = { emitToDm: () => {}, emitToDmAudience: () => {}, emitToUser: () => {} }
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

	it("a customer selecting Tech Support gets one shared team thread both staff roles use", async () => {
		const opened = await service.openConversation(CUS.id, "qlegal-tech-team")
		expect(opened.kind).toBe("team")
		expect(staffLeaks(opened)).toEqual([])

		const threads = await teamThreads(CUS.id)
		expect(threads.map(t => t.id)).toEqual([opened.id])

		// Staff open the same customer from the admin inbox: same thread, not a 1:1 copy.
		const fromSa = await service.openConversation(SA.id, CUS.id)
		const fromOps = await service.openConversation(OPS.id, CUS.id)
		expect(fromSa.id).toBe(opened.id)
		expect(fromOps.id).toBe(opened.id)

		await service.sendMessage(CUS.id, { conversationId: opened.id, content: "Need help" })
		await service.sendMessage(OPS.id, { conversationId: opened.id, content: "Ops here" })
		await service.sendMessage(SA.id, { conversationId: opened.id, content: "Super here" })

		// Superadmin sees the Operations Admin's name and vice versa.
		const saPage = await service.getMessages(SA.id, opened.id)
		expect(
			saPage.items.find((m: { content: string }) => m.content === "Ops here").staffSender
		).toMatchObject({ name: OPS.name, roleLabel: "Operations Admin" })
		const opsPage = await service.getMessages(OPS.id, opened.id)
		expect(
			opsPage.items.find((m: { content: string }) => m.content === "Super here").staffSender
		).toMatchObject({ name: SA.name })

		// The customer only ever meets "QLegal Tech Team", in messages and in the list.
		const customerPage = await service.getMessages(CUS.id, opened.id)
		for (const content of ["Ops here", "Super here"]) {
			const m = customerPage.items.find((i: { content: string }) => i.content === content)
			expect(m.senderId).toBe("qlegal-tech-team")
			expect(m.senderName).toBe("QLegal Tech Team")
			expect(m.staffSender).toBeUndefined()
		}
		expect(staffLeaks(customerPage)).toEqual([])
		expect(staffLeaks(await service.listConversations(CUS.id))).toEqual([])
		expect(JSON.stringify(customerPage).toLowerCase()).not.toContain("maxwell")
	})

	it("refuses an outsider customer (403, not 500)", async () => {
		const [thread] = await teamThreads(CUS.id)
		const { ForbiddenException } = await import("@nestjs/common")
		await expect(service.getMessages(CUS2.id, thread!.id)).rejects.toBeInstanceOf(
			ForbiddenException
		)
		await expect(
			service.sendMessage(CUS2.id, { conversationId: thread!.id, content: "x" })
		).rejects.toBeInstanceOf(ForbiddenException)
	})

	it("booking / notarization contact creation (ensureDirectContact) no longer throws", async () => {
		await expect(service.ensureDirectContact(CUS2.id, ENP.id)).resolves.toBeUndefined()
		const { rows } = await pg.query(
			`select kind, customer_user_id from dm_conversations where conv_key=$1`,
			[[CUS2.id, ENP.id].sort().join(":")]
		)
		expect(rows).toEqual([{ kind: "direct", customer_user_id: null }])
	})

	it("keeps a superadmin <-> Operations Admin chat a private direct thread", async () => {
		await service.ensureDirectContact(SA.id, OPS.id)
		const { rows } = await pg.query(
			`select kind, customer_user_id from dm_conversations where conv_key=$1`,
			[[SA.id, OPS.id].sort().join(":")]
		)
		expect(rows).toEqual([{ kind: "direct", customer_user_id: null }])
	})

	it("two staff opening a new customer at the same time share one team thread", async () => {
		const [a, b] = await Promise.all([
			service.openConversation(SA.id, CUS3.id),
			service.openConversation(OPS.id, CUS3.id),
		])
		expect(a.id).toBe(b.id)
		expect((await teamThreads(CUS3.id)).length).toBe(1)
	})
})
