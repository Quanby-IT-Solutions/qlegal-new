import { describe, expect, it } from "vitest"

import {
	changePartyType,
	createEmptySigner,
	createUploadDocumentDraft,
	signerPatchForAccountPick,
	signerPatchForClearedAccount,
	signerPatchForPendingInvite,
	signerPatchForTypedEmail,
	uploadDraftToSigningDetails,
	validateUploadDocumentDraft,
	type UploadDocumentDraft,
} from "./upload-document-draft"

const uploader = { name: "Ana Cruz", firstName: "Ana", lastName: "Cruz", email: "ana@example.com" }

function draftWith(...patches: Array<Partial<UploadDocumentDraft["signers"][number]>>) {
	const draft = changePartyType(createUploadDocumentDraft(uploader, null), "multiple")
	draft.mode = "in_person"
	draft.signers = [
		{ ...draft.signers[0]!, capacity: "individual", signingType: "to_sign" },
		...patches.map(patch => ({
			...createEmptySigner(),
			role: "witness" as const,
			signingType: "to_sign" as const,
			...patch,
		})),
	]
	return draft
}

describe("signer account patches (QUA-762)", () => {
	it("fills every name part the account has and locks them", () => {
		expect(
			signerPatchForAccountPick({
				email: "Ben@Example.com",
				firstName: "Ben",
				middleName: "Santos",
				lastName: "Reyes",
				suffix: "Jr.",
			})
		).toEqual({
			email: "ben@example.com",
			firstName: "Ben",
			middleName: "Santos",
			lastName: "Reyes",
			suffix: "Jr.",
			accountStatus: "linked",
			accountNamesLocked: true,
		})
	})

	it("leaves a missing middle name and suffix empty", () => {
		expect(
			signerPatchForAccountPick({ email: "ben@example.com", firstName: "Ben", lastName: "Reyes" })
		).toMatchObject({ middleName: "", suffix: "", accountNamesLocked: true })
	})

	it("replaces names typed earlier when a different account is picked", () => {
		const signer = { ...createEmptySigner(), firstName: "Typo", lastName: "Name", middleName: "X" }
		const next = {
			...signer,
			...signerPatchForAccountPick({ email: "c@x.co", firstName: "Carla", lastName: "Diaz" }),
		}
		expect(next).toMatchObject({ firstName: "Carla", middleName: "", lastName: "Diaz" })
	})

	it("keeps names editable when the account has no structured name", () => {
		expect(signerPatchForAccountPick({ email: "x@y.co" })).toMatchObject({
			accountStatus: "linked",
			accountNamesLocked: false,
		})
	})

	it("clearing resets the email and names and unlocks them", () => {
		expect(signerPatchForClearedAccount()).toEqual({
			email: "",
			firstName: "",
			middleName: "",
			lastName: "",
			suffix: "",
			accountStatus: null,
			accountNamesLocked: false,
		})
	})

	it("editing the email drops a pending-invite mark", () => {
		const signer = {
			...createEmptySigner(),
			email: "new@x.co",
			accountStatus: "pending_invite" as const,
		}
		expect(signerPatchForTypedEmail(signer, "new@x.com")).toEqual({
			email: "new@x.com",
			accountStatus: null,
			accountNamesLocked: false,
		})
		expect(signerPatchForTypedEmail(createEmptySigner(), "abc")).toEqual({ email: "abc" })
	})

	it("stores a pending invitee on the signing details", () => {
		const draft = draftWith(
			{ firstName: "New", lastName: "Person", ...signerPatchForPendingInvite("New@Person.co") },
			{
				...signerPatchForAccountPick({
					email: "ben@example.com",
					firstName: "Ben",
					lastName: "Reyes",
				}),
			}
		)
		const details = uploadDraftToSigningDetails(draft, uploader)
		expect(details.parties[1]).toMatchObject({ email: "new@person.co", pendingInvite: true })
		expect(details.parties[2]).toMatchObject({ email: "ben@example.com", firstName: "Ben" })
		expect(details.parties[2]).not.toHaveProperty("pendingInvite")
		expect(details.parties[0]).not.toHaveProperty("pendingInvite")
	})

	it("still blocks the same email on two signers and the uploader's own email", () => {
		const draft = draftWith(
			{
				firstName: "Ben",
				lastName: "Reyes",
				...signerPatchForAccountPick({ email: "ben@example.com" }),
			},
			{ firstName: "Ben", lastName: "Two", email: "BEN@example.com" },
			{ firstName: "Ana", lastName: "Cruz", email: "ana@example.com" }
		)
		const errors = validateUploadDocumentDraft(draft, { uploaderEmail: uploader.email })
		expect(errors["signers.2.email"]).toMatch(/Another signer already uses this email/)
		expect(errors["signers.3.email"]).toMatch(/This is your email/)
	})
})
