/**
 * The reference frame on uploaded pages, and its absence on the certificate.
 *
 * Positions are the measurements in REFERENCE_FRAME / REFERENCE_SC_PORTALS,
 * taken from owner-reference.pdf. The notary name and roll are fixture data.
 */

import jsQR from "jsqr"
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { loadNotarialAssets } from "./assets.js"
import { certificateLayout, certificatePageHasHeader } from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import {
	enpCommissionVerifyUrl,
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
const COMMISSION_URL = enpCommissionVerifyUrl(VERIFY, "FAKE-01", NOTARY.rollNumber)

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
	const layout = certificateLayout(11, 1, "JURAT")
	const certificatePages = await composeCertificateTemplate(pdf, layout, prefill())
	const skips = await stampNotarialDocumentPages(pdf, {
		layoutVersion: 11,
		notary: NOTARY,
		commissionUrl: COMMISSION_URL,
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
			notario: pngSize(assets.notarioPhReferenceHeaderLogo),
			quanby: pngSize(assets.quanbyLegalReferenceHeaderLogo),
		}

		for (let index = 0; index < sizes.length; index += 1) {
			const page = pdf.getPage(index)
			const { width, height } = page.getSize()
			const pieces = contentPieces(page)
			const header = referenceHeaderLayout(
				width,
				height,
				logoSize.notario,
				logoSize.quanby,
				undefined,
				"document"
			)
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
			commissionUrl: COMMISSION_URL,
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
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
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
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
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
			pngSize(assets.notarioPhReferenceHeaderLogo),
			pngSize(assets.quanbyLegalReferenceHeaderLogo),
			undefined,
			"document"
		)
		const expected = mapVisualRect(header.leftLogo, view.matrix)
		const pieces = contentPieces(page)
		expect(pieces.some(piece => near(piece, expected, 1.5))).toBe(true)
		const card = referenceDocumentCard(view.visualWidth, view.visualHeight)
		expect(card).not.toBeNull()
		expect(pieces.some(piece => near(piece, mapVisualRect(card!, view.matrix), 1.5))).toBe(true)
	})
	it("leaves a v10 document exactly as uploaded (QUA-562: v10 is frozen at 4759584)", async () => {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const page = pdf.addPage([595, 842])
		page.drawText("Untouched", { x: 72, y: 400, size: 12, font })
		const before = contentPieces(page).length
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 10,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 1,
			certificatePages: 0,
		})
		expect(skips).toEqual([])
		expect(contentPieces(page)).toHaveLength(before)
		expect(extractPdfText(Buffer.from(await pdf.save()))).not.toContain("Page 1 of 1")
	})
})

describe("document-page header band (QUA-564)", () => {
	async function stampedLogos(size: [number, number]) {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage(size)
		await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 1,
			certificatePages: 0,
		})
		// The two logos are the only pieces inside the header band.
		const logos = contentPieces(page).filter(
			piece => piece.y > size[1] - 80 && piece.height > 20 && piece.height < 40
		)
		expect(logos).toHaveLength(2)
		return logos.sort((a, b) => a.x - b.x) as [(typeof logos)[number], (typeof logos)[number]]
	}

	it("sits at y-top 25.87, left 25.51, right 25.51 on a 595x842 page", async () => {
		const [left, right] = await stampedLogos([595, 842])
		// Measured on owner-reference.pdf page 1: image top 25.866, left 25.512,
		// right edge 25.512 from the right, height 33.307.
		expect(842 - (left.y + left.height)).toBeCloseTo(25.87, 1)
		expect(842 - (right.y + right.height)).toBeCloseTo(25.87, 1)
		expect(left.x).toBeCloseTo(25.51, 1)
		expect(595 - (right.x + right.width)).toBeCloseTo(25.51, 1)
		expect(left.height).toBeCloseTo(33.31, 1)
	})

	it("matches owner page 1 on the reference page size (595.92 x 842.88)", async () => {
		const [left, right] = await stampedLogos([595.92, 842.88])
		// pdfplumber on owner-reference.pdf page 1: left 25.5118/top 25.8661,
		// right image ends at x 570.4082. The page is 0.16% over A4, so the
		// frame scales by that much; 0.1pt covers it.
		expect(Math.abs(842.88 - (left.y + left.height) - 25.8661)).toBeLessThan(0.1)
		expect(Math.abs(left.x - 25.5118)).toBeLessThan(0.1)
		expect(Math.abs(right.x + right.width - 570.4082)).toBeLessThan(0.1)
	})

	it("is not the certificate band: the certificate keeps top 17.76", () => {
		const size = { width: 600, height: 150 }
		const certificate = referenceHeaderLayout(595, 842, size, size)
		const document = referenceHeaderLayout(595, 842, size, size, undefined, "document")
		expect(842 - (certificate.leftLogo.y + certificate.leftLogo.height)).toBeCloseTo(17.76, 1)
		expect(842 - (document.leftLogo.y + document.leftLogo.height)).toBeCloseTo(25.87, 1)
		expect(certificate.leftLogo.x).toBeCloseTo(26.26, 1)
		expect(document.leftLogo.x).toBeCloseTo(25.51, 1)
	})
})

describe("seal-card QR encodes the ENP commission page (QUA-564)", () => {
	it("builds the reference URL from the profile numbers", () => {
		expect(
			enpCommissionVerifyUrl("https://notario.ph/verify/document?actNumber=1", "0771-25", "29395")
		).toBe("https://notario.ph/verify/enp-commission?commission=0771-25&roll=29395")
	})

	it("follows the deployment origin and URL-encodes the numbers", () => {
		expect(
			enpCommissionVerifyUrl("https://app.example.test/verify/document", "NC 12/25&x", " 77#1 ")
		).toBe("https://app.example.test/verify/enp-commission?commission=NC%2012%2F25%26x&roll=77%231")
	})

	it("returns nothing when a number or the origin is missing", () => {
		expect(enpCommissionVerifyUrl("https://notario.ph", "", "29395")).toBe("")
		expect(enpCommissionVerifyUrl("https://notario.ph", "0771-25", "  ")).toBe("")
		expect(enpCommissionVerifyUrl("not a url", "0771-25", "29395")).toBe("")
	})

	it("draws a QR on the card that decodes to that URL, and none without one", async () => {
		const url = "https://notario.ph/verify/enp-commission?commission=FAKE-01&roll=10001"
		const decodeCard = async (commissionUrl: string) => {
			const pdf = await PDFDocument.create()
			const page = pdf.addPage([595, 842])
			await stampNotarialDocumentPages(pdf, {
				layoutVersion: 11,
				notary: NOTARY,
				commissionUrl,
				totalPages: 1,
				certificatePages: 0,
			})
			const card = referenceDocumentCard(595, 842)!
			const modules = contentPieces(page).filter(
				piece =>
					piece.width < 3 &&
					piece.height < 3 &&
					piece.x > card.x + card.width * 0.78 &&
					piece.x < card.x + card.width &&
					piece.y > card.y &&
					piece.y < card.y + card.height
			)
			if (modules.length === 0) return null
			const scale = 8
			const box = {
				x: Math.min(...modules.map(piece => piece.x)) - 6,
				y: Math.min(...modules.map(piece => piece.y)) - 6,
			}
			const width = Math.ceil(
				(Math.max(...modules.map(piece => piece.x + piece.width)) - box.x + 6) * scale
			)
			const height = Math.ceil(
				(Math.max(...modules.map(piece => piece.y + piece.height)) - box.y + 6) * scale
			)
			const data = new Uint8ClampedArray(width * height * 4).fill(255)
			for (const piece of modules) {
				const x0 = Math.floor((piece.x - box.x) * scale)
				const y1 = height - Math.floor((piece.y - box.y) * scale)
				const y0 = height - Math.ceil((piece.y + piece.height - box.y) * scale)
				for (let yy = y0; yy < y1; yy += 1) {
					for (let xx = x0; xx < x0 + Math.ceil(piece.width * scale); xx += 1) {
						const index = (yy * width + xx) * 4
						data[index] = data[index + 1] = data[index + 2] = 0
					}
				}
			}
			return jsQR(data, width, height, { inversionAttempts: "attemptBoth" })?.data ?? "UNREADABLE"
		}
		expect(await decodeCard(url)).toBe(url)
		expect(await decodeCard("")).toBeNull()
	})
})

function pngSize(bytes: Uint8Array): { width: number; height: number } {
	const buffer = Buffer.from(bytes)
	return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}
