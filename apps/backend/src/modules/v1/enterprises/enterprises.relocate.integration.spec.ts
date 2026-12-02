/**
 * T-014 F5: enterprise moves lock the tree. Runs against a disposable loopback *_test database
 * and skips unless QA_PG_URL is set, e.g.
 *   QA_PG_URL=postgres://postgres:@localhost:5432/qlegal_t014_test npx jest enterprises.relocate
 */
import { Client } from "pg"

import type { EnterprisesService } from "./enterprises.service"

const qaUrl = process.env.QA_PG_URL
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

const OWNER = "t014-relocate-owner"
const IDS = ["t14r-a", "t14r-b", "t14r-c", "t14r-d"]

suite("EnterprisesService.relocate (integration)", () => {
	let pg: Client
	let svc: {
		relocate: (input: { nodeId: string; parentId: string | null }) => Promise<unknown>
		create: (...args: Parameters<EnterprisesService["create"]>) => Promise<{ id: string }>
	}

	async function dropCreated() {
		const { rows } = await pg.query<{ id: string }>(
			`select id from sub_orgs where parent_id = any($1) and not (id = any($1))`,
			[IDS]
		)
		const created = rows.map(r => r.id)
		if (created.length === 0) return
		await pg.query(`delete from sub_org_admin_invites where sub_org_id = any($1)`, [created])
		await pg.query(`delete from audit_events where sub_org_id = any($1)`, [created])
		await pg.query(`delete from sub_orgs where id = any($1)`, [created])
	}

	async function reset() {
		await dropCreated()
		await pg.query(`update sub_orgs set parent_id = null where id = any($1)`, [IDS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [IDS])
		for (const id of IDS) {
			await pg.query(
				`insert into sub_orgs (id, owner_id, name, kind, path, status) values ($1, $2, $1, 'firm', '/' || $1, 'active')`,
				[id, OWNER]
			)
		}
	}

	async function paths() {
		const { rows } = await pg.query<{ id: string; parent_id: string | null; path: string }>(
			`select id, parent_id, path from sub_orgs where id = any($1) order by id`,
			[IDS]
		)
		return Object.fromEntries(rows.map(r => [r.id, { parentId: r.parent_id, path: r.path }]))
	}

	// Restore what beforeAll overwrites so later specs in this worker see the original env.
	const ENV_KEYS = [
		"DATABASE_URL",
		"NODE_ENV",
		"CORS_ORIGINS",
		"BETTER_AUTH_SECRET",
		"BETTER_AUTH_TRUSTED_ORIGINS",
	] as const
	const savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
	afterAll(() => {
		for (const k of ENV_KEYS) {
			if (savedEnv[k] === undefined) delete process.env[k]
			else process.env[k] = savedEnv[k]
		}
	})

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = "placeholder-not-a-secret-t014-relocate-000000"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await pg.query(
			`insert into users (id, name, email) values ($1, 'Owner', 'relocate-owner@t014.test') on conflict do nothing`,
			[OWNER]
		)
		const { EnterprisesService } = await import("./enterprises.service")
		const email = { sendTransactional: async () => undefined }
		svc = new EnterprisesService(email as never, {} as never, {} as never)
	})

	afterAll(async () => {
		if (!pg) return
		await dropCreated()
		await pg.query(`update sub_orgs set parent_id = null where id = any($1)`, [IDS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [IDS])
		await pg.query(`delete from users where id = $1`, [OWNER])
		await pg.end()
		const { dbPool } = (await import("@/common/database/database.client")) as unknown as {
			dbPool?: { end: () => Promise<void> }
		}
		await dbPool?.end?.()
	})

	beforeEach(async () => {
		await reset()
	})

	it("rewrites the subtree paths", async () => {
		await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
		await svc.relocate({ nodeId: "t14r-c", parentId: "t14r-b" })
		const p = await paths()
		expect(p["t14r-c"]).toEqual({ parentId: "t14r-b", path: "/t14r-a/t14r-b/t14r-c" })
	})

	it("never lets two concurrent cross-moves both succeed", async () => {
		for (let i = 0; i < 5; i++) {
			await reset()
			const results = await Promise.allSettled([
				svc.relocate({ nodeId: "t14r-a", parentId: "t14r-b" }),
				svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" }),
			])
			expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
			const p = await paths()
			const a = p["t14r-a"]!
			const b = p["t14r-b"]!
			// Exactly one is the parent of the other, and paths agree with parents.
			expect(Boolean(a.parentId) !== Boolean(b.parentId)).toBe(true)
			if (a.parentId) expect(a.path).toBe("/t14r-b/t14r-a")
			else expect(b.path).toBe("/t14r-a/t14r-b")
		}
	})

	it("refuses a fourth level", async () => {
		await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
		await svc.relocate({ nodeId: "t14r-c", parentId: "t14r-b" })
		await expect(svc.relocate({ nodeId: "t14r-d", parentId: "t14r-c" })).rejects.toThrow(
			/at most 3 levels/
		)
	})

	it("refuses moving under an own descendant", async () => {
		await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
		await expect(svc.relocate({ nodeId: "t14r-a", parentId: "t14r-b" })).rejects.toThrow(
			/under itself/
		)
	})

	it("MED3: creating under a node that is being moved never leaves a stale path", async () => {
		const platform = { userId: OWNER, role: "admin", subOrgIds: [] as string[] }
		for (let i = 0; i < 5; i++) {
			await reset()
			await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
			const results = await Promise.allSettled([
				svc.relocate({ nodeId: "t14r-b", parentId: "t14r-d" }),
				svc.create(
					{
						name: `t14r-new-${i}`,
						address: "Makati",
						tag: "department",
						adminName: "New Admin",
						adminEmail: `t14r-new-${i}-${Date.now()}@t014.test`,
						parentId: "t14r-b",
					},
					OWNER,
					platform as never
				),
			])
			for (const result of results) {
				if (result.status === "rejected") {
					// Only a clean "try again" is allowed, never a 500 or a stale path.
					expect((result.reason as { getStatus?: () => number }).getStatus?.()).toBe(409)
				}
			}
			const { rows } = await pg.query<{ id: string; path: string; parent_path: string }>(
				`select c.id, c.path, p.path as parent_path from sub_orgs c join sub_orgs p on p.id = c.parent_id
				 where c.parent_id = 't14r-b' and c.name like 't14r-new-%'`
			)
			for (const row of rows) expect(row.path).toBe(`${row.parent_path}/${row.id}`)
			const p = await paths()
			if (results[0].status === "fulfilled") expect(p["t14r-b"]!.path).toBe("/t14r-d/t14r-b")
		}
	})

	it("MED3: create recomputes the path from the locked parent", async () => {
		const platform = { userId: OWNER, role: "admin", subOrgIds: [] as string[] }
		await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
		const created = await svc.create(
			{
				name: "t14r-new-direct",
				address: "Makati",
				tag: "department",
				adminName: "New Admin",
				adminEmail: `t14r-direct-${Date.now()}@t014.test`,
				parentId: "t14r-b",
			},
			OWNER,
			platform as never
		)
		const { rows } = await pg.query(`select path from sub_orgs where id = $1`, [created.id])
		expect(rows[0].path).toBe(`/t14r-a/t14r-b/${created.id}`)
		await svc.relocate({ nodeId: "t14r-c", parentId: "t14r-d" })
		await expect(
			svc.create(
				{
					name: "t14r-too-deep",
					address: "Makati",
					tag: "department",
					adminName: "Deep",
					adminEmail: `t14r-deep-${Date.now()}@t014.test`,
					parentId: created.id,
				},
				OWNER,
				platform as never
			)
		).rejects.toThrow(/at most 3 levels/)
	})

	describe("lock order: create takes FOR NO KEY UPDATE on the parent", () => {
		const platform = { userId: OWNER, role: "admin", subOrgIds: [] as string[] }
		const createUnderB = (tag: string) =>
			svc.create(
				{
					name: `t14r-lock-${tag}`,
					address: "Makati",
					tag: "department",
					adminName: "Lock Admin",
					adminEmail: `t14r-lock-${tag}-${Date.now()}@t014.test`,
					parentId: "t14r-b",
				},
				OWNER,
				platform as never
			)

		async function withHeldLock(strength: string, fn: () => Promise<void>) {
			const other = new Client({ connectionString: qaUrl })
			await other.connect()
			try {
				await other.query("begin")
				await other.query(`select id from sub_orgs where id = 't14r-b' for ${strength}`)
				await fn().finally(() => other.query("rollback"))
			} finally {
				await other.end()
			}
		}

		it("a join's FK check (FOR KEY SHARE on the firm) doesn't block a create under it", async () => {
			await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
			await withHeldLock("key share", async () => {
				const created = await Promise.race([
					createUnderB("keyshare"),
					new Promise<null>(resolve => setTimeout(() => resolve(null), 5_000)),
				])
				expect(created).not.toBeNull()
			})
		})

		it("a relocate's FOR UPDATE on the parent still serializes a create under it", async () => {
			await svc.relocate({ nodeId: "t14r-b", parentId: "t14r-a" })
			let settled = false
			let pending: Promise<{ id: string }> | null = null
			await withHeldLock("update", async () => {
				pending = createUnderB("update")
				void pending.then(
					() => (settled = true),
					() => (settled = true)
				)
				await new Promise(resolve => setTimeout(resolve, 1_000))
				expect(settled).toBe(false)
			})
			const created = await pending!
			const { rows } = await pg.query(`select path from sub_orgs where id = $1`, [created.id])
			expect(rows[0].path).toBe(`/t14r-a/t14r-b/${created.id}`)
		})
	})
})
