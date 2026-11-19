/**
 * T-008 QA blocker: acceptTerms runs assertPlatformEntryKycVerified before writing
 * termsAcceptedAt, so an unverified maxwell got FORBIDDEN on Accept and was locked out. maxwell is
 * KYC-exempt like the other admin roles (as on the web gate); an unverified client still isn't.
 * Real service against a disposable loopback `*_test` database (QA_PG_URL).
 */
import { Client } from "pg"

const qaUrl = process.env.QA_PG_URL
const originalDatabaseUrl = process.env.DATABASE_URL
// Before anything imports the db client.
if (qaUrl) process.env.DATABASE_URL = qaUrl
jest.setTimeout(120_000)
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

const P = `t008k${Date.now().toString(36)}`
const MAXWELL = `${P}_maxwell`
const CLIENT = `${P}_client`

suite("T-008 acceptTerms for an unverified maxwell", () => {
	let pg: Client
	let acceptTerms: (userId: string) => Promise<{ acceptedAt: string }>

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await wipe()
		for (const [id, role] of [
			[MAXWELL, "maxwell"],
			[CLIENT, "none"],
		]) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid',$2)`,
				[id, role]
			)
			// Both have a client profile that never finished identity verification.
			await pg.query(
				`insert into client_profiles(user_id,first_name,last_name,identity_status) values($1,'Pat','Person','pending')`,
				[id]
			)
		}
		const { AuthProfileService } = await import("./auth-profile.service")
		const service = new AuthProfileService(
			...([null, null, null, null, null, null] as unknown as ConstructorParameters<
				typeof AuthProfileService
			>)
		)
		acceptTerms = userId => service.acceptTerms(userId)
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
		process.env.DATABASE_URL = originalDatabaseUrl
	})

	async function wipe() {
		await pg.query(`delete from client_profiles where user_id = any($1)`, [[MAXWELL, CLIENT]])
		await pg.query(`delete from users where id = any($1)`, [[MAXWELL, CLIENT]])
	}

	const termsAcceptedAt = async (id: string) =>
		(await pg.query(`select terms_accepted_at from users where id=$1`, [id])).rows[0]
			?.terms_accepted_at as Date | null

	it("accepts the terms for an unverified maxwell and records them", async () => {
		await expect(acceptTerms(MAXWELL)).resolves.toMatchObject({ acceptedAt: expect.any(String) })
		expect(await termsAcceptedAt(MAXWELL)).not.toBeNull()
	})

	it("still refuses an unverified client", async () => {
		await expect(acceptTerms(CLIENT)).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(await termsAcceptedAt(CLIENT)).toBeNull()
	})
})
