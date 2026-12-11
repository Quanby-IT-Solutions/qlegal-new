import { describe, expect, it } from "vitest"

import {
	createUploadDocumentDraft,
	setUploaderNotSigner,
	setUploadSignerCount,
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
})
