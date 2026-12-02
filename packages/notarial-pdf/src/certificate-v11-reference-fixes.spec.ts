/**
 * QUA-564: v11 mismatches against owner-reference.pdf page 2, measured with
 * pdfplumber on the reference and asserted here.
 *
 *  - the sworn-date underline is ONE rule, 134.74pt wide on the reference's
 *    own date ("3rd day of November, 2026"), not a rule per word;
 *  - the signer's identity cell carries the label `ID Number:` with the colon.
 *
 * v10 and earlier keep their own drawing (QUA-562), so each fix is also
 * asserted absent for v10. Fixture people are fake.
 */
import { PDFDocument, StandardFonts } from "pdf-lib"
import { describe, expect, it, vi } from "vitest"

import { certificateClauseSections } from "@repo/qsign-contracts/jurat-layout"

import { certificateLayout } from "./certificate-layout.js"
import { V11_CLAUSE_METRICS } from "./certificate-v11-render.js"
import { signerIdentityText } from "./certificate-values.js"
import { drawClauseParagraphs } from "./clause-paragraphs.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import { PIXEL } from "./testing/certificate-fixtures.js"
import { extractPdfText } from "./testing/pdf-text.js"

/** pdfplumber, owner-reference.pdf page 2: the date rule runs 401.184 → 535.922. */
const REFERENCE_DATE_RULE = { x0: 401.184, x1: 535.922, width: 134.74 }

async function dateRules(metrics: Parameters<typeof drawClauseParagraphs>[4]) {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage([595, 842])
	const lines: Array<{ x0: number; x1: number; y: number }> = []
	vi.spyOn(page, "drawLine").mockImplementation(options => {
		lines.push({ x0: options.start.x, x1: options.end.x, y: options.start.y })
		return page
	})
	const layout = certificateLayout(11, 1, "JURAT")
	const sections = certificateClauseSections("JURAT", {
		date: "3rd day of November, 2026",
		totalPages: 2,
		parcels: 1,
	})
	await drawClauseParagraphs(
		page,
		layout.rects.swornDate,
		sections.opening,
		{
			regular: await pdf.embedFont(StandardFonts.Helvetica),
			bold: await pdf.embedFont(StandardFonts.HelveticaBold),
			serifRegular: await pdf.embedFont(StandardFonts.TimesRoman),
			serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
		},
		metrics
	)
	return lines
}

describe("v11 sworn-date underline (QUA-564)", () => {
	it("is one continuous rule as wide as the reference's, 134.74pt", async () => {
		const rules = await dateRules(V11_CLAUSE_METRICS)
		expect(rules).toHaveLength(1)
		const [rule] = rules
		// Same words on the same justified line as the reference, set in the
		// same Times metrics: start and width agree to under 2pt.
		expect(Math.abs(rule!.x1 - rule!.x0 - REFERENCE_DATE_RULE.width)).toBeLessThan(2)
		expect(Math.abs(rule!.x0 - REFERENCE_DATE_RULE.x0)).toBeLessThan(2)
		expect(Math.abs(rule!.x1 - REFERENCE_DATE_RULE.x1)).toBeLessThan(2)
	})

	it("the layouts before v11 keep one segment per word", async () => {
		const rules = await dateRules(undefined)
		expect(rules.length).toBeGreaterThan(1)
		const total = Math.max(...rules.map(rule => rule.x1)) - Math.min(...rules.map(rule => rule.x0))
		const summed = rules.reduce((sum, rule) => sum + (rule.x1 - rule.x0), 0)
		// Contiguous: the pieces add up to the same span, they are just not merged.
		expect(summed).toBeCloseTo(total, 3)
	})
})

describe("v11 signer label (QUA-564)", () => {
	it("is 'ID Number:' with the colon, keeping the ID type and the number", () => {
		expect(signerIdentityText("", "", 11)).toBe("ID Number:")
		expect(signerIdentityText("Fixture ID", "FAKE-100", 11)).toBe("Fixture ID ID Number: FAKE-100")
		expect(signerIdentityText("", "FAKE-100", 11)).toBe("ID Number: FAKE-100")
	})

	it("is unchanged for v10 and earlier", () => {
		expect(signerIdentityText("Fixture ID", "FAKE-100", 10)).toBe("Fixture ID No. FAKE-100")
		expect(signerIdentityText("Fixture ID", "", 9)).toBe("Fixture ID")
	})

	it("reaches the page: a v11 certificate prints the label, a v10 one does not", async () => {
		const input = {
			enp: {
				fullName: "Fixture Notary Alpha",
				rollNumber: "ENP-FAKE-1",
				commissionNumber: "FAKE-77",
				commissionValidUntil: "2028-12-31",
				ptrNumber: "PTR-FAKE-1",
				ptrDate: "2026-01-15",
				ptrPlace: "Test City",
				ibpNumber: "IBP-FAKE-1",
				ibpDate: "2026-01-15",
				ibpChapter: "Test",
				email: "notary@example.test",
				businessAddress: "1 Fixture Street, Test City",
				mcleComplianceNumber: "MCLE-FAKE-1",
				mcleComplianceDate: "2026-01-15",
				ulasCompliance: null,
				signatureImage: `data:image/png;base64,${Buffer.from(PIXEL).toString("base64")}`,
			},
			enb: { docNo: 14, pageNo: 2, book: "11", series: "2026" },
			edst: { status: "PAID" as const, reference: "BIR-REF-7781", amount: "PHP 30.00" },
			affiants: [
				{
					fullName: "Fixture Affiant One",
					competentEvidence: {
						idType: "Fixture ID",
						idNumber: "FAKE-100",
						issuedOn: "2019-03-01",
						issuedPlace: "Test City",
					},
				},
			],
			actType: "JURAT" as const,
			verifyUrl: "https://verify.example.test/act",
			qrPayload: "https://verify.example.test/act/ENB-14",
			sealImage: PIXEL,
			notarizedAt: new Date("2026-10-15T02:00:00Z"),
			ipLocation: "Test City",
			mode: "REN" as const,
		}
		const v11 = extractPdfText(Buffer.from(await renderNotarialCertificate(input)))
		const v10 = extractPdfText(
			Buffer.from(await renderNotarialCertificate(input, { layoutVersion: 10 }))
		)
		expect(v11).toContain("ID Number: FAKE-100")
		expect(v10).toContain("Fixture ID No. FAKE-100")
		expect(v10).not.toContain("ID Number:")
	})
})
