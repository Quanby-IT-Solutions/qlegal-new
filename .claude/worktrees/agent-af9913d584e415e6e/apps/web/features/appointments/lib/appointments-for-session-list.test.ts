import { describe, expect, it } from "vitest"

import type { Appointment } from "@repo/contracts"

import { appointmentsForSessionList } from "./appointments-for-session-list"

const sharedAt = "2026-09-10T08:00:00.000Z"
const laterAt = "2026-09-10T10:00:00.000Z"

function apt(partial: Partial<Appointment> & Pick<Appointment, "id" | "title">): Appointment {
	return {
		clientId: "client_1",
		clientName: "Client",
		enpId: "enp_1",
		enpName: "ENP",
		description: null,
		status: "confirmed",
		scheduledAt: sharedAt,
		durationMinutes: 60,
		location: null,
		isVirtual: true,
		meetingUrl: null,
		notes: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		appointmentPurpose: "notarization",
		kind: "standard",
		declineReason: null,
		cancelledBy: null,
		cancelReasonCode: null,
		quoteSentAt: null,
		quoteNotes: null,
		quoteTotalPhp: null,
		bookingPaymentMethod: "online",
		confirmedAt: "2026-09-09T08:00:00.000Z",
		documentsCount: 1,
		canStart: true,
		canRejoin: false,
		enbSigningStatus: "not_started",
		enbSigningStartedAt: null,
		enbSigningCompletedAt: null,
		refundRequestStatus: null,
		releasedPaymentCredit: null,
		appliedSavedPaymentCredit: null,
		activeReassignmentProposal: null,
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [],
		parentAppointmentId: null,
		childAppointmentIds: [],
		createdAt: new Date("2026-09-09T06:00:00.000Z"),
		updatedAt: new Date("2026-09-09T06:00:00.000Z"),
		...partial,
	}
}

describe("appointmentsForSessionList", () => {
	it("keeps the parent and hides children when schedules match", () => {
		const parent = apt({
			id: "parent",
			title: "Docs",
			childAppointmentIds: ["child_client", "child_witness"],
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: sharedAt },
				{ role: "principal", scheduledAt: sharedAt },
				{ role: "witness", scheduledAt: sharedAt },
			],
		})
		const childClient = apt({
			id: "child_client",
			title: "Docs · Client",
			parentAppointmentId: "parent",
			scheduledAt: sharedAt,
		})
		const childWitness = apt({
			id: "child_witness",
			title: "Docs · Witness",
			parentAppointmentId: "parent",
			scheduledAt: sharedAt,
		})

		const result = appointmentsForSessionList([parent, childClient, childWitness])
		expect(result.map(a => a.id)).toEqual(["parent"])
	})

	it("hides the parent shell and keeps children when schedules differ", () => {
		const parent = apt({
			id: "parent",
			title: "Docs",
			childAppointmentIds: ["child_client", "child_witness"],
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: laterAt },
				{ role: "principal", scheduledAt: sharedAt },
				{ role: "witness", scheduledAt: laterAt },
			],
		})
		const childClient = apt({
			id: "child_client",
			title: "Docs · Client",
			parentAppointmentId: "parent",
			scheduledAt: sharedAt,
		})
		const childWitness = apt({
			id: "child_witness",
			title: "Docs · Witness",
			parentAppointmentId: "parent",
			scheduledAt: laterAt,
		})

		const result = appointmentsForSessionList([parent, childClient, childWitness])
		expect(result.map(a => a.id).toSorted()).toEqual(["child_client", "child_witness"])
	})

	it("collapses sibling children to the parent lobby when parent is missing from the page", () => {
		const childClient = apt({
			id: "child_client",
			title: "Docs · Client",
			parentAppointmentId: "parent",
			scheduledAt: sharedAt,
		})
		const childWitness = apt({
			id: "child_witness",
			title: "Docs · Witness",
			parentAppointmentId: "parent",
			scheduledAt: sharedAt,
		})

		const result = appointmentsForSessionList([childClient, childWitness])
		expect(result).toHaveLength(1)
		expect(result[0]?.id).toBe("parent")
		expect(result[0]?.title).toBe("Docs")
	})
})
