import {
	BATCH_MAX_FILES,
	BATCH_MAX_TOTAL_BYTES,
	suggestDocumentCategory,
	summarizeCategoryCounts,
} from "./document-category"
import {
	detectLayoutOutliers,
	projectFieldsForPage,
	resolveTargetPage,
} from "./batch-layout-anchoring"
import { buildBatchManifestCsv } from "./batch-manifest-csv"

describe("Enterprise batch notarization domain libs", () => {
	describe("document-category", () => {
		it("auto-suggests PH notarial categories from filename and title", () => {
			expect(suggestDocumentCategory("Affidavit_of_Loss_Juan.pdf")).toBe("Affidavit")
			expect(suggestDocumentCategory("SPA_Property_2026.pdf")).toBe("Special Power of Attorney")
			expect(suggestDocumentCategory("Board_Resolution_014.pdf")).toBe("Board Resolution")
			expect(suggestDocumentCategory("Secretarys_Certificate_Acme.pdf")).toBe("Secretary's Certificate")
			expect(suggestDocumentCategory("Deed_of_Absolute_Sale.pdf")).toBe("Deed of Sale")
			expect(suggestDocumentCategory("RandomScan001.pdf")).toBe("Other")
		})

		it("aggregates category counts and excludes flagged files from included totals", () => {
			const summary = summarizeCategoryCounts([
				{ documentCategory: "Affidavit", pageCount: 2, reviewExcluded: false },
				{ documentCategory: "Affidavit", pageCount: 3, reviewExcluded: true },
				{ documentCategory: "Board Resolution", pageCount: 4, reviewExcluded: false },
				{ documentCategory: null, pageCount: 1, reviewExcluded: false },
			])
			expect(summary).toEqual([
				{ category: "Affidavit", count: 2, includedCount: 1, excludedCount: 1, totalPages: 2 },
				{ category: "Board Resolution", count: 1, includedCount: 1, excludedCount: 0, totalPages: 4 },
				{ category: "Other", count: 1, includedCount: 1, excludedCount: 0, totalPages: 1 },
			])
			expect(BATCH_MAX_FILES).toBe(100)
			expect(BATCH_MAX_TOTAL_BYTES).toBe(1024 * 1024 * 1024)
		})
	})

	describe("batch-layout-anchoring", () => {
		it("resolves last_page, from_end, and fixed_page for variable-length PDFs", () => {
			expect(resolveTargetPage(2, "last_page")).toBe(2)
			expect(resolveTargetPage(14, "last_page")).toBe(14)
			expect(resolveTargetPage(5, "from_end", 1)).toBe(4)
			expect(resolveTargetPage(1, "from_end", 3)).toBe(1)
			expect(resolveTargetPage(3, "fixed_page", 5)).toBe(3)
			expect(resolveTargetPage(10, "fixed_page", 2)).toBe(2)
		})

		it("flags page-size and orientation outliers while passing matching pages", () => {
			const outliers = detectLayoutOutliers(
				{ widthPt: 612, heightPt: 792 }, // Letter Portrait
				[
					{ fileObjectId: "f1", displayName: "match.pdf", pageCount: 2, targetPage: 2, widthPt: 612, heightPt: 792 },
					{ fileObjectId: "f2", displayName: "legal.pdf", pageCount: 3, targetPage: 3, widthPt: 612, heightPt: 1008 },
					{ fileObjectId: "f3", displayName: "landscape.pdf", pageCount: 2, targetPage: 2, widthPt: 792, heightPt: 612 },
				]
			)
			expect(outliers).toHaveLength(2)
			expect(outliers[0]?.fileObjectId).toBe("f2")
			expect(outliers[0]?.reasons[0]).toContain("Legal Portrait")
			expect(outliers[1]?.fileObjectId).toBe("f3")
			expect(outliers[1]?.reasons.some(r => r.includes("Landscape"))).toBe(true)
		})

		it("clamps projected fields within page bounds", () => {
			const projected = projectFieldsForPage(
				[{ role: "notary", type: "signature", x: 580, y: 900, width: 140, height: 60 }],
				3,
				{ widthPt: 612, heightPt: 792 }
			)
			expect(projected[0]?.page).toBe(3)
			expect(projected[0]?.x).toBe(472)
			expect(projected[0]?.y).toBe(732)
		})
	})

	describe("batch-manifest-csv", () => {
		it("builds RFC-4180 CSV with PHT timestamps and verification links", () => {
			const csv = buildBatchManifestCsv([
				{
					index: 1,
					filename: 'Acme, Inc. "Master" SPA.pdf',
					category: "Special Power of Attorney",
					documentNo: "101",
					pageNo: "21",
					bookNo: "I",
					series: "2026",
					notarizedAtIso: "2026-12-19T10:30:00.000Z",
					verificationCode: "ABC123",
					verificationUrl: "https://stg2.notario.ph/verify/document/ABC123",
					status: "sealed",
				},
			])
			expect(csv).toContain('"Acme, Inc. ""Master"" SPA.pdf"')
			expect(csv).toContain("Special Power of Attorney")
			expect(csv).toContain("https://stg2.notario.ph/verify/document/ABC123")
			expect(csv).toContain("PHT")
		})
	})
})
