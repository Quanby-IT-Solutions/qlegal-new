import { isAppointmentTerminalForIenResume } from "./ien-session-cancel-guards"

describe("isAppointmentTerminalForIenResume", () => {
	it("blocks cancelled and declined appointments", () => {
		expect(isAppointmentTerminalForIenResume("cancelled")).toBe(true)
		expect(isAppointmentTerminalForIenResume("declined")).toBe(true)
	})

	it("allows active IEN statuses", () => {
		expect(isAppointmentTerminalForIenResume("confirmed")).toBe(false)
		expect(isAppointmentTerminalForIenResume("in_session")).toBe(false)
		expect(isAppointmentTerminalForIenResume("pending")).toBe(false)
		expect(isAppointmentTerminalForIenResume(null)).toBe(false)
	})
})
