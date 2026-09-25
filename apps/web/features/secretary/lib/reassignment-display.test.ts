import { describe, expect, it } from "vitest"

import type { SecretaryCancelledAppointment } from "@repo/contracts"

import { secretaryReassignmentDisplay } from "./reassignment-display"

function row(
	overrides: Partial<Pick<SecretaryCancelledAppointment, "activeReassignmentProposal">>
): Pick<SecretaryCancelledAppointment, "activeReassignmentProposal"> {
	return {
		activeReassignmentProposal: null,
		...overrides,
	}
}

function proposal(
	overrides: Partial<NonNullable<SecretaryCancelledAppointment["activeReassignmentProposal"]>> = {}
): NonNullable<SecretaryCancelledAppointment["activeReassignmentProposal"]> {
	return {
		id: "proposal-1",
		appointmentId: "appt-cancelled",
		originalEnpUserId: "enp-old",
		originalEnpName: "Original ENP",
		proposedEnpUserId: "enp-new",
		proposedEnpName: "Atty. New ENP",
		status: "pending",
		secretaryNote: null,
		clientDecisionReason: null,
		acceptedReplacementAppointmentId: null,
		decidedAt: null,
		expiresAt: null,
		createdAt: "2026-09-03T09:00:00.000Z",
		updatedAt: "2026-09-03T09:00:00.000Z",
		...overrides,
	}
}

describe("secretaryReassignmentDisplay", () => {
	it("marks rows without a proposal as needing reassignment", () => {
		expect(secretaryReassignmentDisplay(row({}))).toMatchObject({
			assigned: false,
			enpName: null,
			label: "Needs reassignment",
		})
	})

	it("marks closed cancellations as complete", () => {
		expect(
			secretaryReassignmentDisplay({
				activeReassignmentProposal: null,
				reassignmentClosedAt: "2026-09-09",
			})
		).toEqual({
			assigned: true,
			enpName: null,
			label: "Cancelled completely",
			badgeVariant: "outline",
		})
	})

	it("shows the proposed ENP while waiting for client approval", () => {
		expect(
			secretaryReassignmentDisplay(
				row({ activeReassignmentProposal: proposal({ status: "pending" }) })
			)
		).toMatchObject({
			assigned: true,
			enpName: "Atty. New ENP",
			label: "Waiting for client's approval",
		})
	})

	it("does not expose a reassigned status for cancelled rows", () => {
		expect(
			secretaryReassignmentDisplay(
				row({
					activeReassignmentProposal: proposal({
						status: "accepted",
						acceptedReplacementAppointmentId: "appt-replacement",
					}),
				})
			).label
		).not.toBe("Reassigned")
	})
})
