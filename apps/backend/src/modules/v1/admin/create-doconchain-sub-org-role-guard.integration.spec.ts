/**
 * T-009 H1: `createDoconchainSubOrg` with an existing account's email may only promote a
 * no-role or sub-org-admin account. It must never demote staff (super_admin, admin, …) or touch
 * the caller's own account, and the promotion is audited with the before/after role.
 * Disposable loopback `*_test` database (QA_PG_URL); external DocOnChain calls are mocked.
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

const P = `t009h1${Date.now().toString(36)}`
const IDS = {
	actor: `${P}_act`,
	superA: `${P}_sa1`,
	superB: `${P}_sa2`,
	admin: `${P}_adm`,
	plain: `${P}_non`,
	subAdmin: `${P}_soa`,
	orphanStaff: `${P}_osa`,
	orphanNone: `${P}_ono`,
	deleted: `${P}_del`,
	sales: `${P}_sal`,
}
const USERS = Object.values(IDS)
const ROLES: Record<string, string> = {
	[IDS.actor]: "admin",
	[IDS.superA]: "super_admin",
	[IDS.superB]: "super_admin",
	[IDS.admin]: "admin",
	[IDS.plain]: "none",
	[IDS.subAdmin]: "sub_org_admin",
	[IDS.orphanStaff]: "super_admin",
	[IDS.orphanNone]: "none",
	[IDS.deleted]: "none",
	[IDS.sales]: "sales",
}
/** No login (credential) row: the "legacy orphan" path. */
const NO_ACCOUNT = new Set([IDS.orphanStaff, IDS.orphanNone])

type Service = {
	createDoconchainSubOrg: (
		input: {
			name: string
			address: string
			subOrganizationTypeName: string
			adminName: string
			adminEmail: string
		},
		actorUserId: string
	) => Promise<unknown>
	upsertDoconchainCredential: (...args: unknown[]) => Promise<unknown>
	sendSubOrgAdminInviteEmail: (...args: unknown[]) => Promise<unknown>
}

suite("T-009 H1 createDoconchainSubOrg role guard (local test database)", () => {
	let pg: Client
	let service: Service
	let createCalls = 0
	/** Runs inside the mocked DocOnChain create (to fail it, or change rows meanwhile). */
	let onDocOnChainCreate: (() => Promise<void>) | null = null

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString("hex")
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		const { AdminService } = await import("./admin.service")
		const noop = new Proxy({}, { get: () => () => undefined })
		const dc = {
			createSubOrganization: async (input: { name: string }) => {
				createCalls += 1
				if (onDocOnChainCreate) await onDocOnChainCreate()
				const uuid = `${P}-uuid-${createCalls}`
				return { id: uuid, uuid, name: input.name }
			},
			fetchSubOrganizations: async () => [],
		}
		const deps: unknown[] = Array.from({ length: 11 }, () => noop)
		deps[3] = dc
		service = new (AdminService as unknown as new (...args: unknown[]) => Service)(...deps)
		service.upsertDoconchainCredential = async () => null
		service.sendSubOrgAdminInviteEmail = async () => undefined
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
		await wipe()
		createCalls = 0
		onDocOnChainCreate = null
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, ROLES[id]]
			)
			if (NO_ACCOUNT.has(id)) continue
			await pg.query(
				`insert into accounts(id,account_id,provider_id,user_id) values($1,$1,'credential',$1)`,
				[id]
			)
		}
		await pg.query(`update users set deleted_at=now() where id=$1`, [IDS.deleted])
	})

	async function wipe() {
		const owned = `select id from sub_orgs where owner_id = any($1)`
		await pg.query(
			`delete from doconchain_sub_org_invites where qlegal_sub_org_id in (${owned})`,
			[USERS]
		)
		await pg.query(`delete from sub_org_admin_invites where sub_org_id in (${owned})`, [USERS])
		await pg.query(
			`delete from audit_events where target_id = any($1) or actor_user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [USERS])
		await pg.query(`delete from accounts where user_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function roleOf(id: string) {
		const { rows } = await pg.query(`select platform_role from users where id=$1`, [id])
		return rows[0]?.platform_role as string
	}

	function create(targetId: string, adminEmail = `${targetId}@example.invalid`) {
		return service.createDoconchainSubOrg(
			{
				name: `${P} Firm`,
				address: "Manila",
				subOrganizationTypeName: "Law Firm",
				adminName: "Firm Admin",
				adminEmail,
			},
			IDS.actor
		)
	}

	async function freeEmailAudits(id: string) {
		const { rows } = await pg.query(
			`select count(*)::int n from audit_events
			 where event_type='admin_user_role_updated' and target_id=$1`,
			[id]
		)
		return rows[0].n as number
	}

	it.each([
		["a super_admin", IDS.superA, "super_admin"],
		["an admin", IDS.admin, "admin"],
		["the caller (self)", IDS.actor, "admin"],
		["a sales desk account", IDS.sales, "sales"],
		["a super_admin with no login (orphan path)", IDS.orphanStaff, "super_admin"],
		["an already deleted account", IDS.deleted, "none"],
	])("refuses %s target and leaves the role unchanged", async (_label, target, role) => {
		await expect(create(target)).rejects.toMatchObject({
			message: expect.stringContaining("can't be made a sub-org admin"),
		})
		expect(await roleOf(target)).toBe(role)
		expect(createCalls).toBe(0)
		const { rows } = await pg.query(`select count(*)::int n from sub_orgs where owner_id=$1`, [
			target,
		])
		expect(rows[0].n).toBe(0)
	})

	it("refused message doesn't reveal the existing role", async () => {
		const err = await create(IDS.superA).catch((e: Error) => e)
		expect(String((err as Error).message)).not.toMatch(/super|admin role|staff/i)
	})

	it("promotes a no-role account and audits before/after", async () => {
		await create(IDS.plain)
		expect(await roleOf(IDS.plain)).toBe("sub_org_admin")
		const { rows } = await pg.query(
			`select actor_user_id, payload from audit_events
			 where event_type='admin_user_role_updated' and target_id=$1`,
			[IDS.plain]
		)
		expect(rows).toHaveLength(1)
		expect(rows[0].actor_user_id).toBe(IDS.actor)
		expect(rows[0].payload).toMatchObject({
			source: "doconchain_sub_org_create",
			before: { platformRole: "none" },
			after: { platformRole: "sub_org_admin" },
		})
	})

	it("allows an existing sub_org_admin (no role change, no role audit)", async () => {
		await create(IDS.subAdmin)
		expect(await roleOf(IDS.subAdmin)).toBe("sub_org_admin")
		const { rows } = await pg.query(
			`select count(*)::int n from audit_events
			 where event_type='admin_user_role_updated' and target_id=$1`,
			[IDS.subAdmin]
		)
		expect(rows[0].n).toBe(0)
	})

	it("orphan path: frees a no-login, no-role account's email and audits it", async () => {
		await create(IDS.orphanNone)
		const { rows } = await pg.query(`select platform_role, deleted_at from users where id=$1`, [
			IDS.orphanNone,
		])
		expect(rows[0].platform_role).toBe("none")
		expect(rows[0].deleted_at).not.toBeNull()
		const audits = await pg.query(
			`select payload from audit_events where event_type='admin_user_role_updated' and target_id=$1`,
			[IDS.orphanNone]
		)
		expect(audits.rows[0]?.payload).toMatchObject({
			source: "doconchain_sub_org_create_free_email",
			before: { platformRole: "none", deleted: false },
			after: { platformRole: "none", deleted: true },
		})
	})

	it("L-a: never frees or promotes the QChat system account", async () => {
		const { QUANBY_LEGAL_SYSTEM_EMAIL } = await import("@/utils/quanby-legal-system-user")
		await expect(create(IDS.plain, QUANBY_LEGAL_SYSTEM_EMAIL)).rejects.toMatchObject({
			message: expect.stringContaining("can't be made a sub-org admin"),
		})
		await expect(
			create(IDS.plain, QUANBY_LEGAL_SYSTEM_EMAIL.toUpperCase())
		).rejects.toBeDefined()
		expect(createCalls).toBe(0)
	})

	it("L-a: a failed DocOnChain create leaves the orphan row untouched and unaudited", async () => {
		onDocOnChainCreate = async () => {
			throw new Error("DocOnChain is down")
		}
		await expect(create(IDS.orphanNone)).rejects.toThrow("DocOnChain is down")
		const { rows } = await pg.query(`select email, deleted_at from users where id=$1`, [
			IDS.orphanNone,
		])
		expect(rows[0]).toEqual({ email: `${IDS.orphanNone}@example.invalid`, deleted_at: null })
		expect(await freeEmailAudits(IDS.orphanNone)).toBe(0)
	})

	it("L-a: if the orphan row changed meanwhile, nothing is freed, audited or provisioned", async () => {
		onDocOnChainCreate = async () => {
			await pg.query(`update users set platform_role='admin' where id=$1`, [IDS.orphanNone])
		}
		await expect(create(IDS.orphanNone)).rejects.toMatchObject({
			message: expect.stringContaining("can't be made a sub-org admin"),
		})
		const { rows } = await pg.query(`select platform_role, deleted_at from users where id=$1`, [
			IDS.orphanNone,
		])
		expect(rows[0]).toEqual({ platform_role: "admin", deleted_at: null })
		expect(await freeEmailAudits(IDS.orphanNone)).toBe(0)
		const firms = await pg.query(`select count(*)::int n from sub_orgs where owner_id=$1`, [
			IDS.actor,
		])
		expect(firms.rows[0].n).toBe(0)
	})

	it("LOW: two concurrent creates for one account give it only one firm", async () => {
		const results = await Promise.allSettled([create(IDS.plain), create(IDS.plain)])
		expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
		const { rows } = await pg.query(
			`select count(*)::int n from sub_orgs where owner_id=$1 and kind='firm' and deleted_at is null`,
			[IDS.plain]
		)
		expect(rows[0].n).toBe(1)
	})
})
