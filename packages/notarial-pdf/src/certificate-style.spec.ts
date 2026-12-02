/**
 * The certificate's TYPOGRAPHY, measured on the page we actually render.
 *
 * ## Why these assert on a rendered PDF
 *
 * Every earlier attempt to match the reference compared constants: somebody
 * read the reference, wrote numbers into the renderer, and the suite checked
 * the numbers against themselves. That is how six blocks came to be set in
 * Helvetica while the reference used Times, with a green suite throughout —
 * the renderer's literals and the tests' literals agreed with each other and
 * neither had ever been compared with a page.
 *
 * So these take the composed bytes, run them through `pdf-style.ts` — which
 * interprets the content stream, resolves `/Font` resources and recovers the
 * effective point size from the text matrix — and assert on what a reader
 * sees. A future renderer change that drifts cannot keep them green.
 *
 * The reference's own numbers, measured the same way, are in
 * `REFERENCE_MEASUREMENTS`. They are documentation as much as fixture: the
 * oddities (12.84pt for the ENB entry, 8.03 for a signer cell) are what
 * LibreOffice's matrices work out to, and rounding them is the drift.
 */

import { PDFDocument } from "pdf-lib"

import { loadNotarialAssets } from "./assets.js"
import { CERTIFICATE_LAYOUT_VERSION, certificateLayout } from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import {
	composeCertificateTemplate,
	type CertificatePrefill,
} from "./render-certificate-template.js"
import { measurePdfLines, type TextRun } from "./testing/pdf-style.js"

const PROFILE = {
	rollNumber: "29395",
	commissionNumber: "0771-25",
	commissionValidUntil: "2027-10-22",
	ptrNumber: "6034312",
	ptrDate: "2026-10-22",
	ptrPlace: "Legazpi City",
	ibpNumber: "583375",
	ibpDate: "2028-12-30",
	ibpChapter: "Albay",
	enpEmail: "simonenp@yopmail.com",
	businessAddress: "Notarial Office",
	mcleComplianceNumber: "VIII-0012345",
	mcleComplianceDate: "2026-10-22",
	ulasCompliance: null,
	defaultMode: "REN" as const,
	sealImagePath: "x",
}

/**
 * What page 2 of `affidavit of loss unencrypted.pdf` measures at.
 *
 * Produced by `measurePdfLines` over the reference itself. Kept as data so a
 * disagreement names the block rather than the line number.
 */
const REFERENCE_MEASUREMENTS: Record<string, { font: string; size: number }> = {
	"JURAT": { font: "Times-Bold", size: 12.75 },
	"SUBSCRIBED AND SWORN": { font: "Times-Bold", size: 11.25 },
	"NAME OF SIGNERS": { font: "Times-Bold", size: 7.5 },
	"Roll of Attorneys No.": { font: "Times", size: 6.75 },
	"Electronic Notary Public": { font: "Times", size: 6.75 },
	"ENB Document Entry No.": { font: "Times-Bold", size: 9 },
	"Doc No.": { font: "Helvetica", size: 6.75 },
	"ENP Document Verification": { font: "Helvetica-Bold", size: 6.75 },
	"Notarial Commission No.": { font: "Times", size: 7.5 },
}

async function composed(signers = ["chano montesor"]): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	pdf.addPage([595, 842])
	const prefill: CertificatePrefill = {
		notary: certificateNotaryPrefill({ name: "Simon Simone", profile: PROFILE }),
		seal: null,
		verifyBaseUrl: "https://qsign.example.com/verify",
		signers,
		edstLabel: "eDST PAID",
		edstReference: null,
		edstDetails: [],
		enbEntry: "42 - 42 - 10 - 2026",
		swornDate: "27th day of October, 2026",
		signedStamp: "Digitally signed on 27 October 2026 / 23:05:40 (UTC+8:00)",
		ipLocation: "IP Geolocation: Southern Manila District, Metro Manila, Philippines",
	}
	await composeCertificateTemplate(
		pdf,
		certificateLayout(CERTIFICATE_LAYOUT_VERSION, signers.length),
		prefill
	)
	return Buffer.from(await pdf.save())
}

function find(lines: TextRun[], needle: string): TextRun {
	const hit = lines.find(line => line.text.includes(needle))
	if (!hit) {
		throw new Error(
			`no run containing ${JSON.stringify(needle)}; saw ${lines
				.map(line => JSON.stringify(line.text.slice(0, 28)))
				.join(", ")}`
		)
	}
	return hit
}

describe("the composed certificate matches the reference's typography", () => {
	it("sets every measured block in the reference's own face and size", async () => {
		const { lines } = await measurePdfLines(await composed(), 1)

		for (const [needle, expected] of Object.entries(REFERENCE_MEASUREMENTS)) {
			const run = find(lines, needle)
			expect(`${needle}: ${run.font}`).toBe(`${needle}: ${expected.font}`)
			// A tenth of a point. Tight enough to catch 6.5-vs-6.75 and
			// 8-vs-9 — the two drifts that produced the user's complaint — and
			// loose enough to survive the matrix arithmetic.
			expect(Math.abs(run.size - expected.size)).toBeLessThan(0.1)
		}
	})

	it("centres the notary's name block instead of hanging it off the seal", async () => {
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const { lines } = await measurePdfLines(await composed(), 1)
		const cell = layout.rects.notaryIdentity
		const cellCentre = cell.x + cell.width / 2

		// Left-aligned at 8-9pt, this block started at the seal's edge and ran
		// under the QR — the defect the user reported. Centred, every line's
		// own centre lands on the cell's.
		for (const needle of ["SIMON SIMONE", "Roll of Attorneys No.", "Republic of the"]) {
			const run = find(lines, needle)
			const width = run.text.length * run.size * 0.46
			expect(Math.abs(run.x + width / 2 - cellCentre)).toBeLessThan(14)
		}
	})

	it("centres the signed-on and geolocation lines under the ink, like the reference", async () => {
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const { lines } = await measurePdfLines(await composed(), 1)

		for (const [rect, needle] of [
			[layout.rects.signedStamp, "Digitally signed on"],
			[layout.rects.ipLocation, "IP Geolocation"],
		] as const) {
			const run = find(lines, needle)
			const width = run.text.length * run.size * 0.46
			const rectCentre = rect.x + rect.width / 2
			// Left-anchored, these two hung off the card's midline while the ink
			// above them sat centred — the user's screenshot. Centred, each
			// line's own centre lands on its rect's.
			expect(Math.abs(run.x + width / 2 - rectCentre)).toBeLessThan(16)
		}
	})

	it("keeps the notary's text clear of the seal and the QR", async () => {
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const { lines } = await measurePdfLines(await composed(), 1)
		const { notaryQr, notarySeal } = layout.rects

		// The overlap the user saw, as a property rather than a screenshot: no
		// line of the name block may start inside the seal or reach the QR.
		for (const needle of ["SIMON SIMONE", "Roll of Attorneys No. 29395"]) {
			const run = find(lines, needle)
			const right = run.x + run.text.length * run.size * 0.46
			expect(run.x).toBeGreaterThan(notarySeal.x + notarySeal.width)
			expect(right).toBeLessThan(notaryQr.x)
		}
	})

	it("draws the reference's two outer containers at the measured weight", async () => {
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const { rects } = await measurePdfLines(await composed(), 1)
		const containers = layout.bounds.containers ?? []

		expect(containers).toHaveLength(2)
		for (const container of containers) {
			const drawn = rects.find(
				rect =>
					rect.stroked &&
					Math.abs(rect.x - container.x) < 1 &&
					Math.abs(rect.y - container.y) < 1 &&
					Math.abs(rect.width - container.width) < 1 &&
					Math.abs(rect.height - container.height) < 1
			)
			expect(drawn).toBeDefined()
			// 0.8pt: LibreOffice draws its rules as 0.8pt filled strips, and a
			// 0.8pt stroke is the same ink.
			expect(Math.abs((drawn?.lineWidth ?? 0) - 0.8)).toBeLessThan(0.05)
		}
	})

	it("drops the NOTARY DETAILS band the reference does not have", async () => {
		const { lines } = await measurePdfLines(await composed(), 1)
		expect(lines.some(line => line.text.includes("NOTARY DETAILS"))).toBe(false)
		// The nine labels are still there — the band went, not the table.
		expect(lines.some(line => line.text.includes("Mode of Notarization"))).toBe(true)
	})

	it("keeps the typography at every signer count", async () => {
		// The blocks below the table move with the count on v4 and v5, so a
		// style that only held for one row would be a style that held by luck.
		for (const count of [1, 3, 6]) {
			const signers = Array.from({ length: count }, (_unused, index) => `Affiant ${index + 1}`)
			const { lines } = await measurePdfLines(await composed(signers), 1)
			const name = find(lines, "SIMON SIMONE")
			expect(name.font).toBe("Times-Bold")
			expect(Math.abs(name.size - 6.75)).toBeLessThan(0.1)
		}
	})
})
