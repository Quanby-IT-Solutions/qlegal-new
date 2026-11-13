/**
 * The reference frame on uploaded pages, and its absence on the certificate.
 *
 * Positions are the measurements in REFERENCE_FRAME / REFERENCE_SC_PORTALS,
 * taken from owner-reference.pdf. The notary name and roll are fixture data.
 */

import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib"

import { loadNotarialAssets } from "./assets.js"
import { certificateLayout, certificatePageHasHeader } from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import {
	REFERENCE_FRAME,
	REFERENCE_SC_PORTALS,
	referenceDocumentCard,
	referenceHeaderLayout,
	stampNotarialDocumentPages,
} from "./document-page-frame.js"
import { A4_PAGE_WIDTH } from "./frame-geometry.js"
import { contentPieces, mapVisualRect, pageFrameView } from "./frame-placement.js"
import {
	composeCertificateTemplate,
	type CertificatePrefill,
} from "./render-certificate-template.js"
import { type RenderedNotaryProfile } from "./render-model.js"
import { extractPdfText } from "./testing/pdf-text.js"

const NOTARY = { name: "Ada Lovelace", rollNumber: "10001" }
const VERIFY = "https://verify.example.test/doc/FAKE-100"

const PROFILE = {
	rollNumber: NOTARY.rollNumber,
	commissionNumber: "FAKE-01",
	commissionValidUntil: "2028-01-01",
	ptrNumber: "PTR-FAKE",
	ptrDate: "2026-01-01",
	ptrPlace: "Test City",
	ibpNumber: "IBP-FAKE",
	ibpDate: "2026-01-01",
	ibpChapter: "Test",
	enpEmail: "ada@example.test",
	businessAddress: "1 Fixture Street",
	mcleComplianceNumber: "MCLE-FAKE",
	mcleComplianceDate: "2026-01-01",
	ulasCompliance: null,
	defaultMode: "REN",
	sealImagePath: null,
} satisfies RenderedNotaryProfile

function prefill(): CertificatePrefill {
	return {
		notary: certificateNotaryPrefill({ name: NOTARY.name, profile: PROFILE }),
		seal: null,
		verifyBaseUrl: VERIFY,
		signers: ["Grace Hopper"],
		edstLabel: "eDST PAID",
		edstReference: null,
		edstDetails: [],
		enbEntry: "1 - 1 - 1 - 2026",
		swornDate: "1st day of January, 2026",
		signedStamp: "Digitally signed on 1 January 2026 / 00:00:00 (UTC+8:00)",
		ipLocation: "IP Geolocation: Fixture City",
	}
}

async function packageWith(sizes: Array<[number, number]>) {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (const [index, size] of sizes.entries()) {
		const page = pdf.addPage(size)
		page.drawText(`Body ${index + 1}`, {
			x: 72,
			y: size[1] / 2,
			size: 12,
			font,
			color: rgb(0, 0, 0),
		})
	}
	const layout = certificateLayout(10, 1, "JURAT")
	const certificatePages = await composeCertificateTemplate(pdf, layout, prefill())
	const skips = await stampNotarialDocumentPages(pdf, {
		layoutVersion: 10,
		notary: NOTARY,
		verifyUrl: VERIFY,
		totalPages: pdf.getPageCount(),
		certificatePages,
	})
	return { pdf, skips, certificatePages }
}

function pageText(pdf: PDFDocument, index: number): Promise<string> {
	const single = PDFDocument.create()
	return single.then(async doc => {
		const [page] = await doc.copyPages(pdf, [index])
		doc.addPage(page!)
		return extractPdfText(Buffer.from(await doc.save()))
	})
}

function near(
	actual: { x: number; y: number; width: number; height: number },
	expected: { x: number; y: number; width: number; height: number },
	slack = 0.6
) {
	return (
		Math.abs(actual.x - expected.x) < slack &&
		Math.abs(actual.y - expected.y) < slack &&
		Math.abs(actual.width - expected.width) < slack &&
		Math.abs(actual.height - expected.height) < slack
	)
}

describe("reference frame on uploaded pages", () => {
	it("gives every document page the header, the seal card and the page label, and keeps the card off the certificate", async () => {
		const sizes: Array<[number, number]> = [
			[595, 842],
			[612, 792],
			[612, 1008],
			[842, 595],
		]
		const { pdf, skips, certificatePages } = await packageWith(sizes)
		expect(certificatePages).toBe(1)
		expect(skips).toEqual([])

		const assets = loadNotarialAssets()
		const logoSize = {
			notario: pngSize(assets.notarioPhLogo),
			quanby: pngSize(assets.quanbyLegalLogo),
		}

		for (let index = 0; index < sizes.length; index += 1) {
			const page = pdf.getPage(index)
			const { width, height } = page.getSize()
			const pieces = contentPieces(page)
			const header = referenceHeaderLayout(width, height, logoSize.notario, logoSize.quanby)
			expect(pieces.some(piece => near(piece, header.leftLogo))).toBe(true)
			expect(pieces.some(piece => near(piece, header.rightLogo))).toBe(true)
			const card = referenceDocumentCard(width, height)
			expect(card).not.toBeNull()
			expect(pieces.some(piece => near(piece, card!))).toBe(true)
			const text = await pageText(pdf, index)
			expect(text).toContain(`Page ${index + 1} of ${sizes.length + 1}`)
			expect(text).toContain(NOTARY.name)
			expect(text).toContain(`Roll of Attorneys No. ${NOTARY.rollNumber}`)
			expect(text).toContain("Electronic Notary Public")
			expect(text).not.toContain("Simon Simone")
		}

		const certificate = pdf.getPage(sizes.length)
		const certPieces = contentPieces(certificate)
		const certCard = referenceDocumentCard(
			certificate.getSize().width,
			certificate.getSize().height
		)
		expect(certPieces.some(piece => near(piece, certCard!))).toBe(false)
		const certText = await pageText(pdf, sizes.length)
		expect(certText).toContain(`Page ${sizes.length + 1} of ${sizes.length + 1}`)
		expect(certText).toContain("SC Microsite Page showing the ENP Verification Portals")
		expect(certText).toContain("https://sc.judiciary.gov.ph/accredited-enp-verification-portals")
		const portals = {
			x: A4_PAGE_WIDTH - REFERENCE_SC_PORTALS.right - REFERENCE_SC_PORTALS.width,
			y: REFERENCE_SC_PORTALS.bottom,
			width: REFERENCE_SC_PORTALS.width,
			height: REFERENCE_SC_PORTALS.height,
		}
		expect(certPieces.some(piece => near(piece, portals))).toBe(true)
		const rule = certPieces.find(
			piece =>
				Math.abs(piece.y - REFERENCE_FRAME.ruleY) < 0.6 && piece.width > 500 && piece.height < 1
		)
		expect(rule).toBeDefined()
	})

	it("leaves a v9 document unstamped", async () => {
		expect(certificatePageHasHeader(9)).toBe(false)
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const page = pdf.addPage([595, 842])
		page.drawText("Untouched", { x: 72, y: 400, size: 12, font })
		const before = contentPieces(page).length
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 9,
			notary: NOTARY,
			verifyUrl: VERIFY,
			totalPages: 1,
			certificatePages: 0,
		})
		expect(skips).toEqual([])
		expect(contentPieces(page)).toHaveLength(before)
		expect(extractPdfText(Buffer.from(await pdf.save()))).not.toContain("Page 1 of 1")
	})

	it("skips a full-bleed page instead of covering it", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage([595, 842])
		page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: rgb(0, 0, 0) })
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 10,
			notary: NOTARY,
			verifyUrl: VERIFY,
			totalPages: 1,
			certificatePages: 0,
		})
		expect(skips.map(skip => skip.part).sort()).toEqual(["footer", "header", "page"])
		expect(extractPdfText(Buffer.from(await pdf.save()))).not.toContain(NOTARY.name)
	})

	it("places the header in displayed space on a rotated page", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage([595, 842])
		page.setRotation(degrees(90))
		await stampNotarialDocumentPages(pdf, {
			layoutVersion: 10,
			notary: NOTARY,
			verifyUrl: VERIFY,
			totalPages: 1,
			certificatePages: 0,
		})
		const view = pageFrameView(page)
		expect(view.rotation).toBe(90)
		expect(view.visualWidth).toBeCloseTo(842, 3)
		expect(view.visualHeight).toBeCloseTo(595, 3)
		const assets = loadNotarialAssets()
		const header = referenceHeaderLayout(
			view.visualWidth,
			view.visualHeight,
			pngSize(assets.notarioPhLogo),
			pngSize(assets.quanbyLegalLogo)
		)
		const expected = mapVisualRect(header.leftLogo, view.matrix)
		const pieces = contentPieces(page)
		expect(pieces.some(piece => near(piece, expected, 1.5))).toBe(true)
		const card = referenceDocumentCard(view.visualWidth, view.visualHeight)
		expect(card).not.toBeNull()
		expect(pieces.some(piece => near(piece, mapVisualRect(card!, view.matrix), 1.5))).toBe(true)
	})
})

function pngSize(bytes: Uint8Array): { width: number; height: number } {
	const buffer = Buffer.from(bytes)
	return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}
