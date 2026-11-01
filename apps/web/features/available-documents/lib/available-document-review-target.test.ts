import { describe, expect, it } from "vitest"

import { availableDocumentReviewTarget } from "./available-document-review-target"

describe("availableDocumentReviewTarget", () => {
	const files = [
		{ documentKey: "deed", fileObjectId: "file-deed", displayName: "deed.pdf" },
		{
			documentKey: "other",
			fileObjectId: "file-other",
			displayName: "clearance.pdf",
		},
		{
			documentKey: "gone",
			fileObjectId: "file-gone",
			displayName: "old.pdf",
			removedAt: "2026-01-01",
		},
	]

	it("opens the file for that row", () => {
		expect(
			availableDocumentReviewTarget(files, { documentKey: "other", documentName: "clearance.pdf" })
		).toMatchObject({ fileObjectId: "file-other", displayName: "clearance.pdf" })
	})

	it("skips a removed file", () => {
		expect(
			availableDocumentReviewTarget(files, { documentKey: "gone", documentName: "old.pdf" })
		).toMatchObject({ fileObjectId: "file-deed", displayName: "deed.pdf" })
	})

	it("carries the file's signing parties and mode for the Review dialog", () => {
		const parties = [
			{ name: "Maya Cruz", signingStatus: "pre_signed" },
			{ name: "Jose Reyes", signingStatus: "to_sign" },
		]
		expect(
			availableDocumentReviewTarget(
				[
					{
						documentKey: "deed",
						fileObjectId: "file-deed",
						displayName: "deed.pdf",
						clientSigningDetails: { parties },
						clientSigningMode: "pre_signed",
					},
				],
				{ documentKey: "deed", documentName: "deed.pdf" },
				"live"
			)
		).toEqual({
			fileObjectId: "file-deed",
			displayName: "deed.pdf",
			notarizationMode: null,
			signingParties: parties,
			signingMode: "pre_signed",
		})
	})
})
