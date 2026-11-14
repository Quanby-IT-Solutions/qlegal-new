import { describe, expect, it } from "vitest"

import {
	canEditQsignFields,
	parseQsignPlotReturnTo,
	qsignFieldReviewMessage,
	qsignPlotReturnHref,
	qsignPreSessionDocumentStage,
	qsignSigningOpenForSigners,
	showQsignEnpPreSessionPrep,
} from "./field-placement-access"
import { qsignPlotHref } from "./qsign-work-tab"

describe("field-placement-access", () => {
	it("returns pre-session plotting to the appointment page, never the meeting", () => {
		expect(qsignPlotReturnHref("appt-1", "appointment")).toBe("/appointments/appt-1")
		expect(qsignPlotReturnHref("appt-1", "secretary")).toBe(
			"/secretary/appointments/appt-1/signing"
		)
		expect(qsignPlotReturnHref("appt-1", "meeting")).toBe("/appointments/appt-1/meeting")
	})

	it("carries the pre-session return target on the plot link", () => {
		expect(
			qsignPlotHref({ meetingId: "appt-1", documentId: "file-1", returnTo: "appointment" })
		).toBe("/appointments/appt-1/qsign-plot?documentFileId=file-1&returnTo=appointment")
		expect(qsignPlotHref({ meetingId: "appt-1", documentId: "file-1", returnTo: "meeting" })).toBe(
			"/appointments/appt-1/qsign-plot?documentFileId=file-1"
		)
	})

	it("defaults an unknown return target to the meeting", () => {
		expect(parseQsignPlotReturnTo(null)).toBe("meeting")
		expect(parseQsignPlotReturnTo("elsewhere")).toBe("meeting")
		expect(parseQsignPlotReturnTo("appointment")).toBe("appointment")
		expect(parseQsignPlotReturnTo("secretary")).toBe("secretary")
	})

	it("keeps signing closed until fields are plotted and confirmed", () => {
		expect(qsignSigningOpenForSigners({ plotCompleted: false, confirmationRequired: false })).toBe(
			false
		)
		expect(qsignSigningOpenForSigners({ plotCompleted: true, confirmationRequired: true })).toBe(
			false
		)
		expect(qsignSigningOpenForSigners({ plotCompleted: true, confirmationRequired: false })).toBe(
			true
		)
		expect(
			qsignSigningOpenForSigners({ plotCompleted: true, confirmationRequired: undefined })
		).toBe(true)
	})

	it("lets fields be edited only while placement is open and nothing is signed", () => {
		expect(canEditQsignFields(undefined)).toBe(false)
		expect(canEditQsignFields({ canPlace: true, locked: false })).toBe(true)
		expect(canEditQsignFields({ canPlace: true, locked: true })).toBe(false)
		expect(canEditQsignFields({ canPlace: false, locked: false })).toBe(false)
	})

	it("asks only the ENP to confirm secretary-placed fields", () => {
		const pending = {
			confirmationRequired: true,
			secretaryEditedBy: { userId: "sec-1", name: "Rina Cruz" },
		}
		expect(qsignFieldReviewMessage(pending, "enp")).toMatch(/^Rina Cruz placed or changed/)
		expect(qsignFieldReviewMessage(pending, "secretary")).toMatch(/Waiting for the ENP/)
		expect(qsignFieldReviewMessage(pending, "signer")).toMatch(/Waiting for the ENP/)
		expect(
			qsignFieldReviewMessage({ confirmationRequired: false, secretaryEditedBy: null }, "enp")
		).toBeNull()
	})
})

describe("ENP pre-session prep", () => {
	it("shows on pending and confirmed bookings only", () => {
		expect(showQsignEnpPreSessionPrep("pending")).toBe(true)
		expect(showQsignEnpPreSessionPrep("confirmed")).toBe(true)
		for (const status of ["quote_sent", "in_session", "ended", "declined", "cancelled", null]) {
			expect(showQsignEnpPreSessionPrep(status)).toBe(false)
		}
	})

	it("walks a document from setup to ready", () => {
		const base = { isQsign: true, hasDoconchainProject: false, signerCount: 1 }
		expect(qsignPreSessionDocumentStage({ ...base, isQsign: false, status: undefined })).toBe(
			"needs_setup"
		)
		expect(
			qsignPreSessionDocumentStage({
				...base,
				isQsign: false,
				hasDoconchainProject: true,
				status: undefined,
			})
		).toBe("other_provider")
		const status = { fieldCount: 0, confirmationRequired: false, locked: false }
		expect(qsignPreSessionDocumentStage({ ...base, signerCount: 0, status })).toBe("needs_signers")
		expect(qsignPreSessionDocumentStage({ ...base, status })).toBe("needs_fields")
		expect(
			qsignPreSessionDocumentStage({
				...base,
				status: { ...status, fieldCount: 2, confirmationRequired: true },
			})
		).toBe("needs_confirmation")
		expect(qsignPreSessionDocumentStage({ ...base, status: { ...status, fieldCount: 2 } })).toBe(
			"ready"
		)
		expect(qsignPreSessionDocumentStage({ ...base, status: { ...status, locked: true } })).toBe(
			"locked"
		)
	})
})
