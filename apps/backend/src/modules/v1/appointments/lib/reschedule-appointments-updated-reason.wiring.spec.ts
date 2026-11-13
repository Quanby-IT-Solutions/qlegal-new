import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ENP reschedule emits appointments:updated with reason rescheduled", () => {
	const source = readFileSync(join(__dirname, "..", "appointments.service.ts"), "utf8")

	function methodSource(name: string): string {
		const start = source.indexOf(`async ${name}(`)
		expect(start).toBeGreaterThanOrEqual(0)
		const next = source.indexOf("\n\tasync ", start + 1)
		return source.slice(start, next === -1 ? undefined : next)
	}

	it("IEN signer reschedule tags the client and ENP emit with reason rescheduled", () => {
		const body = methodSource("rescheduleIenSignerSlots")
		expect(body).toContain('reason: "rescheduled" as const')
		expect(body).toContain(
			'this.events.emitToUser(row.clientUserId, "appointments:updated", payload)'
		)
	})

	it("REN signer reschedule tags only the parent appointment emit", () => {
		const body = methodSource("rescheduleRenSignerSlots")
		expect(body).toContain('...(id === appointmentId ? { reason: "rescheduled" as const } : {})')
		expect(body).toContain(
			'this.events.emitToUser(row.clientUserId, "appointments:updated", payload)'
		)
	})

	it("consultation reschedule includes reason rescheduled", () => {
		const body = methodSource("rescheduleConsultation")
		expect(body).toContain(
			'const payload = { appointmentId, status: nextStatus, reason: "rescheduled" as const }'
		)
	})
})
