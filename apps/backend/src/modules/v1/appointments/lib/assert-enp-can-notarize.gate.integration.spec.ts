/**
 * T-014 QA: the notarization gate against a real (loopback *_test) database, run in the same
 * order as the create paths: pairing stamp first (new in T-014), then the gate. Proves the stamp
 * read does not change the gate's answer, so the create-paths unit spec only needed its mock
 * queue updated. Skips unless QA_PG_URL is set.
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

const FIRM = "t14g-firm"
const PERSONAL = "t14g-personal"
const U = { enp: "t14g-enp", lawyer: "t14g-lawyer", owner: "t14g-owner" }
const USER_IDS = Object.values(U)

suite("assertEnpCanNotarize after jobPairingStamp (integration)", () => {
	let pg: Client
	let assertEnpCanNotarize: (id: string) => Promise<void>
	let jobPairingStamp: (
		id: string,
		basis: null
	) => Promise<{ enpFirmSubOrgId: string | null; pairingBasis: unknown }>
	let message: string

	async function cleanup() {
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [[FIRM, PERSONAL]])
		await pg.query(`delete from users where id = any($1)`, [USER_IDS])
	}

	// Restore what beforeAll overwrites so later specs in this worker see the original env.
	const ENV_KEYS = ["DATABASE_URL"] as const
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
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await cleanup()
		for (const id of USER_IDS) {
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'none', true)`,
				[id, `${id}@t014.test`]
			)
		}
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind, path, status) values ($1, $2, $1, 'firm', $3, 'active'), ($4, $5, $4, 'personal', $6, 'active')`,
			[FIRM, U.owner, `/${FIRM}`, PERSONAL, U.lawyer, `/${PERSONAL}`]
		)
		// Notarization-ready ENP in a firm: approved commission certificate + every certificate field.
		await pg.query(
			`insert into enp_profiles (user_id, sub_org_id, firm_sub_org_id, first_name, last_name,
				certificate_status, course_completed_at, commission_certificate_status,
				roll_no, roll_date, npn_commission_no, commission_valid_until, ptr_no, ptr_location, ptr_date,
				ibp_no, ibp_date, ibp_chapter, mcle_status, mcle_no, mcle_period, mcle_date,
				notary_address, city_province, ulas_compliance)
			 values ($1, $2, $2, 'Enp', 'Ready', 'certified', now(), 'approved',
				'12345', now(), 'NPN-1', now() + interval '1 year', 'PTR-1', 'Manila', now(),
				'IBP-1', '2026-01-01', 'Manila', 'compliant', 'MCLE-1', 'VII', now(),
				'1 Test St', 'Manila', 'compliant')`,
			[U.enp, FIRM]
		)
		// Course-certified lawyer with no approved commission certificate.
		await pg.query(
			`insert into enp_profiles (user_id, sub_org_id, first_name, last_name, certificate_status, course_completed_at)
			 values ($1, $2, 'Lawyer', 'Only', 'certified', now())`,
			[U.lawyer, PERSONAL]
		)
		;({ assertEnpCanNotarize } = await import("./assert-enp-can-notarize"))
		;({ jobPairingStamp } = await import("@/modules/v1/sub-orgs/lib/firm-scope"))
		;({ ENP_CANNOT_NOTARIZE_MESSAGE: message } = await import("./assert-enp-can-notarize"))
	})

	afterAll(async () => {
		if (!qaUrl) return
		await cleanup()
		await pg.end()
	})

	it("lets a notarization-ready ENP through, after the stamp reads the same ENP row", async () => {
		await expect(jobPairingStamp(U.enp, null)).resolves.toEqual({
			enpFirmSubOrgId: FIRM,
			pairingBasis: null,
		})
		await expect(assertEnpCanNotarize(U.enp)).resolves.toBeUndefined()
	})

	it("still refuses a course-certified lawyer and an unknown id", async () => {
		await expect(jobPairingStamp(U.lawyer, null)).resolves.toMatchObject({ enpFirmSubOrgId: null })
		await expect(assertEnpCanNotarize(U.lawyer)).rejects.toMatchObject({ message })
		await expect(assertEnpCanNotarize("t14g-missing")).rejects.toMatchObject({ message })
	})
})
