import { describe, expect, it } from "vitest"

import { buildReproductionRequestLetter, type NotarialRecordPrefill } from "@repo/contracts"

import {
	initialReproductionRequestForm,
	reproductionPreviewFields,
	reproductionRequestFormError,
	toSubmitReproductionRequest,
	type ReproductionRequestFormState,
} from "./reproduction-request-form"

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

function complete(): ReproductionRequestFormState {
	const form = initialReproductionRequestForm(prefill, "November 29, 2026")
	return {
		...form,
		letter: {
			...form.letter,
			requestTypes: ["enb_entry_copy"],
			purposes: ["personal_records"],
			declarationAccepted: true,
		},
		uploads: { ...form.uploads, validIdFileObjectId: "id-1" },
		signature: { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "typed" },
	}
}

describe("reproduction request form (RON-145)", () => {
	it("prefills the requesting party and signature block from the profile", () => {
		const form = initialReproductionRequestForm(prefill, "November 29, 2026")
		expect(form.letter.requestingPartyName).toBe("Juan Dela Cruz")
		expect(form.letter.signatory.contactNumber).toBe("+639171234567")
		expect(reproductionRequestFormError(form)).toMatch(/type of request/)
	})

	it("blocks submit until purpose, declaration, ID, authority and signature are in place", () => {
		const form = complete()
		expect(reproductionRequestFormError(form)).toBeNull()
		expect(
			reproductionRequestFormError({ ...form, letter: { ...form.letter, purposes: [] } })
		).toMatch(/purpose/)
		expect(
			reproductionRequestFormError({
				...form,
				letter: { ...form.letter, declarationAccepted: false },
			})
		).toMatch(/declaration/)
		expect(
			reproductionRequestFormError({
				...form,
				uploads: { ...form.uploads, validIdFileObjectId: null },
			})
		).toMatch(/ID/)
		expect(
			reproductionRequestFormError({ ...form, uploads: { ...form.uploads, actingOnBehalf: true } })
		).toMatch(/SPA/)
		expect(reproductionRequestFormError({ ...form, signature: null })).toMatch(/e-signature/)
	})

	it("previews Template B with Section I and the THROUGH line from the record", () => {
		const fields = reproductionPreviewFields(complete(), prefill)
		expect(fields.throughEmail).toBe("chrisma@quanbyit.com")
		expect(fields.record.enbEntryNo).toBe("ENB-2026-0007")
		const text = JSON.stringify(buildReproductionRequestLetter(fields))
		expect(text).toContain("ENB-2026-0007")
		expect(text).toContain("chrisma@quanbyit.com")
	})

	it("builds the submit payload", () => {
		const payload = toSubmitReproductionRequest(
			{ appointmentId: "apt-1", documentFileId: "file-1" },
			complete()
		)
		expect(payload.letter.requestTypes).toEqual(["enb_entry_copy"])
		expect(payload.supportingFiles.otherFileObjectIds).toEqual([])
	})
})
