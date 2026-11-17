/**
 * T-009 Fix B: `updateUserRole` rules against a real database (row locks, compare-and-swap,
 * audit). Only a super admin grants or removes admin/super_admin; nobody changes their own
 * role; the last active super admin stays; a stale `expectedCurrentRole` is a CONFLICT; the
 * audit row has the before and after role. Disposable loopback `*_test` database (QA_PG_URL);
 * skips without it.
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

const P = `t009r${Date.now().toString(36)}`
const IDS = {
	superA: `${P}_sa1`,
	superB: `${P}_sa2`,
	admin: `${P}_adm`,
	target: `${P}_tgt`,
	secretary: `${P}_sec`,
	ops: `${P}_ops`,
}
const USERS = Object.values(IDS)

type Service = {
	updateUserRole: (
		userId: string,
		role: "enp" | "client" | "admin" | "super_admin" | "sub_org_admin",
		actorUserId: string,
		expectedCurrentRole: string
	) => Promise<{ role: string; roleLabel?: string }>
}

suite("T-009 updateUserRole rules (local test database)", () => {
	let pg: Client
	let service: Service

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
		const { AdminService } = await import("./admin.service")
		const noop = new Proxy({}, { get: () => () => undefined })
		const deps = Array.from({ length: 11 }, () => noop)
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
		await wipe()
		const roles: Record<string, string> = {
			[IDS.superA]: "super_admin",
			[IDS.superB]: "super_admin",
			[IDS.admin]: "admin",
			[IDS.target]: "none",
			[IDS.secretary]: "secretary",
			[IDS.ops]: "maxwell",
		}
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, roles[id]]
			)
		}
	})

	async function wipe() {
		await pg.query(
			`delete from audit_events where target_id = any($1) or actor_user_id = any($1)`,
			[USERS]
		)
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function roleOf(id: string) {
		const { rows } = await pg.query(`select platform_role from users where id=$1`, [id])
		return rows[0]?.platform_role as string
	}

	async function roleAudits() {
		const { rows } = await pg.query(
			`select actor_user_id, target_id, payload from audit_events
			 where event_type='admin_user_role_updated' and target_id = any($1) order by occurred_at, id`,
			[USERS]
		)
		return rows as { actor_user_id: string; target_id: string; payload: Record<string, unknown> }[]
	}

	it("refuses changing your own role, for every role", async () => {
		for (const [id, current] of [
			[IDS.superA, "super_admin"],
			[IDS.admin, "admin"],
		] as const) {
			await expect(service.updateUserRole(id, "client", id, current)).rejects.toMatchObject({
				code: "FORBIDDEN",
			})
		}
		expect(await roleOf(IDS.superA)).toBe("super_admin")
		expect(await roleOf(IDS.admin)).toBe("admin")
		expect(await roleAudits()).toHaveLength(0)
	})

	it.each(["admin", "super_admin"] as const)("refuses an admin granting %s", async role => {
		await expect(
			service.updateUserRole(IDS.target, role, IDS.admin, "client")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(await roleOf(IDS.target)).toBe("none")
	})

	it("refuses an admin removing admin or super_admin", async () => {
		await pg.query(`update users set platform_role='admin' where id=$1`, [IDS.target])
		await expect(
			service.updateUserRole(IDS.target, "client", IDS.admin, "admin")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		await expect(
			service.updateUserRole(IDS.superA, "client", IDS.admin, "super_admin")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(await roleOf(IDS.target)).toBe("admin")
		expect(await roleOf(IDS.superA)).toBe("super_admin")
	})

	it("refuses an admin overwriting a role this screen can't assign", async () => {
		await expect(
			service.updateUserRole(IDS.secretary, "client", IDS.admin, "secretary")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(await roleOf(IDS.secretary)).toBe("secretary")
	})

	it("lets an admin set sub_org_admin on a non-staff user who owns a firm", async () => {
		// T-008 (plan §9 conflict b): Sub-org Admin needs a firm the user manages.
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'Cruz Law','firm')`, [
			`${P}_firm`,
			IDS.target,
		])
		const result = await service.updateUserRole(IDS.target, "sub_org_admin", IDS.admin, "client")
		expect(result.role).toBe("sub_org_admin")
	})

	it("limits the Operations Admin to Sub-org Admin and never staff roles (T-008)", async () => {
		for (const role of ["admin", "super_admin", "maxwell"] as const) {
			await expect(
				service.updateUserRole(IDS.target, role as "admin", IDS.ops, "client")
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		}
		await expect(
			service.updateUserRole(IDS.admin, "client", IDS.ops, "admin")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		await expect(
			service.updateUserRole(IDS.superA, "client", IDS.ops, "super_admin")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(await roleOf(IDS.admin)).toBe("admin")
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'Cruz Law','firm')`, [
			`${P}_firm2`,
			IDS.target,
		])
		const result = await service.updateUserRole(IDS.target, "sub_org_admin", IDS.ops, "client")
		expect(result).toMatchObject({ role: "sub_org_admin", roleLabel: "Sub-org Admin" })
		const audits = await roleAudits()
		expect(audits.at(-1)?.payload).toMatchObject({ actorRole: "maxwell" })
	})

	it("refuses sub_org_admin for a user who owns no firm (T-008)", async () => {
		await expect(
			service.updateUserRole(IDS.target, "sub_org_admin", IDS.admin, "client")
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(await roleOf(IDS.target)).toBe("none")
	})

	it("lets a super admin grant and remove admin, auditing before and after", async () => {
		await service.updateUserRole(IDS.target, "admin", IDS.superA, "client")
		expect(await roleOf(IDS.target)).toBe("admin")
		await service.updateUserRole(IDS.target, "client", IDS.superA, "admin")
		expect(await roleOf(IDS.target)).toBe("none")
		const audits = await roleAudits()
		expect(audits).toHaveLength(2)
		expect(audits[0]).toMatchObject({
			actor_user_id: IDS.superA,
			target_id: IDS.target,
			payload: {
				role: "admin",
				actorId: IDS.superA,
				actorRole: "super_admin",
				before: { platformRole: "none", appRole: "client" },
				after: { platformRole: "admin", appRole: "admin" },
			},
		})
		expect(audits[1]!.payload).toMatchObject({
			before: { platformRole: "admin", appRole: "admin" },
			after: { platformRole: "none", appRole: "client" },
		})
	})

	it("returns CONFLICT with the current role when expectedCurrentRole is stale", async () => {
		await pg.query(`update users set platform_role='sub_org_admin' where id=$1`, [IDS.target])
		await expect(
			service.updateUserRole(IDS.target, "admin", IDS.superA, "client")
		).rejects.toMatchObject({
			code: "CONFLICT",
			status: 409,
			data: { currentRole: "sub_org_admin" },
		})
		expect(await roleOf(IDS.target)).toBe("sub_org_admin")
		expect(await roleAudits()).toHaveLength(0)
	})

	it("lets only one of two concurrent changes from the same view win", async () => {
		const results = await Promise.allSettled([
			service.updateUserRole(IDS.target, "admin", IDS.superA, "client"),
			service.updateUserRole(IDS.target, "sub_org_admin", IDS.superB, "client"),
		])
		expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
		const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult
		expect(rejected.reason).toMatchObject({ code: "CONFLICT" })
		expect(await roleAudits()).toHaveLength(1)
	})

	it("keeps an active super admin when two super admins demote each other at once", async () => {
		const results = await Promise.allSettled([
			service.updateUserRole(IDS.superB, "client", IDS.superA, "super_admin"),
			service.updateUserRole(IDS.superA, "client", IDS.superB, "super_admin"),
		])
		expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
		// The loser re-reads under the super admin row locks: it is no longer a super admin.
		const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult
		expect(["FORBIDDEN", "PRECONDITION_FAILED"]).toContain(
			(rejected.reason as { code: string }).code
		)
		const { rows } = await pg.query(
			`select count(*)::int as n from users where id = any($1) and platform_role='super_admin'`,
			[[IDS.superA, IDS.superB]]
		)
		expect(rows[0].n).toBe(1)
	})

	it("QA FAIL 4: refuses at the service level when the actor isn't an active admin/super admin", async () => {
		for (const actor of [IDS.target, IDS.secretary]) {
			await expect(
				service.updateUserRole(IDS.superB, "client", actor, "super_admin")
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		}
		await pg.query(`update users set deleted_at=now() where id=$1`, [IDS.admin])
		await expect(
			service.updateUserRole(IDS.target, "sub_org_admin", IDS.admin, "client")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(await roleOf(IDS.target)).toBe("none")
		expect(await roleOf(IDS.superB)).toBe("super_admin")
	})
})

