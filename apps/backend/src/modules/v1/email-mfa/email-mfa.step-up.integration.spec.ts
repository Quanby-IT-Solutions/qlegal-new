/**
 * T-008 §4A.2: Operations Admin turning two-step verification off needs a code verified on this
 * session in the last 10 minutes (PRECONDITION_FAILED `verify_first` otherwise). Other roles and
 * turning it on are unchanged. Disposable loopback `*_test` database (QA_PG_URL); skips without it.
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

const P = `t008m${Date.now().toString(36)}`
const OPS = `${P}_ops`
const ADMIN = `${P}_adm`
const SESSION = `${P}_s`

type Service = {
	requestStepUpOtp: (o: {
		userId: string
		sessionId: string
		requestIp: string | null
	}) => Promise<{ expiresAt: string }>
	verifyStepUpOtp: (o: { userId: string; sessionId: string; otp: string }) => Promise<unknown>
	getStatus: (o: { userId: string; sessionId: string }) => Promise<{ adminAllowList?: boolean }>
	setPreference: (o: {
		userId: string
		enabled: boolean
		role?: string | null
		sessionId?: string | null
	}) => Promise<{ enabled: boolean }>
}

suite("T-008 email MFA step-up (local test database)", () => {
	let pg: Client
	let service: Service
	const sentCodes: string[] = []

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
		const { EmailMfaService } = await import("./email-mfa.service")
		const email = {
			sendTransactional: async (_to: string, _t: string, vars: { otp: string }) => {
				sentCodes.push(vars.otp)
			},
		}
		service = new (EmailMfaService as unknown as new (...a: unknown[]) => Service)(email)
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
		await pg.query(
			`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid','maxwell'),
			 ($2,$2,$2||'@example.invalid','admin')`,
			[OPS, ADMIN]
		)
		await pg.query(
			`insert into sessions(id,token,user_id,expires_at) values($1,$1||'_tok',$2,now() + interval '1 day')`,
			[SESSION, OPS]
		)
	})

	async function wipe() {
		await pg.query(`delete from email_verification_otps where user_id = any($1)`, [[OPS, ADMIN]])
		await pg.query(`delete from sessions where user_id = any($1)`, [[OPS, ADMIN]])
		await pg.query(`delete from users where id = any($1)`, [[OPS, ADMIN]])
	}

	/** Written the way Drizzle writes `timestamp` (UTC wall time), whatever the server zone. */
	async function verifiedAgo(minutes: number | null) {
		const at =
			minutes === null
				? null
				: new Date(Date.now() - minutes * 60_000).toISOString().replace("Z", "")
		await pg.query(`update sessions set mfa_verified_at = $2::timestamp where id=$1`, [SESSION, at])
	}

	async function enabled(id: string) {
		const { rows } = await pg.query(`select email_mfa_enabled from users where id=$1`, [id])
		return rows[0]?.email_mfa_enabled as boolean
	}

	it("asks the Operations Admin to verify first without a recent code", async () => {
		for (const ago of [null, 11]) {
			await verifiedAgo(ago)
			await expect(
				service.setPreference({ userId: OPS, enabled: false, role: "maxwell", sessionId: SESSION })
			).rejects.toMatchObject({ code: "PRECONDITION_FAILED", data: { reason: "verify_first" } })
		}
		await expect(
			service.setPreference({ userId: OPS, enabled: false, role: "maxwell", sessionId: null })
		).rejects.toMatchObject({ code: "PRECONDITION_FAILED" })
		expect(await enabled(OPS)).toBe(true)
	})

	it("turns it off after a code verified in the last 10 minutes", async () => {
		await verifiedAgo(2)
		await expect(
			service.setPreference({ userId: OPS, enabled: false, role: "maxwell", sessionId: SESSION })
		).resolves.toEqual({ enabled: false })
		expect(await enabled(OPS)).toBe(false)
	})

	it("leaves turning it on, and other roles, unchanged", async () => {
		await expect(
			service.setPreference({ userId: OPS, enabled: true, role: "maxwell", sessionId: SESSION })
		).resolves.toEqual({ enabled: true })
		await expect(
			service.setPreference({ userId: ADMIN, enabled: false, role: "admin", sessionId: null })
		).resolves.toEqual({ enabled: false })
	})

	it("a step-up code unlocks turning it off; a wrong code doesn't", async () => {
		await verifiedAgo(null)
		await service.requestStepUpOtp({ userId: OPS, sessionId: SESSION, requestIp: null })
		const code = sentCodes.at(-1)!
		expect(code).toMatch(/^\d{6}$/)
		const wrong = code === "000000" ? "111111" : "000000"
		await expect(
			service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: wrong })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		await expect(
			service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: code })
		).resolves.toEqual({ ok: true })
		await expect(
			service.setPreference({ userId: OPS, enabled: false, role: "maxwell", sessionId: SESSION })
		).resolves.toEqual({ enabled: false })
	})

	it("keys the step-up on the DB role, not the role the caller passes (T-008 review)", async () => {
		await verifiedAgo(null)
		await expect(
			service.setPreference({ userId: OPS, enabled: false, role: "admin", sessionId: SESSION })
		).rejects.toMatchObject({ code: "PRECONDITION_FAILED" })
		await expect(
			service.setPreference({ userId: OPS, enabled: false, role: null, sessionId: SESSION })
		).rejects.toMatchObject({ code: "PRECONDITION_FAILED" })
		await expect(
			service.setPreference({ userId: ADMIN, enabled: false, role: "maxwell", sessionId: null })
		).resolves.toEqual({ enabled: false })
		expect(await enabled(OPS)).toBe(true)
	})

	it("invalidates the challenge after 5 wrong codes; a new code works (T-008 review)", async () => {
		await verifiedAgo(null)
		await service.requestStepUpOtp({ userId: OPS, sessionId: SESSION, requestIp: null })
		const code = sentCodes.at(-1)!
		const wrong = code === "000000" ? "111111" : "000000"
		for (let i = 1; i <= 4; i++) {
			await expect(
				service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: wrong })
			).rejects.toMatchObject({ code: "BAD_REQUEST", data: undefined })
		}
		await expect(
			service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: wrong })
		).rejects.toMatchObject({ code: "BAD_REQUEST", data: { reason: "too_many_attempts" } })
		// The right code no longer works once the challenge is spent.
		await expect(
			service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: code })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		const { rows } = await pg.query(
			`select failed_attempts, consumed_at from email_verification_otps where user_id=$1 and purpose='mfa_step_up'`,
			[OPS]
		)
		expect(rows).toHaveLength(1)
		expect(rows[0].failed_attempts).toBe(5)
		expect(rows[0].consumed_at).not.toBeNull()

		await service.requestStepUpOtp({ userId: OPS, sessionId: SESSION, requestIp: null })
		const fresh = sentCodes.at(-1)!
		await expect(
			service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: fresh })
		).resolves.toEqual({ ok: true })
	})

	it("caps parallel wrong guesses at 5 and never lets two right codes both succeed (review LOW 1)", async () => {
		await verifiedAgo(null)
		await service.requestStepUpOtp({ userId: OPS, sessionId: SESSION, requestIp: null })
		const code = sentCodes.at(-1)!
		const wrong = code === "000000" ? "111111" : "000000"
		const guesses = await Promise.allSettled(
			Array.from({ length: 12 }, () =>
				service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: wrong })
			)
		)
		expect(guesses.every(g => g.status === "rejected")).toBe(true)
		const { rows } = await pg.query(
			`select failed_attempts, consumed_at from email_verification_otps where user_id=$1 and purpose='mfa_step_up'`,
			[OPS]
		)
		expect(rows).toHaveLength(1)
		expect(rows[0].failed_attempts).toBe(5)
		expect(rows[0].consumed_at).not.toBeNull()

		await service.requestStepUpOtp({ userId: OPS, sessionId: SESSION, requestIp: null })
		const fresh = sentCodes.at(-1)!
		const results = await Promise.allSettled(
			Array.from({ length: 4 }, () =>
				service.verifyStepUpOtp({ userId: OPS, sessionId: SESSION, otp: fresh })
			)
		)
		expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
		expect(results.filter(r => r.status === "rejected")).toHaveLength(3)
		const left = await pg.query(
			`select 1 from email_verification_otps where user_id=$1 and purpose='mfa_step_up'`,
			[OPS]
		)
		expect(left.rows).toEqual([])
	})

	it("reports the admin allow-list flag from the DB role (review M4)", async () => {
		expect((await service.getStatus({ userId: OPS, sessionId: SESSION })).adminAllowList).toBe(true)
		expect((await service.getStatus({ userId: ADMIN, sessionId: SESSION })).adminAllowList).toBe(
			false
		)
	})
})
