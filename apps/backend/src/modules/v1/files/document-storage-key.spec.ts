import {
	buildDocumentStorageKey,
	DOCUMENT_STORAGE_PLATFORM,
	isTenantOwnedStorageKey,
	safeOriginalFileName,
	safePathSegment,
} from "./document-storage-key"

describe("document-storage-key", () => {
	it("builds QuanbyLegal / org / person / documents / subOrg / fileId / name", () => {
		expect(
			buildDocumentStorageKey({
				orgName: "Montesor Lawfirm",
				personName: "Atty. Juan Dela Cruz",
				subOrgId: "sub-org-1",
				objectId: "file-1",
				originalName: "Deed of Sale.pdf",
			})
		).toBe(
			`${DOCUMENT_STORAGE_PLATFORM}/Montesor Lawfirm/Atty. Juan Dela Cruz/documents/sub-org-1/file-1/Deed_of_Sale.pdf`
		)
	})

	it("sanitizes path segments and falls back when empty", () => {
		expect(safePathSegment("  A / B \\ C  ", "x")).toBe("A - B - C")
		expect(safePathSegment("   ", "Workspace")).toBe("Workspace")
		expect(safeOriginalFileName("../../evil name!.pdf")).toBe("evil_name_.pdf")
	})

	it("accepts legacy and new tenant-owned keys", () => {
		expect(isTenantOwnedStorageKey("sub-1/file-1/a.pdf", "sub-1")).toBe(true)
		expect(
			isTenantOwnedStorageKey(
				"QuanbyLegal/Firm/ENP/documents/sub-1/file-1/a.pdf",
				"sub-1"
			)
		).toBe(true)
		expect(isTenantOwnedStorageKey("other/file-1/a.pdf", "sub-1")).toBe(false)
		expect(isTenantOwnedStorageKey("QuanbyLegal/Firm/ENP/documents/sub-1/", "sub-1")).toBe(
			false
		)
		expect(isTenantOwnedStorageKey("sub-1/", "sub-1")).toBe(false)
	})
})
