/**
 * T-014 review MED2: an ENP reassignment carries the pairing basis and restamps
 * enp_firm_sub_org_id to the replacement ENP's firm, on the replacement appointment and on the
 * linked upload (review), so department lists, in-flight counts and the after-unlink
 * "in-flight finishes" rule follow the ENP who now serves the job.
 *
 * Against a disposable loopback `*_test` database (QA_PG_URL); skips without it. Identity checks
 * are stubbed; notifications and side effects are no-ops.
 */
import { Client } from "pg"

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn().mockResolvedValue({ ok: true }),
}))
jest.mock("../auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: jest.fn().mockResolvedValue({ ok: true }),
}))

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
	client: "t14m2-cli",
	oldEnp: "t14m2-old",
	newEnp: "t14m2-new",
	owner: "t14m2-own",
	secretary: "t14m2-sec",
}
const USER_IDS = Object.values(U)
const DEPT = "t14m2-dept"
const OTHER = "t14m2-other"

type ReviewRow = {
	id: string
	status: string
	approvedAppointmentId: string | null
	enpUserId: string | null
	enpFirmSubOrgId: string | null
	pairingBasis: string | null
}

suite("T-014 MED2 reassignment keeps the pairing stamp (local test database)", () => {
	let pg: Client
	let appointmentsSvc: {
		acceptEnpReassignment: (
			ctx: unknown,
			input: { id: string; proposalId: string }
		) => Promise<{ id: string }>
	}
	let reviewsSvc: { relinkAcceptedReassignment: (row: ReviewRow) => Promise<ReviewRow> }
	let session: (userId: string, role: string) => unknown

	async function wipe() {
		await pg.query(`delete from document_review_requests where client_user_id = $1`, [U.client])
		await pg.query(
			`delete from appointment_reassignment_proposals where appointment_id in
				(select id from appointments where client_user_id = $1)`,
			[U.client]
		)
		await pg.query(`delete from appointments where client_user_id = $1`, [U.client])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [[DEPT, OTHER]])
		await pg.query(`delete from users where id = any($1)`, [USER_IDS])
	}

	async function seed() {
		await wipe()
		for (const id of USER_IDS) {
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, 'none', true)`,
				[id, `${id}@t014.test`]
			)
		}
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind, path, status) values
				($1, $3, $1, 'firm', '/' || $1, 'active'), ($2, $3, $2, 'firm', '/' || $2, 'active')`,
			[DEPT, OTHER, U.owner]
		)
		for (const [user, firm] of [
			[U.oldEnp, DEPT],
			[U.newEnp, OTHER],
		] as const) {
			// Notarization-ready ENP: approved commission certificate + every certificate field.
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
				[user, firm]
			)
		}
	}

	/** An ENP-cancelled pool booking with the old ENP, plus its upload and a pending proposal. */
	async function cancelledPoolBooking(suffix: string) {
		const apt = `t14m2-apt-${suffix}`
		await pg.query(
			`insert into appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type,
				session_mode, status, cancelled_by, workspace_sub_org_id, duration_minutes, appointment_purpose,
				enp_firm_sub_org_id, pairing_basis)
			 values ($1, $2, $3, 'T014', now() + interval '2 days', 'acknowledgment', 'remote', 'cancelled',
				'enp', $4, 30, 'notarization', $4, 'enterprise_pool')`,
			[apt, U.client, U.oldEnp, DEPT]
		)
		const review = `t14m2-drr-${suffix}`
		await pg.query(
			`insert into document_review_requests (id, client_user_id, enp_user_id, title, status,
				approved_appointment_id, enp_firm_sub_org_id, pairing_basis)
			 values ($1, $2, $3, 'T014', 'approved', $4, $5, 'enterprise_pool')`,
			[review, U.client, U.oldEnp, apt, DEPT]
		)
		const { rows } = await pg.query(
			`insert into appointment_reassignment_proposals (appointment_id, original_enp_user_id,
				proposed_enp_user_id, requested_by_user_id) values ($1, $2, $3, $4) returning id`,
			[apt, U.oldEnp, U.newEnp, U.secretary]
		)
		return { apt, review, proposalId: rows[0].id as string }
	}

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = "placeholder-not-a-secret-t014-med2-000000000000"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.TZ = "UTC"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		await seed()

		const { AppointmentsService } = await import("./appointments.service")
		const { DocumentReviewRequestsService } =
			await import("../document-review-requests/document-review-requests.service")
		const { qlegalSessionFallback } = await import("@/common/session/qlegal-session.types")
		session = (userId, role) => qlegalSessionFallback({ userId, role: role as never })
		const noop = new Proxy({}, { get: () => () => undefined })
		const appointments = Object.create(AppointmentsService.prototype) as Record<string, unknown>
		Object.assign(appointments, {
			events: noop,
			messages: { ensureDirectContact: async () => undefined },
			notifySecretaryUsersForEnp: () => undefined,
			shapeMany: async (rows: unknown[]) => rows,
			shapeOne: async (row: unknown) => row,
		})
		appointmentsSvc = appointments as unknown as typeof appointmentsSvc
		reviewsSvc = Object.create(
			DocumentReviewRequestsService.prototype
		) as unknown as typeof reviewsSvc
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

	it("the replacement and its upload move to the new ENP's firm and keep the pool basis", async () => {
		const { apt, review, proposalId } = await cancelledPoolBooking("a")

		await appointmentsSvc.acceptEnpReassignment(session(U.client, "client"), {
			id: apt,
			proposalId,
		})

		const { rows } = await pg.query(
			`select enp_user_id, enp_firm_sub_org_id, pairing_basis from appointments
			 where client_user_id = $1 and id <> $2`,
			[U.client, apt]
		)
		expect(rows).toEqual([
			{ enp_user_id: U.newEnp, enp_firm_sub_org_id: OTHER, pairing_basis: "enterprise_pool" },
		])
		const { rows: reviews } = await pg.query(
			`select enp_user_id, enp_firm_sub_org_id, pairing_basis from document_review_requests where id = $1`,
			[review]
		)
		expect(reviews[0]).toEqual({
			enp_user_id: U.newEnp,
			enp_firm_sub_org_id: OTHER,
			pairing_basis: "enterprise_pool",
		})
	})

	it("relinking an upload to an older, unstamped replacement restamps it to the new ENP's firm", async () => {
		const { apt, review, proposalId } = await cancelledPoolBooking("b")
		// A replacement created before MED2: no stamp, and the upload still points at the source.
		const replacement = "t14m2-apt-b-repl"
		await pg.query(
			`insert into appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type,
				session_mode, status, duration_minutes, appointment_purpose)
			 values ($1, $2, $3, 'T014', now() + interval '2 days', 'acknowledgment', 'remote', 'confirmed', 30, 'notarization')`,
			[replacement, U.client, U.newEnp]
		)
		await pg.query(
			`update appointment_reassignment_proposals set status = 'accepted', accepted_replacement_appointment_id = $2
			 where id = $1`,
			[proposalId, replacement]
		)

		const relinked = await reviewsSvc.relinkAcceptedReassignment({
			id: review,
			status: "approved",
			approvedAppointmentId: apt,
			enpUserId: U.oldEnp,
			enpFirmSubOrgId: DEPT,
			pairingBasis: "enterprise_pool",
		})

		expect(relinked).toMatchObject({
			approvedAppointmentId: replacement,
			enpUserId: U.newEnp,
			enpFirmSubOrgId: OTHER,
			pairingBasis: "enterprise_pool",
		})
	})
})
