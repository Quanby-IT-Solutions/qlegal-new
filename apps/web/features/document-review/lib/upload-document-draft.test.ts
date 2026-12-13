import { describe, expect, it } from "vitest"

import {
	changePartyType,
	createUploadDocumentDraft,
	describeUploadDocumentDraftErrors,
	legalNamePartsFromIdentity,
	legalNamePartsFromSigner,
	propagateUploaderLegalName,
	requestSessionModeFromDrafts,
	setUploaderNotSigner,
	splitUploaderDisplayName,
	summarizeUploadDocumentDraftErrors,
	syncUploaderIdentity,
	uploadDraftToSigningDetails,
	uploaderLegalNameChanged,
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

	it("seeds first and last name from a display-only client name for upload-for-client", () => {
		expect(splitUploaderDisplayName("Jaela Santos")).toEqual({
			firstName: "Jaela",
			lastName: "Santos",
		})
		expect(
			legalNamePartsFromIdentity({
				name: "Jaela Marie Santos",
				email: "jaela@example.com",
			})
		).toEqual({
			firstName: "Jaela",
			middleName: "",
			lastName: "Marie Santos",
			suffix: "",
		})
		const draft = createUploadDocumentDraft(
			{ name: "Jaela Santos", email: "jaela@example.com" },
			"live"
		)
		expect(draft.signers[0]).toMatchObject({
			firstName: "Jaela",
			lastName: "Santos",
			email: "jaela@example.com",
		})
		expect(
			validateUploadDocumentDraft({
				...draft,
				partyType: "individual",
				signers: [{ ...draft.signers[0]!, capacity: "individual", signingType: "to_sign" }],
			})
		).toEqual({})
	})

	it("scrubs a leading-period surname so a locked ENP-for-client principal still validates", () => {
		expect(splitUploaderDisplayName("Analyn .Quitalig")).toEqual({
			firstName: "Analyn",
			lastName: "Quitalig",
		})
		expect(
			legalNamePartsFromIdentity({
				name: "Analyn .Quitalig",
				email: "analyn@example.com",
				firstName: "Analyn",
				lastName: ".Quitalig",
			})
		).toEqual({
			firstName: "Analyn",
			middleName: "",
			lastName: "Quitalig",
			suffix: "",
		})
		const draft = createUploadDocumentDraft(
			{
				name: "Analyn .Quitalig",
				email: "analyn@example.com",
				firstName: "Analyn",
				lastName: ".Quitalig",
			},
			"live"
		)
		expect(
			validateUploadDocumentDraft({
				...draft,
				partyType: "individual",
				signers: [{ ...draft.signers[0]!, capacity: "individual", signingType: "to_sign" }],
			})
		).toEqual({})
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

	it("rejects an already-signed answer when the document type must stay unsigned", () => {
		const draft = multipleDraft()
		const errors = validateUploadDocumentDraft(draft, {
			uploaderEmail: uploader.email,
			requireUnsigned: true,
		})
		expect(errors["signers.1.signingType"]).toMatch(/must be unsigned/)
		expect(errors["signers.1.signedAt"]).toBeUndefined()
	})

	it("needs date and location only for pre-signed signers and no capacity for witnesses", () => {
		const draft = multipleDraft()
		draft.signers[1]!.signedLocation = ""
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(Object.keys(errors)).toEqual(["signers.1.signedLocation"])
	})

	it("requires both the date and place when a signer is pre-signed, and rejects a future Manila date", () => {
		const draft = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		draft.mode = "in_person"
		draft.signers[0] = {
			...draft.signers[0]!,
			capacity: "individual",
			signingType: "pre_signed",
			signedAt: "",
			signedLocation: "",
		}
		const missing = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(missing["signers.0.signedAt"]).toBe("Enter the date it was signed.")
		expect(missing["signers.0.signedLocation"]).toBe(
			"Enter the place it was signed (city or municipality)."
		)
		expect(summarizeUploadDocumentDraftErrors(0, "deed.pdf", draft, missing)).toEqual([
			"Document 1 (deed.pdf): enter the date and place it was signed",
		])

		draft.signers[0] = {
			...draft.signers[0]!,
			signedAt: "2099-01-01",
			signedLocation: "",
		}
		const future = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(future["signers.0.signedAt"]).toBe("This date can't be in the future.")
		expect(summarizeUploadDocumentDraftErrors(2, "affidavit.pdf", draft, future)).toEqual([
			"Document 3 (affidavit.pdf): enter the place it was signed",
			"Document 3 (affidavit.pdf): This date can't be in the future.",
		])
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

	it("tags the uploader requesterOnly and skips their validations when not a signer", () => {
		const base = createUploadDocumentDraft(uploader, null)
		const draft = setUploaderNotSigner({ ...base, mode: "in_person" }, true)
		expect(draft.partyType).toBe("multiple")
		expect(draft.signers).toHaveLength(2)
		draft.signers[1] = {
			...draft.signers[1]!,
			firstName: "Ben",
			lastName: "Reyes",
			email: "ben@example.com",
			role: "client",
			capacity: "individual",
			signingType: "to_sign",
		}
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(Object.keys(errors).filter(key => key.startsWith("signers.0."))).toEqual([])
		const details = uploadDraftToSigningDetails(draft, uploader)
		expect(details.partyStructure).toBe("multiple")
		expect(details.parties[0]!.requesterOnly).toBe(true)
		expect(details.parties[0]!.signingStatus).toBeNull()
		expect(details.parties[0]!.signedAt).toBeNull()
		expect(details.parties[0]!.signedLocation).toBeNull()
		expect(details.parties[1]!.requesterOnly).toBeUndefined()

		const signer = uploadDraftToSigningDetails(multipleDraft(), uploader)
		expect(signer.parties[0]!.requesterOnly).toBeUndefined()
		expect(setUploaderNotSigner(draft, false).uploaderNotSigner).toBe(false)
	})

	it("does not allow Hybrid when the uploader is not a signer", () => {
		const draft = { ...setUploaderNotSigner(createUploadDocumentDraft(uploader, null), true) }
		draft.mode = "hybrid"
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(errors.mode).toContain("Hybrid")
	})

	it("forces Individual capacity for REN signers and REN documents", () => {
		const remote = { ...multipleDraft(), mode: "remote" as const }
		remote.signers[0] = { ...remote.signers[0]!, capacity: null }
		const errors = validateUploadDocumentDraft(remote, { uploaderEmail: uploader.email })
		expect(errors["signers.0.capacity"]).toBeUndefined()
		remote.signers[0]!.capacity = "representative"
		const details = uploadDraftToSigningDetails(remote, uploader)
		expect(details.parties[0]!.principalCapacity).toBe("individual")
		expect(details.principalCapacity).toBe("individual")

		const hybrid = { ...multipleDraft(), mode: "hybrid" as const }
		hybrid.signers[0] = { ...hybrid.signers[0]!, capacity: "representative", method: "remote" }
		hybrid.signers[1] = {
			...hybrid.signers[1]!,
			role: "client",
			capacity: null,
			method: "in_person",
		}
		const hybridErrors = validateUploadDocumentDraft(hybrid, { uploaderEmail: uploader.email })
		expect(hybridErrors["signers.0.capacity"]).toBeUndefined()
		expect(hybridErrors["signers.1.capacity"]).toBeDefined()
		hybrid.signers[1]!.capacity = "representative"
		const hybridDetails = uploadDraftToSigningDetails(hybrid, uploader)
		expect(hybridDetails.parties.map(p => p.principalCapacity)).toEqual([
			"individual",
			"representative",
		])
	})

	it("saves a signing type for every signer, single or multiple, and dates only for pre-signed", () => {
		const live = multipleDraft()
		live.signers[1] = {
			...live.signers[1]!,
			signingType: "to_sign",
			signedAt: "",
			signedLocation: "",
		}
		expect(uploadDraftToSigningDetails(live, uploader).parties.map(p => p.signingStatus)).toEqual([
			"to_sign",
			"to_sign",
		])

		const single = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		single.mode = "in_person"
		single.signers[0] = { ...single.signers[0]!, capacity: "individual", signingType: "to_sign" }
		const singleLive = uploadDraftToSigningDetails(single, uploader)
		expect(singleLive.parties[0]!.signingStatus).toBe("to_sign")
		expect(singleLive.parties[0]!.signedAt ?? null).toBeNull()

		single.signers[0] = {
			...single.signers[0]!,
			signingType: "pre_signed",
			signedAt: "2026-10-30",
			signedLocation: "Quezon City",
		}
		const singlePre = uploadDraftToSigningDetails(single, uploader)
		expect(singlePre.parties[0]).toMatchObject({
			signingStatus: "pre_signed",
			signedAt: "2026-10-30",
			signedLocation: "Quezon City",
		})
	})

	it("derives the request mode from the documents", () => {
		const remote = { ...multipleDraft(), mode: "remote" as const }
		const inPerson = multipleDraft()
		expect(requestSessionModeFromDrafts([remote, remote])).toBe("remote")
		expect(requestSessionModeFromDrafts([remote, inPerson])).toBe("hybrid")
	})

	it("requires the uploader's first and last name", () => {
		const draft = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		draft.mode = "in_person"
		draft.signers[0] = {
			...draft.signers[0]!,
			firstName: "",
			lastName: "",
			capacity: "individual",
			signingType: "to_sign",
		}
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(errors["signers.0.firstName"]).toBe("Enter your first name.")
		expect(errors["signers.0.lastName"]).toBe("Enter your last name.")
	})

	it("snapshots the edited uploader name onto the request, not the stale account name", () => {
		const draft = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		draft.mode = "in_person"
		draft.signers[0] = {
			...draft.signers[0]!,
			firstName: "Ana Maria",
			middleName: "Santos",
			lastName: "Cruz",
			suffix: "Jr",
			capacity: "individual",
			signingType: "to_sign",
		}
		expect(uploaderLegalNameChanged(draft.signers[0]!, uploader)).toBe(true)
		const details = uploadDraftToSigningDetails(draft, { ...uploader, name: "Ana Cruz" })
		expect(details.parties[0]).toMatchObject({
			name: "Ana Maria Santos Cruz Jr",
			firstName: "Ana Maria",
			middleName: "Santos",
			lastName: "Cruz",
			suffix: "Jr",
		})
	})

	it("does not overwrite an in-progress uploader name when the account refetches", () => {
		const draft = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		draft.signers[0] = { ...draft.signers[0]!, firstName: "Ana Maria", lastName: "Cruz" }
		const synced = syncUploaderIdentity(draft, uploader, uploader)
		expect(synced.signers[0]).toMatchObject({ firstName: "Ana Maria", lastName: "Cruz" })
		expect(synced.signers[0]!.email).toBe("ana@example.com")
	})

	it("copies an edited uploader name onto every document draft", () => {
		const first = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		const second = changePartyType(createUploadDocumentDraft(uploader, null), "individual")
		const drafts = propagateUploaderLegalName(
			{ "file-1": first, "file-2": second },
			legalNamePartsFromSigner({
				...first.signers[0]!,
				firstName: "Ana Maria",
				lastName: "Cruz",
			})
		)
		expect(drafts["file-1"]!.signers[0]).toMatchObject({ firstName: "Ana Maria", lastName: "Cruz" })
		expect(drafts["file-2"]!.signers[0]).toMatchObject({ firstName: "Ana Maria", lastName: "Cruz" })
	})
})
