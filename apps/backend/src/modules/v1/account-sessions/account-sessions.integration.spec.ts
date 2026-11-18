/**
 * T-008 §4A.3: own-session list and sign-out against a real database. Only the caller's
 * sessions are listed or revoked, tokens never leave the server, revocations are audited, and
 * the current session can't be revoked here. Disposable loopback `*_test` database (QA_PG_URL);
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

const P = `t008s${Date.now().toString(36)}`
const ME = `${P}_me`
const OTHER = `${P}_other`
const S = {
	current: `${P}_s_cur`,
	laptop: `${P}_s_lap`,
	phone: `${P}_s_ph`,
	expired: `${P}_s_exp`,
	others: `${P}_s_oth`,
}
const CHROME_WIN =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
const SAFARI_IPHONE =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"

type Service = {
	list: (c: { userId: string; sessionId: string }) => Promise<{ items: Record<string, unknown>[] }>
	revoke: (c: { userId: string; sessionId: string; role?: string }, id: string) => Promise<unknown>
	revokeOthers: (c: { userId: string; sessionId: string; role?: string }) => Promise<{
		revoked: number
	}>
}

suite("T-008 account sessions (local test database)", () => {
	let pg: Client
	let service: Service
	const me = { userId: ME, sessionId: S.current, role: "maxwell" }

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
		const { AccountSessionsService } = await import("./account-sessions.service")
		service = new AccountSessionsService() as unknown as Service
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
		for (const id of [ME, OTHER]) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, id === ME ? "maxwell" : "client"]
			)
		}
		const rows: [string, string, string, string | null, string, string][] = [
			[S.current, ME, "+1 day", CHROME_WIN, "203.177.12.34", "-1 minute"],
			[S.laptop, ME, "+1 day", CHROME_WIN, "112.198.1.2", "-2 hours"],
			[S.phone, ME, "+1 day", SAFARI_IPHONE, "49.145.3.4", "-10 minutes"],
			[S.expired, ME, "-1 day", null, "1.2.3.4", "-3 days"],
			[S.others, OTHER, "+1 day", CHROME_WIN, "8.8.8.8", "-1 minute"],
		]
		for (const [id, userId, exp, ua, ip, updated] of rows) {
			await pg.query(
				`insert into sessions(id,token,user_id,expires_at,user_agent,ip_address,updated_at)
				 values($1,$1||'_tok',$2,now() + $3::interval,$4,$5,now() + $6::interval)`,
				[id, userId, exp, ua, ip, updated]
			)
		}
	})

	async function wipe() {
		await pg.query(`delete from audit_events where actor_user_id = any($1)`, [[ME, OTHER]])
		await pg.query(`delete from sessions where user_id = any($1)`, [[ME, OTHER]])
		await pg.query(`delete from users where id = any($1)`, [[ME, OTHER]])
	}

	async function sessionIds(userId: string) {
		const { rows } = await pg.query(`select id from sessions where user_id=$1 order by id`, [
			userId,
		])
		return rows.map(r => r.id as string)
	}

	async function audits(type: string) {
		const { rows } = await pg.query(
			`select target_id, payload from audit_events where actor_user_id=$1 and event_type=$2`,
			[ME, type]
		)
		return rows as { target_id: string; payload: Record<string, unknown> }[]
	}

	it("lists only my live sessions, current first, without tokens or full IPs", async () => {
		const { items } = await service.list(me)
		expect(items.map(i => i.id)).toEqual([S.current, S.phone, S.laptop])
		expect(items[0]).toMatchObject({
			current: true,
			device: "Chrome on Windows",
			kind: "desktop",
			ipMasked: "203.177.x.x",
			location: null,
		})
		expect(items[1]).toMatchObject({ current: false, device: "Safari on iPhone", kind: "mobile" })
		const json = JSON.stringify(items)
		expect(json).not.toContain("_tok")
		expect(json).not.toContain("203.177.12.34")
		expect(json).not.toContain(OTHER)
	})

	it("revokes one of my other sessions and audits it", async () => {
		await expect(service.revoke(me, S.phone)).resolves.toEqual({ ok: true })
		expect(await sessionIds(ME)).not.toContain(S.phone)
		const rows = await audits("account_session_revoked")
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({
			target_id: S.phone,
			payload: { actorRole: "maxwell", device: "Safari on iPhone" },
		})
	})

	it("refuses the current session and someone else's session", async () => {
		await expect(service.revoke(me, S.current)).rejects.toMatchObject({ code: "BAD_REQUEST" })
		await expect(service.revoke(me, S.others)).rejects.toMatchObject({ code: "NOT_FOUND" })
		expect(await sessionIds(OTHER)).toEqual([S.others])
		expect(await audits("account_session_revoked")).toHaveLength(0)
	})

	it("signs out all my other sessions, keeps the current one and audits the count", async () => {
		await expect(service.revokeOthers(me)).resolves.toEqual({ revoked: 3 })
		expect(await sessionIds(ME)).toEqual([S.current])
		expect(await sessionIds(OTHER)).toEqual([S.others])
		const rows = await audits("account_sessions_revoked_others")
		expect(rows).toHaveLength(1)
		expect(rows[0]!.payload).toMatchObject({ actorRole: "maxwell", revoked: 3 })
	})
})
