import { describe, expect, it } from "vitest"

import {
	applyDocumentSigningStatus,
	createUploadDocumentDraft,
	setUploaderNotSigner,
	setUploaderNotSignerForClient,
	setUploadSignerCount,
	signerDisplayNumber,
	UPLOAD_SIGNER_COUNT_MAX,
	uploadDraftToSigningDetails,
	uploadSignerCount,
	validateUploadDocumentDraft,
} from "./upload-document-draft"

const uploader = { name: "Ana Cruz", firstName: "Ana", lastName: "Cruz", email: "ana@example.com" }

describe("client signer count", () => {
	it("starts unset, then one signer is the uploader alone", () => {
		const draft = createUploadDocumentDraft(uploader, null)
		expect(uploadSignerCount(draft)).toBe(0)
		const one = setUploadSignerCount(draft, 1)
		expect(one.partyType).toBe("individual")
		expect(one.signers).toHaveLength(1)
		expect(one.signers[0]!.isUploader).toBe(true)
		expect(uploadSignerCount(one)).toBe(1)
	})

	it("adds empty signer rows after the uploader and trims from the end", () => {
		const three = setUploadSignerCount(createUploadDocumentDraft(uploader, null), 3)
		expect(three.partyType).toBe("multiple")
		expect(three.signers).toHaveLength(3)
		expect(three.signers[0]!.isUploader).toBe(true)
		expect(three.signers[1]!.isUploader).toBe(false)
		const keptKey = three.signers[1]!.key
		const two = setUploadSignerCount(three, 2)
		expect(two.signers.map(signer => signer.key)).toEqual([three.signers[0]!.key, keptKey])
		expect(uploadSignerCount(two)).toBe(2)
	})

	it("does not count an uploader who is not signing", () => {
		const notSigning = setUploaderNotSigner(createUploadDocumentDraft(uploader, null), true)
		expect(uploadSignerCount(notSigning)).toBe(1)
		const two = setUploadSignerCount(notSigning, 2)
		expect(two.signers).toHaveLength(3)
		expect(uploadSignerCount(two)).toBe(2)
		expect(uploadDraftToSigningDetails(two, uploader).parties[0]).toMatchObject({
			requesterOnly: true,
		})
	})

	it("clamps to 1..max and drops Hybrid for a single signer", () => {
		const draft = createUploadDocumentDraft(uploader, null)
		expect(uploadSignerCount(setUploadSignerCount(draft, 0))).toBe(1)
		expect(uploadSignerCount(setUploadSignerCount(draft, 999))).toBe(UPLOAD_SIGNER_COUNT_MAX)
		const hybrid = { ...setUploadSignerCount(draft, 2), mode: "hybrid" as const }
		expect(setUploadSignerCount(hybrid, 1).mode).toBeNull()
	})

	it("asks for the number of signers when it is not set", () => {
		const errors = validateUploadDocumentDraft(createUploadDocumentDraft(uploader, null), {
			uploaderEmail: uploader.email,
			signerCountWording: true,
		})
		expect(errors.partyType).toBe("Set the number of signers for this document.")
	})

	it("numbers visible signers from 1 whether or not the uploader signs", () => {
		const signing = setUploadSignerCount(createUploadDocumentDraft(uploader, null), 3)
		expect(signing.signers.map((_, i) => signerDisplayNumber(signing, i))).toEqual([1, 2, 3])
		const notSigning = setUploaderNotSignerForClient(signing, true)
		expect(notSigning.uploaderNotSigner).toBe(true)
		// The hidden uploader row is skipped: the first remaining signer is Signer 1.
		expect(signerDisplayNumber(notSigning, 1)).toBe(1)
		expect(signerDisplayNumber(notSigning, 2)).toBe(2)
		const back = setUploaderNotSignerForClient(notSigning, false)
		expect(back.uploaderNotSigner).toBe(false)
		expect(signerDisplayNumber(back, 0)).toBe(1)
	})

	it("defaults listed signers to principal / individual and shares one signing answer", () => {
		const base = setUploadSignerCount(createUploadDocumentDraft(uploader, null), 2)
		const answered = applyDocumentSigningStatus(base, {
			signingType: "pre_signed",
			signedAt: "2026-10-30",
			signedLocation: "Quezon City",
		})
		const withEmail = {
			...answered,
			mode: "in_person" as const,
			signers: answered.signers.map((signer, i) =>
				i === 1
					? { ...signer, firstName: "Ben", lastName: "Reyes", email: "ben@example.com" }
					: signer
			),
		}
		const details = uploadDraftToSigningDetails(withEmail, uploader, { clientMinimal: true })
		expect(details.mode).toBe("pre_signed")
		for (const party of details.parties) {
			expect(party).toMatchObject({
				signingStatus: "pre_signed",
				signedLocation: "Quezon City",
				principalCapacity: "individual",
			})
		}
		expect(details.parties[1]).toMatchObject({ role: "client" })
		expect(
			validateUploadDocumentDraft(withEmail, {
				uploaderEmail: uploader.email,
				signerCountWording: true,
			})
		).toEqual({})
	})

	it("does not ask for role or capacity on the slim client form", () => {
		const draft = {
			...setUploadSignerCount(createUploadDocumentDraft(uploader, null), 2),
			mode: "in_person" as const,
		}
		const errors = validateUploadDocumentDraft(
			{
				...draft,
				signers: draft.signers.map(signer => ({ ...signer, role: null, capacity: null })),
			},
			{ uploaderEmail: uploader.email, signerCountWording: true }
		)
		expect(Object.keys(errors).some(key => /role|capacity/.test(key))).toBe(false)
	})
})
