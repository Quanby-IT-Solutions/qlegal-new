import { evaluatePostpaidWaiveEligibility } from "./postpaid-waive-eligibility"

describe("evaluatePostpaidWaiveEligibility", () => {
	const base = {
		ownsLedger: true,
		postpaidTokens: 2,
		postpaidStatementId: null as string | null,
		statementStatus: null as null,
		statementAmountPaidPhp: 0,
		waiveStatus: null as null,
	}

	it("allows unbilled postpaid rows", () => {
		expect(evaluatePostpaidWaiveEligibility(base)).toEqual({
			canRequestWaive: true,
			blockReason: null,
		})
	})

	it("allows unpaid issued/overdue statement rows", () => {
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "issued",
				statementAmountPaidPhp: 0,
			})
		).toMatchObject({ canRequestWaive: true })
	})

	it("blocks free-only rows", () => {
		expect(
			evaluatePostpaidWaiveEligibility({ ...base, postpaidTokens: 0 })
		).toMatchObject({ canRequestWaive: false })
	})

	it("blocks pending or approved waive", () => {
		expect(
			evaluatePostpaidWaiveEligibility({ ...base, waiveStatus: "pending" })
		).toMatchObject({ canRequestWaive: false })
		expect(
			evaluatePostpaidWaiveEligibility({ ...base, waiveStatus: "approved" })
		).toMatchObject({ canRequestWaive: false })
	})

	it("allows a new request after rejection", () => {
		expect(
			evaluatePostpaidWaiveEligibility({ ...base, waiveStatus: "rejected" })
		).toMatchObject({ canRequestWaive: true })
	})

	it("blocks paid/settled/void statements and partial payments", () => {
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "paid",
			})
		).toMatchObject({ canRequestWaive: false })
		expect(
			evaluatePostpaidWaiveEligibility({
				...base,
				postpaidStatementId: "st-1",
				statementStatus: "issued",
				statementAmountPaidPhp: 50,
			})
		).toMatchObject({ canRequestWaive: false })
	})

	it("blocks other wallets", () => {
		expect(
			evaluatePostpaidWaiveEligibility({ ...base, ownsLedger: false })
		).toMatchObject({ canRequestWaive: false })
	})
})
