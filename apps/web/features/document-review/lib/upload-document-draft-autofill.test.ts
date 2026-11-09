import { describe, expect, it } from "vitest"

import {
	copyEligibleUploadDocumentDraft,
	createUploadDocumentDraft,
	planUploadDraftAutofill,
	propagateUploadDraftAutofillWhileEnabled,
	type UploadDocumentDraft,
	type UploaderIdentity,
} from "./upload-document-draft"

const uploader: UploaderIdentity = {
	name: "Ana Cruz",
	firstName: "Ana",
	lastName: "Cruz",
	email: "client@example.com",
}

const docs = [
	{ fileObjectId: "doc-1", displayName: "one.pdf" },
	{ fileObjectId: "doc-2", displayName: "two.pdf" },
]

function filledIndividual(): UploadDocumentDraft {
	const draft = createUploadDocumentDraft(uploader)
	return {
		partyType: "individual",
		mode: "in_person",
		signers: [
			{
				...draft.signers[0]!,
				signingType: "pre_signed",
				signedAt: "2026-10-30",
				signedLocation: "Quezon City",
				capacity: "individual",
			},
		],
	}
}

describe("upload document draft autofill", () => {
	it("copies party, mode, and signer answers onto other documents", () => {
		const source = filledIndividual()
		const plan = planUploadDraftAutofill(docs, { "doc-1": source }, { uploader })
		expect(plan?.overwrites).toEqual([])
		expect(plan?.nextDrafts["doc-2"]?.partyType).toBe("individual")
		expect(plan?.nextDrafts["doc-2"]?.mode).toBe("in_person")
		expect(plan?.nextDrafts["doc-2"]?.signers[0]).toMatchObject({
			isUploader: true,
			firstName: "Ana",
			signingType: "pre_signed",
			signedAt: "2026-10-30",
			signedLocation: "Quezon City",
		})
		expect(plan?.nextDrafts["doc-2"]?.signers[0]?.key).not.toBe(source.signers[0]?.key)
	})

	it("lists differing signer setups as overwrites and still builds next drafts", () => {
		const source = filledIndividual()
		const dest = createUploadDocumentDraft(uploader)
		dest.partyType = "multiple"
		dest.mode = "remote"
		dest.signers = [
			dest.signers[0]!,
			{
				key: "other",
				isUploader: false,
				firstName: "Maria",
				middleName: "",
				lastName: "Clara",
				suffix: "",
				email: "maria@example.com",
				role: "witness",
				capacity: null,
				signingType: "to_sign",
				signedAt: "",
				signedLocation: "",
				method: null,
			},
		]
		const plan = planUploadDraftAutofill(
			docs,
			{ "doc-1": source, "doc-2": dest },
			{ uploader }
		)
		expect(plan?.overwrites.map(row => row.field)).toEqual(["partyType", "mode", "signers"])
		expect(plan?.nextDrafts["doc-2"]?.partyType).toBe("individual")
		expect(plan?.nextDrafts["doc-2"]?.signers).toHaveLength(1)
	})

	it("propagates onto untouched destinations while autofill stays on", () => {
		const source = filledIndividual()
		const filled = propagateUploadDraftAutofillWhileEnabled({
			autofillEnabled: true,
			documents: docs,
			draftsByFile: { "doc-1": source },
			uploader,
		})
		expect(filled.draftsByFile["doc-2"]?.mode).toBe("in_person")
		expect(filled.draftsByFile["doc-2"]?.signers[0]?.signingType).toBe("pre_signed")

		const pinned = propagateUploadDraftAutofillWhileEnabled({
			autofillEnabled: true,
			documents: docs,
			draftsByFile: {
				"doc-1": source,
				"doc-2": copyEligibleUploadDocumentDraft(createUploadDocumentDraft(uploader), {
					uploader,
				}),
			},
			uploader,
			pinnedIds: new Set(["doc-2"]),
		})
		expect(pinned.draftsByFile["doc-2"]?.partyType).toBeNull()
	})
})
