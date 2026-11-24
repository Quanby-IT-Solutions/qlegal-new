import {
	preferredUploadedReviewFileName,
	versionedReviewDisplayName,
} from "./versioned-review-display-name"

describe("preferredUploadedReviewFileName (QUA-298)", () => {
	it("prefers the uploaded display name over the previous label", () => {
		expect(
			preferredUploadedReviewFileName({
				inputDisplayName: "New Deed.pdf",
				uploadedFileNameFromStorage: "storage-name.pdf",
				previousDisplayName: "Old Contract_v2.pdf",
			})
		).toBe("New Deed.pdf")
	})

	it("falls back to the storage file name, then the previous label", () => {
		expect(
			preferredUploadedReviewFileName({
				uploadedFileNameFromStorage: "from-s3.pdf",
				previousDisplayName: "Old.pdf",
			})
		).toBe("from-s3.pdf")
		expect(preferredUploadedReviewFileName({ previousDisplayName: "Old.pdf" })).toBe("Old.pdf")
		expect(preferredUploadedReviewFileName({})).toBe("Document")
	})
})

describe("versionedReviewDisplayName (QUA-298)", () => {
	it("builds `_vN` from the new file name, not the prior document stem", () => {
		expect(versionedReviewDisplayName("Affidavit of Loss.pdf", 2)).toBe("Affidavit of Loss_v2.pdf")
		expect(versionedReviewDisplayName("Old Contract_v2.pdf", 3)).toBe("Old Contract_v3.pdf")
	})

	it("tolerates a bare stem and empty input", () => {
		expect(versionedReviewDisplayName("Deed", 2)).toBe("Deed_v2.pdf")
		expect(versionedReviewDisplayName("   ", 2)).toBe("Document_v2.pdf")
	})
})
