import { describe, expect, it } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import {
	appointmentUploaderRequesterOnlyScope,
	bookingClientIsRequesterOnly,
} from "./appointment-requester-only"

const tagged = {
	clientSigningDetails: { mode: "live", parties: [{ partyIndex: 0, requesterOnly: true }, { partyIndex: 1 }] },
}
const signing = {
	clientSigningDetails: { mode: "live", parties: [{ partyIndex: 0 }, { partyIndex: 1 }] },
}

function review(partial: Record<string, unknown>): DocumentReviewRequest {
	return {
		id: "rev-1",
		approvedAppointmentId: null,
		quoteAppointmentId: null,
		childAppointmentIds: [],
		files: [],
		...partial,
	} as unknown as DocumentReviewRequest
}

const appointment = { id: "apt-1", clientId: "client-1" } as Pick<
	Appointment,
	"id" | "clientId"
> & { parentAppointmentId?: string | null }

describe("appointmentUploaderRequesterOnlyScope", () => {
	it("is all when the approved upload tags every document", () => {
		const reviews = [review({ approvedAppointmentId: "apt-1", files: [tagged, tagged] })]
		expect(appointmentUploaderRequesterOnlyScope(reviews, appointment)).toBe("all")
	})

	it("is some when only some documents are tagged (mixed keeps Join REN)", () => {
		const reviews = [review({ approvedAppointmentId: "apt-1", files: [tagged, signing] })]
		expect(appointmentUploaderRequesterOnlyScope(reviews, appointment)).toBe("some")
	})

	it("matches a split REN child meeting through its parent", () => {
		const reviews = [review({ approvedAppointmentId: "apt-parent", files: [tagged] })]
		expect(
			appointmentUploaderRequesterOnlyScope(reviews, {
				...appointment,
				id: "apt-child",
				parentAppointmentId: "apt-parent",
			})
		).toBe("all")
	})

	it("ignores removed documents", () => {
		const reviews = [
			review({
				approvedAppointmentId: "apt-1",
				files: [tagged, { ...signing, removedAt: "2026-12-08" }],
			}),
		]
		expect(appointmentUploaderRequesterOnlyScope(reviews, appointment)).toBe("all")
	})

	it("is none when no upload is linked", () => {
		const reviews = [review({ approvedAppointmentId: "other", files: [tagged] })]
		expect(appointmentUploaderRequesterOnlyScope(reviews, appointment)).toBe("none")
		expect(appointmentUploaderRequesterOnlyScope(undefined, appointment)).toBe("none")
	})
})

describe("bookingClientIsRequesterOnly", () => {
	const reviews = [review({ approvedAppointmentId: "apt-1", files: [tagged] })]

	it("is true only for the booking client", () => {
		expect(bookingClientIsRequesterOnly(reviews, appointment, "client-1")).toBe(true)
		expect(bookingClientIsRequesterOnly(reviews, appointment, "enp-1")).toBe(false)
		expect(bookingClientIsRequesterOnly(reviews, appointment, undefined)).toBe(false)
	})
})

