import { describe, expect, it } from "vitest"

import {
	copyDocumentDetailsFrom,
	copySourceOptions,
	restoreDocumentEntry,
} from "./copy-document-details"
import { createInitialNotarizationDocumentDetails } from "./notarization-request-details"
import {
	changePartyType,
	createUploadDocumentDraft,
	setUploaderNotSigner,
	type UploadDocumentDraft,
} from "./upload-document-draft"

const uploader = { firstName: "Ana", lastName: "Cruz", email: "ana@example.com" }

function docTwoDraft(): UploadDocumentDraft {
	const draft = changePartyType(createUploadDocumentDraft(uploader, null), "multiple")
	draft.mode = "remote"
	draft.signers[1] = {
		...draft.signers[1]!,
		firstName: "Ben",
		lastName: "Reyes",
		email: "ben@example.com",
		role: "client",
		signingType: "to_sign",
	}
	return draft
}

describe("copyDocumentDetailsFrom", () => {
	it("copies details and signers from the chosen document into the target only", () => {
		const details = {
			...createInitialNotarizationDocumentDetails(),
			purposeOfNotarization: "Bank requirement",
		}
		const result = copyDocumentDetailsFrom({
			sourceId: "doc-2",
			targetId: "doc-3",
			detailsByFile: { "doc-2": details },
			draftsByFile: { "doc-2": docTwoDraft() },
			uploader,
		})
		expect(result.detailsByFile["doc-3"]).toEqual(details)
		expect(result.detailsByFile["doc-3"]).not.toBe(details)
		const copied = result.draftsByFile["doc-3"]!
		expect(copied.partyType).toBe("multiple")
		expect(copied.mode).toBe("remote")
		expect(copied.signers[1]).toMatchObject({ email: "ben@example.com", role: "client" })
		expect(copied.signers[1]!.key).not.toBe(result.draftsByFile["doc-2"]!.signers[1]!.key)
		expect(result.draftsByFile["doc-1"]).toBeUndefined()
		expect(result.snapshot).toEqual({ targetId: "doc-3", details: undefined, draft: undefined })
	})

	it('carries the "I\'m not a signer" choice', () => {
		const source = setUploaderNotSigner(docTwoDraft(), true)
		const result = copyDocumentDetailsFrom({
			sourceId: "doc-2",
			targetId: "doc-3",
			detailsByFile: {},
			draftsByFile: { "doc-2": source },
			uploader,
		})
		expect(result.draftsByFile["doc-3"]!.uploaderNotSigner).toBe(true)
	})

	it("undo puts back the target's previous values, or removes a fresh entry", () => {
		const previous = createUploadDocumentDraft(uploader, null)
		const result = copyDocumentDetailsFrom({
			sourceId: "doc-2",
			targetId: "doc-3",
			detailsByFile: {},
			draftsByFile: { "doc-2": docTwoDraft(), "doc-3": previous },
			uploader,
		})
		const restored = restoreDocumentEntry(result.draftsByFile, "doc-3", result.snapshot.draft)
		expect(restored["doc-3"]).toBe(previous)
		const details = restoreDocumentEntry(result.detailsByFile, "doc-3", result.snapshot.details)
		expect("doc-3" in details).toBe(false)
	})
})

describe("copySourceOptions", () => {
	const documents = [
		{ fileObjectId: "doc-1", displayName: "Affidavit.pdf" },
		{ fileObjectId: "doc-2", displayName: " " },
		{ fileObjectId: "doc-3", displayName: null },
	]

	it("lists only the documents before the target, by name", () => {
		expect(copySourceOptions(documents, "doc-3")).toEqual([
			{ id: "doc-1", label: "Affidavit.pdf" },
			{ id: "doc-2", label: "Document 2" },
		])
		expect(copySourceOptions(documents, "doc-2")).toEqual([
			{ id: "doc-1", label: "Affidavit.pdf" },
		])
	})

	it("is empty on the first document, with a single document, or an unknown target", () => {
		expect(copySourceOptions(documents, "doc-1")).toEqual([])
		expect(copySourceOptions(documents.slice(0, 1), "doc-1")).toEqual([])
		expect(copySourceOptions(documents, "missing")).toEqual([])
	})
})
