import { describe, expect, it } from "vitest"

import type { UploadedDocument } from "../components/documents-upload-step"
import {
	hasUploadedDocuments,
	resolveUploadRequestTitle,
} from "./group-uploaded-documents-by-type"

function doc(partial: Pick<UploadedDocument, "fileObjectId" | "displayName">): UploadedDocument {
	return {
		sizeBytes: 100,
		mimeType: "application/pdf",
		...partial,
	}
}

describe("hasUploadedDocuments", () => {
	it("returns false when no files are attached", () => {
		expect(hasUploadedDocuments([])).toBe(false)
	})

	it("returns true when at least one file is attached", () => {
		expect(hasUploadedDocuments([doc({ fileObjectId: "1", displayName: "contract.pdf" })])).toBe(
			true
		)
	})
})

describe("resolveUploadRequestTitle", () => {
	it("returns empty string when no files are attached", () => {
		expect(resolveUploadRequestTitle([])).toBe("")
	})

	it("uses the filename for a single upload", () => {
		expect(
			resolveUploadRequestTitle([doc({ fileObjectId: "1", displayName: "Affidavit of Loss.pdf" })])
		).toBe("Affidavit of Loss")
	})

	it("summarizes multiple uploads from the first filename", () => {
		expect(
			resolveUploadRequestTitle([
				doc({ fileObjectId: "1", displayName: "contract.pdf" }),
				doc({ fileObjectId: "2", displayName: "annex-a.pdf" }),
			])
		).toBe("contract + 1 more")
	})
})
