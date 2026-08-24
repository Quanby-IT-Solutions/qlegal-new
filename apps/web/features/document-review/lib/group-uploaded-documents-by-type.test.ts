import { describe, expect, it } from "vitest"

import type { UploadedDocument } from "../components/documents-upload-step"
import {
	allUploadedDocumentsHaveTypes,
	groupUploadedDocumentsByType,
	resolveUploadRequestTitle,
} from "./group-uploaded-documents-by-type"

function doc(
	partial: Pick<UploadedDocument, "fileObjectId" | "instrumentSelected" | "instrumentCustomTitle">
): UploadedDocument {
	return {
		displayName: `${partial.fileObjectId}.pdf`,
		sizeBytes: 100,
		mimeType: "application/pdf",
		...partial,
	}
}

describe("groupUploadedDocumentsByType", () => {
	it("groups files that share the same document type", () => {
		const grouped = groupUploadedDocumentsByType([
			doc({
				fileObjectId: "1",
				instrumentSelected: "Affidavit of Loss",
				instrumentCustomTitle: "",
			}),
			doc({
				fileObjectId: "2",
				instrumentSelected: "Special Power of Attorney",
				instrumentCustomTitle: "",
			}),
			doc({
				fileObjectId: "3",
				instrumentSelected: "Affidavit of Loss",
				instrumentCustomTitle: "",
			}),
			doc({
				fileObjectId: "4",
				instrumentSelected: "Deed of Absolute Sale",
				instrumentCustomTitle: "",
			}),
			doc({
				fileObjectId: "5",
				instrumentSelected: "Affidavit of Loss",
				instrumentCustomTitle: "",
			}),
		])

		expect(grouped).toHaveLength(3)
		expect(grouped[0]?.documentType).toBe("Affidavit of Loss")
		expect(grouped[0]?.documents.map(d => d.fileObjectId)).toEqual(["1", "3", "5"])
		expect(grouped[1]?.documentType).toBe("Special Power of Attorney")
		expect(grouped[1]?.documents).toHaveLength(1)
		expect(grouped[2]?.documentType).toBe("Deed of Absolute Sale")
		expect(grouped[2]?.documents).toHaveLength(1)
	})

	it("requires every file to have a type before submit", () => {
		expect(
			allUploadedDocumentsHaveTypes([
				doc({
					fileObjectId: "1",
					instrumentSelected: "Affidavit of Loss",
					instrumentCustomTitle: "",
				}),
				doc({ fileObjectId: "2", instrumentSelected: "", instrumentCustomTitle: "" }),
			])
		).toBe(false)

		expect(
			allUploadedDocumentsHaveTypes([
				doc({
					fileObjectId: "1",
					instrumentSelected: "Affidavit of Loss",
					instrumentCustomTitle: "",
				}),
				doc({
					fileObjectId: "2",
					instrumentSelected: "Affidavit of Loss",
					instrumentCustomTitle: "",
				}),
			])
		).toBe(true)
	})

	it("builds a request title from unique document types", () => {
		expect(
			resolveUploadRequestTitle([
				doc({
					fileObjectId: "1",
					instrumentSelected: "Affidavit of Loss",
					instrumentCustomTitle: "",
				}),
				doc({
					fileObjectId: "2",
					instrumentSelected: "Affidavit of Loss",
					instrumentCustomTitle: "",
				}),
				doc({
					fileObjectId: "3",
					instrumentSelected: "Special Power of Attorney",
					instrumentCustomTitle: "",
				}),
			])
		).toBe("Affidavit of Loss · Special Power of Attorney")
	})
})
