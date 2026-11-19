/**
 * T-007 review: an ENP whose certificate was revoked can still cancel a notarization booking
 * (Ken), and the client can then accept the ENP change to a replacement. The replacement ENP is
 * re-checked live, so a replacement who can't notarize right now is refused and nothing changes.
 *
 * Against a disposable loopback `*_test` database (QA_PG_URL); skips without it. Identity checks,
 * the cancellation token charge and the cancellation side effects (refunds, notices) are stubbed:
 * `finalizeCancellation` is replaced by the bare status change it ends with.
 */
import { randomBytes } from "node:crypto"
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

const P = `t007r${Date.now().toString(36)}`
const IDS = {
	client: `${P}_cli`,
	revoked: `${P}_old`,
	replacement: `${P}_new`,
	pendingEnp: `${P}_pend`,
	secretary: `${P}_sec`,
}
const USERS = Object.values(IDS)
const ORGS = [IDS.revoked, IDS.replacement, IDS.pendingEnp].map(id => `${id}_org`)

type Service = {
	cancelAppointment: (ctx: unknown, input: unknown) => Promise<{ status: string }>
	acceptEnpReassignment: (
		ctx: unknown,
		input: { id: string; proposalId: string }
	) => Promise<{ id: string; enpUserId: string; status: string }>
}

suite("T-007 revoked ENP cancels, client accepts the ENP change (local test database)", () => {
	let pg: Client
	let service: Service
	let session: (userId: string, role: string) => unknown
	let apt = ""

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.TZ = "UTC"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()

		const { AppointmentsService } = await import("./appointments.service")
		const { qlegalSessionFallback } = await import("@/common/session/qlegal-session.types")
		session = (userId, role) => qlegalSessionFallback({ userId, role: role as never })
		const noop = new Proxy({}, { get: () => () => undefined })
		const instance = Object.create(AppointmentsService.prototype) as Record<string, unknown>
		Object.assign(instance, {
			events: noop,
			messages: { ensureDirectContact: async () => undefined },
			tokens: { chargeEnpFullCancellationToken: async () => ({ charged: true }) },
			notifySecretaryUsersForEnp: () => undefined,
			shapeMany: async (rows: unknown[]) => rows,
			finalizeCancellation: async (_ctx: unknown, row: { id: string }) => {
				const { rows } = await pg.query(
					`update appointments set status='cancelled', cancelled_by='enp', updated_at=now()
					 where id=$1 returning id, status`,
					[row.id]
				)
				return rows[0]
			},
		})
		service = instance as unknown as Service
		await seed()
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

	async function wipe() {
		await pg.query(
			`delete from appointment_reassignment_proposals where appointment_id in
				(select id from appointments where client_user_id = $1)`,
			[IDS.client]
		)
		await pg.query(`delete from appointments where client_user_id = $1`, [IDS.client])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USERS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [ORGS])
		await pg.query(`delete from users where id = any($1)`, [USERS])
	}

	async function seed() {
		await wipe()
		for (const id of USERS) {
			await pg.query(
				`insert into users(id,name,email,platform_role) values($1,$1,$1||'@example.invalid','none')`,
				[id]
			)
		}
		for (const [id, status] of [
			[IDS.revoked, "revoked"],
			[IDS.replacement, "approved"],
			[IDS.pendingEnp, "pending"],
		] as const) {
			await pg.query(
				`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'T007 solo','personal')`,
				[`${id}_org`, id]
			)
			await pg.query(
				`insert into enp_profiles(user_id,sub_org_id,first_name,last_name,roll_no,npn_commission_no,
					commission_valid_until,commission_certificate_status,sc_commission_status,certificate_status,
					course_completed_at,commission_certificate_revoked_at,services_provided,city_province)
				 values($1,$2,'Ana','Cruz','65432','NPN-2025-012345',now() + interval '2 years',$3,'active',
					'certified',now() - interval '1 year',$4,'[]'::jsonb,'Makati')`,
				[id, `${id}_org`, status, status === "revoked" ? new Date() : null]
			)
		}
	}

	async function book(): Promise<string> {
		const id = `${P}_apt_${randomBytes(3).toString("hex")}`
		await pg.query(
			`insert into appointments(id,client_user_id,enp_user_id,title,scheduled_at,notarization_type,
				session_mode,status,workspace_sub_org_id,duration_minutes,appointment_purpose)
			 values($1,$2,$3,'T007',now() + interval '2 days','acknowledgment','remote','confirmed',$4,30,'notarization')`,
			[id, IDS.client, IDS.revoked, `${IDS.revoked}_org`]
		)
		return id
	}

	async function propose(appointmentId: string, proposed: string): Promise<string> {
		const { rows } = await pg.query(
			`insert into appointment_reassignment_proposals(appointment_id,original_enp_user_id,
				proposed_enp_user_id,requested_by_user_id) values($1,$2,$3,$4) returning id`,
			[appointmentId, IDS.revoked, proposed, IDS.secretary]
		)
		return rows[0].id as string
	}

	async function revokedEnpCancels(): Promise<string> {
		apt = await book()
		const cancelled = await service.cancelAppointment(session(IDS.revoked, "enp"), {
			id: apt,
			reason: "Client unresponsive",
			reasonCode: "client_unresponsive",
		})
		expect(cancelled.status).toBe("cancelled")
		return apt
	}

	it("a revoked ENP cancels; the client accepts the change to an ENP who can notarize", async () => {
		const id = await revokedEnpCancels()
		const proposalId = await propose(id, IDS.replacement)

		const replacement = await service.acceptEnpReassignment(session(IDS.client, "client"), {
			id,
			proposalId,
		})
		expect(replacement).toMatchObject({ enpUserId: IDS.replacement })
		expect(replacement.id).not.toBe(id)
		const { rows } = await pg.query(
			`select status, accepted_replacement_appointment_id from appointment_reassignment_proposals where id=$1`,
			[proposalId]
		)
		expect(rows[0]).toMatchObject({ status: "accepted" })
	})

	it.each([
		["pending", () => IDS.pendingEnp],
		["revoked", () => IDS.revoked],
	])(
		"refuses a replacement whose certificate is %s, and nothing changes",
		async (_label, proposed) => {
			const id = await revokedEnpCancels()
			const proposalId = await propose(id, proposed())

			await expect(
				service.acceptEnpReassignment(session(IDS.client, "client"), { id, proposalId })
			).rejects.toMatchObject({ code: "BAD_REQUEST" })
			const { rows } = await pg.query(
				`select status from appointment_reassignment_proposals where id=$1`,
				[proposalId]
			)
			expect(rows[0]).toMatchObject({ status: "pending" })
			const { rows: replacements } = await pg.query(
				`select id from appointments where client_user_id=$1 and enp_user_id=$2 and status <> 'cancelled'`,
				[IDS.client, proposed()]
			)
			expect(replacements).toHaveLength(0)
		}
	)
})
