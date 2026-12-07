import { PDFDocument } from "pdf-lib"

import {
	createPdfCapture,
	mergePdfBuffers,
	notarialRequestReleasedCopyFilename,
	releaseIncludesSealedCopy,
} from "./notarial-request-release-pdf"

async function pdfWithPages(count: number): Promise<Buffer> {
	const doc = await PDFDocument.create()
	for (let i = 0; i < count; i++) doc.addPage([300, 300])
	return Buffer.from(await doc.save())
}

describe("notarial request released copy PDF", () => {
	it("is the approval letter pages followed by the attached record pages, in one PDF", async () => {
		const merged = await mergePdfBuffers([await pdfWithPages(2), await pdfWithPages(3)])
		const doc = await PDFDocument.load(merged)
		expect(doc.getPageCount()).toBe(5)
	})

	it("fails loudly when an attached record cannot be read", async () => {
		await expect(
			mergePdfBuffers([await pdfWithPages(1), Buffer.from("not a pdf")])
		).rejects.toThrow(/PDF part 2 of 2/)
	})

	it("attaches the sealed copy only when the box was ticked", () => {
		expect(releaseIncludesSealedCopy(["notarized_document", "enb_entry"])).toBe(true)
		expect(releaseIncludesSealedCopy(["enb_entry"])).toBe(false)
		expect(releaseIncludesSealedCopy(null)).toBe(false)
	})

	it("names the file for the client", () => {
		expect(notarialRequestReleasedCopyFilename("CTC-20261207-ABC 1")).toBe(
			"Approved-CTC-CTC-20261207-ABC-1.pdf"
		)
	})

	it("captures the bytes a streaming service sends", () => {
		const { res, bytes } = createPdfCapture()
		res.setHeader("Content-Type", "application/pdf")
		res.status(200).send(Buffer.from("%PDF-1"))
		expect(bytes()?.toString()).toBe("%PDF-1")
	})
})
