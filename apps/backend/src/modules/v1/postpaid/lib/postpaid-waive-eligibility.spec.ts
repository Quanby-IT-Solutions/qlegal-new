import { evaluatePostpaidWaiveEligibility } from "./postpaid-waive-eligibility"

describe("evaluatePostpaidWaiveEligibility", () => {
	const now = new Date("2026-12-03T04:00:00.000Z") // Dec 3 Manila morning
	const currentMonthBillableAt = new Date("2026-12-02T10:00:00.000Z")
	const priorMonthBillableAt = new Date("2026-11-15T10:00:00.000Z")

	const base = {
		ownsLedger: true,
		postpaidTokens: 2,
		postpaidStatementId: null as string | null,
		statementStatus: null as null,
		statementAmountPaidPhp: 0,
		waiveStatus: null as null,
		billableAt: currentMonthBillableAt,
		now,
	}

	it("allows unbilled postpaid rows in the current Manila month", () => {
		expect(evaluatePostpaidWaiveEligibility(base)).toEqual({
			canRequestWaive: true,
			blockReason: null,
		})
	})

	it("blocks unbilled postpaid rows from a prior Manila month", () => {
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				billableAt: priorMonthBillableAt,
			})
		).toEqual({
			canRequestWaive: false,
			blockReason: "Waive requests are only available for this month's charges.",
		})
	})

	it("allows unpaid issued/overdue statement rows", () => {
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "issued",
				statementAmountPaidPhp: 0,
				billableAt: priorMonthBillableAt,
			})
		).toMatchObject({ canRequestWaive: true })
	})

	it("allows deciding a prior-month unbilled row when the month gate is skipped", () => {
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				billableAt: priorMonthBillableAt,
				requireCurrentMonthUnbilled: false,
			})
		).toMatchObject({ canRequestWaive: true })
	})

	it("blocks free-only rows", () => {
		expect(evaluatePostpaidWaiveEligibility({ ...base, postpaidTokens: 0 })).toMatchObject({
			canRequestWaive: false,
		})
	})

	it("blocks pending or approved waive", () => {
		expect(evaluatePostpaidWaiveEligibility({ ...base, waiveStatus: "pending" })).toMatchObject({
			canRequestWaive: false,
		})
		expect(evaluatePostpaidWaiveEligibility({ ...base, waiveStatus: "approved" })).toMatchObject({
			canRequestWaive: false,
		})
	})

	it("allows a new request after rejection", () => {
		expect(evaluatePostpaidWaiveEligibility({ ...base, waiveStatus: "rejected" })).toMatchObject({
			canRequestWaive: true,
		})
	})

	it("allows paid/settled statements and partial payments; blocks void", () => {
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "paid",
				statementAmountPaidPhp: 1176,
			})
		).toMatchObject({ canRequestWaive: true, blockReason: null })
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "settled",
				statementAmountPaidPhp: 1176,
			})
		).toMatchObject({ canRequestWaive: true, blockReason: null })
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "issued",
				statementAmountPaidPhp: 50,
			})
		).toMatchObject({ canRequestWaive: true, blockReason: null })
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "void",
			})
		).toMatchObject({ canRequestWaive: false })
	})

	it("blocks other wallets", () => {
		expect(evaluatePostpaidWaiveEligibility({ ...base, ownsLedger: false })).toMatchObject({
			canRequestWaive: false,
		})
	})
})
