import { PDFDocument } from "pdf-lib"

import { combinePdfPages, UnreadablePdfPageError } from "./combine-pdf-pages"

/** A 1x1 transparent PNG. */
const PNG_1X1 = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
	"base64"
)

async function pdfWithPages(count: number): Promise<Uint8Array> {
	const doc = await PDFDocument.create()
	for (let i = 0; i < count; i += 1) doc.addPage([200, 300])
	return doc.save()
}

describe("combinePdfPages", () => {
	it("keeps every page of every PDF, in order", async () => {
		const bytes = await combinePdfPages([
			{ bytes: await pdfWithPages(2), mime: "application/pdf" },
			{ bytes: await pdfWithPages(1), mime: "application/pdf" },
		])
		const combined = await PDFDocument.load(bytes)
		expect(combined.getPageCount()).toBe(3)
	})

	it("turns a photographed page into one page the size of the image", async () => {
		const bytes = await combinePdfPages([
			{ bytes: await pdfWithPages(1), mime: "application/pdf" },
			{ bytes: PNG_1X1, mime: "image/png" },
		])
		const combined = await PDFDocument.load(bytes)
		expect(combined.getPageCount()).toBe(2)
		expect(combined.getPage(1).getSize()).toEqual({ width: 1, height: 1 })
	})

	it("names the position of a source it cannot read", async () => {
		const attempt = combinePdfPages([
			{ bytes: await pdfWithPages(1), mime: "application/pdf" },
			{ bytes: new Uint8Array([1, 2, 3]), mime: "application/pdf" },
		])
		await expect(attempt).rejects.toBeInstanceOf(UnreadablePdfPageError)
		await expect(attempt).rejects.toMatchObject({ index: 1 })
	})
})
