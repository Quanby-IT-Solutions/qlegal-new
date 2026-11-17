import { describe, expect, it } from "vitest"

import {
	clientShouldSeeExtensionCashRejectedNotice,
	EXTENSION_CASH_REJECTED_NOTICE,
} from "./extension-cash-rejection"

describe("clientShouldSeeExtensionCashRejectedNotice", () => {
	it("shows the notice after the ENP rejects cash and the extension is still unpaid", () => {
		expect(
			clientShouldSeeExtensionCashRejectedNotice({
				extensionCashRejected: true,
				extensionPaymentPending: true,
				extensionFeeOwedPhp: 50,
			})
		).toBe(true)
		expect(EXTENSION_CASH_REJECTED_NOTICE).toMatch(/couldn't accept cash/i)
	})

	it("hides the notice once a new method is open or the fee is settled", () => {
		expect(
			clientShouldSeeExtensionCashRejectedNotice({
				extensionCashRejected: false,
				extensionPaymentPending: true,
				extensionFeeOwedPhp: 50,
			})
		).toBe(false)
		expect(
			clientShouldSeeExtensionCashRejectedNotice({
				extensionCashRejected: true,
				extensionPaymentPending: false,
				extensionFeeOwedPhp: 0,
			})
		).toBe(false)
	})
})
