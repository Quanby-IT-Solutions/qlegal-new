import { canClientCancelAppointment } from "./can-client-cancel-appointment"

describe("canClientCancelAppointment", () => {
	it("allows pending, quote_sent, and confirmed", () => {
		expect(canClientCancelAppointment("pending")).toBe(true)
		expect(canClientCancelAppointment("quote_sent")).toBe(true)
		expect(canClientCancelAppointment("confirmed")).toBe(true)
	})

	it("blocks in_session and later statuses", () => {
		expect(canClientCancelAppointment("in_session")).toBe(false)
		expect(canClientCancelAppointment("ended")).toBe(false)
		expect(canClientCancelAppointment("declined")).toBe(false)
		expect(canClientCancelAppointment("cancelled")).toBe(false)
	})
})
