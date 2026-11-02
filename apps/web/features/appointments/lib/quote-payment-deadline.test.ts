import { describe, expect, it } from "vitest"

import {
	formatQuotePaymentCountdown,
	formatQuotePaymentWindow,
	quoteRequiresClientPayment,
} from "@repo/contracts"

import { quoteDeadlineMinutes } from "./quote-payment-deadline"

describe("quote payment deadline", () => {
	it("formats windows and remaining time as hh:mm:ss", () => {
		expect(formatQuotePaymentWindow(30)).toBe("30 minutes")
		expect(formatQuotePaymentWindow(60)).toBe("1 hour")
		expect(formatQuotePaymentWindow(24 * 60)).toBe("1 day")
		expect(formatQuotePaymentCountdown(45)).toBe("00:00:45")
		expect(formatQuotePaymentCountdown(3_660)).toBe("01:01:00")
		expect(formatQuotePaymentCountdown(90_000)).toBe("25:00:00")
	})

	it("accepts 15 minutes through 7 days and rejects anything outside", () => {
		expect(quoteDeadlineMinutes(15, "minutes")).toBe(15)
		expect(quoteDeadlineMinutes(2, "hours")).toBe(120)
		expect(quoteDeadlineMinutes(3, "days")).toBe(3 * 24 * 60)
		expect(quoteDeadlineMinutes(14, "minutes")).toBeNull()
		expect(quoteDeadlineMinutes(8, "days")).toBeNull()
		expect(quoteDeadlineMinutes(1.5, "hours")).toBeNull()
	})

	it("skips deadlines for waived, retainer, and zero platform quotes", () => {
		expect(
			quoteRequiresClientPayment({ quotePaymentChannel: "altpaynet", quoteTotalPhp: 1500 })
		).toBe(true)
		expect(quoteRequiresClientPayment({ quotePaymentChannel: "cash", quoteTotalPhp: 500 })).toBe(
			true
		)
		expect(quoteRequiresClientPayment({ quotePaymentChannel: "waived", quoteTotalPhp: 0 })).toBe(
			false
		)
		expect(
			quoteRequiresClientPayment({ quotePaymentChannel: "billing_arrangement", quoteTotalPhp: 0 })
		).toBe(false)
		expect(
			quoteRequiresClientPayment({
				quotePaymentChannel: "altpaynet",
				quoteExternalPaidFeePhp: 800,
				quoteTotalPhp: 0,
			})
		).toBe(false)
		expect(quoteRequiresClientPayment({ quotePaymentChannel: "altpaynet", quoteTotalPhp: 0 })).toBe(
			false
		)
	})
})
