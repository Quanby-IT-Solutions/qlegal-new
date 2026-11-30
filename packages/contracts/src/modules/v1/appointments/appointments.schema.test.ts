import { describe, expect, it } from "vitest"

import {
	AppointmentReassignmentProposalSchema,
	AppointmentSchema,
	CreateMeetingDocumentProjectInputSchema,
	DecideAppointmentReassignmentInputSchema,
	DirectorySearchSchema,
	LinkMeetingDocumentInputSchema,
	ListAppointmentsInputSchema,
	ListEnpBusyHoldsInputSchema,
	ListEnpBusyHoldsResultSchema,
	ListMyEnpBusyHoldsInputSchema,
	ListMyEnpBusyHoldsResultSchema,
	UpdateMeetingDocumentFeeInputSchema,
} from "./appointments.schema.js"

describe("ListMyEnpBusyHolds schemas", () => {
	it("accepts a Manila date with optional lane and excludeReviewId", () => {
		expect(
			ListMyEnpBusyHoldsInputSchema.parse({
				date: "2026-11-17",
				sessionMode: "remote",
				excludeReviewId: "rev_1",
			})
		).toEqual({
			date: "2026-11-17",
			sessionMode: "remote",
			excludeReviewId: "rev_1",
		})
	})

	it("rejects an invalid date key", () => {
		expect(ListMyEnpBusyHoldsInputSchema.safeParse({ date: "11/17/2026" }).success).toBe(false)
	})

	it("accepts opaque hold intervals only", () => {
		expect(
			ListMyEnpBusyHoldsResultSchema.parse({
				date: "2026-11-17",
				timeZone: "Asia/Manila",
				holds: [
					{
						start: "2026-11-16T17:00:00.000Z",
						end: "2026-11-16T18:00:00.000Z",
					},
				],
			}).holds
		).toHaveLength(1)
	})
})

describe("ListEnpBusyHolds schemas", () => {
	it("requires enpId and date; inviteToken is optional", () => {
		expect(
			ListEnpBusyHoldsInputSchema.parse({
				enpId: "enp_1",
				date: "2026-11-17",
				inviteToken: "invite-token",
				sessionMode: "remote",
			})
		).toEqual({
			enpId: "enp_1",
			date: "2026-11-17",
			inviteToken: "invite-token",
			sessionMode: "remote",
		})
		expect(
			ListEnpBusyHoldsInputSchema.parse({
				enpId: "enp_1",
				date: "2026-11-17",
			})
		).toEqual({
			enpId: "enp_1",
			date: "2026-11-17",
		})
	})

	it("rejects an invalid date key", () => {
		expect(
			ListEnpBusyHoldsInputSchema.safeParse({
				enpId: "enp_1",
				date: "11/17/2026",
				inviteToken: "invite-token",
			}).success
		).toBe(false)
	})

	it("reuses the opaque hold result shape", () => {
		expect(
			ListEnpBusyHoldsResultSchema.parse({
				date: "2026-11-17",
				timeZone: "Asia/Manila",
				holds: [
					{
						start: "2026-11-16T17:00:00.000Z",
						end: "2026-11-16T18:00:00.000Z",
					},
				],
			}).holds
		).toHaveLength(1)
	})
})

describe("DirectorySearchSchema", () => {
	it("accepts an appointment city up to 120 characters", () => {
		const result = DirectorySearchSchema.safeParse({
			city: "x".repeat(120),
		})

		expect(result.success).toBe(true)
	})

	it("rejects an appointment city over 120 characters", () => {
		const result = DirectorySearchSchema.safeParse({
			city: "x".repeat(121),
		})

		expect(result.success).toBe(false)
	})
})

describe("ListAppointmentsInputSchema", () => {
	it("accepts the ENP sessions-tab IEN exclusion flag", () => {
		const result = ListAppointmentsInputSchema.parse({
			page: 1,
			limit: 10,
			excludeInPersonQuicksign: true,
		})

		expect(result.excludeInPersonQuicksign).toBe(true)
	})

	it("parses the ENP sessions-tab IEN exclusion flag from a GET query string", () => {
		const result = ListAppointmentsInputSchema.parse({
			page: "1",
			limit: "100",
			excludeInPersonQuicksign: "true",
		})

		expect(result).toMatchObject({
			page: 1,
			limit: 100,
			excludeInPersonQuicksign: true,
		})
	})

	it("accepts the newest-first order and leaves it unset by default", () => {
		expect(ListAppointmentsInputSchema.parse({ page: "1", order: "newest" }).order).toBe("newest")
		expect(ListAppointmentsInputSchema.parse({ page: "1" }).order).toBeUndefined()
		expect(ListAppointmentsInputSchema.safeParse({ page: "1", order: "random" }).success).toBe(
			false
		)
	})
})

describe("LinkMeetingDocumentInputSchema", () => {
	it("accepts feePhp 0 for consultation mid-meeting uploads", () => {
		const result = LinkMeetingDocumentInputSchema.parse({
			id: "apt-1",
			fileObjectId: "file-1",
			documentName: "Notes",
			documentType: "Notes",
			feePhp: 0,
		})
		expect(result.feePhp).toBe(0)
	})

	it("rejects negative feePhp", () => {
		const result = LinkMeetingDocumentInputSchema.safeParse({
			id: "apt-1",
			fileObjectId: "file-1",
			documentName: "Notes",
			documentType: "Notes",
			feePhp: -1,
		})
		expect(result.success).toBe(false)
	})
})

describe("AppointmentSchema", () => {
	it("accepts a billing-arrangement booking so one row cannot reject the list", () => {
		const result = AppointmentSchema.safeParse({
			id: "apt-1",
			clientId: "client-1",
			clientName: "Client",
			enpId: "enp-1",
			enpName: "ENP",
			title: "Roadshow",
			description: null,
			status: "in_session",
			scheduledAt: "2026-10-17T02:40:00.000Z",
			durationMinutes: 60,
			location: null,
			isVirtual: true,
			meetingUrl: null,
			notes: null,
			notarizationType: "acknowledgment",
			sessionMode: "remote",
			documentsCount: 0,
			canStart: true,
			canRejoin: true,
			bookingPaymentMethod: "billed",
			createdAt: "2026-10-17T00:00:00.000Z",
			updatedAt: "2026-10-17T00:00:00.000Z",
		})

		expect(result.success).toBe(true)
	})
})

describe("CreateMeetingDocumentProjectInputSchema", () => {
	it("accepts feePhp 0 when the document is already paid", () => {
		const result = CreateMeetingDocumentProjectInputSchema.parse({
			id: "apt-1",
			fileObjectId: "file-1",
			feePhp: 0,
		})
		expect(result.feePhp).toBe(0)
	})

	it("accepts a missing fee so the stored document fee is used", () => {
		const result = CreateMeetingDocumentProjectInputSchema.parse({
			id: "apt-1",
			fileObjectId: "file-1",
		})
		expect(result.feePhp).toBeUndefined()
	})

	it("rejects a negative fee", () => {
		const result = CreateMeetingDocumentProjectInputSchema.safeParse({
			id: "apt-1",
			fileObjectId: "file-1",
			feePhp: -1,
		})
		expect(result.success).toBe(false)
	})
})

describe("UpdateMeetingDocumentFeeInputSchema", () => {
	it("rejects changing a fee to 0", () => {
		const result = UpdateMeetingDocumentFeeInputSchema.safeParse({
			id: "apt-1",
			fileObjectId: "file-1",
			feePhp: 0,
		})
		expect(result.success).toBe(false)
	})
})

describe("AppointmentReassignmentProposalSchema", () => {
	it("accepts a pending client-visible ENP change proposal", () => {
		const result = AppointmentReassignmentProposalSchema.parse({
			id: "proposal-1",
			appointmentId: "appt-1",
			originalEnpUserId: "enp-old",
			originalEnpName: "Original ENP",
			proposedEnpUserId: "enp-new",
			proposedEnpName: "Replacement ENP",
			status: "pending",
			secretaryNote: "The original ENP is unavailable.",
			clientDecisionReason: null,
			acceptedReplacementAppointmentId: null,
			decidedAt: null,
			expiresAt: null,
			createdAt: "2026-09-03T00:00:00.000Z",
			updatedAt: "2026-09-03T00:00:00.000Z",
		})

		expect(result.status).toBe("pending")
		expect(result.proposedEnpName).toBe("Replacement ENP")
	})

	it("requires both appointment and proposal ids for client decisions", () => {
		const valid = DecideAppointmentReassignmentInputSchema.safeParse({
			id: "appt-1",
			proposalId: "proposal-1",
		})
		const result = DecideAppointmentReassignmentInputSchema.safeParse({
			id: "appt-1",
			proposalId: "",
		})

		expect(valid.success).toBe(true)
		expect(result.success).toBe(false)
	})
})
