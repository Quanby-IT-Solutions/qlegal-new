import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	pdfHasDoconchainNotarialSeal,
	pdfHasBlankNotarialTemplateLines,
	pdfLooksLikeDoconchainCertificateOfCompletion,
} from "@/utils/doconchain-sealed-pdf-heuristic"

import {
	parseNotarialStamp,
	renderNotarialStampPdf,
	sanitizeForStandardFont,
} from "./render-notarial-stamp"

async function sourcePdf(pages = 2): Promise<Buffer> {
	const doc = await PDFDocument.create()
	const font = await doc.embedFont(StandardFonts.Helvetica)
	for (let i = 0; i < pages; i++) {
		const page = doc.addPage([612, 792])
		page.drawText(`Original page ${i + 1} content`, { x: 50, y: 700, size: 12, font })
	}
	return Buffer.from(await doc.save())
}

const liveStamp = JSON.stringify({
	seal: { type: "seal", enp_name: "Atty. Juan Dela Cruz", enp_role_number: "12345" },
	notary_info: {
		type: "notary",
		atty_name: "Atty. Juan Dela Cruz",
		roll_no: "12345",
		roll_no_date: "01/15/2010",
		commission_no: "NPN-2024-001",
		commission_no_valid_until: "12/31/2026",
		mode_of_notarization: "Remote",
		doc_no: "101",
		page_no: "21",
		book_no: "III",
		series_of: "2026",
		PTR_no: "PTR-998877",
		business_address: "12th Floor, Some Very Long Building Name, Ayala Avenue, Makati City",
		email_address: "juan@example.test",
		quanby_url: "https://app.qlegal.test/verify/commission?npn=NPN-2024-001",
	},
})

/** The same latin1 view the seal heuristic scans. */
function rawText(pdf: Buffer): string {
	return pdf.toString("latin1")
}

// Each case renders a real PDF and, in one case, a QR image. That is ~0.5s when the
// machine is idle but comfortably past jest's 5s default when a full suite runs
// alongside anything else — it failed exactly that way once. The work is genuine, so
// give it room rather than making the assertions weaker.
jest.setTimeout(30_000)

describe("notarial certificate renderer (DS-SEAL-1 / F-06)", () => {
	describe("the certificate is appended, never overlaid", () => {
		it("adds exactly one page and leaves the original pages intact", async () => {
			const source = await sourcePdf(3)
			const out = await renderNotarialStampPdf({ pdf: source, stampJson: liveStamp })
			const before = await PDFDocument.load(source)
			const after = await PDFDocument.load(out)
			expect(before.getPageCount()).toBe(3)
			expect(after.getPageCount()).toBe(4)
		})

		it("keeps the original pages — the certificate is added after them", async () => {
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(1), stampJson: liveStamp })
			const after = await PDFDocument.load(out)
			expect(after.getPageCount()).toBe(2)
			// Page 1 is the original, untouched; the certificate is the appended page.
			expect(after.getPage(0).getSize()).toEqual(after.getPage(1).getSize())
		})

		it("matches the source page size so the certificate prints consistently", async () => {
			const doc = await PDFDocument.create()
			doc.addPage([595, 842]) // A4 rather than Letter
			const out = await renderNotarialStampPdf({
				pdf: Buffer.from(await doc.save()),
				stampJson: liveStamp,
			})
			const after = await PDFDocument.load(out)
			const last = after.getPage(after.getPageCount() - 1)
			expect(Math.round(last.getSize().width)).toBe(595)
			expect(Math.round(last.getSize().height)).toBe(842)
		})
	})

	describe("every required notarial field reaches the page", () => {
		it("renders the seal, commission, notarial book entry and mode", async () => {
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: liveStamp })
			// Drawn page text is Flate-compressed by pdf-lib, so the byte-scannable
			// proof is the Info-dictionary marker written from the same values.
			const text = rawText(out)
			for (const expected of [
				"ELECTRONIC NOTARY PUBLIC",
				"ENP Name: Atty. Juan Dela Cruz",
				"Commission No. & Validity: NPN-2024-001",
				"Mode of Electronic Notarization: Remote",
			]) {
				expect(text).toContain(expected)
			}
		})

		it("omits absent optional fields from the marker rather than emitting empties", async () => {
			const sparse = JSON.stringify({
				seal: { type: "seal", enp_name: "Atty. A", enp_role_number: "1" },
				notary_info: { atty_name: "Atty. A", commission_no: "C-1", IBP_no: "", PTR_no: "   " },
			})
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: sparse })
			const text = rawText(out)
			expect(text).toContain("Commission No. & Validity: C-1")
			expect(text).not.toContain("Mode of Electronic Notarization:")
		})

		it("renders without throwing on a long wrapped business address", async () => {
			// Wrapping correctness is visual; this guards the width maths from crashing.
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: liveStamp })
			expect(out.length).toBeGreaterThan(1000)
		})
	})

	describe("the output satisfies the archive's seal check — the point of DS-SEAL-1", () => {
		it("passes pdfHasDoconchainNotarialSeal, so DS-SEAL-2 can require it unchanged", async () => {
			const before = await sourcePdf()
			expect(pdfHasDoconchainNotarialSeal(before)).toBe(false)

			const after = await renderNotarialStampPdf({ pdf: before, stampJson: liveStamp })
			expect(pdfHasDoconchainNotarialSeal(after)).toBe(true)
		})

		it("is not mistaken for a blank SC template", async () => {
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: liveStamp })
			expect(pdfHasBlankNotarialTemplateLines(out)).toBe(false)
		})

		it("is not mistaken for a certificate of completion audit trail", async () => {
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: liveStamp })
			expect(pdfLooksLikeDoconchainCertificateOfCompletion(out)).toBe(false)
		})
	})

	describe("verification QR", () => {
		it("embeds a QR image when a verification URL is present", async () => {
			const withQr = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: liveStamp })
			const withoutQr = await renderNotarialStampPdf({
				pdf: await sourcePdf(),
				stampJson: JSON.stringify({
					seal: { type: "seal", enp_name: "Atty. A", enp_role_number: "1" },
					notary_info: { atty_name: "Atty. A" },
				}),
			})
			// An embedded PNG makes the document materially larger.
			expect(withQr.length).toBeGreaterThan(withoutQr.length + 500)
		})
	})

	describe("a document that cannot be stamped fails loudly", () => {
		it("rejects bytes that are not a PDF, so no unsealed envelope is ever created", async () => {
			await expect(
				renderNotarialStampPdf({ pdf: Buffer.from("not a pdf"), stampJson: liveStamp })
			).rejects.toThrow(/could not be opened to apply the notarial certificate/)
		})

		it("rejects stamp JSON missing its seal block", async () => {
			expect(() => parseNotarialStamp(JSON.stringify({ notary_info: {} }))).toThrow(
				/missing its seal or notary_info/
			)
		})
	})

	describe("non-ASCII names do not fail a notarization", () => {
		it("renders a name carrying ñ and curly quotes without throwing", async () => {
			const accented = JSON.stringify({
				seal: { type: "seal", enp_name: "Atty. Peña O’Brien", enp_role_number: "99" },
				notary_info: {
					atty_name: "Atty. Peña O’Brien",
					business_address: "Ñuñoa — Suite 5 “A”",
					commission_no: "C-9",
				},
			})
			const out = await renderNotarialStampPdf({ pdf: await sourcePdf(), stampJson: accented })
			expect(out.length).toBeGreaterThan(0)
		})

		it("substitutes rather than dropping characters", () => {
			expect(sanitizeForStandardFont("O’Brien")).toBe("O'Brien")
			expect(sanitizeForStandardFont("a—b")).toBe("a-b")
			expect(sanitizeForStandardFont("Peña")).toBe("Pe?a")
		})
	})
})
