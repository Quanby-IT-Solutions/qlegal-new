/**
 * T-014 (HIGH, Ken via techlead): the refund / mark-paid admin routes. Firm admins (sub_org_admin)
 * use them on Reports (/admin/payments), so each is scoped to tenantSubOrgIds(ctx): a payment is
 * the firm's when its appointment was booked under the firm (appointments.enp_firm_sub_org_id; legacy
 * rows without it fall back to the appointment workspace / ENP practice org, never the ENP's
 * current firm). A notary moving firms does not move their payment history.
 * Out of scope answers 403 (runOrpcHandler), never 500, and nothing changes. Platform admins and
 * accounting stay unrestricted.
 *
 * Real AdminController → AdminService → PaymentsService / PaymentRefundService (list) against a
 * disposable loopback `*_test` database (QA_PG_URL); provider-side refund execution is stubbed.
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
	ownAdmin: "t14p-own-admin",
	foreignAdmin: "t14p-foreign-admin",
	ownEnp: "t14p-own-enp",
	foreignEnp: "t14p-foreign-enp",
	client: "t14p-client",
	platform: "t14p-platform",
	accounting: "t14p-accounting",
	legacyEnp: "t14p-legacy-enp",
	indepEnp: "t14p-indep-enp",
}
const USER_IDS = Object.values(U)
const OWN = "t14p-own"
const FOREIGN = "t14p-foreign"
const P_OWN = "t14p-p-own"
const P_FOREIGN = "t14p-p-foreign"
const P_ADMIN = "t14p-p-admin"
const P_INDEP = "t14p-p-indep"
const ORG_IDS = [OWN, FOREIGN, P_OWN, P_FOREIGN, P_ADMIN, P_INDEP]
const APT = {
	own: "t14p-apt-own",
	foreign: "t14p-apt-foreign",
	legacyWorkspace: "t14p-apt-legacy-ws",
	legacyEnp: "t14p-apt-legacy-enp",
	personal: "t14p-apt-personal",
}
const PAY = {
	ownPending: "t14p-pay-own-pending",
	foreignPending: "t14p-pay-foreign-pending",
	ownPaid: "t14p-pay-own-paid",
	foreignPaid: "t14p-pay-foreign-paid",
	noAptPending: "t14p-pay-noapt-pending",
	noAptPaid: "t14p-pay-noapt-paid",
	legacyWorkspace: "t14p-pay-legacy-ws",
	legacyEnp: "t14p-pay-legacy-enp",
	personalPending: "t14p-pay-personal-pending",
	personalPaid: "t14p-pay-personal-paid",
}
const REQ = {
	own: "t14p-req-own",
	foreign: "t14p-req-foreign",
	noApt: "t14p-req-noapt",
	personal: "t14p-req-personal",
}

type Procedure = { "~orpc": { handler: (opts: unknown) => Promise<unknown> } }
type Ctx = { userId: string; role: string; subOrgIds: string[]; adminSubOrgIds: string[] }

suite("T-014 refund / mark-paid admin routes are scoped to the firm admin's enterprise", () => {
	let pg: Client
	let controller: Record<string, (req: unknown, session: unknown) => Promise<Procedure>>
	const refundCalls: string[] = []

	const ownFirmAdmin: Ctx = {
		userId: U.ownAdmin,
		role: "sub_org_admin",
		subOrgIds: [OWN],
		adminSubOrgIds: [OWN],
	}
	const foreignFirmAdmin: Ctx = {
		userId: U.foreignAdmin,
		role: "sub_org_admin",
		subOrgIds: [FOREIGN],
		adminSubOrgIds: [FOREIGN],
	}
	const platformAdmin: Ctx = {
		userId: U.platform,
		role: "admin",
		subOrgIds: [],
		adminSubOrgIds: [],
	}
	const accounting: Ctx = {
		userId: U.accounting,
		role: "accounting",
		subOrgIds: [],
		adminSubOrgIds: [],
	}

	async function call(route: string, ctx: Ctx, input: unknown) {
		const procedure = await controller[route]!.call(
			controller,
			{ qlegalSessionContext: ctx },
			{ user: { id: ctx.userId } }
		)
		return procedure["~orpc"].handler({ input, context: { qlegal: ctx } })
	}

	async function status(id: string) {
		const { rows } = await pg.query(
			`select status, paid_via_admin_override from payment_intents where id = $1`,
			[id]
		)
		return rows[0]
	}

	async function wipe() {
		await pg.query(`delete from audit_events where actor_user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from payment_refund_requests where id = any($1)`, [Object.values(REQ)])
		await pg.query(`delete from payment_intents where id = any($1)`, [Object.values(PAY)])
		await pg.query(`delete from appointments where id = any($1)`, [Object.values(APT)])
		await pg.query(`delete from enp_profiles where user_id = any($1)`, [USER_IDS])
		await pg.query(`delete from sub_orgs where id = any($1)`, [ORG_IDS])
		await pg.query(`delete from users where id = any($1)`, [USER_IDS])
	}

	async function seedPayments() {
		await pg.query(`delete from payment_refund_requests where id = any($1)`, [Object.values(REQ)])
		await pg.query(`delete from payment_intents where id = any($1)`, [Object.values(PAY)])
		for (const [id, apt, st] of [
			[PAY.ownPending, APT.own, "pending"],
			[PAY.foreignPending, APT.foreign, "pending"],
			[PAY.ownPaid, APT.own, "succeeded"],
			[PAY.foreignPaid, APT.foreign, "succeeded"],
			[PAY.noAptPending, null, "pending"],
			[PAY.noAptPaid, null, "succeeded"],
			[PAY.legacyWorkspace, APT.legacyWorkspace, "pending"],
			[PAY.legacyEnp, APT.legacyEnp, "pending"],
			[PAY.personalPending, APT.personal, "pending"],
			[PAY.personalPaid, APT.personal, "succeeded"],
		] as const) {
			await pg.query(
				`insert into payment_intents (id, user_id, amount, status, description, purpose, provider, appointment_id)
				 values ($1, $2, 500, $3, 'T014', 'meeting_session', 'stub', $4)`,
				[id, U.client, st, apt]
			)
		}
		for (const [id, pay] of [
			[REQ.own, PAY.ownPaid],
			[REQ.foreign, PAY.foreignPaid],
			[REQ.noApt, PAY.noAptPaid],
			[REQ.personal, PAY.personalPaid],
		] as const) {
			await pg.query(
				`insert into payment_refund_requests (id, payment_intent_id, reason, amount_php, requested_by_user_id)
				 values ($1, $2, 'T014 refund', 500, $3)`,
				[id, pay, U.client]
			)
		}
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
		await wipe()
		for (const id of USER_IDS) {
			const role =
				id === U.ownAdmin || id === U.foreignAdmin
					? "sub_org_admin"
					: id === U.platform
						? "admin"
						: id === U.accounting
							? "accounting"
							: "none"
			await pg.query(
				`insert into users (id, name, email, platform_role, email_verified) values ($1, $1, $2, $3, true)`,
				[id, `${id}@t014.test`, role]
			)
		}
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind, path, status) values
				($1, $2, $1, 'firm', '/' || $1, 'active'),
				($3, $4, $3, 'firm', '/' || $3, 'active'),
				($5, $6, $5, 'personal', '/' || $5, 'active'),
				($7, $8, $7, 'personal', '/' || $7, 'active')`,
			[OWN, U.ownAdmin, FOREIGN, U.foreignAdmin, P_OWN, U.ownEnp, P_FOREIGN, U.foreignEnp]
		)
		await pg.query(
			`insert into sub_orgs (id, owner_id, name, kind, path, status) values
				($1, $2, $1, 'personal', '/' || $1, 'active'),
				($3, $4, $3, 'personal', '/' || $3, 'active')`,
			[P_ADMIN, U.ownAdmin, P_INDEP, U.indepEnp]
		)
		// Firm ENPs on their personal practice orgs, linked to their firm via firm_sub_org_id.
		for (const [user, personal, firm] of [
			[U.ownEnp, P_OWN, OWN],
			[U.foreignEnp, P_FOREIGN, FOREIGN],
			[U.legacyEnp, OWN, null],
			[U.indepEnp, P_INDEP, null],
		] as const) {
			await pg.query(
				`insert into enp_profiles (user_id, sub_org_id, firm_sub_org_id, first_name, last_name)
				 values ($1, $2, $3, 'Enp', 'Firm')`,
				[user, personal, firm]
			)
		}
		// [id, enp, enp_firm_sub_org_id snapshot, workspace_sub_org_id]. The two legacy rows have no
		// snapshot: one is attributed via the workspace, one via the ENP's practice org. The
		// legacy-workspace one is booked with the FOREIGN firm's ENP, so the current
		// enp_profiles.firm_sub_org_id (FOREIGN) must not grant FOREIGN access.
		for (const [id, enp, firm, workspace] of [
			[APT.own, U.ownEnp, OWN, null],
			[APT.foreign, U.foreignEnp, FOREIGN, null],
			[APT.legacyWorkspace, U.foreignEnp, null, OWN],
			[APT.legacyEnp, U.legacyEnp, null, null],
			// The firm admin's own personal booking of an independent ENP: no firm stamp.
			[APT.personal, U.indepEnp, null, P_ADMIN],
		] as const) {
			await pg.query(
				`insert into appointments (id, client_user_id, enp_user_id, title, scheduled_at, notarization_type,
					session_mode, status, duration_minutes, appointment_purpose, enp_firm_sub_org_id, workspace_sub_org_id)
				 values ($1, $2, $3, 'T014', now() + interval '2 days', 'acknowledgment', 'remote', 'confirmed', 30,
					'notarization', $4, $5)`,
				[id, U.client, enp, firm, workspace]
			)
		}

		const { AdminController } = await import("./admin.controller")
		const { AdminService } = await import("./admin.service")
		const { PaymentsService } = await import("../payments/payments.service")
		const { PaymentRefundService } = await import("../payments/payment-refund.service")
		const payments = new PaymentsService()
		const service = Object.create(AdminService.prototype) as Record<string, unknown>
		const realRefunds = Object.create(PaymentRefundService.prototype) as Record<string, unknown>
		// The real list (scope filter); provider-side execution is stubbed and recorded.
		service.payments = payments
		service.paymentRefunds = {
			listRefundRequests: (realRefunds.listRefundRequests as (...a: unknown[]) => unknown).bind(
				realRefunds
			),
			approveRefundRequest: async ({ requestId }: { requestId: string }) => {
				refundCalls.push(`approve:${requestId}`)
				return {
					refundRequest: { id: requestId, paymentIntentId: PAY.ownPaid },
					execution: { attemptStatus: "failed" },
				}
			},
			rejectRefundRequest: async ({ requestId }: { requestId: string }) => {
				refundCalls.push(`reject:${requestId}`)
				return { id: requestId, paymentIntentId: PAY.ownPaid }
			},
			refundPaymentDirect: async ({ paymentIntentId }: { paymentIntentId: string }) => {
				refundCalls.push(`refund:${paymentIntentId}`)
				return { attemptStatus: "failed", devFallback: false }
			},
		}
		service.wallet = {
			finalizeWalletRefundCompleted: async () => undefined,
			restoreWalletRefundRejected: async () => undefined,
		}
		service.insertAudit = async () => undefined
		service.shapeRefundExecutionResult = () => ({ ok: true })
		const ctrl = Object.create(AdminController.prototype) as Record<string, unknown>
		ctrl.service = service
		controller = ctrl as unknown as typeof controller
	})

	beforeEach(async () => {
		if (!qaUrl) return
		refundCalls.length = 0
		await pg.query(`update enp_profiles set firm_sub_org_id = $2 where user_id = $1`, [
			U.ownEnp,
			OWN,
		])
		await seedPayments()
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

	const forbidden = { code: "FORBIDDEN", status: 403 }

	it("listRefundRequests: a firm admin sees only their enterprise's requests", async () => {
		const own = (await call("listRefundRequests", ownFirmAdmin, {
			status: "all",
		})) as Array<{ id: string }>
		const ids = own.map(r => r.id)
		expect(ids).toContain(REQ.own)
		expect(ids).not.toContain(REQ.foreign)
	})

	it("markPaymentPaid: 403 on another firm's payment, nothing changes; own payment works", async () => {
		await expect(
			call("markPaymentPaid", ownFirmAdmin, { paymentIntentId: PAY.foreignPending })
		).rejects.toMatchObject(forbidden)
		expect(await status(PAY.foreignPending)).toEqual({
			status: "pending",
			paid_via_admin_override: false,
		})
		await call("markPaymentPaid", ownFirmAdmin, { paymentIntentId: PAY.ownPending })
		expect((await status(PAY.ownPending)).paid_via_admin_override).toBe(true)
	})

	it("approve / reject a refund request: 403 on another firm's, the provider is never called", async () => {
		await expect(
			call("approveRefundRequest", ownFirmAdmin, { requestId: REQ.foreign })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("rejectRefundRequest", ownFirmAdmin, { requestId: REQ.foreign, reason: "nope nope" })
		).rejects.toMatchObject(forbidden)
		expect(refundCalls).toEqual([])
		await call("approveRefundRequest", ownFirmAdmin, { requestId: REQ.own })
		expect(refundCalls).toEqual([`approve:${REQ.own}`])
	})

	it("refundPayment: 403 on another firm's payment, the provider is never called", async () => {
		await expect(
			call("refundPayment", ownFirmAdmin, { paymentIntentId: PAY.foreignPaid, reason: "nope nope" })
		).rejects.toMatchObject(forbidden)
		expect(refundCalls).toEqual([])
		await call("refundPayment", ownFirmAdmin, {
			paymentIntentId: PAY.ownPaid,
			reason: "dup charge",
		})
		expect(refundCalls).toEqual([`refund:${PAY.ownPaid}`])
	})

	it("a missing refund request is 404 for a firm admin, not 500", async () => {
		await expect(
			call("approveRefundRequest", ownFirmAdmin, { requestId: "t14p-missing" })
		).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 })
	})

	it.each([
		["platform admin", platformAdmin],
		["accounting", accounting],
	])("%s still lists and acts on any firm's payments", async (_label, ctx) => {
		const all = (await call("listRefundRequests", ctx, { status: "all" })) as Array<{ id: string }>
		expect(all.map(r => r.id)).toEqual(expect.arrayContaining([REQ.own, REQ.foreign]))
		await call("markPaymentPaid", ctx, { paymentIntentId: PAY.foreignPending })
		expect((await status(PAY.foreignPending)).paid_via_admin_override).toBe(true)
		await call("approveRefundRequest", ctx, { requestId: REQ.foreign })
		await call("rejectRefundRequest", ctx, { requestId: REQ.own, reason: "not eligible" })
		await call("refundPayment", ctx, { paymentIntentId: PAY.foreignPaid, reason: "dup charge" })
		expect(refundCalls).toEqual([
			`approve:${REQ.foreign}`,
			`reject:${REQ.own}`,
			`refund:${PAY.foreignPaid}`,
		])
	})

	async function listedIds(ctx: Ctx) {
		const payments = (await call("listPayments", ctx, undefined)) as Array<{ id: string }>
		const requests = (await call("listRefundRequests", ctx, { status: "all" })) as Array<{
			id: string
		}>
		return { payments: payments.map(p => p.id), requests: requests.map(r => r.id) }
	}

	it("an ENP moving Firm OWN -> FOREIGN does not move their payment history", async () => {
		await pg.query(`update enp_profiles set firm_sub_org_id = $2 where user_id = $1`, [
			U.ownEnp,
			FOREIGN,
		])

		const foreign = await listedIds(foreignFirmAdmin)
		expect(foreign.payments).not.toEqual(
			expect.arrayContaining([expect.stringMatching(/^t14p-pay-own-/)])
		)
		expect(foreign.payments).toEqual(expect.arrayContaining([PAY.foreignPending, PAY.foreignPaid]))
		expect(foreign.requests).not.toContain(REQ.own)
		await expect(
			call("markPaymentPaid", foreignFirmAdmin, { paymentIntentId: PAY.ownPending })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("approveRefundRequest", foreignFirmAdmin, { requestId: REQ.own })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("rejectRefundRequest", foreignFirmAdmin, { requestId: REQ.own, reason: "nope nope" })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("refundPayment", foreignFirmAdmin, { paymentIntentId: PAY.ownPaid, reason: "nope nope" })
		).rejects.toMatchObject(forbidden)
		expect(refundCalls).toEqual([])
		expect(await status(PAY.ownPending)).toEqual({
			status: "pending",
			paid_via_admin_override: false,
		})

		// Firm OWN keeps its history.
		const own = await listedIds(ownFirmAdmin)
		expect(own.payments).toEqual(expect.arrayContaining([PAY.ownPending, PAY.ownPaid]))
		expect(own.requests).toContain(REQ.own)
		await call("markPaymentPaid", ownFirmAdmin, { paymentIntentId: PAY.ownPending })
		await call("approveRefundRequest", ownFirmAdmin, { requestId: REQ.own })
		expect((await status(PAY.ownPending)).paid_via_admin_override).toBe(true)
		expect(refundCalls).toEqual([`approve:${REQ.own}`])
	})

	it("a payment without an appointment is never a firm admin's: 403 and not listed", async () => {
		for (const ctx of [ownFirmAdmin, foreignFirmAdmin]) {
			const listed = await listedIds(ctx)
			expect(listed.payments).not.toContain(PAY.noAptPending)
			expect(listed.payments).not.toContain(PAY.noAptPaid)
			expect(listed.requests).not.toContain(REQ.noApt)
			await expect(
				call("markPaymentPaid", ctx, { paymentIntentId: PAY.noAptPending })
			).rejects.toMatchObject(forbidden)
			await expect(
				call("approveRefundRequest", ctx, { requestId: REQ.noApt })
			).rejects.toMatchObject(forbidden)
			await expect(
				call("rejectRefundRequest", ctx, { requestId: REQ.noApt, reason: "nope nope" })
			).rejects.toMatchObject(forbidden)
			await expect(
				call("refundPayment", ctx, { paymentIntentId: PAY.noAptPaid, reason: "nope nope" })
			).rejects.toMatchObject(forbidden)
		}
		expect(refundCalls).toEqual([])
		expect(await status(PAY.noAptPending)).toEqual({
			status: "pending",
			paid_via_admin_override: false,
		})
		// Platform admins still see and act on it.
		expect((await listedIds(platformAdmin)).payments).toContain(PAY.noAptPending)
		await call("markPaymentPaid", platformAdmin, { paymentIntentId: PAY.noAptPending })
		expect((await status(PAY.noAptPending)).paid_via_admin_override).toBe(true)
	})

	it("legacy appointments without a firm snapshot fall back to workspace / ENP practice org only", async () => {
		const own = await listedIds(ownFirmAdmin)
		expect(own.payments).toEqual(expect.arrayContaining([PAY.legacyWorkspace, PAY.legacyEnp]))
		// The legacy-workspace ENP's CURRENT firm is FOREIGN: that must not grant FOREIGN access.
		const foreign = await listedIds(foreignFirmAdmin)
		expect(foreign.payments).not.toContain(PAY.legacyWorkspace)
		expect(foreign.payments).not.toContain(PAY.legacyEnp)
		await expect(
			call("markPaymentPaid", foreignFirmAdmin, { paymentIntentId: PAY.legacyWorkspace })
		).rejects.toMatchObject(forbidden)
		await call("markPaymentPaid", ownFirmAdmin, { paymentIntentId: PAY.legacyWorkspace })
		await call("markPaymentPaid", ownFirmAdmin, { paymentIntentId: PAY.legacyEnp })
		expect((await status(PAY.legacyWorkspace)).paid_via_admin_override).toBe(true)
		expect((await status(PAY.legacyEnp)).paid_via_admin_override).toBe(true)
	})

	it("a firm admin's own personal-workspace booking of an independent ENP is not a firm payment", async () => {
		// adminSubOrgIds also holds the admin's personal org (and here the independent ENP's
		// personal practice org), so both NULL-stamp fallbacks would match without the kind check.
		const withPersonal: Ctx = {
			...ownFirmAdmin,
			subOrgIds: [OWN, P_ADMIN, P_INDEP],
			adminSubOrgIds: [OWN, P_ADMIN, P_INDEP],
		}
		const listed = await listedIds(withPersonal)
		expect(listed.payments).not.toContain(PAY.personalPending)
		expect(listed.payments).not.toContain(PAY.personalPaid)
		expect(listed.requests).not.toContain(REQ.personal)
		expect(listed.payments).toContain(PAY.ownPending)
		await expect(
			call("markPaymentPaid", withPersonal, { paymentIntentId: PAY.personalPending })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("approveRefundRequest", withPersonal, { requestId: REQ.personal })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("rejectRefundRequest", withPersonal, { requestId: REQ.personal, reason: "nope nope" })
		).rejects.toMatchObject(forbidden)
		await expect(
			call("refundPayment", withPersonal, {
				paymentIntentId: PAY.personalPaid,
				reason: "nope nope",
			})
		).rejects.toMatchObject(forbidden)
		expect(refundCalls).toEqual([])
		expect(await status(PAY.personalPending)).toEqual({
			status: "pending",
			paid_via_admin_override: false,
		})
		expect(await status(PAY.personalPaid)).toEqual({
			status: "succeeded",
			paid_via_admin_override: false,
		})
		const { rows } = await pg.query(`select status from payment_refund_requests where id = $1`, [
			REQ.personal,
		])
		expect(rows[0].status).toBe("pending_approval")
	})
})
