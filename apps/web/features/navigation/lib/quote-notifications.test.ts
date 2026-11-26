import { describe, expect, it } from "vitest"

import type { Appointment, DocumentReviewRequest } from "@repo/contracts"

import { buildQuoteNotifications } from "./quote-notifications"

function appointment(
	overrides: Partial<Appointment> & Pick<Appointment, "id">
): Appointment {
	return {
		title: "SPA",
		enpName: "Atty. Reyes",
		clientId: "client-1",
		clientName: "Client",
		enpId: "enp-1",
		status: "quote_sent",
		scheduledAt: "2026-11-01T02:00:00.000Z",
		durationMinutes: 60,
		location: null,
		isVirtual: true,
		meetingUrl: null,
		notes: null,
		description: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		documentsCount: 1,
		canStart: false,
		canRejoin: false,
		quoteSentAt: "2026-10-24T12:00:00.000Z",
		quoteTotalPhp: 1500,
		createdAt: new Date("2026-10-20T00:00:00.000Z"),
		updatedAt: new Date("2026-10-24T12:00:00.000Z"),
		...overrides,
	} as Appointment
}

function review(
	overrides: Partial<DocumentReviewRequest> & Pick<DocumentReviewRequest, "id">
): DocumentReviewRequest {
	return {
		title: "Deed of Sale",
		enpName: "Atty. Cruz",
		status: "quote_sent",
		quoteSentAt: "2026-10-24T14:00:00.000Z",
		quoteTotalPhp: 2000,
		quoteAppointmentId: "apt-review-1",
		...overrides,
	} as DocumentReviewRequest
}

describe("buildQuoteNotifications", () => {
	it("builds quote items for the client's unpaid booking quotes", () => {
		const items = buildQuoteNotifications(
			[
				appointment({ id: "apt-1" }),
				appointment({ id: "apt-other", clientId: "client-2" }),
				appointment({ id: "apt-paid", status: "confirmed", quoteSentAt: null }),
			],
			[],
			"client-1"
		)

		expect(items).toHaveLength(1)
		expect(items[0]).toMatchObject({
			id: "quote-appointment-apt-1",
			kind: "quote",
			title: "Quote ready",
			body: "Atty. Reyes · SPA · ₱1,500",
			href: "/appointments/apt-1",
			urgency: "critical",
		})
	})

	it("builds quote items for document-review quotes and skips guest invitees", () => {
		const items = buildQuoteNotifications(
			[
				appointment({
					id: "apt-guest",
					viewerIsGuestInvitee: true,
				}),
			],
			[review({ id: "rev-1" })],
			"client-1"
		)

		expect(items).toHaveLength(1)
		expect(items[0]).toMatchObject({
			id: "quote-review-rev-1",
			kind: "quote",
			title: "Quote ready",
			body: "Atty. Cruz · Deed of Sale · ₱2,000",
			href: "/upload-document/rev-1",
		})
	})

	it("dedupes a review quote that already has a staging appointment", () => {
		const items = buildQuoteNotifications(
			[appointment({ id: "apt-review-1", title: "Deed of Sale" })],
			[review({ id: "rev-1", quoteAppointmentId: "apt-review-1" })],
			"client-1"
		)

		expect(items).toHaveLength(1)
		expect(items[0]?.id).toBe("quote-review-rev-1")
	})

	it("returns nothing without a viewer id", () => {
		expect(buildQuoteNotifications([appointment({ id: "apt-1" })], [], "")).toEqual([])
	})
})
