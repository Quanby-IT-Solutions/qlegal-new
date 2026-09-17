import { describe, expect, it } from "vitest"

import {
	AppointmentReassignmentProposalSchema,
	DecideAppointmentReassignmentInputSchema,
	DirectorySearchSchema,
	LinkMeetingDocumentInputSchema,
	ListAppointmentsInputSchema,
} from "./appointments.schema.js"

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
