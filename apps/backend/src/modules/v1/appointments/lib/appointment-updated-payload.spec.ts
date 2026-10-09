import { readFileSync } from "node:fs"
import { join } from "node:path"

import { buildAppointmentUpdatedPayload } from "./appointment-updated-payload"

describe("buildAppointmentUpdatedPayload", () => {
	it.each(["client", "enp", "system"] as const)("carries cancelledBy=%s on a cancel", actor => {
		expect(
			buildAppointmentUpdatedPayload({
				appointmentId: "a1",
				status: "cancelled",
				cancelledBy: actor,
			})
		).toEqual({ appointmentId: "a1", status: "cancelled", cancelledBy: actor })
	})

	it("falls back to system when a cancelled row has no recorded actor", () => {
		expect(
			buildAppointmentUpdatedPayload({
				appointmentId: "a1",
				status: "cancelled",
				cancelledBy: null,
			})
		).toEqual({ appointmentId: "a1", status: "cancelled", cancelledBy: "system" })
	})

	it("omits cancelledBy for non-cancelled statuses", () => {
		expect(
			buildAppointmentUpdatedPayload({
				appointmentId: "a1",
				status: "confirmed",
				cancelledBy: "enp",
			})
		).toEqual({ appointmentId: "a1", status: "confirmed" })
	})
})

describe("appointments.service cancel emits", () => {
	const source = readFileSync(join(__dirname, "..", "appointments.service.ts"), "utf8")

	it("builds every cancelled payload through buildAppointmentUpdatedPayload", () => {
		expect(source).not.toMatch(/status: "cancelled" as const/)
		expect(source.match(/buildAppointmentUpdatedPayload\(/g)?.length).toBeGreaterThanOrEqual(5)
	})

	it("sets the actor on the client/ENP cancel, ENP status route and secretary close", () => {
		const finalize = source.slice(source.indexOf("private async finalizeCancellation("))
		expect(finalize).toMatch(/status: "cancelled",\s*cancelledBy,/)
		expect(source).toMatch(/This endpoint only lets the ENP cancel\.[\s\S]{0,40}cancelledBy: "enp"/)
		expect(source).toMatch(
			/cancelledBy: "enp",\s*\}\)\s*this\.events\.emitToUser\(appointment\.clientUserId/
		)
	})
})
