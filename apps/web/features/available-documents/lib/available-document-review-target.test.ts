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
		).toEqual({ fileObjectId: "file-other", displayName: "clearance.pdf" })
	})

	it("skips a removed file", () => {
		expect(
			availableDocumentReviewTarget(files, { documentKey: "gone", documentName: "old.pdf" })
		).toEqual({ fileObjectId: "file-deed", displayName: "deed.pdf" })
	})
})
