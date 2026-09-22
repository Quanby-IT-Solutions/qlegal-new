import { describe, expect, it } from "vitest"

import {
	SecretaryCancelledAppointmentSchema,
	SecretaryOverviewSchema,
	SecretaryPaginatedReassignmentsSchema,
} from "./secretary.schema.js"

describe("SecretaryOverviewSchema", () => {
	it("accepts a date-centered operational overview", () => {
		const result = SecretaryOverviewSchema.parse({
			selectedDate: "2026-09-07",
			dateLabels: {
				appointments: "Scheduled on selected date",
				documentReviews: "Created on selected date",
				enbAccessRequests: "Requested on selected date",
				registryActs: "Executed on selected date",
			},
			assignedEnps: [
				{
					id: "enp-1",
					name: "ENP One",
					email: "enp1@example.com",
					assignmentId: "membership-1",
					assignedAt: "2026-09-01T00:00:00.000Z",
				},
			],
			metrics: {
				appointments: 2,
				documentReviews: 1,
				quicksignProjects: 0,
				enbAccessRequests: 1,
				registryActs: 1,
				pendingScSyncs: 1,
			},
			currentAppointments: [],
			upcomingAppointments: [
				{
					id: "appt-1",
					enpUserId: "enp-1",
					enpName: "ENP One",
					clientUserId: "client-1",
					title: "Affidavit",
					status: "confirmed",
					scheduledAt: "2026-09-07T02:00:00.000Z",
					durationMinutes: 30,
					sessionMode: "remote",
					notarizationType: "jurat",
					files: [],
					createdAt: "2026-09-01T00:00:00.000Z",
				},
			],
			actionQueue: {
				needsQuote: 1,
				quoteSent: 1,
				needsReassignment: 1,
				awaitingClientReassignment: 1,
				pendingEnbAccess: 1,
				pendingScSyncs: 1,
			},
			enpWorkload: [
				{
					enpUserId: "enp-1",
					enpName: "ENP One",
					appointments: 2,
					inSession: 0,
					documentReviews: 1,
					needsReassignment: 1,
				},
			],
		})

		expect(result.selectedDate).toBe("2026-09-07")
		expect(result.actionQueue.needsQuote).toBe(1)
	})
})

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

describe("SecretaryPaginatedReassignmentsSchema", () => {
	it("accepts pending and accepted reassignment history rows", () => {
		const source = {
			id: "appt-source",
			enpUserId: "enp-old",
			enpName: "Original ENP",
			clientUserId: "client-1",
			title: "Affidavit",
			status: "cancelled" as const,
			scheduledAt: "2026-09-08T09:00:00.000Z",
			durationMinutes: 60,
			sessionMode: "remote" as const,
			notarizationType: "jurat",
			files: [],
			createdAt: "2026-09-08T08:00:00.000Z",
			cancelledBy: "enp" as const,
			cancelReasonCode: "enp_unavailable",
			declineReason: "Unavailable",
			quoteTotalPhp: 1500,
			bookingPaymentMethod: "online" as const,
			releasedPaymentCreditPhp: null,
			activeReassignmentProposal: null,
			replacementAppointmentStatus: null,
		}
		const proposal = {
			id: "proposal-1",
			appointmentId: "appt-source",
			originalEnpUserId: "enp-old",
			originalEnpName: "Original ENP",
			proposedEnpUserId: "enp-new",
			proposedEnpName: "Replacement ENP",
			status: "pending" as const,
			secretaryNote: null,
			clientDecisionReason: null,
			acceptedReplacementAppointmentId: null,
			decidedAt: null,
			expiresAt: null,
			createdAt: "2026-09-08T08:30:00.000Z",
			updatedAt: "2026-09-08T08:30:00.000Z",
		}
		const replacement = {
			id: "appt-replacement",
			enpUserId: "enp-new",
			enpName: "Replacement ENP",
			clientUserId: "client-1",
			title: "Affidavit",
			status: "confirmed" as const,
			scheduledAt: source.scheduledAt,
			durationMinutes: source.durationMinutes,
			sessionMode: source.sessionMode,
			notarizationType: source.notarizationType,
			files: [],
			createdAt: "2026-09-08T08:35:00.000Z",
		}

		const result = SecretaryPaginatedReassignmentsSchema.parse({
			items: [
				{ proposal, sourceAppointment: source, replacementAppointment: null },
				{
					proposal: {
						...proposal,
						status: "accepted",
						acceptedReplacementAppointmentId: replacement.id,
					},
					sourceAppointment: source,
					replacementAppointment: replacement,
				},
			],
			total: 2,
			limit: 20,
			offset: 0,
		})

		expect(result.items[0]?.replacementAppointment).toBeNull()
		expect(result.items[1]?.replacementAppointment?.status).toBe("confirmed")
	})
})
