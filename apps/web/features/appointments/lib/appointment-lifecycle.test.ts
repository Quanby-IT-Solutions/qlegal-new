import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import { getAppointmentNextAction, getAppointmentStatusSummary } from "./appointment-lifecycle"

function appointment(overrides: Partial<Appointment> = {}): Appointment {
	return {
		id: "apt_123",
		status: "confirmed",
		confirmedAt: "2026-09-08T03:00:00.000Z",
		declineReason: null,
		quoteTotalPhp: 1500,
		quoteNotes: "Please review the quote.",
		canRejoin: false,
		...overrides,
	} as Appointment
}

describe("appointment lifecycle", () => {
	it("uses the appointment status summary for confirmed appointments", () => {
		expect(getAppointmentStatusSummary(appointment())).toEqual({
			title: "Appointment confirmed",
			description: "On Sep 8, 2026 · 11:00 AM.",
			quoteTotalPhp: null,
			quoteNotes: null,
		})
	})

	it("names the ENP's next signing and sealing step for a verified IEN client turn", () => {
		expect(
			getAppointmentStatusSummary(appointment({ status: "in_session" }), {
				verifiedIenEnpTurn: true,
			})
		).toMatchObject({
			title: "Session in progress",
			description: "You have signed. Your ENP is next to sign and seal the document.",
		})
	})

	it("uses the cancellation reason and terminal copy for cancelled appointments", () => {
		expect(
			getAppointmentStatusSummary(
				appointment({ status: "cancelled", declineReason: "Personal emergency" })
			)
		).toEqual({
			title: "Appointment cancelled",
			description: "Personal emergency",
			quoteTotalPhp: null,
			quoteNotes: null,
		})
		expect(
			getAppointmentNextAction({
				appointment: appointment({ status: "cancelled" }),
				viewer: "enp",
				isAssignedEnp: true,
			})
		).toBe("No further action is available.")
	})

	it("keeps meeting next actions role-aware for a confirmed appointment", () => {
		const confirmed = appointment()
		expect(
			getAppointmentNextAction({
				appointment: confirmed,
				viewer: "enp",
				isAssignedEnp: true,
			})
		).toBe("Start the live notarial session.")
		expect(
			getAppointmentNextAction({
				appointment: confirmed,
				viewer: "client",
				isAssignedEnp: false,
			})
		).toBe(
			"Start the live session when the schedule window opens, or join if the notary already started."
		)
	})
})
