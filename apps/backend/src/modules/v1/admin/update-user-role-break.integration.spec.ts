/**
 * T-009 Fix B break probes against a local *_test database (QA_PG_URL): last-super-admin
 * error code, concurrent demotion of the last two super admins, case variants, and other
 * routes that write platform_role. DocOnChain is a local stub. No email is sent.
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

const P = `t009x${Date.now().toString(36)}`
const IDS = {
	superA: `${P}_sa1`,
	superB: `${P}_sa2`,
	admin: `${P}_adm`,
	target: `${P}_tgt`,
	client: `${P}_cli`,
	subOrg: `${P}_sub`,
	secretary: `${P}_sec`,
	sales: `${P}_sal`,
	warehouse: `${P}_wh`,
	accounting: `${P}_acc`,
}
const USERS = Object.values(IDS)

type Role = "enp" | "client" | "admin" | "super_admin" | "sub_org_admin"
type Service = {
	updateUserRole: (
		userId: string,
		role: Role,
		actorUserId: string,
		expectedCurrentRole: string
	) => Promise<{ role: string }>
	softDeleteUser: (userId: string, actorUserId: string) => Promise<{ ok: true }>
	setUserAccountTier: (
		userId: string,
		tier: "normal" | "enterprise",
		actorUserId: string
	) => Promise<{ role: string }>
	promoteUserToEnp: (userId: string, actorUserId: string) => Promise<{ created: boolean }>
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
}

suite("T-009 updateUserRole break probes (local test database)", () => {
	let pg: Client
	let service: Service
	const dcCalls: string[] = []

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost:3001"
		process.env.PUBLIC_APP_URL = "http://localhost:3001"
		process.env.DATA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("hex")
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		const { AdminService } = await import("./admin.service")
		const noop = new Proxy({}, { get: () => () => undefined })
		const dc = {
			createSubOrganization: async () => {
				dcCalls.push("createSubOrganization")
				return { id: "9001", uuid: `${P}-firm`, name: "Local Firm" }
			},
			fetchSubOrganizations: async () => {
				dcCalls.push("fetchSubOrganizations")
				return []
			},
		}
		const deps = Array.from({ length: 11 }, (_, index) => (index === 3 ? dc : noop))
		service = new (AdminService as unknown as new (...args: unknown[]) => Service)(...deps)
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
		dcCalls.length = 0
		await wipe()
		const roles: Record<string, string> = {
			[IDS.superA]: "super_admin",
			[IDS.superB]: "super_admin",
			[IDS.admin]: "admin",
			[IDS.target]: "none",
			[IDS.client]: "none",
			[IDS.subOrg]: "sub_org_admin",
			[IDS.secretary]: "secretary",
			[IDS.sales]: "sales",
			[IDS.warehouse]: "warehouse",
			[IDS.accounting]: "accounting",
		}
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, roles[id]]
			)
		}
	})

	async function wipe() {
		const { rows } = await pg.query(`select id from users where id like $1`, [`${P}%`])
		const ids = rows.map(row => row.id as string)
		if (ids.length === 0) return
		await pg.query(
			`delete from sub_org_admin_invites where user_id = any($1)
			 or sub_org_id in (select id from sub_orgs where owner_id = any($1))`,
			[ids]
		)
		await pg.query(
			`delete from doconchain_sub_org_invites where created_by_user_id = any($1)
			 or qlegal_sub_org_id in (select id from sub_orgs where owner_id = any($1))`,
			[ids]
		)
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [ids])
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [ids])
		await pg.query(`delete from accounts where user_id = any($1)`, [ids])
		await pg.query(`delete from client_profiles where user_id = any($1)`, [ids])
		await pg.query(
			`delete from audit_events where target_id = any($1) or actor_user_id = any($1)`,
			[ids]
		)
		await pg.query(`delete from users where id = any($1)`, [ids])
	}

	async function roleOf(id: string) {
		const { rows } = await pg.query(`select platform_role, deleted_at from users where id=$1`, [id])
		return rows[0] as { platform_role: string; deleted_at: Date | null }
	}

	async function roleAudits(id: string) {
		const { rows } = await pg.query(
			`select payload from audit_events
			 where event_type='admin_user_role_updated' and target_id=$1
			 order by occurred_at, id`,
			[id]
		)
		return rows.map(row => row.payload as Record<string, unknown>)
	}

	async function capturedRoleChange(
		userId: string,
		role: Role,
		actorUserId: string,
		expectedCurrentRole: string
	) {
		try {
			await service.updateUserRole(userId, role, actorUserId, expectedCurrentRole)
			return { code: "RESOLVED", data: null as unknown, row: await roleOf(userId) }
		} catch (error) {
			const orpc = error as { code?: string; data?: unknown }
			return { code: orpc.code ?? "THREW", data: orpc.data ?? null, row: await roleOf(userId) }
		}
	}

	// QA FAIL 2 (accepted): demoting a super admin needs another active super admin as the actor,
	// so the sole super admin is protected by FORBIDDEN (self-edit / non-super-admin actor) before
	// the last_super_admin branch. That branch stays in the service as a guard.
	it("keeps the sole active super admin when they try to demote themselves (FORBIDDEN)", async () => {
		await pg.query(`update users set deleted_at=now() where id=$1`, [IDS.superB])
		await expect(
			capturedRoleChange(IDS.superA, "client", IDS.superA, "super_admin")
		).resolves.toEqual({
			code: "FORBIDDEN",
			data: null,
			row: { platform_role: "super_admin", deleted_at: null },
		})
	})

	it("keeps the sole active super admin when a demoted ex-super admin tries (FORBIDDEN)", async () => {
		await service.updateUserRole(IDS.superB, "client", IDS.superA, "super_admin")
		await expect(
			capturedRoleChange(IDS.superA, "admin", IDS.superB, "super_admin")
		).resolves.toEqual({
			code: "FORBIDDEN",
			data: null,
			row: { platform_role: "super_admin", deleted_at: null },
		})
	})

	it("keeps one super admin when the last two demote each other at the same time", async () => {
		const results = await Promise.allSettled([
			service.updateUserRole(IDS.superB, "client", IDS.superA, "super_admin"),
			service.updateUserRole(IDS.superA, "client", IDS.superB, "super_admin"),
		])
		const { rows } = await pg.query(
			`select count(*)::int as n from users where id = any($1) and platform_role='super_admin' and deleted_at is null`,
			[[IDS.superA, IDS.superB]]
		)
		expect(rows[0].n).toBe(1)
		expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1)
		const rejected = results.find(result => result.status === "rejected") as PromiseRejectedResult
		expect(["PRECONDITION_FAILED", "FORBIDDEN", "CONFLICT"]).toContain(
			(rejected.reason as { code: string }).code
		)
	})

	it("does not let case variants escalate, and a stale token conflicts", async () => {
		// T-008: an unknown value is not one of the offered options, so it is refused outright.
		await expect(
			service.updateUserRole(IDS.target, "SUPER_ADMIN" as Role, IDS.superA, "client")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect((await roleOf(IDS.target)).platform_role).toBe("none")
		await expect(
			service.updateUserRole(IDS.target, "admin", IDS.superA, "CLIENT" as "client")
		).rejects.toMatchObject({ code: "CONFLICT" })
		expect((await roleOf(IDS.target)).platform_role).toBe("none")
	})

	it("refuses self-change and a plain admin granting or removing privileged roles", async () => {
		for (const [id, current] of [
			[IDS.superA, "super_admin"],
			[IDS.admin, "admin"],
			[IDS.client, "client"],
			[IDS.subOrg, "sub_org_admin"],
		] as const) {
			await expect(service.updateUserRole(id, "client", id, current)).rejects.toMatchObject({
				code: "FORBIDDEN",
			})
		}
		await expect(
			service.updateUserRole(IDS.target, "super_admin", IDS.admin, "client")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		await expect(
			service.updateUserRole(IDS.superA, "client", IDS.admin, "super_admin")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		await expect(
			service.updateUserRole(IDS.target, "admin", IDS.subOrg, "client")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		for (const id of [IDS.secretary, IDS.sales, IDS.warehouse, IDS.accounting]) {
			await expect(
				service.updateUserRole(
					id,
					"client",
					IDS.admin,
					id === IDS.secretary
						? "secretary"
						: id.endsWith("sal")
							? "sales"
							: id.endsWith("wh")
								? "warehouse"
								: "accounting"
				)
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		}
		expect((await roleOf(IDS.superA)).platform_role).toBe("super_admin")
		expect((await roleOf(IDS.target)).platform_role).toBe("none")
	})

	it("does not let a client or sub-org admin grant sub_org_admin through the service", async () => {
		await expect(
			service.updateUserRole(IDS.target, "sub_org_admin", IDS.client, "client")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect((await roleOf(IDS.target)).platform_role).toBe("none")
	})

	it("audits before and after when a super admin grants super_admin", async () => {
		await service.updateUserRole(IDS.target, "super_admin", IDS.superA, "client")
		expect((await roleOf(IDS.target)).platform_role).toBe("super_admin")
		expect(await roleAudits(IDS.target)).toEqual([
			expect.objectContaining({
				before: { platformRole: "none", appRole: "client" },
				after: { platformRole: "super_admin", appRole: "super_admin" },
				actorRole: "super_admin",
			}),
		])
	})

	it("does not let soft-delete or account tier remove a super admin", async () => {
		await expect(service.softDeleteUser(IDS.superA, IDS.admin)).rejects.toBeDefined()
		await expect(service.softDeleteUser(IDS.admin, IDS.superA)).rejects.toBeDefined()
		const tier = await service.setUserAccountTier(IDS.target, "enterprise", IDS.admin)
		expect(tier.role).toBe("client")
		expect((await roleOf(IDS.superA)).platform_role).toBe("super_admin")
		expect((await roleOf(IDS.superA)).deleted_at).toBeNull()
		expect((await roleOf(IDS.admin)).platform_role).toBe("admin")
		expect((await roleOf(IDS.target)).platform_role).toBe("none")
	})

	it("does not let promote-to-ENP turn a client into admin or super_admin", async () => {
		await pg.query(
			`insert into client_profiles(user_id, first_name, last_name) values($1,'Pat','Client')`,
			[IDS.target]
		)
		await service.promoteUserToEnp(IDS.target, IDS.superA)
		expect((await roleOf(IDS.target)).platform_role).toBe("none")
		await expect(service.promoteUserToEnp(IDS.superB, IDS.superA)).rejects.toBeDefined()
		expect((await roleOf(IDS.superB)).platform_role).toBe("super_admin")
	})

	it("does not let createDoconchainSubOrg demote a super admin who has no login account", async () => {
		const orphan = `${P}_orphan`
		await pg.query(
			`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid','super_admin')`,
			[orphan]
		)
		try {
			await service.createDoconchainSubOrg(
				{
					name: "Local Firm",
					address: "1 Local Street",
					subOrganizationTypeName: "Law Firm",
					adminName: "Local Admin",
					adminEmail: `${orphan}@example.invalid`,
				},
				IDS.admin
			)
		} catch {
			// A later local failure must not be required for the role to stay put.
		}
		await expect(roleOf(orphan)).resolves.toEqual({
			platform_role: "super_admin",
			deleted_at: null,
		})
	})

	it("does not let createDoconchainSubOrg demote a super admin who already has a login", async () => {
		await pg.query(
			`insert into accounts(account_id, provider_id, user_id) values($1,'credential',$1)`,
			[IDS.superB]
		)
		try {
			await service.createDoconchainSubOrg(
				{
					name: "Local Firm",
					address: "1 Local Street",
					subOrganizationTypeName: "Law Firm",
					adminName: "Local Admin",
					adminEmail: `${IDS.superB}@example.invalid`,
				},
				IDS.admin
			)
		} catch {
			// Credential save is stubbed; the role write is what this probe watches.
		}
		await expect(roleOf(IDS.superB)).resolves.toEqual({
			platform_role: "super_admin",
			deleted_at: null,
		})
	})
})
