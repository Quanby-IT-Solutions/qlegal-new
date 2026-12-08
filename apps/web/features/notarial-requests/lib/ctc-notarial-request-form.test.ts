import { describe, expect, it } from "vitest"

import {
	ctcLetterPreviewFields,
	ctcNotarialRequestFormError,
	initialCtcNotarialRequestForm,
	toSubmitCtcNotarialRequest,
	withEnp,
	type CtcNotarialRequestFormState,
} from "./ctc-notarial-request-form"

function filled(over: Partial<CtcNotarialRequestFormState> = {}): CtcNotarialRequestFormState {
	return {
		...initialCtcNotarialRequestForm({
			dateOfRequest: "December 7, 2026",
			name: "Juan Dela Cruz",
			email: "juan@example.com",
			address: "Albay",
			contactNumber: "0917",
		}),
		purpose: "Court filing",
		enpUserId: "enp-1",
		entryNumber: "2026-0042",
		validIdFileObjectId: "f-id",
		signature: { imageDataUrl: "data:image/png;base64,AA==", signatureType: "drawn" },
		...over,
	}
}

describe("CTC notarial request form", () => {
	it("is ready once the entry matched and the ID and signature are in", () => {
		expect(ctcNotarialRequestFormError(filled(), "matched")).toBeNull()
	})

	it("blocks submit until the entry number matches", () => {
		expect(ctcNotarialRequestFormError(filled(), "not_matched")).toMatch(/must match/)
		expect(ctcNotarialRequestFormError(filled(), "idle")).toMatch(/must match/)
		expect(ctcNotarialRequestFormError(filled(), "checking")).toMatch(/Checking/)
	})

	it("requires the valid ID, and proof of authority when acting for someone else", () => {
		expect(ctcNotarialRequestFormError(filled({ validIdFileObjectId: null }), "matched")).toMatch(
			/valid government-issued ID/
		)
		expect(ctcNotarialRequestFormError(filled({ actingOnBehalf: true }), "matched")).toMatch(
			/proof of authority/
		)
		expect(
			ctcNotarialRequestFormError(
				filled({ actingOnBehalf: true, authorityFileObjectId: "f-auth" }),
				"matched"
			)
		).toBeNull()
	})

	it("asks for the e-signature last", () => {
		expect(ctcNotarialRequestFormError(filled({ signature: null }), "matched")).toMatch(
			/e-signature/
		)
	})

	it("clears uploads when the ENP changes", () => {
		const next = withEnp(filled({ authorityFileObjectId: "f-auth" }), "enp-2")
		expect(next.enpUserId).toBe("enp-2")
		expect(next.validIdFileObjectId).toBeNull()
		expect(next.authorityFileObjectId).toBeNull()
		expect(withEnp(filled(), "enp-1").validIdFileObjectId).toBe("f-id")
	})

	it("drops the proof of authority from the payload when not acting for someone else", () => {
		const input = toSubmitCtcNotarialRequest(filled({ authorityFileObjectId: "f-auth" }))
		expect(input.files.authorityFileObjectId).toBeNull()
	})

	it("previews the letter with the chosen ENP and only what the client typed", () => {
		const fields = ctcLetterPreviewFields(filled(), {
			userId: "enp-1",
			name: "Atty. Maria Santos",
			commissionNo: "ENP-2026-01",
		})
		expect(fields.enpName).toBe("Atty. Maria Santos")
		expect(fields.commissionNo).toBe("ENP-2026-01")
		expect(fields.principals).toBe("")
		expect(fields.enbEntryNo).toBe("2026-0042")
	})
})
