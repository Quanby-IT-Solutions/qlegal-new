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
				disclaimerAccepted: true,
			})
		).toBe(true)
	})

	it("allows consultation with neither note nor documents", () => {
		expect(
			canSubmitDocumentUpload({
				appointmentPurpose: "consultation",
				documents: [],
				note: "   ",
				disclaimerAccepted: true,
			})
		).toBe(true)
	})

	/**
	 * The Online Consultation Disclaimer is the one thing a consultation cannot be sent
	 * without — a client must not be able to book legal advice while still believing they
	 * have retained the platform. Documents stay optional; the tick does not.
	 */
	it("holds a consultation until the disclaimer is ticked", () => {
		const request = {
			appointmentPurpose: "consultation",
			documents: [],
			note: "Need legal advice",
		} as const

		expect(canSubmitDocumentUpload({ ...request, disclaimerAccepted: false })).toBe(false)
		// Unticked and unmentioned are the same answer: a caller that has not been taught
		// about the disclaimer must not slip past it.
		expect(canSubmitDocumentUpload(request)).toBe(false)
		expect(canSubmitDocumentUpload({ ...request, disclaimerAccepted: true })).toBe(true)
	})

	it("asks nothing of a notarization, which has no such disclaimer", () => {
		expect(
			canSubmitDocumentUpload({
				appointmentPurpose: "notarization",
				documents: [{ fileObjectId: "f1", displayName: "a.pdf" }],
			})
		).toBe(true)
	})
})
