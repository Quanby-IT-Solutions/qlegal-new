/**
 * The reference frame on uploaded pages, and its absence on the certificate.
 *
 * Positions are the measurements in REFERENCE_FRAME / REFERENCE_SC_PORTALS,
 * taken from owner-reference.pdf. The notary name and roll are fixture data.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import jsQR from "jsqr"
import {
	degrees,
	PDFDict,
	PDFDocument,
	PDFName,
	rgb,
	StandardFonts,
	type PDFFont,
	type PDFPage,
} from "pdf-lib"
import { describe, expect, it } from "vitest"

import { loadNotarialAssets } from "./assets.js"
import { certificateLayout, certificatePageHasHeader } from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import {
	describeFrameSkips,
	enpCommissionVerifyUrl,
	REFERENCE_FRAME,
	REFERENCE_SC_PORTALS,
	referenceCardBorderPath,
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
import { decodedPageContent } from "./testing/certificate-fixtures.js"
import { filledSubpaths } from "./testing/pdf-fills.js"
import { colorImageObjects, imageSize, imageSoftMaskBytes } from "./testing/pdf-images.js"
import { measurePdfStyle } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"

async function inspectPageStyle(pdf: PDFDocument, pageIndex: number) {
	return measurePdfStyle(Buffer.from(await pdf.save()), pageIndex)
}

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
	it("draws the seal card when the ENP name or roll has characters the font cannot encode", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: { name: "Ada\u200b Lovelace \u2713", rollNumber: "10001\u2713" },
			commissionUrl: COMMISSION_URL,
			totalPages: 1,
			certificatePages: 0,
		})
		expect(skips).toEqual([])
		const text = await pageText(pdf, 0)
		expect(text).toContain("Ada")
		expect(text).toContain("Lovelace")
		expect(text).toContain("Roll of Attorneys No.")
		expect(text).not.toContain("\u2713")
		expect(text).not.toContain("\u200b")
	})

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

	it("stamps a full-bleed page too: the frame shows over whatever the page drew (QUA-630 round 2)", async () => {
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
		expect(skips).toEqual([])
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).toContain(NOTARY.name)
		expect(text).toContain("Page 1 of 1")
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
			pdf.addPage([595, 842])
			await stampNotarialDocumentPages(pdf, {
				layoutVersion: 11,
				notary: NOTARY,
				commissionUrl,
				totalPages: 1,
				certificatePages: 0,
			})
			const card = referenceDocumentCard(595, 842)!
			// The QR is one filled path of merged module rectangles: read each subpath.
			const modules = filledSubpaths(
				decodedPageContent(await PDFDocument.load(await pdf.save()), 0)
			).filter(
				piece =>
					piece.dark &&
					piece.width < 30 &&
					piece.height < 30 &&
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

describe("the frame shows on every content page, whatever it covers (QUA-630 round 2)", () => {
	const A4: [number, number] = [595.28, 841.89]

	/** One content page from `draw`, then a one-page certificate, stamped at v11. */
	async function stampOne(
		draw: (page: PDFPage, font: PDFFont, pdf: PDFDocument) => Promise<void> | void,
		size: [number, number] = A4
	) {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const page = pdf.addPage(size)
		await draw(page, font, pdf)
		pdf.addPage(size).drawText("JURAT", { x: 72, y: 750, size: 18, font })
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 2,
			certificatePages: 1,
		})
		return { pdf, skips, reports: describeFrameSkips(skips) }
	}

	// The triggers from the QUA-630 investigation, which used to skip the card (/workspace/pdf-parse-bug).
	const footerRule = (page: PDFPage, font: PDFFont) => {
		page.drawText("SAMPLE MEMORANDUM OF AGREEMENT - FOR REFERENCE ONLY", {
			x: 36,
			y: 28,
			size: 8,
			font,
		})
		page.drawLine({
			start: { x: 36, y: 22 },
			end: { x: 559, y: 22 },
			thickness: 0.5,
			color: rgb(0, 0, 0),
		})
	}
	const cornerMark = (page: PDFPage, font: PDFFont) => {
		page.drawText("SAMPLE MEMORANDUM OF AGREEMENT - FOR REFERENCE ONLY    Page 1 of 3", {
			x: 36,
			y: 28,
			size: 8,
			font,
		})
		page.drawText("1/3", { x: 520, y: 20, size: 8, font })
	}
	const fullPageImage = async (page: PDFPage, font: PDFFont, pdf: PDFDocument) => {
		const png = await pdf.embedPng(
			Buffer.from(
				"89504e470d0a1a0a0000000d4948445200000002000000020802000000fdc4e9e40000000c4944415408d763f8cfc000000301010018dd8d880000000049454e44ae426082",
				"hex"
			)
		)
		page.drawImage(png, { x: 0, y: 0, width: A4[0], height: A4[1] })
		page.drawText("MEMORANDUM OF AGREEMENT", { x: 50, y: 780, size: 18, font })
	}

	/** Page `index`'s text, in stream order, and where the card's name and the label fall in it. */
	async function frameOnPage(pdf: PDFDocument, index: number, total: number) {
		const text = await pageText(pdf, index)
		const label = `Page ${index + 1} of ${total}`
		return { text, label: text.indexOf(label), card: text.indexOf(NOTARY.name) }
	}

	async function expectFrameOnEveryContentPage(pdf: PDFDocument, contentPages: number) {
		for (let index = 0; index < contentPages; index += 1) {
			const found = await frameOnPage(pdf, index, pdf.getPageCount())
			expect(
				found.label,
				`Page ${index + 1} of N on content page ${index + 1}`
			).toBeGreaterThanOrEqual(0)
			expect(found.card, `the seal card on content page ${index + 1}`).toBeGreaterThanOrEqual(0)
			// The card is drawn last, after the label and after the source's own marks.
			expect(found.card).toBeGreaterThan(found.label)
		}
	}

	it("a full-width footer rule through the card band: the card and 'Page 1 of 2' are both drawn, nothing is skipped", async () => {
		const { pdf, skips, reports } = await stampOne(footerRule)
		expect(skips).toEqual([])
		expect(reports).toEqual([])
		await expectFrameOnEveryContentPage(pdf, 1)
		const text = await pageText(pdf, 0)
		expect(text.indexOf("SAMPLE MEMORANDUM")).toBeLessThan(text.indexOf(NOTARY.name))
	})

	it("ink in the bottom-right corner (a '1/3'): the card is stamped over it, on top", async () => {
		const { pdf, skips } = await stampOne(cornerMark)
		expect(skips).toEqual([])
		await expectFrameOnEveryContentPage(pdf, 1)
		const text = await pageText(pdf, 0)
		expect(text.indexOf("1/3")).toBeLessThan(text.indexOf(NOTARY.name))
		// The card is the reference card, 6pt in the corner, at the same spot as on a clean page.
		const want = referenceDocumentCard(A4[0], A4[1])!
		expect(contentPieces(pdf.getPages()[0]!).some(piece => near(piece, want, 1.5))).toBe(true)
	})

	it("a page-sized background image: the header, the label and the card are all drawn over it", async () => {
		const { pdf, skips } = await stampOne(fullPageImage)
		expect(skips).toEqual([])
		await expectFrameOnEveryContentPage(pdf, 1)
		// The background, both header logos and the court seal are all in the page resources.
		const images = pdf.getPages()[0]!.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict)
		expect(images?.keys().length).toBeGreaterThanOrEqual(4)
		// The court seal is transparent outside its round mark; only the QR keeps a white backing.
		const card = referenceCardBorderPath(referenceDocumentCard(A4[0], A4[1])!)
		expect(contentPieces(pdf.getPages()[0]!).some(piece => near(piece, card, 1))).toBe(true)
		// Card must be border-only (no opaque paper fill) so page ink stays visible under the seal.
		const { rects } = await inspectPageStyle(pdf, 0)
		expect(
			rects.some(
				rect =>
					rect.filled &&
					Math.abs(rect.width - card.width) < 1.5 &&
					Math.abs(rect.height - card.height) < 1.5 &&
					Math.abs(rect.x - card.x) < 1.5 &&
					Math.abs(rect.y - card.y) < 1.5
			)
		).toBe(false)
	})

	it("a page too narrow for the smallest card (the QUA-567 rule) still reports it as too small", async () => {
		// The card shrinks beside the label down to half its size, then there is no card.
		const { reports, skips } = await stampOne(() => undefined, [200, 400])
		const footer = reports.find(report => report.part === "footer" && report.pageNumber === 1)
		expect(footer).toMatchObject({ code: "PAGE_TOO_SMALL" })
		expect(footer!.message).toBe(
			"Page 1: The seal card was left off because the page is too small to hold it."
		)
		// A skip is only ever reported for an uploaded page, never the certificate.
		expect(skips.every(skip => skip.pageNumber === 1)).toBe(true)
		expect(skips.every(skip => skip.code === "PAGE_TOO_SMALL")).toBe(true)
	})

	it("every content page of a many-page document with footers and corner marks gets the frame", async () => {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		for (let index = 0; index < 5; index += 1) {
			const page = pdf.addPage(A4)
			page.drawText(`Clause ${index + 1}`, { x: 72, y: 700, size: 12, font })
			footerRule(page, font)
			if (index % 2 === 0) cornerMark(page, font)
		}
		pdf.addPage(A4).drawText("JURAT", { x: 72, y: 750, size: 18, font })
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 6,
			certificatePages: 1,
		})
		expect(skips).toEqual([])
		await expectFrameOnEveryContentPage(pdf, 5)
	})

	it("the owner's moa-like-2page-with-footer: both content pages get the card and 'Page i of N'", async () => {
		const bytes = readFileSync(
			join(__dirname, "../../signing/src/__fixtures__/pdf-structure/moa-like-2page-with-footer.pdf")
		)
		const pdf = await PDFDocument.load(bytes)
		const contentPages = pdf.getPageCount()
		expect(contentPages).toBe(2)
		pdf.addPage(A4).drawText("JURAT", { x: 72, y: 750, size: 18 })
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 3,
			certificatePages: 1,
		})
		expect(skips).toEqual([])
		await expectFrameOnEveryContentPage(pdf, contentPages)
	})

	it("AC3: a clean-margin document gets the seal card and 'Page i of N' on every non-certificate page, and nothing is reported", async () => {
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const sizes: Array<[number, number]> = [A4, [612, 792], A4, [612, 1008], A4]
		for (const [index, size] of sizes.entries()) {
			const page = pdf.addPage(size)
			page.drawText(`Clause ${index + 1}`, { x: 72, y: size[1] - 120, size: 12, font })
		}
		pdf.addPage(A4).drawText("JURAT", { x: 72, y: 750, size: 18, font })
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: pdf.getPageCount(),
			certificatePages: 1,
		})
		expect(skips).toEqual([])
		expect(describeFrameSkips(skips)).toEqual([])
		for (let index = 0; index < sizes.length; index += 1) {
			const text = await pageText(pdf, index)
			expect(text).toContain(`Page ${index + 1} of 6`)
			expect(text).toContain(NOTARY.name)
		}
	})

	it("AC4: the card keeps the owner's bottom-right corner position and size", () => {
		// 6 pt in from the right and bottom edges, 214.531 x 59.528 pt at A4 scale.
		const a4 = referenceDocumentCard(595.28, 841.89)!
		expect(a4.x + a4.width).toBeCloseTo(595.28 - 6, 3)
		expect(a4.y).toBe(6)
		expect(a4.width).toBeCloseTo(214.53, 1)
		expect(a4.height).toBeCloseTo(59.53, 1)
		const letter = referenceDocumentCard(612, 792)!
		expect(letter.x + letter.width).toBeCloseTo(612 - 6, 3)
		expect(letter.y).toBe(6)
		expect(REFERENCE_FRAME.cardRight).toBe(6)
		expect(REFERENCE_FRAME.cardBottom).toBe(6)
	})

	it("AC4: the card is at the same rectangle with or without ink under it", async () => {
		const clean = await stampOne(() => undefined)
		const withFooter = await stampOne(cornerMark)
		expect(clean.skips).toEqual([])
		expect(withFooter.skips).toEqual([])
		for (const result of [clean, withFooter]) {
			const card = contentPieces(result.pdf.getPages()[0]!).find(piece =>
				near(piece, referenceDocumentCard(A4[0], A4[1])!, 1.5)
			)
			expect(card).toBeDefined()
		}
	})
})

describe("header logo backgrounds", () => {
	const PAGE: [number, number] = [595, 842]
	const GRAY = rgb(0.7, 0.7, 0.7)

	function overlaps(
		rect: { x: number; y: number; width: number; height: number },
		box: { x: number; y: number; width: number; height: number }
	) {
		return (
			rect.x < box.x + box.width &&
			rect.x + rect.width > box.x &&
			rect.y < box.y + box.height &&
			rect.y + rect.height > box.y
		)
	}

	it("draws the NotarioPH and Quanby Legal logos with alpha, and no white fill, over a gray page", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage(PAGE)
		page.drawRectangle({ x: 0, y: 0, width: PAGE[0], height: PAGE[1], color: GRAY })
		const skips = await stampNotarialDocumentPages(pdf, {
			layoutVersion: 11,
			notary: NOTARY,
			commissionUrl: COMMISSION_URL,
			totalPages: 1,
			certificatePages: 0,
		})
		expect(skips).toEqual([])

		const assets = loadNotarialAssets()
		const notario = pngSize(assets.notarioPhReferenceHeaderLogo)
		const quanby = pngSize(assets.quanbyLegalReferenceHeaderLogo)
		const saved = await PDFDocument.load(await pdf.save())
		const logos = colorImageObjects(saved).filter(({ image }) => {
			const { width, height } = imageSize(image)
			return (
				(width === notario.width && height === notario.height) ||
				(width === quanby.width && height === quanby.height)
			)
		})
		expect(logos).toHaveLength(2)
		for (const { image } of logos) {
			const mask = imageSoftMaskBytes(saved, image)
			expect(mask, "header logos must keep an SMask").not.toBeNull()
			const { width, height } = imageSize(image)
			expect(mask!.byteLength).toBe(width * height)
			expect(mask![0]).toBe(0)
			expect(mask![width - 1]).toBe(0)
			expect(mask![(height - 1) * width]).toBe(0)
			expect(mask![mask!.byteLength - 1]).toBe(0)
		}

		const header = referenceHeaderLayout(PAGE[0], PAGE[1], notario, quanby, undefined, "document")
		const { rects } = await inspectPageStyle(pdf, 0)
		for (const box of [header.leftLogo, header.rightLogo]) {
			const whiteBehind = rects.filter(
				rect => rect.filled && rect.grey > 0.98 && overlaps(rect, box)
			)
			expect(whiteBehind, "no white rectangle behind a header logo").toEqual([])
		}
	})
})
