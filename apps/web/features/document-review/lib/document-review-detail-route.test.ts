import { describe, expect, it } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import {
	resolveCreatedDocumentReviewRedirectHref,
	resolveDocumentReviewDetailHref,
} from "./document-review-detail-route"

function request(overrides: Partial<DocumentReviewRequest> = {}): DocumentReviewRequest {
	return {
		id: "review_123",
		clientId: "client_123",
		clientName: "Maya Cruz",
		clientEmail: "maya@example.com",
		enpId: "enp_123",
		enpName: "Atty. Reyes",
		title: "Affidavit",
		note: null,
		companyRetainerName: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		signingMode: "live",
		appointmentPurpose: "notarization",
		status: "pending",
		proposedSlots: [],
		rejectionReason: null,
		declineReason: null,
		quoteSentAt: null,
		quoteNotes: null,
		quoteProposedSlots: [],
		requiresQuoteAvailabilitySlots: false,
		quoteScheduledAt: null,
		quoteDurationMinutes: null,
		quoteTotalPhp: null,
		quoteAppointmentId: null,
		approvedAppointmentId: null,
		childAppointmentIds: [],
		approvedPath: null,
		activeQuicksignProjectId: null,
		quicksignQueue: null,
		notarizationComplete: false,
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [],
		uploadLimitMb: 15,
		offersOpenUntil: null,
		offers: [],
		respondedAt: null,
		files: [],
		createdAt: "2026-09-04T00:00:00.000Z",
		updatedAt: "2026-09-04T00:00:00.000Z",
		...overrides,
	}
}

describe("resolveDocumentReviewDetailHref", () => {
	it("links active uploads to their focused upload detail page", () => {
		expect(resolveDocumentReviewDetailHref(request())).toBe("/upload-document/review_123")
	})

	it("links active meeting approvals to the focused appointment page", () => {
		expect(
			resolveDocumentReviewDetailHref(
				request({
					status: "approved",
					approvedPath: "meeting",
					approvedAppointmentId: "apt_123",
				})
			)
		).toBe("/appointments/apt_123")
	})

	it("does not link cancelled uploads to stale appointments", () => {
		expect(
			resolveDocumentReviewDetailHref(
				request({
					status: "cancelled",
					approvedPath: "meeting",
					approvedAppointmentId: "apt_old",
				})
			)
		).toBeNull()
	})
})

describe("resolveCreatedDocumentReviewRedirectHref", () => {
	it("redirects a newly created upload to its focused detail page", () => {
		expect(resolveCreatedDocumentReviewRedirectHref({ id: "review_new" })).toBe(
			"/upload-document/review_new"
		)
	})
})
