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
	composeCertificateRows,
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

/**
 * The approved certificate design, reproduced.
 *
 * The layout was measured out of the Client's approved PDF rather than estimated, so these
 * assertions are about the things that would silently drift: the panel, the seal, both QR
 * codes, the composite row labels and the register block. A certificate missing any of them
 * is still a plausible-looking page, which is exactly why it needs pinning.
 */
describe("the approved certificate layout", () => {
	const info: Record<string, string> = {
		atty_name: "Mavis Montesor",
		roll_no: "29395",
		commission_no: "NPN-2026-00013",
		commission_no_valid_until: "2026-12-04",
		PTR_no: "6034312",
		PTR_no_location: "Mandaluyong City",
		PTR_no_date: "09/30/2026",
		IBP_no: "583375",
		email_address: "mavismontesor@gmail.com",
		business_address: "DOSC Legazpi",
		MCLE_no: "Exempt",
		MCLE_no_date_valid: "09/03/2026",
		MCLE_no_date_until: "01/24/2025",
		mode_of_notarization: "IEN",
	}

	it("groups related particulars onto one row, as the design sets them", () => {
		// The approved certificate joins these with ` & ` on a single line, because that is
		// how a notary reads them back. Nine atomic rows said the same thing in an order
		// nobody proofreads against.
		const rows = composeCertificateRows(info)
		const byLabel = new Map(rows.map(r => [r.label, r.value]))

		expect(byLabel.get("PTR No. & Place of Issuance & Date of Issuance:")).toBe(
			"6034312 & Mandaluyong City & 09/30/2026"
		)
		expect(byLabel.get("Commission No. & Validity of Commission")).toBe(
			"NPN-2026-00013 & 2026-12-04"
		)
		// The third value is prefixed so the line reads as a sentence rather than as three
		// dates in a row.
		expect(byLabel.get("MCLE Compliance No. & Date & Compliance Note:")).toBe(
			"Exempt & 09/03/2026 & Valid until 01/24/2025"
		)
	})

	it("keeps the order the approved design prints", () => {
		expect(composeCertificateRows(info).map(r => r.label)).toEqual([
			"ENP Name:",
			"Roll of Attorney's No:",
			"Commission No. & Validity of Commission",
			"PTR No. & Place of Issuance & Date of Issuance:",
			"IBP Membership No.:",
			"ENP's email address:",
			"ENP's business address:",
			"MCLE Compliance No. & Date & Compliance Note:",
			"Mode of Electronic Notarization:",
		])
	})

	it("drops a row rather than printing a label with nothing after it", () => {
		// A certificate carrying "IBP Membership No.:" and no number asserts an absence it
		// has no business asserting.
		const rows = composeCertificateRows({ ...info, IBP_no: "  " })
		expect(rows.map(r => r.label)).not.toContain("IBP Membership No.:")
	})

	it("composes a partial row from the values it does have", () => {
		// A notary with no PTR place on file still has a PTR number and date, and the row
		// should say so rather than vanish.
		const rows = composeCertificateRows({ ...info, PTR_no_location: "" })
		const ptr = rows.find(r => r.label.startsWith("PTR No."))
		expect(ptr?.value).toBe("6034312 & 09/30/2026")
	})

	it("keeps every particular when the values are long enough to overflow", () => {
		// A notary with a long name, a long address and a long email overflowed the table,
		// and the renderer simply stopped drawing — dropping `Mode of Electronic
		// Notarization`, which the certificate must state and which the seal heuristic
		// looks for. Composition must yield every row regardless of length; the layout
		// closes the spacing to fit them.
		const stressed = {
			...info,
			atty_name: "Ma. Consuelo Bernardette Villanueva-Hernandez",
			business_address:
				"Unit 2704, 27th Floor, One Corporate Centre, Julia Vargas Avenue corner Meralco Avenue, Ortigas Center, Pasig City, Metro Manila 1605",
			email_address: "ma.consuelo.bernardette.villanueva.hernandez@verylongdomainname.example",
		}
		expect(composeCertificateRows(stressed).map(r => r.label)).toEqual(
			composeCertificateRows(info).map(r => r.label)
		)
	})

	it("keeps the wording the seal heuristic proves a document by", async () => {
		// `requireReadableSeal` accepts a PDF when any one marker matches. The approved
		// wording carries three; losing them would make our certificates unrecognisable to
		// our own check.
		const base = await PDFDocument.create()
		base.addPage([612, 792])
		const pdf = await renderNotarialStampPdf({
			pdf: Buffer.from(await base.save()),
			stampJson: JSON.stringify({
				seal: { type: "notary", enp_name: "Mavis Montesor", enp_role_number: "29395" },
				notary_info: info,
			}),
		})
		expect(pdfHasDoconchainNotarialSeal(pdf)).toBe(true)
	})
})
