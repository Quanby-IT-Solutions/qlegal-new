import { PDFDocument, PDFName, PDFRawStream, StandardFonts, rgb } from "pdf-lib"

import { REFERENCE_FRAME, referenceDocumentCard } from "@repo/notarial-pdf"
import { measurePdfStyleAllPages } from "@repo/notarial-pdf/testing"

import {
	createPdfCapture,
	CTC_SEAL_STAMP_TEXT,
	mergePdfBuffers,
	notarialRequestReleasedCopyFilename,
	releaseIncludesSealedCopy,
	sealedPackageCertificatePages,
	stampCertifiedTrueCopyOnSealedPages,
} from "./notarial-request-release-pdf"

const A4: [number, number] = [595.92, 842.88]
const PNG_1X1 =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="

async function pdfWithPages(count: number, size: [number, number] = [300, 300]): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	for (let i = 0; i < count; i++) {
		const page = doc.addPage(size)
		page.drawText(`Source page ${i + 1}`, {
			x: 40,
			y: size[1] / 2,
			size: 12,
			font,
			color: rgb(0, 0, 0),
		})
	}
	return Buffer.from(await doc.save())
}

async function imageCountOnPage(pdf: Buffer, pageIndex: number): Promise<number> {
	const src = await PDFDocument.load(pdf)
	const one = await PDFDocument.create()
	const [page] = await one.copyPages(src, [pageIndex])
	one.addPage(page)
	const bytes = await one.save({ useObjectStreams: false })
	const loaded = await PDFDocument.load(bytes)
	let n = 0
	for (const [, obj] of loaded.context.enumerateIndirectObjects()) {
		if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of("Subtype")) === PDFName.of("Image")) {
			n++
		}
	}
	return n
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

	it("treats a multi-page sealed package as content plus one certificate", () => {
		expect(sealedPackageCertificatePages(1)).toBe(0)
		expect(sealedPackageCertificatePages(3)).toBe(1)
	})

	it("stamps CERTIFIED TRUE COPY and the ENP signature inside the seal card, only on sealed content pages", async () => {
		const letter = await pdfWithPages(2, A4)
		const sealed = await pdfWithPages(3, A4)
		const original = Buffer.from(sealed)
		const stamped = await stampCertifiedTrueCopyOnSealedPages(sealed, PNG_1X1, "Christian ENP")
		expect(Buffer.compare(sealed, original)).toBe(0)

		const merged = await mergePdfBuffers([letter, stamped])
		const styles = await measurePdfStyleAllPages(merged)
		expect(styles).toHaveLength(5)

		const card = referenceDocumentCard(A4[0], A4[1])
		expect(card).toBeTruthy()

		const stampedRun = (pageIndex: number) =>
			styles[pageIndex]!.runs.find(run => run.text.includes(CTC_SEAL_STAMP_TEXT))

		// Letter pages (0–1) must stay clean.
		expect(stampedRun(0)).toBeUndefined()
		expect(stampedRun(1)).toBeUndefined()
		expect(await imageCountOnPage(merged, 0)).toBe(0)
		// Sealed content pages (2–3): caption + signature image, inside the card.
		// Certificate (4): neither.
		for (const pageIndex of [2, 3]) {
			const run = stampedRun(pageIndex)
			expect(run).toBeDefined()
			expect(run!.bold).toBe(true)
			expect(run!.y).toBeGreaterThanOrEqual(card!.y)
			expect(run!.y).toBeLessThan(card!.y + card!.height)
			expect(run!.x).toBeGreaterThanOrEqual(card!.x)
			expect(run!.x).toBeLessThan(card!.x + card!.width)
			// Middle column, not floating above the card.
			const columnLeft = card!.x + card!.width * REFERENCE_FRAME.textX
			const columnRight = columnLeft + card!.width * REFERENCE_FRAME.textW
			expect(run!.x).toBeGreaterThanOrEqual(columnLeft - 1)
			expect(run!.x).toBeLessThan(columnRight)
			expect(await imageCountOnPage(merged, pageIndex)).toBe(1)
		}
		expect(stampedRun(4)).toBeUndefined()
		expect(await imageCountOnPage(merged, 4)).toBe(0)
	})
})
