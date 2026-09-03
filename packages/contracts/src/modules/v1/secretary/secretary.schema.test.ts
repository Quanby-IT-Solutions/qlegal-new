import { describe, expect, it } from "vitest"

import { SecretaryCancelledAppointmentSchema } from "./secretary.schema.js"

describe("SecretaryCancelledAppointmentSchema", () => {
	it("accepts an accepted reassignment with replacement appointment status", () => {
		const result = SecretaryCancelledAppointmentSchema.parse({
			id: "appt-cancelled",
			enpUserId: "enp-old",
			enpName: "Original ENP",
			clientUserId: "client-1",
			title: "Document Authentication",
			status: "cancelled",
			scheduledAt: "2026-09-03T09:00:00.000Z",
			durationMinutes: 60,
			sessionMode: "remote",
			notarizationType: "acknowledgment",
			files: [],
			createdAt: "2026-09-03T08:00:00.000Z",
			cancelledBy: "enp",
			cancelReasonCode: "enp_unavailable",
			declineReason: "Original ENP is unavailable.",
			quoteTotalPhp: 1500,
			bookingPaymentMethod: "online",
			releasedPaymentCreditPhp: 1500,
			replacementAppointmentStatus: "quote_sent",
			activeReassignmentProposal: {
				id: "proposal-1",
				appointmentId: "appt-cancelled",
				originalEnpUserId: "enp-old",
				originalEnpName: "Original ENP",
				proposedEnpUserId: "enp-new",
				proposedEnpName: "Replacement ENP",
				status: "accepted",
				secretaryNote: null,
				clientDecisionReason: null,
				acceptedReplacementAppointmentId: "appt-replacement",
				decidedAt: "2026-09-03T10:00:00.000Z",
				expiresAt: null,
				createdAt: "2026-09-03T09:30:00.000Z",
				updatedAt: "2026-09-03T10:00:00.000Z",
			},
		})

		expect(result.replacementAppointmentStatus).toBe("quote_sent")
		expect(result.activeReassignmentProposal?.status).toBe("accepted")
	})
})
