/**
 * T-014 re-review #4: bootstrapRole's ENP onboarding sets enp_profiles.firm_sub_org_id. A staff
 * account (sub_org_admin or any platform role) must never attach to a firm as its ENP this way,
 * re-checked under the users row lock (FOR UPDATE) so a promotion racing the onboarding can't
 * slip in. Plain ENP onboarding still attaches.
 *
 * Against a disposable loopback `*_test` database (QA_PG_URL); skips without it.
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

const U = {
	firmOwner: "t14b-firm-owner",
	ownFirmOwner: "t14b-own-owner",
	staffNew: "t14b-staff-new",
	staffEnp: "t14b-staff-enp",
	racer: "t14b-racer",
	plain: "t14b-plain",
}
const USER_IDS = Object.values(U)
const FOREIGN = "t14b-foreign"
const OWN = "t14b-own"
const PERSONAL = { staffEnp: "t14b-p-staff", racer: "t14b-p-racer", plain: "t14b-p-plain" }
const ORG_IDS = [FOREIGN, OWN, ...Object.values(PERSONAL)]

suite("T-014 bootstrapRole never attaches a staff account to a firm as its ENP", () => {
	let pg: Client
	let svc: {
		bootstrapRole: (
			userId: string,
			input: { role: "enp"; enpOnboardingSubOrgId?: string }
		) => Promise<unknown>
	}

	async function wipe() {
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from client_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from sub_orgs where owner_id = any($1) and not (id = any($2))`, [
			USER_IDS,
			ORG_IDS,
		])
		await pg.query(`delete from sub_orgs where id = any($1)`, [ORG_IDS])
		await pg.query(`delete from users where id = any($1)`, [USER_IDS])
	}

	async function seed() {
		await wipe()
		const roles: Record<string, string> = {
			[U.ownFirmOwner]: "none",
			[U.staffNew]: "sub_org_admin",
			[U.staffEnp]: "sub_org_admin",
		}
		for (const id of USER_IDS) {
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, $3, true)`,
				[id, `${id}@t014.test`, roles[id] ?? "none"]
			)
		}
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind, path, status) values
				($1, $2, $1, 'firm', '/' || $1, 'active'),
				($3, $4, $3, 'firm', '/' || $3, 'active')`,
			[FOREIGN, U.firmOwner, OWN, U.staffEnp]
		)
		// Existing (not yet onboarded) ENPs on their own personal orgs.
		for (const [user, org] of [
			[U.staffEnp, PERSONAL.staffEnp],
			[U.racer, PERSONAL.racer],
			[U.plain, PERSONAL.plain],
		] as const) {
			await pg.query(
				`insert into sub_orgs (id, owner_id, name, kind, path, status) values ($1, $2, $1, 'personal', '/' || $1, 'active')`,
				[org, user]
			)
			await pg.query(
				`insert into enp_profiles (user_id, sub_org_id, first_name, last_name) values ($1, $2, 'Enp', 'New')`,
				[user, org]
			)
		}
	}

	async function enpRow(userId: string) {
		const { rows } = await pg.query(
			`select sub_org_id, firm_sub_org_id from enp_profiles where user_id = $1`,
			[userId]
		)
		return rows[0] ?? null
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
		process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await seed()
		const { AuthProfileService } = await import("./auth-profile.service")
		const service = Object.create(AuthProfileService.prototype) as Record<string, unknown>
		// Side effects after the write are out of scope here.
		service.tryAutoJoinDoconchainOrganization = async () => undefined
		service.getProfile = async () => ({})
		service.doconchainInvites = { findPendingFirmClaimForEmail: async () => null }
		svc = service as unknown as typeof svc
	})

	afterAll(async () => {
		if (!qaUrl) return
		await wipe()
		await pg.end()
		const { dbPool } = (await import("@/common/database/database.client")) as unknown as {
			dbPool?: { end: () => Promise<void> }
		}
		await dbPool?.end?.()
	})

	it("a sub_org_admin applying as a new ENP can't pick a foreign firm; nothing is written", async () => {
		await expect(
			svc.bootstrapRole(U.staffNew, { role: "enp", enpOnboardingSubOrgId: FOREIGN })
		).rejects.toMatchObject({ status: 403 })
		expect(await enpRow(U.staffNew)).toBeNull()
		const { rows } = await pg.query(`select 1 from client_profiles where user_id = $1`, [
			U.staffNew,
		])
		expect(rows).toHaveLength(0)
	})

	it("a sub_org_admin with an unfinished ENP profile can't attach to a foreign firm", async () => {
		await expect(
			svc.bootstrapRole(U.staffEnp, { role: "enp", enpOnboardingSubOrgId: FOREIGN })
		).rejects.toMatchObject({ status: 403 })
		expect(await enpRow(U.staffEnp)).toEqual({
			sub_org_id: PERSONAL.staffEnp,
			firm_sub_org_id: null,
		})
	})

	it("L-a: a promotion that lands before the onboarding's row lock refuses the attach", async () => {
		const other = new Client({ connectionString: qaUrl })
		await other.connect()
		try {
			// Hold the account row (as a promotion's transaction does), let onboarding pass its
			// pre-check and block on the lock, then commit the promotion.
			await other.query("begin")
			await other.query(`select id from users where id = $1 for update`, [U.racer])
			const attempt = svc.bootstrapRole(U.racer, { role: "enp", enpOnboardingSubOrgId: FOREIGN })
			const outcome = attempt.then(
				() => "resolved",
				(error: { status?: number }) => error.status
			)
			await new Promise(resolve => setTimeout(resolve, 1_000))
			await other.query(`update users set platform_role = 'sub_org_admin' where id = $1`, [U.racer])
			await other.query("commit")
			expect(await outcome).toBe(403)
		} finally {
			await other.end()
		}
		expect(await enpRow(U.racer)).toEqual({ sub_org_id: PERSONAL.racer, firm_sub_org_id: null })
	})

	it("a plain account's ENP onboarding still attaches to the firm it picked", async () => {
		await svc.bootstrapRole(U.plain, { role: "enp", enpOnboardingSubOrgId: FOREIGN })
		expect((await enpRow(U.plain))?.firm_sub_org_id).toBe(FOREIGN)
		const { rows } = await pg.query(`select active_workspace from users where id = $1`, [U.plain])
		expect(rows[0].active_workspace).toBe("firm")
	})
})
