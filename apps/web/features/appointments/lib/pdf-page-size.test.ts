import { PDFDocument } from "pdf-lib"

import { inspectPdfPageSize } from "./pdf-page-size"

async function pdfBlob(sizes: Array<{ width: number; height: number }>): Promise<Blob> {
	const document = await PDFDocument.create()
	for (const size of sizes) document.addPage([size.width, size.height])
	return new Blob([await document.save()], { type: "application/pdf" })
}

describe("inspectPdfPageSize", () => {
	it("identifies a Letter document and reports its dimensions", async () => {
		await expect(inspectPdfPageSize(await pdfBlob([{ width: 612, height: 792 }]))).resolves.toEqual(
			{
				label: "Letter",
				dimensions: "8.50 × 11.00 in",
				pageCount: 1,
			}
		)
	})

	it("identifies a Legal document", async () => {
		await expect(
			inspectPdfPageSize(await pdfBlob([{ width: 612, height: 1008 }]))
		).resolves.toEqual({
			label: "Legal",
			dimensions: "8.50 × 14.00 in",
			pageCount: 1,
		})
	})

	it("reports mixed page sizes", async () => {
		await expect(
			inspectPdfPageSize(
				await pdfBlob([
					{ width: 612, height: 792 },
					{ width: 612, height: 1008 },
				])
			)
		).resolves.toEqual({
			label: "Mixed page sizes",
			dimensions: "See individual pages",
			pageCount: 2,
		})
	})
})
