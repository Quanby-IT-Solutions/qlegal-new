import { describe, expect, it } from "vitest"

import {
	appointmentStatusLabel,
	partitionSecretaryAppointments,
	SECRETARY_ACTIVE_QUICKSIGN_STATUSES,
	SECRETARY_BOOKED_APPOINTMENT_STATUSES,
	SECRETARY_HISTORY_QUICKSIGN_STATUSES,
	SECRETARY_REQUEST_VIEWS,
	secretaryAppointmentsWhenFromParam,
	secretaryRequestsSearchParams,
	secretaryRequestsViewFromSearch,
	secretaryStatusListParam,
} from "./secretary-requests-view"

function params(query: string) {
	return new URLSearchParams(query)
}

describe("secretary requests view", () => {
	it("labels quicksign work as IEN session in the requests tabs", () => {
		expect(SECRETARY_REQUEST_VIEWS.find(view => view.id === "quicksign")?.label).toBe("IEN session")
		expect(SECRETARY_REQUEST_VIEWS.some(view => view.label === "Closed")).toBe(false)
	})

	it("parses and serializes the reassigned view", () => {
		expect(secretaryRequestsViewFromSearch(params("view=reassigned"))).toBe("reassigned")
		expect(
			secretaryRequestsSearchParams({ view: "reassigned", appointmentsWhen: "upcoming" }).toString()
		).toBe("view=reassigned")
	})

	it("defaults to needs quote and keeps quote sent out of appointments", () => {
		expect(secretaryRequestsViewFromSearch(params(""))).toBe("needs_quote")
		expect(secretaryAppointmentsWhenFromParam(null)).toBe("upcoming")
		expect(
			secretaryRequestsSearchParams({
				view: "needs_quote",
				appointmentsWhen: "upcoming",
			}).toString()
		).toBe("")
		expect(
			secretaryRequestsSearchParams({
				view: "quote_sent",
				appointmentsWhen: "upcoming",
			}).toString()
		).toBe("view=quote_sent")
		expect(
			secretaryRequestsSearchParams({
				view: "cancelled",
				appointmentsWhen: "upcoming",
			}).toString()
		).toBe("view=cancelled")
	})

	it("reads flattened view params and older tab URLs", () => {
		expect(secretaryRequestsViewFromSearch(params("view=appointments"))).toBe("appointments")
		expect(secretaryRequestsViewFromSearch(params("view=cancelled"))).toBe("cancelled")
		expect(secretaryRequestsViewFromSearch(params("tab=appointments"))).toBe("appointments")
		expect(secretaryRequestsViewFromSearch(params("tab=uploads&filter=quote_sent"))).toBe(
			"quote_sent"
		)
		expect(secretaryRequestsViewFromSearch(params("tab=quicksign"))).toBe("quicksign")
	})

	it("joins booked appointment statuses for the list filter", () => {
		expect(secretaryStatusListParam(["confirmed", "in_session"])).toBe("confirmed,in_session")
		expect(SECRETARY_BOOKED_APPOINTMENT_STATUSES).toEqual(["confirmed", "in_session"])
		expect(SECRETARY_ACTIVE_QUICKSIGN_STATUSES).toEqual([
			"draft",
			"pending_signatures",
			"partially_signed",
		])
		expect(SECRETARY_HISTORY_QUICKSIGN_STATUSES).toEqual(["completed", "expired", "cancelled"])
	})

	it("hides non-booked rows from booked appointment buckets", () => {
		const partitioned = partitionSecretaryAppointments(
			[
				{ id: "quoted", status: "quote_sent", scheduledAt: "2026-08-20T10:00:00.000Z" },
				{ id: "pending", status: "pending", scheduledAt: "2026-08-20T10:00:00.000Z" },
				{ id: "cancelled", status: "cancelled", scheduledAt: "2026-08-18T10:00:00.000Z" },
				{ id: "declined", status: "declined", scheduledAt: "2026-08-18T10:00:00.000Z" },
				{ id: "soon", status: "confirmed", scheduledAt: "2026-08-20T10:00:00.000Z" },
				{ id: "live", status: "in_session", scheduledAt: "2026-08-19T10:00:00.000Z" },
				{ id: "old", status: "confirmed", scheduledAt: "2026-08-18T10:00:00.000Z" },
				{ id: "done", status: "ended", scheduledAt: "2026-08-17T10:00:00.000Z" },
			],
			Date.parse("2026-08-19T12:00:00.000Z")
		)

		expect(partitioned.upcoming.map(row => row.id)).toEqual(["soon"])
		expect(partitioned.in_session.map(row => row.id)).toEqual(["live"])
		expect(partitioned.past.map(row => row.id)).toEqual(["old"])
	})

	it("labels appointment statuses for the table", () => {
		expect(appointmentStatusLabel("quote_sent")).toBe("Quote sent")
		expect(appointmentStatusLabel("in_session")).toBe("In session")
	})
})
