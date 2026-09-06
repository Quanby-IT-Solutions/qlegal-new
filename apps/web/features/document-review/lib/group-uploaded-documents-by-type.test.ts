import { describe, expect, it } from "vitest"

import type { UploadedDocument } from "../components/documents-upload-step"
import {
	canSubmitDocumentUpload,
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
	it("returns empty string when no files are attached for notarization", () => {
		expect(resolveUploadRequestTitle([])).toBe("")
	})

	it("returns Consultation when no files are attached for consultation", () => {
		expect(resolveUploadRequestTitle([], { appointmentPurpose: "consultation" })).toBe(
			"Consultation"
		)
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

describe("canSubmitDocumentUpload", () => {
	it("requires documents for notarization", () => {
		expect(
			canSubmitDocumentUpload({
				appointmentPurpose: "notarization",
				documents: [],
				note: "hello",
			})
		).toBe(false)
	})

	it("allows consultation with only a note", () => {
		expect(
			canSubmitDocumentUpload({
				appointmentPurpose: "consultation",
				documents: [],
				note: "Need legal advice",
			})
		).toBe(true)
	})

	it("allows consultation with neither note nor documents", () => {
		expect(
			canSubmitDocumentUpload({
				appointmentPurpose: "consultation",
				documents: [],
				note: "   ",
			})
		).toBe(true)
	})
})
