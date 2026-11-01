import { describe, expect, it } from "vitest"

import {
	changePartyType,
	createUploadDocumentDraft,
	describeUploadDocumentDraftErrors,
	requestSessionModeFromDrafts,
	uploadDraftToSigningDetails,
	validateUploadDocumentDraft,
	type UploadDocumentDraft,
} from "./upload-document-draft"

const uploader = { firstName: "Ana", lastName: "Cruz", email: "ana@example.com" }

function multipleDraft(): UploadDocumentDraft {
	const draft = changePartyType(createUploadDocumentDraft(uploader, null), "multiple")
	draft.mode = "in_person"
	draft.signers[0] = { ...draft.signers[0]!, capacity: "individual", signingType: "to_sign" }
	draft.signers[1] = {
		...draft.signers[1]!,
		firstName: "Maria  Clara",
		middleName: "de la",
		lastName: "Dela Cruz",
		email: "Maria@Example.com",
		role: "witness",
		signingType: "pre_signed",
		signedAt: "2026-10-30",
		signedLocation: "Quezon City",
	}
	return draft
}

describe("upload document draft", () => {
	it("starts with the uploader as the only, non-removable client signer", () => {
		const draft = createUploadDocumentDraft(uploader, null)
		expect(draft.partyType).toBeNull()
		expect(draft.signers).toHaveLength(1)
		expect(draft.signers[0]).toMatchObject({ isUploader: true, role: "client" })
		const multiple = changePartyType(draft, "multiple")
		expect(multiple.signers).toHaveLength(2)
		expect(multiple.signers[0]!.isUploader).toBe(true)
	})

	it("drops hybrid when switching back to a single party", () => {
		const draft = {
			...changePartyType(createUploadDocumentDraft(uploader, null), "multiple"),
			mode: "hybrid" as const,
		}
		expect(changePartyType(draft, "individual").mode).toBeNull()
	})

	it("keys errors to the right signer and field", () => {
		const draft = changePartyType(createUploadDocumentDraft(uploader, null), "multiple")
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(errors.mode).toBeDefined()
		expect(errors["signers.0.capacity"]).toBeDefined()
		expect(errors["signers.1.firstName"]).toBeDefined()
		expect(errors["signers.1.email"]).toBeDefined()
		expect(errors["signers.0.firstName"]).toBeUndefined()
		const labels = describeUploadDocumentDraftErrors(draft, errors)
		expect(labels.some(label => label.startsWith("You:"))).toBe(true)
		expect(labels.some(label => label.startsWith("Signer 2:"))).toBe(true)
	})

	it("rejects the uploader's own email and hybrid signers without a method", () => {
		const draft = multipleDraft()
		draft.signers[1]!.email = "ana@example.com"
		draft.mode = "hybrid"
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(errors["signers.1.email"]).toMatch(/not yours/)
		expect(errors["signers.0.method"]).toBeDefined()
		expect(errors["signers.1.method"]).toBeDefined()
	})

	it("needs date and location only for pre-signed signers and no capacity for witnesses", () => {
		const draft = multipleDraft()
		draft.signers[1]!.signedLocation = ""
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(Object.keys(errors)).toEqual(["signers.1.signedLocation"])
	})

	it("converts to signing details keeping spaces inside names (BUG-016)", () => {
		const details = uploadDraftToSigningDetails(multipleDraft(), uploader)
		expect(details.partyStructure).toBe("multiple")
		expect(details.mode).toBe("pre_signed")
		expect(details.notarizationMode).toBe("in_person")
		expect(details.parties).toHaveLength(2)
		const witness = details.parties[1]!
		expect(witness.firstName).toContain("Maria")
		expect(witness.firstName).toContain("Clara")
		expect(witness.middleName).toBe("de la")
		expect(witness.lastName).toBe("Dela Cruz")
		expect(witness.name).toContain("Dela Cruz")
		expect(witness.email).toBe("maria@example.com")
		expect(witness.role).toBe("witness")
		expect(witness.principalCapacity ?? null).toBeNull()
		expect(details.parties.map(p => p.signingStatus)).toEqual(["to_sign", "pre_signed"])
		expect(details.parties[0]!.principalCapacity).toBe("individual")
	})

	it("derives the request mode from the documents", () => {
		const remote = { ...multipleDraft(), mode: "remote" as const }
		const inPerson = multipleDraft()
		expect(requestSessionModeFromDrafts([remote, remote])).toBe("remote")
		expect(requestSessionModeFromDrafts([remote, inPerson])).toBe("hybrid")
	})
})
