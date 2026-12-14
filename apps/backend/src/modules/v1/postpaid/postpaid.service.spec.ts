import { ORPCError } from "@orpc/server"

import { env } from "@/config/env.config"
import * as postpaidModuleLib from "@/modules/v1/platform-modules/lib/postpaid-billing-module"

import * as postpaidStatusLib from "./lib/postpaid-status"
import { PostpaidService } from "./postpaid.service"

jest.mock("@/config/env.config", () => ({
	env: {
		POSTPAID_DUE_DAY_OF_MONTH: 10,
		POSTPAID_REMINDER_DAYS_BEFORE_DUE: 3,
		POSTPAID_STATEMENT_EMAILS_ENABLED: "false",
		POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS: "",
	},
	publicAppUrl: () => "https://app.test",
}))
jest.mock("@/modules/v1/events/events.service", () => ({ EventsService: class {} }))
jest.mock("@/modules/v1/platform-modules/lib/postpaid-billing-module", () => ({
	loadPostpaidDefaultCreditLimitTokens: jest.fn(async () => 1000),
	isPostpaidBillingModuleEnabled: jest.fn(async () => true),
	isPostpaidStatementPaymentEnabled: jest.fn(async () => true),
	assertPostpaidStatementPaymentEnabled: jest.fn(async () => undefined),
	POSTPAID_STATEMENT_PAYMENT_DISABLED_MESSAGE:
		"Pay this statement using the billing statement sent separately. You can still view your usage.",
	POSTPAID_DEFAULT_CREDIT_LIMIT_TOKENS: 1000,
}))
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
		"offset",
		"returning",
		"orderBy",
		"groupBy",
		"leftJoin",
		"innerJoin",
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
	c.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
		const next = results.length ? results.shift() : []
		return (next instanceof Error ? Promise.reject(next) : Promise.resolve(next)).then(res, rej)
	}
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
		billingScope: "personal",
		periodStart: new Date("2026-08-31T16:00:00Z"),
		periodEnd: new Date("2026-09-30T16:00:00Z"),
		usageTokens: 4,
		subtotalPhp: 200,
		vatPhp: 0,
		amountPhp: 200,
		amountPaidPhp: 0,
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

function personalWorkspaceInfo(id = "ws-1", ownerId = "enp-1") {
	return [{ id, kind: "personal", ownerId, deletedAt: null }]
}

function firmWorkspaceInfo(id = "firm-1", ownerId = "admin-1") {
	return [{ id, kind: "firm", ownerId, deletedAt: null }]
}

function makeService() {
	const tokens = {
		registerPostpaidSettler: jest.fn(),
		redeemPostpaidStatementVouchers: jest.fn(async () => ({ transactionReference: "R-st-1" })),
		emitWalletBalance: jest.fn(async () => undefined),
	}
	const events = { emitToUser: jest.fn() }
	const email = { sendTransactional: jest.fn(async () => undefined) }
	const svc = new PostpaidService(tokens as never, events as never, email as never)
	return { svc, tokens, events, email }
}

beforeEach(() => {
	results.length = 0
	calls.length = 0
	Object.assign(env, {
		POSTPAID_STATEMENT_EMAILS_ENABLED: "false",
		POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS: "",
	})
	jest.mocked(postpaidModuleLib.assertPostpaidStatementPaymentEnabled).mockReset()
	jest.mocked(postpaidModuleLib.assertPostpaidStatementPaymentEnabled).mockResolvedValue(undefined)
	jest.mocked(postpaidModuleLib.isPostpaidStatementPaymentEnabled).mockReset()
	jest.mocked(postpaidModuleLib.isPostpaidStatementPaymentEnabled).mockResolvedValue(true)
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
		expect(email.sendTransactional).not.toHaveBeenCalled()
	})

	it("emails the settled statement when POSTPAID_STATEMENT_EMAILS_ENABLED is true", async () => {
		Object.assign(env, { POSTPAID_STATEMENT_EMAILS_ENABLED: "true" })
		const { svc, email } = makeService()
		results.push(
			[statement({ status: "settled" })],
			[{ availableTokens: 3 }],
			[],
			[],
			[{ userId: "enp-1" }],
			[{ name: "Atty. Cruz", email: "enp@test.ph" }]
		)

		await expect(svc.trySettleStatement(statement())).resolves.toBe(true)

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

	it("records a partial bank payment without settling the statement", async () => {
		const { svc, events, tokens } = makeService()
		const open = statement({
			status: "issued",
			amountPhp: 200,
			amountPaidPhp: 0,
			paidAt: null,
			settledAt: null,
		})
		const afterPartial = statement({
			status: "issued",
			amountPhp: 200,
			amountPaidPhp: 50,
			paymentIntentId: null,
			paidAt: null,
			settledAt: null,
			metadata: {
				bankPayments: [
					{
						paymentIntentId: "pi-1",
						amountPhp: 50,
						referenceNo: "REF-1",
						confirmedAt: "2026-11-01T00:00:00.000Z",
						confirmedByUserId: "admin-1",
					},
				],
			},
		})
		results.push([{ metadata: { referenceNo: "REF-1" } }], [open], [afterPartial])

		await expect(svc.settleExternalBankPayment("pi-1", "admin-1", 50)).resolves.toBeUndefined()

		expect(calls.find(c => c.op === "update")?.args[0]).toMatchObject({
			amountPaidPhp: 50,
			paymentIntentId: null,
		})
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:statement-updated",
			expect.objectContaining({
				statement: expect.objectContaining({
					amountPaidPhp: 50,
					amountRemainingPhp: 150,
				}),
			})
		)
		expect(tokens.emitWalletBalance).toHaveBeenCalledWith("enp-1", "ws-1")
		expect(tokens.redeemPostpaidStatementVouchers).not.toHaveBeenCalled()
	})

	it("settles the statement when the recorded bank amount covers the remaining balance", async () => {
		const { svc, tokens, events, email } = makeService()
		const open = statement({
			status: "issued",
			amountPhp: 200,
			amountPaidPhp: 150,
			paidAt: null,
			settledAt: null,
		})
		const afterFull = statement({
			status: "issued",
			amountPhp: 200,
			amountPaidPhp: 200,
			paidAt: null,
			settledAt: null,
		})
		const paid = statement({ status: "paid", amountPhp: 200, amountPaidPhp: 200 })
		const settled = statement({ status: "settled", amountPhp: 200, amountPaidPhp: 200 })
		results.push(
			[{ metadata: { referenceNo: "REF-9" } }], // intent
			[open], // lock statement
			[afterFull], // amountPaidPhp update
			[paid], // markStatementPaid
			[], // liftSuspension overdue check
			[], // liftSuspension wallet update
			[settled], // finalizeSettlement status update
			[{ availableTokens: 1 }], // wallet for ledger
			[], // ledger insert
			[], // liftSuspension overdue check
			[], // liftSuspension wallet update
			[{ name: "Atty. Cruz", email: "enp@test.ph" }] // notify
		)

		await expect(svc.settleExternalBankPayment("pi-1", "admin-1", 50)).resolves.toBeUndefined()

		expect(calls.filter(c => c.op === "update")[0]?.args[0]).toMatchObject({
			amountPaidPhp: 200,
			paymentIntentId: "pi-1",
		})
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:statement-settled",
			expect.anything()
		)
		expect(email.sendTransactional).not.toHaveBeenCalled()
		expect(tokens.emitWalletBalance).toHaveBeenCalled()
	})

	it("rejects a bank amount above what the statement still owes", async () => {
		const { svc } = makeService()
		results.push(
			[{ metadata: {} }],
			[statement({ status: "issued", amountPhp: 200, amountPaidPhp: 150, paidAt: null })]
		)

		await expect(svc.settleExternalBankPayment("pi-1", "admin-1", 100)).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(calls.some(c => c.op === "update")).toBe(false)
	})

	it("starts the next bank transfer for the remaining statement balance", async () => {
		const { svc } = makeService()
		const open = statement({
			status: "issued",
			subtotalPhp: 200,
			vatPhp: 24,
			amountPhp: 224,
			amountPaidPhp: 80,
			paymentIntentId: null,
			paidAt: null,
		})
		const intent = {
			id: "pi-2",
			userId: "enp-1",
			amount: 144,
			currency: "PHP",
			status: "pending",
			provider: "external",
			purpose: "postpaid_statement",
			metadata: {},
			paidAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		}
		results.push([open], [intent], [open])

		await expect(
			svc.startBankTransfer({ userId: "enp-1", activeSubOrgId: "ws-1" } as never, "st-1")
		).resolves.toMatchObject({
			paymentIntentId: "pi-2",
			amountPhp: 144,
			status: "pending",
		})
		expect(calls.find(c => c.op === "insert")?.args[0]).toMatchObject({
			amount: 144,
			purpose: "postpaid_statement",
			provider: "external",
		})
		expect(postpaidModuleLib.assertPostpaidStatementPaymentEnabled).toHaveBeenCalled()
	})

	it("rejects starting a new bank transfer when statement payment is off", async () => {
		const { svc } = makeService()
		results.push([
			statement({
				status: "issued",
				paymentIntentId: null,
				paidAt: null,
				amountPhp: 224,
				amountPaidPhp: 0,
			}),
		])
		jest.mocked(postpaidModuleLib.assertPostpaidStatementPaymentEnabled).mockRejectedValueOnce(
			new ORPCError("FORBIDDEN", {
				message: postpaidModuleLib.POSTPAID_STATEMENT_PAYMENT_DISABLED_MESSAGE,
			})
		)

		await expect(
			svc.startBankTransfer({ userId: "enp-1", activeSubOrgId: "ws-1" } as never, "st-1")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(calls.some(c => c.op === "insert")).toBe(false)
	})

	it("still returns an in-flight bank transfer when statement payment is off", async () => {
		const { svc } = makeService()
		const open = statement({
			status: "issued",
			paymentIntentId: "pi-open",
			paidAt: null,
			amountPhp: 224,
			amountPaidPhp: 0,
		})
		const intent = {
			id: "pi-open",
			userId: "enp-1",
			amount: 224,
			currency: "PHP",
			status: "pending",
			provider: "external",
			purpose: "postpaid_statement",
			metadata: {},
			paidAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		}
		results.push([open], [intent])

		await expect(
			svc.startBankTransfer({ userId: "enp-1", activeSubOrgId: "ws-1" } as never, "st-1")
		).resolves.toMatchObject({ paymentIntentId: "pi-open", status: "pending" })
		expect(postpaidModuleLib.assertPostpaidStatementPaymentEnabled).not.toHaveBeenCalled()
	})

	it("refuses firm ENPs paying a firm-scoped statement", async () => {
		const { svc } = makeService()
		results.push(
			[
				statement({
					userId: "admin-1",
					workspaceSubOrgId: "firm-1",
					billingScope: "firm",
					status: "issued",
					paymentIntentId: null,
					paidAt: null,
				}),
			],
			firmWorkspaceInfo()
		)

		await expect(
			svc.startBankTransfer({ userId: "enp-a", activeSubOrgId: "firm-1" } as never, "st-1")
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(calls.some(c => c.op === "insert")).toBe(false)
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
			personalWorkspaceInfo(), // loadWorkspaceBillingInfo
			[statement({ status: "pending_issue", usageTokens: 0, amountPhp: 0 })], // inserted
			[{ postpaidTokens: 2 }, { postpaidTokens: 5 }], // attached ledger rows
			[{ postpaidUnbilledTokens: 9 }], // wallet lock in atomicMoveUnbilledToStatement
			[], // unbilled counter update
			[] // statement totals update
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(1)

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates).toContainEqual(expect.objectContaining({ postpaidUnbilledTokens: 2 }))
		expect(updates).toContainEqual(
			expect.objectContaining({
				usageTokens: 7,
				subtotalPhp: 350,
				vatPhp: 42,
				amountPhp: 392,
			})
		)
		const inserted = calls.find(c => c.op === "insert")?.args[0]
		expect(inserted).toMatchObject({
			periodStart: new Date("2026-08-31T16:00:00Z"),
			periodEnd: new Date("2026-09-30T16:00:00Z"),
			status: "pending_issue",
			billingScope: "personal",
		})
	})

	it("rolls multiple firm ENP wallets into one firm-admin statement", async () => {
		const { svc } = makeService()
		results.push(
			[
				{ userId: "enp-a", workspaceSubOrgId: "firm-1" },
				{ userId: "enp-b", workspaceSubOrgId: "firm-1" },
			],
			firmWorkspaceInfo(), // classify enp-a wallet
			firmWorkspaceInfo(), // classify enp-b wallet
			firmWorkspaceInfo(), // createFirmStatementForPeriod owner lookup
			[
				statement({
					userId: "admin-1",
					workspaceSubOrgId: "firm-1",
					billingScope: "firm",
					status: "pending_issue",
					usageTokens: 0,
					amountPhp: 0,
				}),
			],
			[
				{ userId: "enp-a", postpaidTokens: 3 },
				{ userId: "enp-b", postpaidTokens: 4 },
			],
			[{ postpaidUnbilledTokens: 3 }], // move enp-a
			[],
			[{ postpaidUnbilledTokens: 4 }], // move enp-b
			[],
			[] // statement totals update
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(1)

		const inserted = calls.find(c => c.op === "insert")?.args[0]
		expect(inserted).toMatchObject({
			userId: "admin-1",
			workspaceSubOrgId: "firm-1",
			billingScope: "firm",
			status: "pending_issue",
		})
		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates).toContainEqual(
			expect.objectContaining({
				billingScope: "firm",
				usageTokens: 7,
				metadata: expect.objectContaining({
					byEnp: expect.arrayContaining([
						{ userId: "enp-a", usageTokens: 3 },
						{ userId: "enp-b", usageTokens: 4 },
					]),
				}),
			})
		)
	})

	it("forgives unbilled usage for billing-exempt firms without creating a statement", async () => {
		Object.assign(env, { POSTPAID_BILLING_EXEMPT_FIRM_SUB_ORG_IDS: "firm-1" })
		const { svc } = makeService()
		results.push(
			[
				{ userId: "enp-a", workspaceSubOrgId: "firm-1" },
				{ userId: "enp-b", workspaceSubOrgId: "firm-1" },
			],
			firmWorkspaceInfo(),
			firmWorkspaceInfo(),
			[
				{ id: "led-a", userId: "enp-a", postpaidTokens: 3, metadata: { charge: "session" } },
				{ id: "led-b", userId: "enp-b", postpaidTokens: 4, metadata: null },
			],
			[], // ledger a update
			[], // ledger b update
			[{ unbilled: 3 }], // wallet a lock
			[], // wallet a update
			[{ unbilled: 4 }], // wallet b lock
			[], // wallet b update
			[] // audit insert
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(0)

		expect(calls.filter(c => c.op === "insert").map(c => c.args[0])).toEqual([
			expect.objectContaining({
				eventType: "postpaid_billing_exempt_forgiven",
				targetId: "firm-1",
				payload: expect.objectContaining({
					forgivenTokens: 7,
					byEnp: expect.arrayContaining([
						{ userId: "enp-a", usageTokens: 3 },
						{ userId: "enp-b", usageTokens: 4 },
					]),
				}),
			}),
		])
		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates).toContainEqual(
			expect.objectContaining({
				postpaidTokens: 0,
				metadata: expect.objectContaining({
					postpaidBillingExemptForgiven: true,
					postpaidBillingExemptFirmSubOrgId: "firm-1",
					postpaidBillingExemptForgivenTokens: 3,
					charge: "session",
				}),
			})
		)
		expect(updates).toContainEqual(expect.objectContaining({ postpaidUnbilledTokens: 0 }))
		expect(updates).toContainEqual(expect.objectContaining({ postpaidUnbilledTokens: 0 }))
	})

	it("does not touch an already-invoiced period on a rerun", async () => {
		const { svc } = makeService()
		results.push(
			[{ userId: "enp-1", workspaceSubOrgId: "ws-1" }],
			personalWorkspaceInfo(),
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
			personalWorkspaceInfo(),
			[statement({ status: "pending_issue", usageTokens: 0 })],
			[] // nothing attached (another run took it)
		)

		await expect(svc.createStatementsForPeriod(NOW)).resolves.toBe(0)
		expect(calls.some(c => c.op === "delete")).toBe(true)
	})

	it("issues without creating a Billeroo payment intent", async () => {
		const { svc } = makeService()
		jest.mocked(postpaidModuleLib.isPostpaidStatementPaymentEnabled).mockResolvedValueOnce(true)
		results.push([statement({ status: "issued" })])

		await expect(
			svc.issueStatement(statement({ status: "pending_issue", usageTokens: 4 }), NOW)
		).resolves.toBe(true)
		expect(calls.filter(c => c.op === "insert")).toHaveLength(0)
		expect(calls.filter(c => c.op === "update")[0]?.args[0]).toMatchObject({
			status: "issued",
			subtotalPhp: 200,
			vatPhp: 24,
			amountPhp: 224,
			dueAt: new Date("2026-10-09T16:00:00.000Z"),
			metadata: { collection: "bank_transfer" },
		})
	})

	it("marks collection as manual when statement payment is off", async () => {
		const { svc } = makeService()
		jest.mocked(postpaidModuleLib.isPostpaidStatementPaymentEnabled).mockResolvedValueOnce(false)
		results.push([statement({ status: "issued" })])

		await expect(
			svc.issueStatement(statement({ status: "pending_issue", usageTokens: 4 }), NOW)
		).resolves.toBe(true)
		expect(calls.filter(c => c.op === "insert")).toHaveLength(0)
		expect(calls.filter(c => c.op === "update")[0]?.args[0]).toMatchObject({
			status: "issued",
			metadata: { collection: "manual" },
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

function walletStatus(overrides: Row = {}) {
	return {
		moduleEnabled: true,
		isEnp: true,
		suspended: false,
		active: true,
		unbilledTokens: 850,
		suspendedAt: null,
		hasCustomLimit: false,
		limitWarnedAt: null,
		creditLimitTokens: 1000,
		outstandingTokens: 850,
		remainingTokens: 150,
		nearLimit: true,
		atLimit: false,
		...overrides,
	} as never
}

describe("PostpaidService getSummary", () => {
	it("includes statementPaymentsEnabled from the platform flag", async () => {
		const { svc } = makeService()
		const statusSpy = jest
			.spyOn(postpaidStatusLib, "loadPostpaidWalletStatus")
			.mockResolvedValue(
				walletStatus({ unbilledTokens: 4, outstandingTokens: 4, remainingTokens: 996 })
			)
		jest.mocked(postpaidModuleLib.isPostpaidStatementPaymentEnabled).mockResolvedValueOnce(false)
		results.push(personalWorkspaceInfo(), [], []) // workspace + open statement + pending reload

		await expect(
			svc.getSummary({ userId: "enp-1", activeSubOrgId: "ws-1" } as never)
		).resolves.toMatchObject({
			enabled: true,
			active: true,
			statementPaymentsEnabled: false,
			unbilledTokens: 4,
			billingScope: "personal",
			canPayOpenStatement: true,
		})
		statusSpy.mockRestore()
	})

	it("detaches a cancelled bank-transfer intent from the open statement", async () => {
		const { svc } = makeService()
		const statusSpy = jest
			.spyOn(postpaidStatusLib, "loadPostpaidWalletStatus")
			.mockResolvedValue(
				walletStatus({ unbilledTokens: 0, outstandingTokens: 37, remainingTokens: 963 })
			)
		const open = statement({
			status: "issued",
			usageTokens: 37,
			subtotalPhp: 1850,
			vatPhp: 222,
			amountPhp: 1850,
			amountPaidPhp: 0,
			paidAt: null,
			paymentIntentId: "pi-cancelled",
		})
		const cancelledIntent = {
			id: "pi-cancelled",
			userId: "enp-1",
			amount: 1850,
			currency: "PHP",
			status: "cancelled",
			provider: "external",
			purpose: "postpaid_statement",
			metadata: {},
			paidAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		}
		// findPendingReloadRequest awaits during Promise.all arg eval, so it consumes before open stmt.
		results.push(
			personalWorkspaceInfo(),
			[], // pending reload
			[open], // open statement
			[cancelledIntent], // linked intent
			[] // clear paymentIntentId
		)

		const summary = await svc.getSummary({ userId: "enp-1", activeSubOrgId: "ws-1" } as never)
		expect(summary.openStatement).toMatchObject({
			id: "st-1",
			amountPhp: 1850,
		})
		expect(summary.openStatement?.paymentIntentId).toBeUndefined()
		expect(summary.openStatement?.externalPayment).toBeUndefined()
		expect(calls.some(c => c.op === "update" && c.args[0]?.paymentIntentId === null)).toBe(true)
		statusSpy.mockRestore()
	})

	it("keeps an in-flight pending bank transfer on the open statement", async () => {
		const { svc } = makeService()
		const statusSpy = jest
			.spyOn(postpaidStatusLib, "loadPostpaidWalletStatus")
			.mockResolvedValue(walletStatus())
		const open = statement({
			status: "issued",
			usageTokens: 2,
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
			amountPaidPhp: 0,
			paidAt: null,
			paymentIntentId: "pi-open",
		})
		const pendingIntent = {
			id: "pi-open",
			userId: "enp-1",
			amount: 112,
			currency: "PHP",
			status: "pending",
			provider: "external",
			purpose: "postpaid_statement",
			metadata: {},
			paidAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		}
		results.push(personalWorkspaceInfo(), [], [open], [pendingIntent])

		const summary = await svc.getSummary({ userId: "enp-1", activeSubOrgId: "ws-1" } as never)
		expect(summary.openStatement).toMatchObject({
			paymentIntentId: "pi-open",
			externalPayment: { proofStatus: "awaiting_proof" },
		})
		expect(calls.some(c => c.op === "update")).toBe(false)
		statusSpy.mockRestore()
	})
})

describe("PostpaidService credit limit warning", () => {
	it("claims the warning once and notifies by socket and email", async () => {
		const { svc, events, email } = makeService()
		results.push(
			[{ userId: "enp-1" }], // warnedAt claim
			[{ name: "Atty. Cruz", email: "enp@test.ph" }] // user lookup
		)

		await svc.syncPostpaidLimitWarning("enp-1", "ws-1", walletStatus())

		expect(calls[0]).toMatchObject({ op: "update" })
		expect(calls[0]?.args[0]).toHaveProperty("postpaidLimitWarnedAt", expect.any(Date))
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "postpaid:limit-warning", {
			creditLimitTokens: 1000,
			outstandingTokens: 850,
			remainingTokens: 150,
		})
		expect(email.sendTransactional).toHaveBeenCalledWith(
			"enp@test.ph",
			"postpaid_limit_warning",
			expect.objectContaining({ limitTokens: "1000", remainingTokens: "150" })
		)
	})

	it("does nothing when another request already claimed the warning", async () => {
		const { svc, events, email } = makeService()
		results.push([]) // claim lost

		await svc.syncPostpaidLimitWarning("enp-1", "ws-1", walletStatus())

		expect(events.emitToUser).not.toHaveBeenCalled()
		expect(email.sendTransactional).not.toHaveBeenCalled()
	})

	it("skips the claim when the wallet was already warned", async () => {
		const { svc, events } = makeService()
		await svc.syncPostpaidLimitWarning(
			"enp-1",
			"ws-1",
			walletStatus({ limitWarnedAt: new Date("2026-10-10T00:00:00Z") })
		)
		expect(calls).toHaveLength(0)
		expect(events.emitToUser).not.toHaveBeenCalled()
	})

	it("re-arms the warning once usage drops back below 80%", async () => {
		const { svc, events } = makeService()
		await svc.syncPostpaidLimitWarning(
			"enp-1",
			"ws-1",
			walletStatus({
				nearLimit: false,
				outstandingTokens: 100,
				remainingTokens: 900,
				limitWarnedAt: new Date("2026-10-10T00:00:00Z"),
			})
		)
		expect(calls).toHaveLength(1)
		expect(calls[0]?.args[0]).toEqual({ postpaidLimitWarnedAt: null })
		expect(events.emitToUser).not.toHaveBeenCalled()
	})

	it("never warns a wallet that is not on active postpaid", async () => {
		const { svc, events } = makeService()
		await svc.syncPostpaidLimitWarning("enp-1", "ws-1", walletStatus({ active: false }))
		expect(calls).toHaveLength(0)
		expect(events.emitToUser).not.toHaveBeenCalled()
	})
})

describe("PostpaidService admin credit limits", () => {
	it("rejects a limit change for a wallet that does not exist", async () => {
		const { svc } = makeService()
		results.push([]) // no wallet updated
		await expect(
			svc.adminSetCreditLimit({ userId: "enp-1", workspaceSubOrgId: "ws-1", creditLimitTokens: 50 })
		).rejects.toBeInstanceOf(ORPCError)
	})

	it("stores the override (or null for default) and refreshes the ENP's balance", async () => {
		const { svc, tokens } = makeService()
		results.push([{ userId: "enp-1" }])
		await svc
			.adminSetCreditLimit({ userId: "enp-1", workspaceSubOrgId: "ws-1", creditLimitTokens: null })
			.catch(() => undefined)
		expect(calls[0]?.args[0]).toMatchObject({ postpaidCreditLimitTokens: null })
		expect(tokens.emitWalletBalance).toHaveBeenCalledWith("enp-1", "ws-1")
	})
})

function reloadRequest(overrides: Row = {}) {
	return {
		id: "rr-1",
		userId: "enp-1",
		workspaceSubOrgId: "ws-1",
		requestedTokens: 500,
		approvedTokens: null,
		status: "pending",
		limitBeforeTokens: null,
		limitAfterTokens: null,
		decidedByUserId: null,
		decidedAt: null,
		rejectedReason: null,
		createdAt: new Date("2026-10-15T00:00:00Z"),
		updatedAt: new Date("2026-10-15T00:00:00Z"),
		...overrides,
	}
}

function waiveRequest(overrides: Row = {}) {
	return {
		id: "wr-1",
		userId: "enp-1",
		workspaceSubOrgId: "ws-1",
		ledgerEntryId: "led-1",
		requestedTokens: 2,
		status: "pending",
		reason: "Notarization was voided",
		enpRefundedClient: false,
		refundProofFileObjectId: null,
		decidedByUserId: null,
		decidedAt: null,
		approvedReason: null,
		rejectedReason: null,
		createdAt: new Date("2026-10-15T00:00:00Z"),
		updatedAt: new Date("2026-10-15T00:00:00Z"),
		...overrides,
	}
}

function ledgerDebit(overrides: Row = {}) {
	return {
		id: "led-1",
		userId: "enp-1",
		workspaceSubOrgId: "ws-1",
		amountTokens: -2,
		balanceAfterTokens: 0,
		entryType: "session_fee",
		paymentIntentId: null,
		appointmentId: "apt-1",
		hypervergeTransactionId: null,
		creditValuePhp: null,
		remainingValuePhp: null,
		sourceLedgerId: null,
		postpaidTokens: 2,
		postpaidStatementId: null,
		metadata: null,
		createdAt: new Date("2026-10-10T00:00:00Z"),
		...overrides,
	}
}

describe("PostpaidService reload requests", () => {
	const ctx = { userId: "enp-1", activeSubOrgId: "ws-1" } as never
	let statusSpy: jest.SpyInstance
	let defaultLimitSpy: jest.SpyInstance

	beforeEach(() => {
		statusSpy = jest
			.spyOn(postpaidStatusLib, "loadPostpaidWalletStatus")
			.mockResolvedValue(walletStatus({ nearLimit: false }))
		defaultLimitSpy = jest
			.spyOn(postpaidModuleLib, "loadPostpaidDefaultCreditLimitTokens")
			.mockResolvedValue(1000)
	})

	afterEach(() => {
		statusSpy.mockRestore()
		defaultLimitSpy.mockRestore()
	})

	it("creates a pending request for an active postpaid ENP", async () => {
		const { svc } = makeService()
		results.push(personalWorkspaceInfo(), [reloadRequest()])

		await expect(svc.createReloadRequest(ctx, 500)).resolves.toMatchObject({
			id: "rr-1",
			status: "pending",
			requestedTokens: 500,
		})
		expect(calls.find(c => c.op === "insert")?.args[0]).toEqual({
			userId: "enp-1",
			workspaceSubOrgId: "ws-1",
			requestedTokens: 500,
		})
	})

	it("refuses while postpaid is suspended", async () => {
		const { svc } = makeService()
		statusSpy.mockResolvedValue(walletStatus({ suspended: true, active: false }))
		results.push(personalWorkspaceInfo())

		await expect(svc.createReloadRequest(ctx, 500)).rejects.toBeInstanceOf(ORPCError)
		expect(calls.some(c => c.op === "insert")).toBe(false)
	})

	it("returns CONFLICT when a request is already pending", async () => {
		const { svc } = makeService()
		results.push(personalWorkspaceInfo(), Object.assign(new Error("dup"), { code: "23505" }))

		await expect(svc.createReloadRequest(ctx, 500)).rejects.toMatchObject({ code: "CONFLICT" })
	})

	it("approves by adding the Qredits on top of the effective limit", async () => {
		const { svc, tokens, events, email } = makeService()
		const approved = reloadRequest({
			status: "approved",
			approvedTokens: 500,
			limitBeforeTokens: 1000,
			limitAfterTokens: 1500,
		})
		results.push(
			[reloadRequest()], // lock request
			personalWorkspaceInfo(), // loadWorkspaceBillingInfo
			[{ limit: null }], // wallet on the platform default
			[], // wallet limit update
			[approved], // request -> approved
			[{ name: "Atty. Cruz", email: "enp@test.ph" }] // notify user lookup
		)

		await expect(
			svc.adminApproveReloadRequest({ requestId: "rr-1", actorUserId: "admin-1" })
		).resolves.toMatchObject({ status: "approved", limitAfterTokens: 1500 })

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates[0]).toMatchObject({ postpaidCreditLimitTokens: 1500 })
		expect(updates[1]).toMatchObject({
			status: "approved",
			approvedTokens: 500,
			limitBeforeTokens: 1000,
			limitAfterTokens: 1500,
			decidedByUserId: "admin-1",
		})
		expect(tokens.emitWalletBalance).toHaveBeenCalledWith("enp-1", "ws-1")
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:reload-decided",
			expect.objectContaining({ request: expect.objectContaining({ status: "approved" }) })
		)
		expect(email.sendTransactional).toHaveBeenCalledWith(
			"enp@test.ph",
			"postpaid_reload_decided",
			expect.objectContaining({ approved: "true", tokens: "500", limitTokens: "1500" })
		)
	})

	it("uses the admin's amount and a custom wallet limit when approving", async () => {
		const { svc } = makeService()
		results.push(
			[reloadRequest()],
			personalWorkspaceInfo(),
			[{ limit: 2000 }],
			[],
			[reloadRequest({ status: "approved" })],
			[]
		)

		await svc.adminApproveReloadRequest({
			requestId: "rr-1",
			approvedTokens: 250,
			actorUserId: "admin-1",
		})

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates[0]).toMatchObject({ postpaidCreditLimitTokens: 2250 })
		expect(updates[1]).toMatchObject({ approvedTokens: 250, limitBeforeTokens: 2000 })
	})

	it("refuses to approve a request that is no longer pending", async () => {
		const { svc, tokens } = makeService()
		results.push([reloadRequest({ status: "cancelled" })])

		await expect(
			svc.adminApproveReloadRequest({ requestId: "rr-1", actorUserId: "admin-1" })
		).rejects.toBeInstanceOf(ORPCError)
		expect(calls.some(c => c.op === "update")).toBe(false)
		expect(tokens.emitWalletBalance).not.toHaveBeenCalled()
	})

	it("rejects with a reason and notifies the ENP", async () => {
		const { svc, events, email } = makeService()
		results.push(
			[reloadRequest({ status: "rejected", rejectedReason: "Pay your statement first" })],
			[{ name: "Atty. Cruz", email: "enp@test.ph" }]
		)

		await expect(
			svc.adminRejectReloadRequest({
				requestId: "rr-1",
				reason: " Pay your statement first ",
				actorUserId: "admin-1",
			})
		).resolves.toMatchObject({ status: "rejected" })
		expect(calls[0]?.args[0]).toMatchObject({
			status: "rejected",
			rejectedReason: "Pay your statement first",
		})
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:reload-decided",
			expect.anything()
		)
		expect(email.sendTransactional).toHaveBeenCalledWith(
			"enp@test.ph",
			"postpaid_reload_decided",
			expect.objectContaining({ approved: "false", reason: "Pay your statement first" })
		)
	})
})

describe("PostpaidService waive requests", () => {
	const ctx = { userId: "enp-1", activeSubOrgId: "ws-1" } as never

	it("creates a pending waive for an unbilled postpaid row", async () => {
		const { svc } = makeService()
		results.push(
			[
				{
					ledger: ledgerDebit({ createdAt: new Date("2026-12-02T00:00:00Z") }),
					appointmentScheduledAt: new Date("2026-12-02T08:00:00Z"),
				},
			], // ledger + appointment billableAt
			[], // existing waives
			[waiveRequest({ reason: "Voided act" })] // insert
		)

		await expect(
			svc.createWaiveRequest(ctx, { ledgerEntryId: "led-1", reason: " Voided act " })
		).resolves.toMatchObject({
			id: "wr-1",
			status: "pending",
			requestedTokens: 2,
			reason: "Voided act",
			enpRefundedClient: false,
			refundProofFileObjectId: null,
		})
		expect(calls.find(c => c.op === "insert")?.args[0]).toMatchObject({
			userId: "enp-1",
			workspaceSubOrgId: "ws-1",
			ledgerEntryId: "led-1",
			requestedTokens: 2,
			reason: "Voided act",
			enpRefundedClient: false,
			refundProofFileObjectId: null,
		})
	})

	it("requires refund proof when ENP marked the client as refunded", async () => {
		const { svc } = makeService()
		await expect(
			svc.createWaiveRequest(ctx, {
				ledgerEntryId: "led-1",
				reason: "Client refunded",
				enpRefundedClient: true,
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(calls.some(c => c.op === "insert")).toBe(false)
	})

	it("creates a waive with ENP refund proof when the file is valid", async () => {
		const { svc } = makeService()
		results.push(
			[
				{
					ledger: ledgerDebit({ createdAt: new Date("2026-12-02T00:00:00Z") }),
					appointmentScheduledAt: new Date("2026-12-02T08:00:00Z"),
				},
			],
			[], // existing waives
			[
				{
					id: "file-proof-1",
					purpose: "postpaid_waive_refund_proof",
					ownerUserId: "enp-1",
					deletedAt: null,
				},
			], // proof file lookup
			[
				waiveRequest({
					reason: "Client refunded",
					enpRefundedClient: true,
					refundProofFileObjectId: "file-proof-1",
				}),
			] // insert
		)

		await expect(
			svc.createWaiveRequest(ctx, {
				ledgerEntryId: "led-1",
				reason: "Client refunded",
				enpRefundedClient: true,
				refundProofFileObjectId: "file-proof-1",
			})
		).resolves.toMatchObject({
			enpRefundedClient: true,
			refundProofFileObjectId: "file-proof-1",
		})
		expect(calls.find(c => c.op === "insert")?.args[0]).toMatchObject({
			enpRefundedClient: true,
			refundProofFileObjectId: "file-proof-1",
		})
	})

	it("refuses free-only rows", async () => {
		const { svc } = makeService()
		results.push(
			[
				{
					ledger: ledgerDebit({ postpaidTokens: 0, createdAt: new Date("2026-12-02T00:00:00Z") }),
					appointmentScheduledAt: new Date("2026-12-02T08:00:00Z"),
				},
			],
			[]
		)

		await expect(
			svc.createWaiveRequest(ctx, { ledgerEntryId: "led-1", reason: "Please" })
		).rejects.toBeInstanceOf(ORPCError)
		expect(calls.some(c => c.op === "insert")).toBe(false)
	})

	it("requires remarks when approving a waive", async () => {
		const { svc } = makeService()
		await expect(
			svc.adminApproveWaiveRequest({
				requestId: "wr-1",
				reason: "   ",
				actorUserId: "admin-1",
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(calls.some(c => c.op === "update")).toBe(false)
	})

	it("approves an unbilled waive by zeroing postpaid tokens and unbilled wallet debt", async () => {
		const { svc, tokens, events, email } = makeService()
		const approved = waiveRequest({
			status: "approved",
			decidedByUserId: "admin-1",
			approvedReason: "Verified no-show",
		})
		results.push(
			[waiveRequest()], // lock request
			[ledgerDebit()], // lock ledger
			[{ scheduledAt: new Date("2026-11-10T00:00:00Z") }], // appointment billableAt
			[], // ledger postpaid -> 0
			[{ unbilled: 5 }], // wallet lock
			[], // wallet unbilled update
			[approved], // request -> approved
			[], // audit_events insert (T-008 §3.3)
			personalWorkspaceInfo(), // liftSuspensionIfClear workspace kind
			[{ id: "overdue-keep" }], // liftSuspensionIfClear still overdue → no-op
			[{ name: "Atty. Cruz", email: "enp@test.ph" }] // notify
		)

		await expect(
			svc.adminApproveWaiveRequest({
				requestId: "wr-1",
				reason: " Verified no-show ",
				actorUserId: "admin-1",
			})
		).resolves.toMatchObject({ status: "approved", approvedReason: "Verified no-show" })

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates[0]).toMatchObject({ postpaidTokens: 0 })
		expect(updates[1]).toMatchObject({ postpaidUnbilledTokens: 3 })
		expect(updates[2]).toMatchObject({
			status: "approved",
			decidedByUserId: "admin-1",
			approvedReason: "Verified no-show",
		})
		expect(tokens.emitWalletBalance).toHaveBeenCalledWith("enp-1", "ws-1")
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:waive-decided",
			expect.objectContaining({ request: expect.objectContaining({ status: "approved" }) })
		)
		expect(email.sendTransactional).toHaveBeenCalledWith(
			"enp@test.ph",
			"postpaid_waive_decided",
			expect.objectContaining({
				approved: "true",
				tokens: "2",
				reason: "Verified no-show",
			})
		)
	})

	it("approves a statement-attached waive and recalculates statement amounts", async () => {
		const { svc } = makeService()
		const issued = statement({
			status: "issued",
			usageTokens: 4,
			subtotalPhp: 200,
			vatPhp: 24,
			amountPhp: 224,
			amountPaidPhp: 0,
			paidAt: null,
		})
		results.push(
			[waiveRequest()],
			[ledgerDebit({ postpaidStatementId: "st-1" })],
			[issued], // statement lock
			[{ scheduledAt: new Date("2026-11-10T00:00:00Z") }], // appointment billableAt
			[], // ledger zero
			[], // statement amount update (clears paymentIntentId)
			[], // cancel payment intent
			[waiveRequest({ status: "approved" })],
			[{ id: "overdue-keep" }], // liftSuspensionIfClear
			[] // notify user missing email
		)

		await svc.adminApproveWaiveRequest({
			requestId: "wr-1",
			reason: "OK to waive",
			actorUserId: "admin-1",
		})

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates[0]).toMatchObject({ postpaidTokens: 0 })
		expect(updates[1]).toMatchObject({
			usageTokens: 2,
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
			paymentIntentId: null,
		})
	})

	it("voids the statement when the last usage row is waived", async () => {
		const { svc } = makeService()
		const issued = statement({
			status: "issued",
			usageTokens: 2,
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
			amountPaidPhp: 0,
			paidAt: null,
		})
		results.push(
			[waiveRequest()],
			[ledgerDebit({ postpaidStatementId: "st-1" })],
			[issued],
			[{ scheduledAt: new Date("2026-11-10T00:00:00Z") }], // appointment billableAt
			[], // ledger zero
			[], // void statement
			[], // cancel payment intent
			[], // clear paymentIntentId
			[waiveRequest({ status: "approved" })],
			[{ id: "overdue-keep" }], // liftSuspensionIfClear
			[] // notify
		)

		await svc.adminApproveWaiveRequest({
			requestId: "wr-1",
			reason: "OK to waive",
			actorUserId: "admin-1",
		})

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates.some(u => u?.status === "void" && u?.usageTokens === 0)).toBe(true)
		expect(updates.some(u => u?.paymentIntentId === null && u?.status === undefined)).toBe(true)
	})

	it("approves a settled-statement waive keeping amountPaid and recording overpayment", async () => {
		const { svc } = makeService()
		const settled = statement({
			status: "settled",
			usageTokens: 4,
			subtotalPhp: 200,
			vatPhp: 24,
			amountPhp: 224,
			amountPaidPhp: 224,
			paymentIntentId: "pi-paid",
			settledAt: new Date("2026-10-06T00:00:00Z"),
		})
		results.push(
			[waiveRequest()],
			[ledgerDebit({ postpaidStatementId: "st-1" })],
			[settled],
			[{ scheduledAt: new Date("2026-11-10T00:00:00Z") }],
			[], // ledger zero
			[], // statement amounts (keep amountPaid / paymentIntentId)
			[waiveRequest({ status: "approved" })],
			[], // audit
			[{ id: "overdue-keep" }],
			[] // notify
		)

		await svc.adminApproveWaiveRequest({
			requestId: "wr-1",
			reason: "Incomplete REN — reimburse overpayment outside app",
			actorUserId: "admin-1",
		})

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates[0]).toMatchObject({ postpaidTokens: 0 })
		expect(updates[1]).toMatchObject({
			usageTokens: 2,
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
			paymentIntentId: "pi-paid",
			metadata: expect.objectContaining({
				postpaidWaiveOverpayment: expect.objectContaining({
					waiveTokens: 2,
					overpaymentPhp: 112,
				}),
			}),
		})
		expect(updates.some(u => u?.status === "void")).toBe(false)
		const audit = calls.find(c => c.op === "insert")?.args[0]
		expect(audit).toMatchObject({
			eventType: "postpaid_waive_request_approved",
			payload: expect.objectContaining({ overpaymentPhp: 112 }),
		})
	})

	it("does not void a paid statement when the last usage row is waived", async () => {
		const { svc } = makeService()
		const settled = statement({
			status: "settled",
			usageTokens: 2,
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
			amountPaidPhp: 112,
			paymentIntentId: "pi-paid",
			settledAt: new Date("2026-10-06T00:00:00Z"),
		})
		results.push(
			[waiveRequest()],
			[ledgerDebit({ postpaidStatementId: "st-1" })],
			[settled],
			[{ scheduledAt: new Date("2026-11-10T00:00:00Z") }],
			[], // ledger zero
			[], // statement to 0 amounts, still settled
			[waiveRequest({ status: "approved" })],
			[], // audit
			[{ id: "overdue-keep" }],
			[] // notify
		)

		await svc.adminApproveWaiveRequest({
			requestId: "wr-1",
			reason: "Last row waived on paid bill",
			actorUserId: "admin-1",
		})

		const updates = calls.filter(c => c.op === "update").map(c => c.args[0])
		expect(updates.some(u => u?.status === "void")).toBe(false)
		expect(updates[1]).toMatchObject({
			usageTokens: 0,
			subtotalPhp: 0,
			vatPhp: 0,
			amountPhp: 0,
			paymentIntentId: "pi-paid",
			metadata: expect.objectContaining({
				postpaidWaiveOverpayment: expect.objectContaining({
					overpaymentPhp: 112,
				}),
			}),
		})
	})

	it("rejects with a reason and notifies the ENP", async () => {
		const { svc, events, email } = makeService()
		results.push(
			[waiveRequest({ status: "rejected", rejectedReason: "Not eligible" })],
			[], // audit_events insert (T-008 §3.3)
			[{ name: "Atty. Cruz", email: "enp@test.ph" }]
		)

		await expect(
			svc.adminRejectWaiveRequest({
				requestId: "wr-1",
				reason: " Not eligible ",
				actorUserId: "admin-1",
			})
		).resolves.toMatchObject({ status: "rejected" })
		expect(calls[0]?.args[0]).toMatchObject({
			status: "rejected",
			rejectedReason: "Not eligible",
		})
		expect(events.emitToUser).toHaveBeenCalledWith(
			"enp-1",
			"postpaid:waive-decided",
			expect.anything()
		)
		expect(email.sendTransactional).toHaveBeenCalledWith(
			"enp@test.ph",
			"postpaid_waive_decided",
			expect.objectContaining({ approved: "false", reason: "Not eligible" })
		)
	})

	it("lists waive requests with months derived from decidedAt", async () => {
		const { svc } = makeService()
		const approved = waiveRequest({
			status: "approved",
			decidedAt: new Date("2026-11-05T04:00:00Z"),
			decidedByUserId: "admin-1",
		})
		results.push(
			[
				{
					request: approved,
					enpName: "Atty. Cruz",
					enpEmail: "enp@test.ph",
					entryType: "session_fee",
					appointmentId: "apt-1",
					ledgerCreatedAt: new Date("2026-10-10T00:00:00Z"),
					appointmentTitle: "Deed",
					clientName: "Juan",
					statementStatus: "settled",
				},
			],
			[{ n: 1 }],
			[
				{ decidedAt: new Date("2026-11-05T04:00:00Z") },
				{ decidedAt: new Date("2026-10-02T04:00:00Z") },
			]
		)

		await expect(
			svc.adminListWaiveRequests({ status: "approved", monthKey: "2026-11", limit: 25, offset: 0 })
		).resolves.toMatchObject({
			total: 1,
			months: ["2026-11", "2026-10"],
			enp: null,
			items: [
				expect.objectContaining({
					id: "wr-1",
					status: "approved",
					enpName: "Atty. Cruz",
					chargeLabel: expect.any(String),
					postpaidPhp: 100,
					statementStatus: "settled",
				}),
			],
		})
	})

	it("rejects an invalid monthKey", async () => {
		const { svc } = makeService()
		await expect(
			svc.adminListWaiveRequests({ monthKey: "11-2026", limit: 25, offset: 0 })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
	})
})

describe("PostpaidService invoice export", () => {
	const ctx = { userId: "enp-1", activeSubOrgId: "ws-1" } as never

	function queueInvoiceQueries(
		overrides: Record<string, unknown> = {
			status: "issued",
			subtotalPhp: 200,
			vatPhp: 24,
			amountPhp: 224,
		}
	) {
		results.push(
			[statement(overrides)],
			[
				{
					id: "led-1",
					createdAt: new Date("2026-09-15T02:00:00Z"),
					entryType: "session_charge",
					amountTokens: -2,
					postpaidTokens: 2,
					appointmentId: "apt-1",
					appointmentTitle: "Deed of Sale",
					appointmentScheduledAt: new Date("2026-09-15T01:00:00Z"),
					clientName: "Juan Dela Cruz",
				},
			],
			[{ name: "Atty. Cruz", email: "enp@test.ph" }],
			[{ name: "Cruz Notary", kind: "firm" }]
		)
	}

	it("exports an invoice CSV with header and VAT totals", async () => {
		const { svc } = makeService()
		queueInvoiceQueries()

		const result = await svc.exportStatementCsv(ctx, "st-1")
		expect(result.filename).toBe("qlegal-postpaid-invoice-2026-09.csv")
		expect(result.csv).toContain("postpaid Qredit invoice")
		expect(result.csv).toContain("Bill to,Atty. Cruz")
		expect(result.csv).toContain("Invoice #,INV-1")
		expect(result.csv).toContain("VAT (12%)")
		expect(result.csv).toContain("224")
	})

	it("exports a non-empty invoice PDF", async () => {
		const { svc } = makeService()
		queueInvoiceQueries()

		const result = await svc.exportStatementPdf(ctx, "st-1")
		expect(result.filename).toBe("qlegal-postpaid-invoice-2026-09.pdf")
		expect(result.pdfBase64.length).toBeGreaterThan(100)
		expect(Buffer.from(result.pdfBase64, "base64").subarray(0, 4).toString("ascii")).toBe("%PDF")
	})

	it("repairs open legacy net-only statements to include 12% VAT before export", async () => {
		const { svc } = makeService()
		results.push(
			[
				statement({
					status: "issued",
					usageTokens: 2,
					subtotalPhp: 100,
					vatPhp: 0,
					amountPhp: 100,
				}),
			],
			[
				statement({
					status: "issued",
					usageTokens: 2,
					subtotalPhp: 100,
					vatPhp: 12,
					amountPhp: 112,
				}),
			],
			[
				{
					id: "led-1",
					createdAt: new Date("2026-09-15T02:00:00Z"),
					entryType: "session_charge",
					amountTokens: -2,
					postpaidTokens: 2,
					appointmentId: "apt-1",
					appointmentTitle: "Deed of Sale",
					appointmentScheduledAt: new Date("2026-09-15T01:00:00Z"),
					clientName: "Juan Dela Cruz",
				},
			],
			[{ name: "Atty. Cruz", email: "enp@test.ph" }],
			[{ name: "Cruz Notary", kind: "firm" }]
		)

		const result = await svc.exportStatementCsv(ctx, "st-1")
		expect(calls.some(c => c.op === "update")).toBe(true)
		expect(calls.find(c => c.op === "update")?.args[0]).toMatchObject({
			subtotalPhp: 100,
			vatPhp: 12,
			amountPhp: 112,
		})
		expect(result.csv).toContain("VAT (12%),12")
		expect(result.csv).toContain("TOTAL (2 Qredits),112")
	})

	it("repairs incomplete backfill (subtotal/vat 0, amount = net) before export", async () => {
		const { svc } = makeService()
		results.push(
			[
				statement({
					status: "issued",
					usageTokens: 45,
					subtotalPhp: 0,
					vatPhp: 0,
					amountPhp: 2250,
				}),
			],
			[
				statement({
					status: "issued",
					usageTokens: 45,
					subtotalPhp: 2250,
					vatPhp: 270,
					amountPhp: 2520,
				}),
			],
			[
				{
					id: "led-1",
					createdAt: new Date("2026-10-30T10:00:00Z"),
					entryType: "session_charge",
					amountTokens: -45,
					postpaidTokens: 45,
					appointmentId: "apt-1",
					appointmentTitle: "Affidavit of Loss",
					appointmentScheduledAt: new Date("2026-10-30T09:00:00Z"),
					clientName: "Leslie Pasay Sales",
				},
			],
			[{ name: "Atty. Valendez", email: "enp@test.ph" }],
			[{ name: "Valendez Notary", kind: "firm" }]
		)

		const result = await svc.exportStatementCsv(ctx, "st-1")
		expect(calls.some(c => c.op === "update")).toBe(true)
		expect(calls.find(c => c.op === "update")?.args[0]).toMatchObject({
			subtotalPhp: 2250,
			vatPhp: 270,
			amountPhp: 2520,
		})
		expect(result.csv).toContain("Subtotal,2250")
		expect(result.csv).toContain("VAT (12%),270")
		expect(result.csv).toContain("TOTAL (45 Qredits),2520")
	})

	it("does not rewrite settled legacy statements during export", async () => {
		const { svc } = makeService()
		results.push(
			[
				statement({
					status: "settled",
					usageTokens: 2,
					subtotalPhp: 100,
					vatPhp: 0,
					amountPhp: 100,
				}),
			],
			[
				{
					id: "led-1",
					createdAt: new Date("2026-09-15T02:00:00Z"),
					entryType: "session_charge",
					amountTokens: -2,
					postpaidTokens: 2,
					appointmentId: null,
					appointmentTitle: null,
					appointmentScheduledAt: null,
					clientName: null,
				},
			],
			[{ name: "Atty. Cruz", email: "enp@test.ph" }],
			[{ name: "Personal", kind: "personal" }]
		)

		const result = await svc.exportStatementCsv(ctx, "st-1")
		expect(calls.some(c => c.op === "update")).toBe(false)
		expect(result.csv).toContain("VAT (12%),0")
		expect(result.csv).toContain("TOTAL (2 Qredits),100")
	})
})

describe("PostpaidService admin decisions: CAS and audit (T-008 §3.3)", () => {
	function conflictStatus(e: unknown): unknown {
		expect(e).toBeInstanceOf(ORPCError)
		expect((e as ORPCError<string, unknown>).code).toBe("CONFLICT")
		return ((e as ORPCError<string, { currentStatus: string }>).data as { currentStatus: string })
			.currentStatus
	}

	it("refuses to re-mark a paid statement with CONFLICT { currentStatus: paid }", async () => {
		const { svc } = makeService()
		results.push([statement({ status: "paid" })])
		const e = await svc
			.adminMarkStatementPaid("st-1", "ops-1", undefined, { expectedStatus: "paid" })
			.catch((err: unknown) => err)
		expect(conflictStatus(e)).toBe("paid")
		expect(calls.some(c => c.op === "update" || c.op === "insert")).toBe(false)
	})

	it("returns CONFLICT when the statement changed since the admin loaded it", async () => {
		const { svc } = makeService()
		results.push([statement({ status: "void" })])
		const e = await svc
			.adminMarkStatementPaid("st-1", "ops-1", undefined, { expectedStatus: "issued" })
			.catch((err: unknown) => err)
		expect(conflictStatus(e)).toBe("void")
		expect(calls.some(c => c.op === "insert")).toBe(false)
	})

	it("writes the marked-paid audit (actor role, before/after, note) in the same transaction", async () => {
		const { svc } = makeService()
		const issued = statement({ status: "issued", amountPaidPhp: 0, paidAt: null })
		const paid = statement({ status: "paid", amountPaidPhp: 200 })
		results.push([issued], [paid], [], [])
		// Later settlement reads are out of scope here; only the transaction's writes matter.
		await svc
			.adminMarkStatementPaid("st-1", "ops-1", " Paid at branch ", {
				expectedStatus: "issued",
				actorRole: "maxwell",
			})
			.catch(() => undefined)
		const insert = calls.find(c => c.op === "insert")
		expect(insert?.args[0]).toMatchObject({
			actorUserId: "ops-1",
			eventType: "postpaid_statement_marked_paid",
			targetTable: "postpaid_statements",
			targetId: "st-1",
			payload: {
				actorRole: "maxwell",
				before: { status: "issued", amountPaidPhp: 0, paidAt: null },
				after: { status: "paid", amountPaidPhp: 200 },
				note: "Paid at branch",
			},
		})
	})

	it("approve on an already-decided request is CONFLICT { currentStatus }", async () => {
		const { svc } = makeService()
		results.push([waiveRequest({ status: "rejected" })])
		const e = await svc
			.adminApproveWaiveRequest({
				requestId: "wr-1",
				reason: "Looks fine",
				actorUserId: "ops-1",
				expectedStatus: "pending",
			})
			.catch((err: unknown) => err)
		expect(conflictStatus(e)).toBe("rejected")
	})

	it("approve writes the waive-approved audit with actor role and before/after", async () => {
		const { svc } = makeService()
		results.push(
			[waiveRequest()],
			[ledgerDebit()],
			[{ scheduledAt: new Date("2026-11-10T00:00:00Z") }], // appointment billableAt
			[], // ledger postpaid -> 0
			[{ unbilled: 5 }],
			[],
			[waiveRequest({ status: "approved", decidedByUserId: "ops-1", approvedReason: "Looks fine" })],
			[], // audit insert
			personalWorkspaceInfo(),
			[{ id: "overdue-keep" }],
			[]
		)
		await svc.adminApproveWaiveRequest({
			requestId: "wr-1",
			reason: "Looks fine",
			actorUserId: "ops-1",
			actorRole: "maxwell",
			expectedStatus: "pending",
		})
		expect(calls.find(c => c.op === "insert")?.args[0]).toMatchObject({
			actorUserId: "ops-1",
			eventType: "postpaid_waive_request_approved",
			targetId: "wr-1",
			payload: {
				actorRole: "maxwell",
				before: { status: "pending", requestedTokens: 2 },
				after: { status: "approved", requestedTokens: 2 },
				reason: "Looks fine",
			},
		})
	})

	it("reject on an already-decided request is CONFLICT { currentStatus }", async () => {
		const { svc, email } = makeService()
		results.push([], [{ status: "approved" }])
		const e = await svc
			.adminRejectWaiveRequest({
				requestId: "wr-1",
				reason: "Late",
				actorUserId: "ops-1",
				expectedStatus: "pending",
			})
			.catch((err: unknown) => err)
		expect(conflictStatus(e)).toBe("approved")
		expect(calls.some(c => c.op === "insert")).toBe(false)
		expect(email.sendTransactional).not.toHaveBeenCalled()
	})

	it("reject writes the waive-rejected audit with the trimmed reason", async () => {
		const { svc } = makeService()
		results.push([waiveRequest({ status: "rejected", rejectedReason: "Late" })], [], [])
		await svc.adminRejectWaiveRequest({
			requestId: "wr-1",
			reason: " Late ",
			actorUserId: "ops-1",
			actorRole: "accounting",
			expectedStatus: "pending",
		})
		expect(calls.find(c => c.op === "insert")?.args[0]).toMatchObject({
			eventType: "postpaid_waive_request_rejected",
			payload: {
				actorRole: "accounting",
				before: { status: "pending" },
				after: { status: "rejected" },
				reason: "Late",
			},
		})
	})
})
