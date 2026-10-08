import { ORPCError } from "@orpc/server"

import { PostpaidService } from "./postpaid.service"

jest.mock("@/config/env.config", () => ({
	env: { POSTPAID_GRACE_DAYS: 15, POSTPAID_REMINDER_DAYS_BEFORE_DUE: 3 },
	publicAppUrl: () => "https://app.test",
}))
jest.mock("@/services/billeroo/billeroo.service", () => ({ BillerooService: class {} }))
jest.mock("@/modules/v1/events/events.service", () => ({ EventsService: class {} }))
jest.mock("@/modules/v1/tokens/tokens.service", () => ({
	TokensService: class {},
	billerooRedeemLedgerMetadata: (redeem: { transactionReference: string } | null) =>
		redeem ? { billerooRedeemReference: redeem.transactionReference } : {},
}))

type Row = Record<string, unknown>
type Call = { op: string; args: Row[] }

/** Every query (db or tx) resolves to the next queued result, in call order. */
const results: unknown[] = []
const calls: Call[] = []

function chain(op: string) {
	const call: Call = { op, args: [] }
	calls.push(call)
	const c: Record<string, unknown> = {}
	for (const m of [
		"from",
		"where",
		"for",
		"limit",
		"returning",
		"orderBy",
		"groupBy",
		"onConflictDoNothing",
	]) {
		c[m] = () => c
	}
	c.set = (v: Row) => {
		call.args.push(v)
		return c
	}
	c.values = (v: Row) => {
		call.args.push(v)
		return c
	}
	c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
		Promise.resolve(results.length ? results.shift() : []).then(res, rej)
	return c
}

const handle = {
	select: () => chain("select"),
	update: () => chain("update"),
	insert: () => chain("insert"),
	delete: () => chain("delete"),
}

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => handle.select(),
		update: () => handle.update(),
		insert: () => handle.insert(),
		delete: () => handle.delete(),
		transaction: async (fn: (tx: unknown) => unknown) => fn(handle),
	},
}))

function statement(overrides: Row = {}) {
	return {
		id: "st-1",
		userId: "enp-1",
		workspaceSubOrgId: "ws-1",
		periodStart: new Date("2026-08-31T16:00:00Z"),
		periodEnd: new Date("2026-09-30T16:00:00Z"),
		usageTokens: 4,
		amountPhp: 200,
		status: "paid",
		paymentIntentId: "pi-1",
		billerooInvoiceReference: "INV-1",
		issuedAt: new Date("2026-10-01T00:00:00Z"),
		dueAt: new Date("2026-10-16T00:00:00Z"),
		paidAt: new Date("2026-10-05T00:00:00Z"),
		settledAt: null,
		reminderSentAt: null,
		metadata: {},
		createdAt: new Date("2026-10-01T00:00:00Z"),
		updatedAt: new Date("2026-10-01T00:00:00Z"),
		...overrides,
	} as never
}

function makeService() {
	const tokens = {
		registerPostpaidSettler: jest.fn(),
		redeemPostpaidStatementVouchers: jest.fn(async () => ({ transactionReference: "R-st-1" })),
		emitWalletBalance: jest.fn(async () => undefined),
	}
	const billeroo = { isConfigured: jest.fn(() => true) }
	const events = { emitToUser: jest.fn() }
	const email = { sendTransactional: jest.fn(async () => undefined) }
	const svc = new PostpaidService(
		tokens as never,
		billeroo as never,
		events as never,
		email as never
	)
	return { svc, tokens, billeroo, events, email }
}

beforeEach(() => {
	results.length = 0
	calls.length = 0
})

describe("PostpaidService settlement", () => {
	it("registers itself as the wallet-sync settler", () => {
		const { svc, tokens } = makeService()
		svc.onModuleInit()
		expect(tokens.registerPostpaidSettler).toHaveBeenCalledWith(svc)
	})

	it("redeems, writes one settlement ledger row, lifts the suspension and notifies", async () => {
		const { svc, tokens, events, email } = makeService()
		results.push(
			[statement({ status: "settled" })], // paid -> settled
			[{ availableTokens: 3 }], // wallet balance for balanceAfter
			[], // ledger insert
			[], // no overdue statements left
			[{ userId: "enp-1" }], // suspension lifted
			[{ name: "Atty. Cruz", email: "enp@test.ph" }] // notify user lookup
		)

		await expect(svc.trySettleStatement(statement())).resolves.toBe(true)

		expect(tokens.redeemPostpaidStatementVouchers).toHaveBeenCalledWith({
			statementId: "st-1",
			enpUserId: "enp-1",
			workspaceSubOrgId: "ws-1",
			voucherCount: 4,
		})
		const ledger = calls.find(c => c.op === "insert")?.args[0]
		expect(ledger).toMatchObject({
			entryType: "postpaid_settlement",
			amountTokens: 0,
			balanceAfterTokens: 3,
			paymentIntentId: "pi-1",
			metadata: expect.objectContaining({
				postpaidStatementId: "st-1",
				settlement: "billeroo",
				billerooRedeemReference: "R-st-1",
			}),
		})
		expect(calls.filter(c => c.op === "update")[1]?.args[0]).toMatchObject({
			postpaidSuspendedAt: null,
		})
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:statement-settled",
			expect.objectContaining({ statement: expect.objectContaining({ id: "st-1" }) })
		)
		expect(email.sendTransactional).toHaveBeenCalledWith(
			"enp@test.ph",
			"postpaid_statement_settled",
			expect.objectContaining({ period: "September 2026", tokens: "4" })
		)
	})

	it("is a no-op when another run already settled the statement", async () => {
		const { svc, events } = makeService()
		results.push([]) // conditional paid -> settled update matches nothing

		await expect(svc.trySettleStatement(statement())).resolves.toBe(false)
		expect(calls.some(c => c.op === "insert")).toBe(false)
		expect(events.emitToUser).not.toHaveBeenCalled()
	})

	it("waits for voucher approval instead of failing when Billeroo refuses the redeem", async () => {
		const { svc, tokens } = makeService()
		tokens.redeemPostpaidStatementVouchers.mockRejectedValueOnce(
			new ORPCError("PRECONDITION_FAILED", { message: "pending approval" }) as never
		)

		await expect(svc.trySettleStatement(statement())).resolves.toBe(false)
		expect(calls).toHaveLength(0)
	})

	it("only settles statements that are paid", async () => {
		const { svc, tokens } = makeService()
		await expect(svc.trySettleStatement(statement({ status: "issued" }))).resolves.toBe(false)
		expect(tokens.redeemPostpaidStatementVouchers).not.toHaveBeenCalled()
	})

	it("keeps the suspension while another statement is still overdue", async () => {
		const { svc, tokens } = makeService()
		results.push([{ id: "st-older" }])

		await expect(svc.liftSuspensionIfClear("enp-1", "ws-1")).resolves.toBe(false)
		expect(calls.some(c => c.op === "update")).toBe(false)
		expect(tokens.emitWalletBalance).not.toHaveBeenCalled()
	})

	it("ignores generate webhooks for invoices that aren't postpaid statements", async () => {
		const { svc } = makeService()
		results.push([])
		await expect(
			svc.settleStatementFromBillerooGenerate({
				invoiceReference: "INV-x",
				invoiceAmount: 100,
				voucherCount: 2,
				companyCode: "CO",
			})
		).resolves.toEqual({ matched: false, credited: false })
	})

	it("refuses generate webhooks from a different Billeroo company", async () => {
		const { svc } = makeService()
		results.push([
			{
				id: "pi-1",
				status: "processing",
				provider: "billeroo",
				metadata: { billerooCompanyCode: "CO-A" },
			},
		])
		await expect(
			svc.settleStatementFromBillerooGenerate({
				invoiceReference: "INV-1",
				invoiceAmount: 200,
				voucherCount: 4,
				companyCode: "CO-B",
			})
		).resolves.toEqual({ matched: true, credited: false })
		expect(calls.some(c => c.op === "update")).toBe(false)
	})
})

describe("PostpaidService monthly statements", () => {
	const NOW = new Date("2026-10-01T00:05:00Z")

	it("bills exactly the attached ledger rows and moves them off the unbilled counter", async () => {
		const { svc } = makeService()
		results.push(
			[{ userId: "enp-1", workspaceSubOrgId: "ws-1" }], // wallets with unbilled usage
			[statement({ status: "pending_issue", usageTokens: 0, amountPhp: 0 })], // inserted
			[{ postpaidTokens: 2 }, { postpaidTokens: 5 }], // attached ledger rows
			[{ postpaidUnbilledTokens: 9 }], // wallet lock in atomicMoveUnbilledToStatement
			[], // unbilled counter update
			[] // statement totals update
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(1)

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates).toContainEqual(expect.objectContaining({ postpaidUnbilledTokens: 2 }))
		expect(updates).toContainEqual(expect.objectContaining({ usageTokens: 7, amountPhp: 350 }))
		const inserted = calls.find(c => c.op === "insert")?.args[0]
		expect(inserted).toMatchObject({
			periodStart: new Date("2026-08-31T16:00:00Z"),
			periodEnd: new Date("2026-09-30T16:00:00Z"),
			status: "pending_issue",
		})
	})

	it("does not touch an already-invoiced period on a rerun", async () => {
		const { svc } = makeService()
		results.push(
			[{ userId: "enp-1", workspaceSubOrgId: "ws-1" }],
			[], // insert hits the unique index
			[statement({ status: "issued" })] // existing statement for the period
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(0)
		expect(calls.some(c => c.op === "update")).toBe(false)
	})

	it("drops a new statement when no usage is left to attach", async () => {
		const { svc } = makeService()
		results.push(
			[{ userId: "enp-1", workspaceSubOrgId: "ws-1" }],
			[statement({ status: "pending_issue", usageTokens: 0 })],
			[] // nothing attached (another run took it)
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(0)
		expect(calls.some(c => c.op === "delete")).toBe(true)
	})

	it("issues for manual collection when Billeroo is not configured", async () => {
		const { svc, billeroo } = makeService()
		billeroo.isConfigured.mockReturnValue(false)
		results.push([statement({ status: "issued" })])

		await expect(
			svc.issueStatement(statement({ status: "pending_issue", usageTokens: 4 }), NOW)
		).resolves.toBe(true)
		expect(calls.filter(c => c.op === "update")[0]?.args[0]).toMatchObject({
			status: "issued",
			dueAt: new Date("2026-10-16T00:05:00Z"),
		})
	})

	it("skips statements that are not pending or have no usage", async () => {
		const { svc } = makeService()
		await expect(svc.issueStatement(statement({ status: "issued" }), NOW)).resolves.toBe(false)
		await expect(
			svc.issueStatement(statement({ status: "pending_issue", usageTokens: 0 }), NOW)
		).resolves.toBe(false)
		expect(calls).toHaveLength(0)
	})
})

describe("PostpaidService overdue cycle", () => {
	it("suspends the wallet and notifies for statements past due", async () => {
		const { svc, events, tokens } = makeService()
		const overdue = statement({ status: "overdue" })
		results.push(
			[], // no reminders due
			[overdue], // issued -> overdue
			[] // wallet suspension update
		)

		await expect(svc.runOverdueCycle(new Date("2026-10-17T01:00:00Z"))).resolves.toEqual({
			reminded: 0,
			overdue: 1,
		})
		expect(calls.filter(c => c.op === "update")[2]?.args[0]).toMatchObject({
			postpaidSuspendedAt: new Date("2026-10-17T01:00:00Z"),
		})
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "postpaid:suspended", expect.anything())
		expect(tokens.emitWalletBalance).toHaveBeenCalledWith("enp-1", "ws-1")
	})
})
