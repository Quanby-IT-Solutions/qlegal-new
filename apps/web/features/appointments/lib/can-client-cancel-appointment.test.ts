import { describe, expect, it } from "vitest"

import { canClientCancelAppointment } from "./can-client-cancel-appointment"

describe("canClientCancelAppointment", () => {
	it("allows pending, quote_sent, and confirmed", () => {
		expect(canClientCancelAppointment("pending")).toBe(true)
		expect(canClientCancelAppointment("quote_sent")).toBe(true)
		expect(canClientCancelAppointment("confirmed")).toBe(true)
	})

	it("allows in_session only for remote and hybrid REN sessions", () => {
		expect(canClientCancelAppointment("in_session")).toBe(false)
		expect(canClientCancelAppointment("in_session", "in_person")).toBe(false)
		expect(canClientCancelAppointment("in_session", "remote")).toBe(true)
		expect(canClientCancelAppointment("in_session", "hybrid")).toBe(true)
	})

	it("blocks ended, declined, and cancelled", () => {
		expect(canClientCancelAppointment("ended")).toBe(false)
		expect(canClientCancelAppointment("declined")).toBe(false)
		expect(canClientCancelAppointment("cancelled")).toBe(false)
	})
})
