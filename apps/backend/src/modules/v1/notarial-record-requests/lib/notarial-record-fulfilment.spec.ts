import { buildReproductionReleaseCopy, REPRODUCTION_NOT_CTC_NOTICE } from "@repo/contracts"

import {
	enpUseOnlyForPdf,
	inspectionOutcomeError,
	notarialNextStatus,
	notarialReviewActor,
	notarialReviewState,
	notarialTransitionError,
	releaseCopyError,
} from "./notarial-record-workflow"

const baseRow = {
	enpUseOnly: null,
	requirementsNote: null,
	principalResponses: [],
	qreditChargedAt: null,
	feePhp: null,
	feeNotes: null,
	feePaymentInstructions: null,
	feeQuotedAt: null,
	paymentReference: null,
	paymentProofFileObjectId: null,
	paymentSubmittedAt: null,
	paidAt: null,
}

describe("notarial record fulfilment (RON-147)", () => {
	const scheduled = { kind: "inspection" as const, status: "approved_scheduled" }

	it("lets the principal confirm attendance and sign the entry only while scheduled", () => {
		expect(notarialReviewActor("confirmAttendance")).toBe("principal")
		expect(notarialReviewActor("signInspectionEntry")).toBe("principal")
		expect(notarialTransitionError("confirmAttendance", scheduled)).toBeNull()
		expect(notarialNextStatus("confirmAttendance", scheduled)).toBe("approved_scheduled")
		expect(
			notarialTransitionError("confirmAttendance", { kind: "inspection", status: "under_review" })
		).not.toBeNull()
		// RON-161: a reproduction made available for inspection signs too, but only once scheduled.
		expect(
			notarialTransitionError("signInspectionEntry", { kind: "reproduction", status: "approved" })
		).toMatch(/moved on/)
	})

	it("lets only the ENP reschedule, mark no-show, record the outcome and release", () => {
		for (const action of [
			"rescheduleInspection",
			"markNoShow",
			"recordInspectionOutcome",
			"releaseReproduction",
		] as const) {
			expect(notarialReviewActor(action)).toBe("enp")
		}
		expect(notarialNextStatus("rescheduleInspection", scheduled)).toBe("approved_scheduled")
		expect(notarialNextStatus("markNoShow", scheduled)).toBe("no_show")
		expect(notarialNextStatus("recordInspectionOutcome", scheduled, { outcome: "completed" })).toBe(
			"completed"
		)
		expect(
			notarialNextStatus("recordInspectionOutcome", scheduled, { outcome: "rescheduled" })
		).toBe("approved_scheduled")
		expect(
			notarialNextStatus("releaseReproduction", { kind: "reproduction", status: "approved" })
		).toBe("released")
		expect(
			notarialTransitionError("releaseReproduction", {
				kind: "reproduction",
				status: "under_verification",
			})
		).not.toBeNull()
	})

	it("needs the signed ENB entry before a held outcome, and authorization for a copy", () => {
		expect(
			inspectionOutcomeError("completed", { entrySigned: false, authorizedCopy: true })
		).toMatch(/signed the inspection entry/)
		expect(
			inspectionOutcomeError("completed", { entrySigned: true, authorizedCopy: false })
		).toBeNull()
		expect(
			inspectionOutcomeError("copy_provided", { entrySigned: true, authorizedCopy: false })
		).toMatch(/did not authorize a copy/)
		expect(
			inspectionOutcomeError("declined", { entrySigned: false, authorizedCopy: false })
		).toBeNull()
		expect(
			inspectionOutcomeError("rescheduled", { entrySigned: false, authorizedCopy: false })
		).toBeNull()
	})

	it("lets only the principal download approved items of an electronic release", () => {
		const ok = {
			viewerRole: "principal" as const,
			kind: "reproduction" as const,
			status: "released",
			releaseMode: "electronic",
			approvedItems: ["enb_entry_reproduction"],
			item: "enb_entry_reproduction" as const,
		}
		expect(releaseCopyError(ok)).toBeNull()
		expect(releaseCopyError({ ...ok, viewerRole: "enp" })).toMatch(/principal/)
		expect(releaseCopyError({ ...ok, viewerRole: "secretary" })).toMatch(/principal/)
		expect(releaseCopyError({ ...ok, status: "approved" })).toMatch(/not been released/)
		expect(releaseCopyError({ ...ok, releaseMode: "other" })).toMatch(/electronically/)
		expect(releaseCopyError({ ...ok, item: "notarization_verification" })).toMatch(/not approved/)
	})

	it("exposes the schedule, attendance, entry and release state", () => {
		const state = notarialReviewState({
			...baseRow,
			notices: {
				inspection_approval: {
					schedule: {
						method: "virtual",
						date: "Dec 3, 2026",
						time: "10:00 AM",
						venueOrMeeting: "Meet link",
						authorizedRepresentative: "",
					},
					approvedNature: ["virtual_inspection"],
					authorizedCopy: true,
					additionalDocuments: "Valid ID",
					rescheduled: true,
				},
			},
			attendanceConfirmedAt: new Date("2026-11-29T00:00:00Z"),
			inspectionEntrySignedAt: null,
		})
		expect(state.fulfilment.schedule).toMatchObject({
			method: "virtual",
			venueOrMeeting: "Meet link",
			additionalDocuments: "Valid ID",
			rescheduled: true,
		})
		expect(state.fulfilment.authorizedCopy).toBe(true)
		expect(state.fulfilment.attendanceConfirmedAt).toBe("2026-11-29T00:00:00.000Z")
		expect(state.fulfilment.inspectionEntrySignedAt).toBeNull()

		const released = notarialReviewState({
			...baseRow,
			notices: {
				reproduction_approval: {
					approvedItems: ["enb_entry_reproduction"],
					releaseMode: "other",
					releaseOther: "Pick up at the office",
				},
			},
			releasedAt: new Date("2026-11-30T00:00:00Z"),
		})
		expect(released.fulfilment).toMatchObject({
			approvedItems: ["enb_entry_reproduction"],
			releaseMode: "other",
			releaseInstructions: "Pick up at the office",
			releasedAt: "2026-11-30T00:00:00.000Z",
		})
	})

	it("prints the ENP's typed signature and date on the completed ENP-use-only block", () => {
		const block = enpUseOnlyForPdf({
			stored: {
				identityVerification: "verified",
				requestAssessment: "approved",
				confirmedArrangement: "physical",
				confirmedAppointment: "Dec 3, 2026 10:00 AM",
				inspectionOutcome: "completed",
				remarks: "",
				enpSignatureName: "Atty. Ana Reyes",
				signedOn: "December 3, 2026",
			} as never,
			referenceNo: "INS-1",
			dateReceived: "a",
			enpName: "Fallback",
			date: "b",
		})
		expect(block).toMatchObject({
			inspectionOutcome: "completed",
			identityVerification: "verified",
			enpSignatureName: "Atty. Ana Reyes",
			date: "December 3, 2026",
		})
	})

	it("never makes a reproduction copy look like a certified true copy", () => {
		const doc = buildReproductionReleaseCopy({
			item: "enb_entry_reproduction",
			referenceNo: "REP-1",
			releasedOn: "December 3, 2026",
			record: {
				enpName: "Atty. Ana Reyes",
				commissionNo: "NPN-1",
				enbEntryNo: "ENB-7",
				dateOfNotarization: "November 20, 2026",
				documentType: "Deed",
				documentTitle: "Deed of Sale",
				principals: "Juan",
				witnesses: "",
				mode: "ren",
			},
		})
		const text = JSON.stringify(doc)
		expect(text).toContain(REPRODUCTION_NOT_CTC_NOTICE)
		expect(text).toContain("ENB-7")
		expect(text).not.toMatch(/Certification of True Copy/i)
	})
})
