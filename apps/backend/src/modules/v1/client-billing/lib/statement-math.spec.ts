import {
	billingIneligibleReason,
	deriveStatementStatus,
	outstandingPhp,
	shouldIssueStatement,
	statementBalancePhp,
	sumChargesPhp,
} from "./statement-math"

describe("statementBalancePhp", () => {
	it("subtracts payments from total due", () => {
		expect(statementBalancePhp({ totalDuePhp: 1500, paymentsPhp: 500 })).toBe(1000)
	})

	it("never goes below zero on overpayment", () => {
		expect(statementBalancePhp({ totalDuePhp: 1000, paymentsPhp: 1200 })).toBe(0)
	})
})

describe("sumChargesPhp", () => {
	it("nets credits against charges", () => {
		expect(sumChargesPhp([{ amountPhp: 1000 }, { amountPhp: 500 }, { amountPhp: -200 }])).toBe(1300)
	})

	it("is zero for no charges", () => {
		expect(sumChargesPhp([])).toBe(0)
	})
})

describe("deriveStatementStatus", () => {
	const dueAt = new Date("2026-11-01T00:00:00Z")
	const before = new Date("2026-10-15T00:00:00Z")
	const after = new Date("2026-11-02T00:00:00Z")

	it("keeps void terminal", () => {
		expect(
			deriveStatementStatus({
				current: "void",
				totalDuePhp: 1000,
				paymentsPhp: 1000,
				dueAt,
				now: before,
			})
		).toBe("void")
	})

	it("is paid once the balance is zero, even past due", () => {
		expect(
			deriveStatementStatus({
				current: "overdue",
				totalDuePhp: 1000,
				paymentsPhp: 1000,
				dueAt,
				now: after,
			})
		).toBe("paid")
	})

	it("is overdue when unpaid past the due date", () => {
		expect(
			deriveStatementStatus({
				current: "partially_paid",
				totalDuePhp: 1000,
				paymentsPhp: 300,
				dueAt,
				now: after,
			})
		).toBe("overdue")
	})

	it("is partially_paid before the due date with some payment", () => {
		expect(
			deriveStatementStatus({
				current: "issued",
				totalDuePhp: 1000,
				paymentsPhp: 300,
				dueAt,
				now: before,
			})
		).toBe("partially_paid")
	})

	it("is issued before the due date with no payment", () => {
		expect(
			deriveStatementStatus({
				current: "issued",
				totalDuePhp: 1000,
				paymentsPhp: 0,
				dueAt,
				now: before,
			})
		).toBe("issued")
	})
})

describe("shouldIssueStatement", () => {
	it("issues for positive net charges", () => {
		expect(shouldIssueStatement(500, 2)).toBe(true)
	})

	it("keeps net credits and empty periods unbilled", () => {
		expect(shouldIssueStatement(-100, 1)).toBe(false)
		expect(shouldIssueStatement(0, 2)).toBe(false)
		expect(shouldIssueStatement(0, 0)).toBe(false)
	})
})

describe("outstandingPhp", () => {
	it("adds unbilled charges to open statement balances, skipping void", () => {
		expect(
			outstandingPhp(400, [
				{ status: "issued", totalDuePhp: 1000, paymentsPhp: 0 },
				{ status: "partially_paid", totalDuePhp: 800, paymentsPhp: 300 },
				{ status: "paid", totalDuePhp: 500, paymentsPhp: 500 },
				{ status: "void", totalDuePhp: 9999, paymentsPhp: 0 },
			])
		).toBe(1900)
	})

	it("does not let unbilled credits reduce what is owed on statements", () => {
		expect(outstandingPhp(-300, [{ status: "issued", totalDuePhp: 1000, paymentsPhp: 0 }])).toBe(
			1000
		)
	})
})

describe("billingIneligibleReason", () => {
	const active = { status: "active" as const, creditLimitPhp: null }

	it("requires an account", () => {
		expect(
			billingIneligibleReason({
				account: null,
				hasOverdueStatement: false,
				outstandingPhp: 0,
				additionalPhp: 100,
			})
		).toBe("no_account")
	})

	it("rejects closed and suspended accounts", () => {
		expect(
			billingIneligibleReason({
				account: { status: "closed", creditLimitPhp: null },
				hasOverdueStatement: false,
				outstandingPhp: 0,
				additionalPhp: 100,
			})
		).toBe("closed")
		expect(
			billingIneligibleReason({
				account: { status: "suspended", creditLimitPhp: null },
				hasOverdueStatement: false,
				outstandingPhp: 0,
				additionalPhp: 100,
			})
		).toBe("suspended")
	})

	it("rejects clients with an overdue statement", () => {
		expect(
			billingIneligibleReason({
				account: active,
				hasOverdueStatement: true,
				outstandingPhp: 0,
				additionalPhp: 100,
			})
		).toBe("overdue")
	})

	it("rejects quotes that would exceed the credit limit", () => {
		expect(
			billingIneligibleReason({
				account: { status: "active", creditLimitPhp: 5000 },
				hasOverdueStatement: false,
				outstandingPhp: 4500,
				additionalPhp: 600,
			})
		).toBe("over_limit")
	})

	it("allows quotes that land exactly on the credit limit", () => {
		expect(
			billingIneligibleReason({
				account: { status: "active", creditLimitPhp: 5000 },
				hasOverdueStatement: false,
				outstandingPhp: 4500,
				additionalPhp: 500,
			})
		).toBeNull()
	})

	it("allows any amount without a credit limit", () => {
		expect(
			billingIneligibleReason({
				account: active,
				hasOverdueStatement: false,
				outstandingPhp: 1_000_000,
				additionalPhp: 50_000,
			})
		).toBeNull()
	})
})
