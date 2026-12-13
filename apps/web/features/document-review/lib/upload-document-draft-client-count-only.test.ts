import { DocumentSigningDetailsInputSchema } from "@repo/contracts"
import { describe, expect, it } from "vitest"

import {
	createUploadDocumentDraft,
	setUploaderNotSignerForClient,
	setUploadSignerCount,
	uploadDraftFromSigningDetails,
	uploadDraftToSigningDetails,
	uploadSignerCount,
	validateUploadDocumentDraft,
	withClientUploadDefaults,
} from "./upload-document-draft"

const uploader = { name: "Ana Cruz", firstName: "Ana", lastName: "Cruz", email: "ana@example.com" }
const COUNT_ONLY = { clientMinimal: true, signersByNotary: true } as const

describe("client upload: the notary collects the signers", () => {
	it("starts at 1 signer (the uploader) with Online (REN) picked and nothing else to answer", () => {
		const draft = withClientUploadDefaults(createUploadDocumentDraft(uploader, null))
		expect(uploadSignerCount(draft)).toBe(1)
		expect(draft.partyType).toBe("individual")
		expect(draft.mode).toBe("remote")
		expect(draft.signers).toHaveLength(1)
		expect(draft.signers[0]).toMatchObject({
			isUploader: true,
			role: "client",
			capacity: "individual",
			signingType: "to_sign",
		})
		expect(validateUploadDocumentDraft(draft, { signersByNotary: true })).toEqual({})
	})

	it("keeps a locked mode, swaps Hybrid for REN and returns the same draft when settled", () => {
		expect(withClientUploadDefaults(createUploadDocumentDraft(uploader, null), "remote").mode).toBe(
			"remote"
		)
		const inPerson = withClientUploadDefaults({
			...createUploadDocumentDraft(uploader, null),
			mode: "in_person",
		})
		expect(inPerson.mode).toBe("in_person")
		expect(withClientUploadDefaults(inPerson)).toBe(inPerson)
		const hybrid = withClientUploadDefaults({
			...setUploadSignerCount(createUploadDocumentDraft(uploader, null), 2),
			mode: "hybrid",
		})
		expect(hybrid.mode).toBe("remote")
		expect(hybrid.signers.every(signer => signer.method === null)).toBe(true)
	})

	it("keeps the number of signers when 'I am not a signer' is ticked or unticked (at least 1)", () => {
		const one = withClientUploadDefaults(createUploadDocumentDraft(uploader, null))
		const notSigner = setUploaderNotSignerForClient(one, true)
		expect(notSigner.uploaderNotSigner).toBe(true)
		expect(uploadSignerCount(notSigner)).toBe(1)
		const back = setUploaderNotSignerForClient(notSigner, false)
		expect(back.uploaderNotSigner).toBe(false)
		expect(uploadSignerCount(back)).toBe(1)
		expect(back.partyType).toBe("individual")
		const three = setUploaderNotSignerForClient(setUploadSignerCount(one, 3), true)
		expect(uploadSignerCount(three)).toBe(3)
	})

	it("saves only the uploader and the number of signers, with no placeholder names", () => {
		const draft = setUploadSignerCount(
			withClientUploadDefaults(createUploadDocumentDraft(uploader, null)),
			3
		)
		const details = uploadDraftToSigningDetails(draft, uploader, COUNT_ONLY)
		expect(details).toMatchObject({
			mode: "live",
			partyStructure: "multiple",
			clientPartyCount: 3,
			signersPendingNotary: true,
			notarizationMode: "remote",
		})
		expect(details.parties).toHaveLength(1)
		expect(details.parties[0]).toMatchObject({
			partyIndex: 0,
			name: "Ana Cruz",
			signingStatus: "to_sign",
		})
		expect(details.parties[0]!.requesterOnly).toBeUndefined()
		expect(DocumentSigningDetailsInputSchema.safeParse(details).success).toBe(true)
	})

	it("saves a requester-only uploader with no other party when they are not a signer", () => {
		const draft = setUploadSignerCount(
			setUploaderNotSignerForClient(
				withClientUploadDefaults(createUploadDocumentDraft(uploader, null)),
				true
			),
			2
		)
		const details = uploadDraftToSigningDetails(draft, uploader, COUNT_ONLY)
		expect(details.parties).toEqual([
			expect.objectContaining({ partyIndex: 0, requesterOnly: true, signingStatus: null }),
		])
		expect(details.clientPartyCount).toBe(2)
		expect(details.partyStructure).toBe("multiple")
		expect(DocumentSigningDetailsInputSchema.safeParse(details).success).toBe(true)
		// Without the count-only marker, a requester-only uploader still needs another signer.
		const { signersPendingNotary: _pending, ...withoutMarker } = details
		void _pending
		expect(DocumentSigningDetailsInputSchema.safeParse(withoutMarker).success).toBe(false)
	})

	it("single signer who is the uploader saves as an individual document", () => {
		const draft = withClientUploadDefaults(createUploadDocumentDraft(uploader, null))
		const details = uploadDraftToSigningDetails(draft, uploader, COUNT_ONLY)
		expect(details.partyStructure).toBe("individual")
		expect(details.clientPartyCount).toBe(1)
		expect(DocumentSigningDetailsInputSchema.safeParse(details).success).toBe(true)
	})

	it("restores the number of signers when re-uploading a cancelled request", () => {
		const draft = setUploadSignerCount(
			setUploaderNotSignerForClient(
				withClientUploadDefaults(createUploadDocumentDraft(uploader, null)),
				true
			),
			2
		)
		const restored = uploadDraftFromSigningDetails(
			uploadDraftToSigningDetails(draft, uploader, COUNT_ONLY),
			uploader
		)
		expect(restored.uploaderNotSigner).toBe(true)
		expect(uploadSignerCount(restored)).toBe(2)
	})
})


describe("client upload: signersPendingNotary only when someone is left to collect", () => {
	const pending = (draft: ReturnType<typeof createUploadDocumentDraft>) =>
		uploadDraftToSigningDetails(draft, uploader, COUNT_ONLY).signersPendingNotary

	it("Case 1: the uploader is the only signer, so nothing is pending", () => {
		const draft = withClientUploadDefaults(createUploadDocumentDraft(uploader, null))
		expect(pending(draft)).toBeUndefined()
		const details = uploadDraftToSigningDetails(draft, uploader, COUNT_ONLY)
		expect(details.clientPartyCount).toBe(1)
		expect(details.parties).toHaveLength(1)
		expect(details.parties[0]!.requesterOnly).toBeUndefined()
		expect(DocumentSigningDetailsInputSchema.safeParse(details).success).toBe(true)
	})

	it("Case 2: the uploader signs and others sign too, so the notary must collect them", () => {
		const draft = setUploadSignerCount(
			withClientUploadDefaults(createUploadDocumentDraft(uploader, null)),
			2
		)
		expect(pending(draft)).toBe(true)
	})

	it("Case 3: the uploader is not a signer, even for one signer", () => {
		const one = setUploaderNotSignerForClient(
			withClientUploadDefaults(createUploadDocumentDraft(uploader, null)),
			true
		)
		expect(pending(one)).toBe(true)
		expect(pending(setUploadSignerCount(one, 3))).toBe(true)
	})
})