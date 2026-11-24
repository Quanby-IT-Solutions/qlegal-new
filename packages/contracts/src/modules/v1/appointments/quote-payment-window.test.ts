import { describe, expect, it } from "vitest"

import {
	formatQuotePaymentCountdown,
	formatQuotePaymentWindow,
	QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES,
	QUOTE_PAYMENT_WINDOW_MINUTES,
	QUOTE_PAYMENT_WINDOW_MS,
	quotePaymentExpiresAt,
} from "./appointments.schema.js"

describe("quote payment window", () => {
	it("gives a newly sent quote 24 hours to pay", () => {
		expect(QUOTE_PAYMENT_WINDOW_MINUTES).toBe(24 * 60)
		expect(QUOTE_PAYMENT_WINDOW_MS).toBe(24 * 60 * 60 * 1000)
		expect(formatQuotePaymentWindow(QUOTE_PAYMENT_WINDOW_MINUTES)).toBe("1 day")
		const from = new Date("2026-10-29T00:00:00.000Z")
		expect(quotePaymentExpiresAt(from).toISOString()).toBe("2026-10-30T00:00:00.000Z")
	})

	it("offers the 24-hour window once among deadline presets", () => {
		expect(QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES).toEqual([60, QUOTE_PAYMENT_WINDOW_MINUTES])
		expect(new Set(QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES).size).toBe(
			QUOTE_PAYMENT_DEADLINE_PRESETS_MINUTES.length
		)
	})

	it("formats a day of remaining time as hh:mm:ss", () => {
		expect(formatQuotePaymentCountdown(24 * 60 * 60)).toBe("24:00:00")
		expect(formatQuotePaymentCountdown(23 * 60 * 60 + 59 * 60 + 59)).toBe("23:59:59")
		expect(formatQuotePaymentCountdown(90 * 60)).toBe("01:30:00")
		expect(formatQuotePaymentCountdown(45)).toBe("00:00:45")
		expect(formatQuotePaymentCountdown(0)).toBe("00:00:00")
	})
})
