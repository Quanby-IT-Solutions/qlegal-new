import { describe, expect, it } from "vitest"

import type { CtcRecordPrefill } from "@repo/contracts"

import { ctcRequestFormError, initialCtcRequestForm, toSubmitCtcRequest } from "./ctc-request-form"

const prefill: CtcRecordPrefill = {
	enpUserId: "enp-1",
	enpName: "Atty. Ana Santos",
	dateOfNotarization: "November 10, 2026",
	commissionNo: "NPN-2026-00013",
	documentType: "Deed of Absolute Sale",
	principals: "Juan Dela Cruz",
	enfName: "Quanby Legal – Quanby Solutions, Inc.",
	enbDocEntryNo: "62-23-11-2026",
	requestingPartyName: "Juan Dela Cruz",
	address: "1 Rizal St",
	email: "juan@example.com",
	contactNumber: "+639171234567",
}

function complete() {
	const form = initialCtcRequestForm(prefill, "November 23, 2026")
	form.letter.purpose = "Bank requirement"
	form.letter.attachments = "Valid ID"
	form.uploads.validIdFileObjectId = "id-1"
	form.letter.signature = { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "drawn" }
	return form
}

describe("RON-127 Copy Request form", () => {
	it("seeds locked record fields and profile defaults", () => {
		const form = initialCtcRequestForm(prefill, "November 23, 2026")
		expect(form.letter).toMatchObject({
			enpName: "Atty. Ana Santos",
			enbDocEntryNo: "62-23-11-2026",
			requestingPartyName: "Juan Dela Cruz",
			signature: null,
		})
	})

	it("is ready only when complete, with the required files, and signed last", () => {
		expect(ctcRequestFormError(complete())).toBeNull()
	})

	it("blocks submit until the letter is signed", () => {
		const form = complete()
		form.letter.signature = null
		expect(ctcRequestFormError(form)).toBe("E-sign the letter to finish.")
	})

	it("asks for the signature only after everything else (signature is the last step)", () => {
		const form = complete()
		form.letter.signature = null
		form.uploads.validIdFileObjectId = null
		expect(ctcRequestFormError(form)).toBe("Attach a valid ID.")
	})

	it("requires proof of authority when acting for someone else", () => {
		const form = complete()
		form.uploads.actingOnBehalf = true
		expect(ctcRequestFormError(form)).toMatch(/proof of authority/i)
		form.uploads.authorityFileObjectId = "auth-1"
		expect(ctcRequestFormError(form)).toBeNull()
	})

	it("rejects the profile default signature", () => {
		const form = complete()
		form.letter.signature = { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "default" }
		expect(ctcRequestFormError(form)).toBe("E-sign the letter to finish.")
	})

	it("builds the submit payload", () => {
		const payload = toSubmitCtcRequest({ appointmentId: "a", documentFileId: "f" }, complete())
		expect(payload.supportingFiles).toEqual({
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			principalCopyFileObjectId: null,
		})
		expect(payload.letter.signature.signatureType).toBe("drawn")
	})
})
