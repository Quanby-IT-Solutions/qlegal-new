import { describe, expect, it } from "vitest"

import { appointmentPathAfterQuoteSent } from "./appointment-path-after-quote-sent"

describe("appointmentPathAfterQuoteSent", () => {
	it("returns the appointment path when a quote appointment exists", () => {
		expect(appointmentPathAfterQuoteSent("apt_123")).toBe("/appointments/apt_123")
	})

	it("returns null when the quote did not create an appointment", () => {
		expect(appointmentPathAfterQuoteSent(null)).toBeNull()
		expect(appointmentPathAfterQuoteSent(undefined)).toBeNull()
		expect(appointmentPathAfterQuoteSent("   ")).toBeNull()
	})
})
