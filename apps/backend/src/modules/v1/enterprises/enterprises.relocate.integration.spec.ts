/**
 * T-014 F5: enterprise moves lock the tree. Runs against a disposable loopback *_test database
 * and skips unless QA_PG_URL is set, e.g.
 *   QA_PG_URL=postgres://postgres:@localhost:5432/qlegal_t014_test npx jest enterprises.relocate
 */
import { Client } from "pg"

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
	}

	async function reset() {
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
		svc = new EnterprisesService({} as never, {} as never, {} as never)
	})

	afterAll(async () => {
		if (!pg) return
		await pg.query(`update sub_orgs set parent_id = null where id = any($1)`, [IDS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [IDS])
		await pg.query(`delete from users where id = $1`, [OWNER])
		await pg.end()
		const { dbPool: pool } = (await import("@/common/database/database.client")) as unknown as {
			pool?: { end: () => Promise<void> }
		}
		await pool?.end?.()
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
})
