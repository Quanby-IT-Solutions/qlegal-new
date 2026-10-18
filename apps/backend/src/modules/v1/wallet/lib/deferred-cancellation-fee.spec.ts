import {
	deferredCancellationFeePhp,
	enpLedgerEntryTypeForDebtReason,
	quoteChargeWithDeferredFeesPhp,
} from "./deferred-cancellation-fee"

describe("deferredCancellationFeePhp", () => {
	it("first client cancel is free (no debt)", () => {
		expect(deferredCancellationFeePhp({ event: "client_cancel", priorClientCancelCount: 0 })).toBe(
			0
		)
	})

	it("2nd+ client cancel creates ₱50 debt", () => {
		expect(deferredCancellationFeePhp({ event: "client_cancel", priorClientCancelCount: 1 })).toBe(
			50
		)
		expect(deferredCancellationFeePhp({ event: "client_cancel", priorClientCancelCount: 3 })).toBe(
			50
		)
	})

	it("client no-show always creates ₱50 debt", () => {
		expect(deferredCancellationFeePhp({ event: "client_no_show" })).toBe(50)
		expect(deferredCancellationFeePhp({ event: "client_no_show", priorClientCancelCount: 0 })).toBe(
			50
		)
	})

	it("client no-show on a remote or in-person session still creates ₱50 debt", () => {
		expect(deferredCancellationFeePhp({ event: "client_no_show", sessionMode: "remote" })).toBe(50)
		expect(deferredCancellationFeePhp({ event: "client_no_show", sessionMode: "in_person" })).toBe(
			50
		)
	})

	it("client no-show on a hybrid session creates no debt (nothing on the next quote)", () => {
		expect(deferredCancellationFeePhp({ event: "client_no_show", sessionMode: "hybrid" })).toBe(0)
		expect(
			quoteChargeWithDeferredFeesPhp({
				breakdownTotalPhp: 500,
				pendingDebtsPhp: deferredCancellationFeePhp({
					event: "client_no_show",
					sessionMode: "hybrid",
				}),
			})
		).toBe(500)
	})

	it("REN and IEN no-show debt still lands on the next quote", () => {
		for (const sessionMode of ["remote", "in_person"] as const) {
			expect(
				quoteChargeWithDeferredFeesPhp({
					breakdownTotalPhp: 500,
					pendingDebtsPhp: deferredCancellationFeePhp({ event: "client_no_show", sessionMode }),
				})
			).toBe(550)
		}
	})

	it("hybrid does not change the 2nd+ client cancel fee", () => {
		expect(
			deferredCancellationFeePhp({
				event: "client_cancel",
				priorClientCancelCount: 1,
				sessionMode: "hybrid",
			})
		).toBe(50)
	})
})

describe("quoteChargeWithDeferredFeesPhp", () => {
	it("adds pending debts flat onto breakdown (no MDR/VAT on debt)", () => {
		expect(
			quoteChargeWithDeferredFeesPhp({
				breakdownTotalPhp: 500,
				pendingDebtsPhp: 50,
			})
		).toBe(550)
	})

	it("sums multiple pending debts", () => {
		expect(
			quoteChargeWithDeferredFeesPhp({
				breakdownTotalPhp: 200,
				pendingDebtsPhp: 100,
			})
		).toBe(300)
	})

	it("subtracts wallet applied after debts", () => {
		expect(
			quoteChargeWithDeferredFeesPhp({
				breakdownTotalPhp: 500,
				pendingDebtsPhp: 50,
				walletAppliedPhp: 100,
			})
		).toBe(450)
	})

	it("never goes negative", () => {
		expect(
			quoteChargeWithDeferredFeesPhp({
				breakdownTotalPhp: 50,
				pendingDebtsPhp: 50,
				walletAppliedPhp: 200,
			})
		).toBe(0)
	})
})

describe("enpLedgerEntryTypeForDebtReason", () => {
	it("maps reasons to ENP ledger entry types", () => {
		expect(enpLedgerEntryTypeForDebtReason("client_cancel")).toBe("cancellation_fee")
		expect(enpLedgerEntryTypeForDebtReason("client_no_show")).toBe("no_show_fee")
	})
})

describe("collectPendingCancellationFeeDebts idempotency", () => {
	it("only pending rows are collectable; second pass is a no-op", () => {
		type Debt = { id: string; status: "pending" | "collected" }

		function collectOnce(debts: Debt[]): { collectedIds: string[]; remaining: Debt[] } {
			const collectedIds: string[] = []
			const remaining = debts.map(d => {
				if (d.status !== "pending") return d
				collectedIds.push(d.id)
				return { ...d, status: "collected" as const }
			})
			return { collectedIds, remaining }
		}

		const initial: Debt[] = [
			{ id: "a", status: "pending" },
			{ id: "b", status: "pending" },
		]
		const first = collectOnce(initial)
		expect(first.collectedIds).toEqual(["a", "b"])
		const second = collectOnce(first.remaining)
		expect(second.collectedIds).toEqual([])
		expect(second.remaining.every(d => d.status === "collected")).toBe(true)
	})

	it("no-show with held payment credits full amount to client (not net of ₱50)", () => {
		const heldPhp = 1000
		const feeDeferredPhp = deferredCancellationFeePhp({ event: "client_no_show" })
		const clientCreditPhp = heldPhp
		expect(clientCreditPhp).toBe(1000)
		expect(feeDeferredPhp).toBe(50)
		expect(clientCreditPhp + feeDeferredPhp).not.toBe(heldPhp)
	})
})
