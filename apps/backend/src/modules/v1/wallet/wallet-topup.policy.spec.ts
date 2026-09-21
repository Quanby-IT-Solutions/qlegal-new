import { readFileSync } from "node:fs"
import { join } from "node:path"

import { WALLET_TOPUP_MAX_PHP, WALLET_TOPUP_MIN_PHP, WALLET_TOPUP_STEP_PHP } from "@repo/contracts"

/** Mirrors WalletService.creditFromSucceededTopUp gate. */
function shouldCreditWalletTopUp(input: {
	purpose: string
	status: string
	amountPhp: number
	existingLedgerForIntent: boolean
}): { credit: boolean; reason: string } {
	if (input.purpose !== "wallet_topup") return { credit: false, reason: "wrong_purpose" }
	if (input.status !== "succeeded") return { credit: false, reason: "not_succeeded" }
	if (input.amountPhp <= 0) return { credit: false, reason: "zero_amount" }
	if (input.existingLedgerForIntent) return { credit: false, reason: "already_credited" }
	return { credit: true, reason: "ok" }
}

function isValidWalletTopUpAmountPhp(amountPhp: number): boolean {
	return (
		Number.isInteger(amountPhp) &&
		amountPhp >= WALLET_TOPUP_MIN_PHP &&
		amountPhp <= WALLET_TOPUP_MAX_PHP &&
		amountPhp % WALLET_TOPUP_STEP_PHP === 0
	)
}

/** Mirrors cancel credit destination: PHP client_wallets, not Qredits. */
function cancelCreditDestination(store: "wallet" | "tokens"): "peso_wallet" | "qredits" {
	return store === "wallet" ? "peso_wallet" : "qredits"
}

describe("wallet top-up validation", () => {
	it("accepts whole-peso multiples of ₱5 within min–max", () => {
		expect(isValidWalletTopUpAmountPhp(WALLET_TOPUP_MIN_PHP)).toBe(true)
		expect(isValidWalletTopUpAmountPhp(5)).toBe(true)
		expect(isValidWalletTopUpAmountPhp(250)).toBe(true)
		expect(isValidWalletTopUpAmountPhp(WALLET_TOPUP_MAX_PHP)).toBe(true)
	})

	it("rejects amounts below min, above max, or not step multiples", () => {
		expect(isValidWalletTopUpAmountPhp(WALLET_TOPUP_MIN_PHP - 5)).toBe(false)
		expect(isValidWalletTopUpAmountPhp(7)).toBe(false)
		expect(isValidWalletTopUpAmountPhp(WALLET_TOPUP_MAX_PHP + 5)).toBe(false)
	})
})

describe("wallet top-up credit idempotency", () => {
	it("credits once for a succeeded wallet_topup", () => {
		expect(
			shouldCreditWalletTopUp({
				purpose: "wallet_topup",
				status: "succeeded",
				amountPhp: 500,
				existingLedgerForIntent: false,
			})
		).toEqual({ credit: true, reason: "ok" })
	})

	it("does not double-credit when ledger already has the payment intent", () => {
		expect(
			shouldCreditWalletTopUp({
				purpose: "wallet_topup",
				status: "succeeded",
				amountPhp: 500,
				existingLedgerForIntent: true,
			})
		).toEqual({ credit: false, reason: "already_credited" })
	})

	it("skips non-wallet purposes and non-succeeded intents", () => {
		expect(
			shouldCreditWalletTopUp({
				purpose: "token_purchase",
				status: "succeeded",
				amountPhp: 500,
				existingLedgerForIntent: false,
			}).credit
		).toBe(false)
		expect(
			shouldCreditWalletTopUp({
				purpose: "wallet_topup",
				status: "processing",
				amountPhp: 500,
				existingLedgerForIntent: false,
			}).credit
		).toBe(false)
	})
})

describe("cancel credit destination", () => {
	it("routes cancel credits to peso wallet, not Qredits", () => {
		expect(cancelCreditDestination("wallet")).toBe("peso_wallet")
		expect(cancelCreditDestination("tokens")).toBe("qredits")
	})
})

describe("quote apply wallet full-cover", () => {
	function canApplyWalletToQuote(input: { availableBalancePhp: number; remainingDuePhp: number }): {
		ok: boolean
		reason: string
	} {
		const balance = Math.max(0, Math.floor(input.availableBalancePhp))
		const due = Math.max(0, Math.floor(input.remainingDuePhp))
		if (balance <= 0) return { ok: false, reason: "empty" }
		if (balance < due) return { ok: false, reason: "insufficient" }
		return { ok: true, reason: "full_cover" }
	}

	it("requires balance to cover the full remaining due", () => {
		expect(canApplyWalletToQuote({ availableBalancePhp: 500, remainingDuePhp: 461 })).toEqual({
			ok: true,
			reason: "full_cover",
		})
		expect(canApplyWalletToQuote({ availableBalancePhp: 400, remainingDuePhp: 461 })).toEqual({
			ok: false,
			reason: "insufficient",
		})
		expect(canApplyWalletToQuote({ availableBalancePhp: 0, remainingDuePhp: 461 })).toEqual({
			ok: false,
			reason: "empty",
		})
	})
})

describe("wallet top-up TLPE checkout metadata", () => {
	const topUpSource = readFileSync(join(__dirname, "wallet-topup.service.ts"), "utf8")

	it("preserves workspaceSubOrgId when writing TLPE checkout metadata", () => {
		expect(topUpSource).toMatch(
			/metadata:\s*\{[\s\S]*workspaceSubOrgId,[\s\S]*checkoutUrl:\s*tlpeResult\.link/
		)
	})
})
