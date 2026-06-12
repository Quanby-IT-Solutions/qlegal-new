import { PDFDocument, StandardFonts } from "pdf-lib"

import { stampNotarialBookFooterOnPdf } from "./stamp-enb-entry-on-notarized-pdf"

async function blankPdf(): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const page = doc.addPage([612, 792])
	const font = await doc.embedFont(StandardFonts.Helvetica)
	page.drawText("Notarized document body", { x: 72, y: 700, size: 12, font })
	return Buffer.from(await doc.save())
}

describe("stampNotarialBookFooterOnPdf", () => {
	it("adds Doc./Page/Book/Series on the last page", async () => {
		const input = await blankPdf()
		const output = await stampNotarialBookFooterOnPdf(input, {
			docNo: "106",
			pageNo: "106",
			bookNo: "7",
			seriesYear: "2026",
		})
		const text = output.toString("latin1")
		expect(text).toContain("Doc. No. 106;")
		expect(text).toContain("Page No. 106;")
		expect(text).toContain("Book No. 7;")
		expect(text).toContain("Series of 2026.")
	})

	it("stamps when the PDF only has blank SC template labels", async () => {
		const doc = await PDFDocument.create()
		const page = doc.addPage([612, 792])
		const font = await doc.embedFont(StandardFonts.Helvetica)
		page.drawText("Doc. No. __________", { x: 72, y: 150, size: 10, font })
		page.drawText("Page No. __________", { x: 72, y: 138, size: 10, font })
		page.drawText("Book No. __________", { x: 72, y: 126, size: 10, font })
		page.drawText("Series of __________.", { x: 72, y: 114, size: 10, font })
		const input = Buffer.from(await doc.save())

		const output = await stampNotarialBookFooterOnPdf(input, {
			docNo: "29",
			pageNo: "29",
			bookNo: "6",
			seriesYear: "2024",
		})
		const text = output.toString("latin1")
		expect(text).toContain("Doc. No. 29;")
		expect(text).toContain("Book No. 6;")
	})

	it("does not double-stamp when footer already present", async () => {
		const once = await stampNotarialBookFooterOnPdf(await blankPdf(), {
			docNo: "1",
			pageNo: "1",
			bookNo: "1",
			seriesYear: "2026",
		})
		const filled = await stampNotarialBookFooterOnPdf(once, {
			docNo: "1",
			pageNo: "1",
			bookNo: "1",
			seriesYear: "2026",
		})
		const twice = await stampNotarialBookFooterOnPdf(filled, {
			docNo: "99",
			pageNo: "99",
			bookNo: "12",
			seriesYear: "2025",
		})
		const text = twice.toString("latin1")
		expect(text).toContain("Doc. No. 1;")
		expect(text).not.toContain("Doc. No. 99;")
	})
})
