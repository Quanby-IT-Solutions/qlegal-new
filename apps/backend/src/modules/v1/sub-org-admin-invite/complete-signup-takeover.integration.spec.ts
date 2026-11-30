/**
 * T-009 M-A (account takeover): the anonymous `completeSignup` must need the emailed invite token
 * (valid, unexpired, single use, bound to that email and firm) and must never add a password to
 * an account that already signs in (password or Google/OAuth).
 * Disposable loopback `*_test` database (QA_PG_URL).
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

import { hashSubOrgAdminInviteToken } from "./lib/invite-token"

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

const P = `t009ma${Date.now().toString(36)}`
const IDS = {
	google: `${P}_ggl`,
	cred: `${P}_crd`,
	fresh: `${P}_new`,
	expired: `${P}_exp`,
}
const USERS = Object.values(IDS)
const emailOf = (id: string) => `${id}@example.invalid`
const tokenOf = (id: string) => `${id}-invite-token`

type Service = {
	completeSignup: (input: {
		token: string
		email: string
		password: string
		name?: string
	}) => Promise<{ ok: true }>
}

suite("T-009 M-A completeSignup needs the invite token (local test database)", () => {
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
		const { SubOrgAdminInviteService } = await import("./sub-org-admin-invite.service")
		service = new SubOrgAdminInviteService() as unknown as Service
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
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$2,'sub_org_admin')`,
				[id, emailOf(id)]
			)
			const firm = await pg.query(
				`insert into sub_orgs(owner_id,name,kind) values($1,$1||' Firm','firm') returning id`,
				[id]
			)
			const expiresAt = new Date(Date.now() + (id === IDS.expired ? -60_000 : 3_600_000))
			await pg.query(
				`insert into sub_org_admin_invites(user_id,sub_org_id,email,admin_name,token_hash,expires_at)
				 values($1,$2,$3,$1,$4,$5)`,
				[
					id,
					firm.rows[0].id,
					emailOf(id),
					hashSubOrgAdminInviteToken(tokenOf(id)),
					expiresAt.toISOString(),
				]
			)
		}
		await pg.query(
			`insert into accounts(id,account_id,provider_id,user_id) values($1,'google-sub-1','google',$1)`,
			[IDS.google]
		)
		await pg.query(
			`insert into accounts(id,account_id,provider_id,user_id,password) values($1,$1,'credential',$1,'old-hash')`,
			[IDS.cred]
		)
	})

	async function wipe() {
		await pg.query(`delete from sub_org_admin_invites where user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where owner_id = any($1)`, [USERS])
		await pg.query(`delete from accounts where user_id = any($1)`, [USERS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function accountsOf(id: string) {
		const { rows } = await pg.query(
			`select provider_id, password from accounts where user_id=$1 order by provider_id`,
			[id]
		)
		return rows as { provider_id: string; password: string | null }[]
	}

	const attempt = (id: string, token = tokenOf(id), email = emailOf(id)) =>
		service.completeSignup({ token, email, password: "attacker-pass-1" })

	async function inviteAcceptedAt(id: string) {
		const { rows } = await pg.query(
			`select accepted_at from sub_org_admin_invites where user_id=$1`,
			[id]
		)
		return rows[0]?.accepted_at ?? null
	}

	it("refuses a Google-only user, even with their own token, and adds no password", async () => {
		await expect(attempt(IDS.google)).rejects.toBeDefined()
		expect(await accountsOf(IDS.google)).toEqual([{ provider_id: "google", password: null }])
		// Item 5: a refusal has no side effects; the invite is still pending.
		expect(await inviteAcceptedAt(IDS.google)).toBeNull()
	})

	it("refuses a user who already has a password and leaves it unchanged", async () => {
		await expect(attempt(IDS.cred)).rejects.toBeDefined()
		expect(await accountsOf(IDS.cred)).toEqual([
			{ provider_id: "credential", password: "old-hash" },
		])
		expect(await inviteAcceptedAt(IDS.cred)).toBeNull()
	})

	it("the join-link accept path also refuses without spending the invite", async () => {
		const { SubOrgAdminInviteService } = await import("./sub-org-admin-invite.service")
		const accept = new SubOrgAdminInviteService()
		await expect(
			accept.accept({ token: tokenOf(IDS.google), password: "attacker-pass-1" })
		).rejects.toBeDefined()
		expect(await inviteAcceptedAt(IDS.google)).toBeNull()
		expect(await accountsOf(IDS.google)).toEqual([{ provider_id: "google", password: null }])
	})

	it("refuses without the right token: a made-up one, or another invite's token", async () => {
		await expect(attempt(IDS.google, "made-up-token-value")).rejects.toMatchObject({
			status: 404,
		})
		await expect(attempt(IDS.google, tokenOf(IDS.fresh))).rejects.toMatchObject({ status: 404 })
		expect(await accountsOf(IDS.google)).toEqual([{ provider_id: "google", password: null }])
		expect(await accountsOf(IDS.fresh)).toEqual([])
	})

	it("completes the legitimate invite once; the same token is refused after that", async () => {
		await expect(attempt(IDS.fresh)).resolves.toMatchObject({ ok: true })
		const rows = await accountsOf(IDS.fresh)
		expect(rows).toHaveLength(1)
		expect(rows[0]!.provider_id).toBe("credential")
		const firstHash = rows[0]!.password
		const invite = await pg.query(
			`select accepted_at from sub_org_admin_invites where user_id=$1`,
			[IDS.fresh]
		)
		expect(invite.rows[0].accepted_at).not.toBeNull()

		await expect(attempt(IDS.fresh)).rejects.toMatchObject({ status: 404 })
		expect((await accountsOf(IDS.fresh))[0]!.password).toBe(firstHash)
	})

	it("refuses an expired token", async () => {
		await expect(attempt(IDS.expired)).rejects.toMatchObject({
			message: "This invite link has expired",
		})
		expect(await accountsOf(IDS.expired)).toEqual([])
	})

	it("two concurrent uses of one token: exactly one wins", async () => {
		const results = await Promise.allSettled([attempt(IDS.fresh), attempt(IDS.fresh)])
		expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
		expect(await accountsOf(IDS.fresh)).toHaveLength(1)
	})
})
