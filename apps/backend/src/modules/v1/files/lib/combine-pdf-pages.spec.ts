import { PDFDocument } from "pdf-lib"

import { combinePdfPages, UnreadablePdfPageError } from "./combine-pdf-pages"

/** A PDF whose pages are as wide as [widths], so order can be read back. */
async function pdfOfWidths(...widths: number[]): Promise<Uint8Array> {
	const doc = await PDFDocument.create()
	for (const width of widths) doc.addPage([width, 800])
	return doc.save()
}

describe("combinePdfPages (MUL-2)", () => {
	it("joins every page of every source, in the order given", async () => {
		const combined = await PDFDocument.load(
			await combinePdfPages([
				await pdfOfWidths(300),
				await pdfOfWidths(400, 450),
				await pdfOfWidths(500),
			])
		)
		expect(combined.getPages().map(page => page.getWidth())).toEqual([300, 400, 450, 500])
	})

	it("names the source that is not a PDF", async () => {
		await expect(
			combinePdfPages([await pdfOfWidths(300), new TextEncoder().encode("not a pdf")])
		).rejects.toEqual(new UnreadablePdfPageError(1))
	})
})
