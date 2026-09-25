import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import { getAppointmentNextAction, getAppointmentStatusSummary } from "./appointment-lifecycle"

// formatAppointmentDate() formats with date-fns' format(), which reads the runner's local
// timezone (no explicit `timeZone` passed) — the expected strings below assume Asia/Manila
// (this app's only real audience), so pin TZ here or this suite fails on any other runner.
let originalTz: string | undefined
beforeAll(() => {
	originalTz = process.env.TZ
	process.env.TZ = "Asia/Manila"
})
afterAll(() => {
	process.env.TZ = originalTz
})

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
			description: "Confirmed Sep 8, 2026 · 11:00 AM.",
			quoteTotalPhp: null,
			quoteNotes: null,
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
