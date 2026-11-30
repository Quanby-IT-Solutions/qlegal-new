import { describe, expect, it } from "vitest"

import type { NotarialRecordPrefill } from "@repo/contracts"

import {
	initialInspectionRequestForm,
	inspectionPreviewFields,
	inspectionRequestFormError,
	toSubmitInspectionRequest,
	type InspectionRequestFormState,
} from "./inspection-request-form"

const prefill: NotarialRecordPrefill = {
	enpUserId: "enp-1",
	enpName: "Atty. Ana Reyes",
	enpAddress: "Makati City",
	commissionNo: "NPN-123",
	enfName: "NotarioPH by QLegal",
	dateOfNotarization: "November 20, 2026",
	documentType: "Deed of Absolute Sale",
	documentTitle: "Deed of Sale – Lot 5",
	principals: "Juan Dela Cruz",
	witnesses: "",
	enbEntryNo: "ENB-2026-0007",
	mode: "ren",
	throughEmail: "chrisma@quanbyit.com",
	requester: {
		fullName: "Juan Dela Cruz",
		address: "1 Rizal St, Makati",
		email: "juan@example.com",
		contactNo: "+639171234567",
	},
}

function complete(): InspectionRequestFormState {
	const form = initialInspectionRequestForm(prefill, "November 29, 2026")
	return {
		...form,
		letter: {
			...form.letter,
			requester: { ...form.letter.requester, governmentIdType: "Passport", governmentIdNo: "P1" },
			nature: ["virtual_inspection"],
			appointment: {
				...form.letter.appointment,
				arrangement: "virtual",
				preferredDateTime: "Dec 3, 10 AM",
			},
			purposes: ["verification"],
			purposeExplanation: "Confirm the entry",
			declarationAccepted: true,
			undertakingAccepted: true,
		},
		uploads: { ...form.uploads, validIdFileObjectId: "id-1" },
		signature: { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "drawn" },
	}
}

describe("inspection request form (RON-144)", () => {
	it("prefills the requester from the profile", () => {
		const form = initialInspectionRequestForm(prefill, "November 29, 2026")
		expect(form.letter.requester.fullName).toBe("Juan Dela Cruz")
		expect(form.letter.requester.email).toBe("juan@example.com")
		expect(inspectionRequestFormError(form)).not.toBeNull()
	})

	it("takes the record section from the prefill in the preview", () => {
		const fields = inspectionPreviewFields(complete(), prefill)
		expect(fields.record.enbEntryNo).toBe("ENB-2026-0007")
		expect(fields.enpName).toBe("Atty. Ana Reyes")
	})

	it("asks for the ID, authority and signature in order", () => {
		const form = complete()
		expect(inspectionRequestFormError(form)).toBeNull()
		expect(
			inspectionRequestFormError({
				...form,
				uploads: { ...form.uploads, validIdFileObjectId: null },
			})
		).toMatch(/valid government-issued ID/)
		expect(
			inspectionRequestFormError({ ...form, uploads: { ...form.uploads, actingOnBehalf: true } })
		).toMatch(/authority/)
		expect(inspectionRequestFormError({ ...form, signature: null })).toMatch(/e-signature/)
		expect(
			inspectionRequestFormError({
				...form,
				letter: { ...form.letter, purposes: ["other"], purposeOther: "" },
			})
		).toMatch(/other purpose/)
	})

	it("builds the submit payload", () => {
		const payload = toSubmitInspectionRequest(
			{ appointmentId: "apt-1", documentFileId: "file-1" },
			{ ...complete(), uploads: { ...complete().uploads, otherFileObjectId: "o-1" } }
		)
		expect(payload.supportingFiles).toEqual({
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			otherFileObjectIds: ["o-1"],
		})
		expect(payload.signature.signatureType).toBe("drawn")
	})
})
