/**
 * The DocOnChain header on the qsign certificate page.
 *
 * v10 paints NotarioPH at the top left and Quanby Legal at the top right,
 * in the band the layout already reserves above the certificate box. v9
 * leaves that band empty. The two files are the official assets the frame
 * already embeds; nothing here redraws them.
 */

import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	PDFName,
	PDFRawStream,
	StandardFonts,
} from "pdf-lib"

import { CERTIFICATE_CLAUSE_KEYS } from "@repo/qsign-contracts/jurat-layout"
import type { NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import { loadNotarialAssets } from "./assets.js"
import {
	CERTIFICATE_PAGE_HEADER_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
	certificatePageHasHeader,
	certificateRects,
	type CertificateLayout,
	type Rect,
} from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import { referenceHeaderLayout } from "./document-page-frame.js"
import { A4_PAGE_HEIGHT, A4_PAGE_WIDTH } from "./frame-geometry.js"
import {
	composeCertificateTemplate,
	type CertificatePrefill,
} from "./render-certificate-template.js"
import { layoutNotarialFrame, renderNotarialFrame } from "./render-frame.js"
import { type RenderedNotaryProfile } from "./render-model.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import { resolveCertificatePage, type ResolvedCertificateValues } from "./resolve-certificate.js"

const A4: [number, number] = [A4_PAGE_WIDTH, A4_PAGE_HEIGHT]

/** 1×1 PNG. Enough for the seal embed; the header under test is not this image. */
const SEAL = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		"base64"
	)
)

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
	defaultMode: "REN",
	sealImagePath: null,
} satisfies RenderedNotaryProfile

function prefill(): CertificatePrefill {
	return {
		notary: certificateNotaryPrefill({ name: "Simon Simone", profile: PROFILE }),
		seal: null,
		verifyBaseUrl: "https://qsign.example/verify",
		signers: ["Chano Montesor"],
		edstLabel: "eDST PAID",
		edstReference: null,
		edstDetails: [],
		enbEntry: "6 - 6 - 11 - 2026",
		swornDate: "13th day of November, 2026",
		signedStamp: "Digitally signed on 13 November 2026 / 10:30:00 (UTC+8:00)",
		ipLocation: "IP Geolocation: Preview City, Nowhere",
	}
}

function hostInput(): NotarialRenderInput {
	return {
		enp: {
			fullName: "Elena Cruz Santos",
			rollNumber: "ENP-88421",
			commissionNumber: "HOST-77",
			commissionValidUntil: "2028-12-31",
			ptrNumber: "PTR-HOST-1",
			ptrDate: "2026-01-15",
			ptrPlace: "Cebu City",
			ibpNumber: "IBP-HOST-1",
			ibpDate: "2026-01-15",
			ibpChapter: "Cebu",
			email: "elena@notario.example",
			businessAddress: "1 Host Street, Cebu",
			mcleComplianceNumber: "MCLE-HOST-1",
			mcleComplianceDate: "2026-01-15",
			ulasCompliance: null,
			signatureImage: null,
		},
		enb: { docNo: 14, pageNo: 2, book: "11", series: "2026" },
		edst: { status: "PAID", reference: "BIR-REF-7781", amount: "PHP 30.00" },
		affiants: [
			{
				fullName: "Pedro Alvarez",
				competentEvidence: {
					idType: "Driver License",
					idNumber: "DL-100",
					issuedOn: "2019-03-01",
					issuedPlace: "Cebu",
				},
			},
		],
		actType: "JURAT",
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: SEAL,
		notarizedAt: new Date("2026-10-15T02:00:00Z"),
		ipLocation: "Cebu City, Cebu, Philippines",
		mode: "REN",
	}
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
	const buffer = Buffer.from(bytes)
	return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

function headerRects() {
	const assets = loadNotarialAssets()
	const frame = referenceHeaderLayout(
		A4_PAGE_WIDTH,
		A4_PAGE_HEIGHT,
		pngSize(assets.notarioPhLogo),
		pngSize(assets.quanbyLegalLogo)
	)
	return { left: frame.leftLogo, right: frame.rightLogo }
}

function boxTop(layout: CertificateLayout): number {
	const containers = layout.bounds.containers ?? []
	return Math.max(layout.bounds.swornTop, ...containers.map(rect => rect.y + rect.height))
}

function overlaps(a: Rect, b: Rect): boolean {
	return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

function near(actual: Rect, expected: Rect): boolean {
	return (
		Math.abs(actual.x - expected.x) < 0.25 &&
		Math.abs(actual.y - expected.y) < 0.25 &&
		Math.abs(actual.width - expected.width) < 0.25 &&
		Math.abs(actual.height - expected.height) < 0.25
	)
}

type Matrix = [number, number, number, number, number, number]

function multiply(current: Matrix, operand: Matrix): Matrix {
	const [a, b, c, d, e, f] = current
	const [A, B, C, D, E, F] = operand
	return [
		a * A + c * B,
		b * A + d * B,
		a * C + c * D,
		b * C + d * D,
		a * E + c * F + e,
		b * E + d * F + f,
	]
}

function apply(m: Matrix, x: number, y: number): [number, number] {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}

/** Image placements on one page, from each `Do` and the CTM in force there. */
function imageDraws(pdf: PDFDocument, pageIndex: number): Rect[] {
	const contents = pdf.getPage(pageIndex).node.Contents()
	if (!contents) return []
	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	const draws: Rect[] = []
	for (const ref of refs) {
		const stream = pdf.context.lookup(ref)
		if (!(stream instanceof PDFRawStream)) continue
		draws.push(
			...drawsInStream(Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"))
		)
	}
	return draws
}

function drawsInStream(content: string): Rect[] {
	const tokens =
		content.match(/[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)|\/[^\s<>[\]()]+|[A-Za-z*']+/g) ?? []
	const draws: Rect[] = []
	const stack: Matrix[] = [[1, 0, 0, 1, 0, 0]]
	let ctm: Matrix = [1, 0, 0, 1, 0, 0]
	const nums: number[] = []
	for (const token of tokens) {
		if (/^[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)$/.test(token)) {
			nums.push(Number(token))
			continue
		}
		if (token === "q") stack.push(ctm)
		else if (token === "Q") ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
		else if (token === "cm" && nums.length >= 6) {
			const [a, b, c, d, e, f] = nums.slice(-6) as Matrix
			ctm = multiply(ctm, [a, b, c, d, e, f])
		} else if (token === "Do") {
			const corners = [apply(ctm, 0, 0), apply(ctm, 1, 0), apply(ctm, 1, 1), apply(ctm, 0, 1)]
			const xs = corners.map(point => point[0])
			const ys = corners.map(point => point[1])
			draws.push({
				x: Math.min(...xs),
				y: Math.min(...ys),
				width: Math.max(...xs) - Math.min(...xs),
				height: Math.max(...ys) - Math.min(...ys),
			})
		}
		nums.length = 0
	}
	return draws
}

async function logoCopies(bytes: Uint8Array): Promise<{ notario: number; quanby: number }> {
	const assets = loadNotarialAssets()
	const notario = pngSize(assets.notarioPhLogo)
	const quanby = pngSize(assets.quanbyLegalLogo)
	const pdf = await PDFDocument.load(bytes)
	const counts = { notario: 0, quanby: 0 }
	for (const [, object] of pdf.context.enumerateIndirectObjects()) {
		if (!(object instanceof PDFRawStream)) continue
		if (object.dict.get(PDFName.of("Subtype"))?.toString() !== "/Image") continue
		const width = Number(object.dict.get(PDFName.of("Width"))?.toString())
		const height = Number(object.dict.get(PDFName.of("Height"))?.toString())
		if (width === notario.width && height === notario.height) counts.notario += 1
		if (width === quanby.width && height === quanby.height) counts.quanby += 1
	}
	return counts
}

function expectHeader(draws: Rect[]): void {
	const header = headerRects()
	expect(draws.filter(draw => near(draw, header.left))).toHaveLength(1)
	expect(draws.filter(draw => near(draw, header.right))).toHaveLength(1)
}

function expectNoHeader(draws: Rect[]): void {
	const header = headerRects()
	expect(draws.filter(draw => near(draw, header.left) || near(draw, header.right))).toHaveLength(0)
}

describe("certificate page header geometry", () => {
	it("keeps the v10 logos inside the page and clear of the certificate box", () => {
		const header = headerRects()
		// The frame's A4 band. NotarioPH left, Quanby Legal right.
		// owner-reference.pdf page 2: logo height 33.307, left x 26.262,
		// top margin 17.758. Width follows each asset's aspect.
		expect(header.left.x).toBeCloseTo(26.26, 1)
		expect(header.left.y).toBeCloseTo(790.94, 1)
		expect(header.left.width).toBeCloseTo(127.15, 1)
		expect(header.left.height).toBeCloseTo(33.31, 1)
		expect(header.right.x).toBeCloseTo(478.99, 1)
		expect(header.right.y).toBeCloseTo(790.94, 1)
		expect(header.right.width).toBeCloseTo(90.02, 1)
		expect(header.right.height).toBeCloseTo(33.31, 1)
		expect(header.left.x).toBeGreaterThanOrEqual(0)
		expect(header.right.x + header.right.width).toBeLessThanOrEqual(A4_PAGE_WIDTH)
		expect(header.left.y).toBeGreaterThanOrEqual(0)
		expect(header.left.y + header.left.height).toBeLessThanOrEqual(A4_PAGE_HEIGHT)
		expect(header.right.y + header.right.height).toBeLessThanOrEqual(A4_PAGE_HEIGHT)
		expect(header.left.x + header.left.width).toBeLessThanOrEqual(header.right.x)
		expect(overlaps(header.left, header.right)).toBe(false)

		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			for (const signerCount of [1, 6]) {
				const v9 = certificateLayout(9, signerCount, clause)
				const v10 = certificateLayout(CERTIFICATE_PAGE_HEADER_VERSION, signerCount, clause)
				const top = boxTop(v10)
				// The header does not reflow the box. v10's drop is the seal, not the logos.
				expect(boxTop(v9)).toBeCloseTo(top, 5)
				expect(v10.bounds.swornTop).toBeCloseTo(v9.bounds.swornTop, 5)
				expect(header.left.y).toBeGreaterThanOrEqual(top)
				expect(header.right.y).toBeGreaterThanOrEqual(top)
				expect(header.left.y - top).toBeGreaterThanOrEqual(8)
				const content = [...certificateRects(v10), ...(v10.bounds.containers ?? [])]
				for (const rect of content) {
					expect(rect.y).toBeGreaterThanOrEqual(0)
					expect(rect.y + rect.height).toBeLessThanOrEqual(A4_PAGE_HEIGHT)
					expect(overlaps(rect, header.left)).toBe(false)
					expect(overlaps(rect, header.right)).toBe(false)
				}
			}
		}
	})

	it("gives the header to v10 only", () => {
		expect(certificatePageHasHeader(CERTIFICATE_PAGE_HEADER_VERSION)).toBe(true)
		expect(certificatePageHasHeader(CERTIFICATE_RULE_I_LAYOUT_VERSION)).toBe(true)
		expect(certificatePageHasHeader(9)).toBe(false)
		expect(certificatePageHasHeader(8)).toBe(false)
	})
})

describe("certificate page header images", () => {
	it("embeds both logos on the v10 preview page and on no earlier page", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		await composeCertificateTemplate(pdf, certificateLayout(10, 1, "JURAT"), prefill())
		const saved = await pdf.save()
		const loaded = await PDFDocument.load(saved)

		expect(await logoCopies(saved)).toEqual({ notario: 1, quanby: 1 })
		expectNoHeader(imageDraws(loaded, 0))
		expectHeader(imageDraws(loaded, 1))
	})

	it("keeps both logos on the v10 page after the seal resolves the act values", async () => {
		const composed = await PDFDocument.create()
		composed.addPage(A4)
		const layout = certificateLayout(10, 1, "ACKNOWLEDGMENT")
		await composeCertificateTemplate(composed, layout, prefill())
		const pdf = await PDFDocument.load(await composed.save())
		const values: ResolvedCertificateValues = {
			enbEntry: "6 - 6 - 11 - 2026",
			edstLabel: "eDST PAID",
			edstReference: null,
			edstDetails: [],
			notaryName: "Simon Simone",
			notaryRollLines: ["Roll of Attorneys No. 29395", "Electronic Notary Public"],
			notaryDetails: [{ label: "Notarial Commission No.", value: "0771-25" }],
			swornDate: "15th day of October, 2026",
			signedStamp: "Digitally signed on 15 October 2026 / 10:00:00 (UTC+8:00)",
			ipLocation: "IP Geolocation: Cebu City, Cebu, Philippines",
			verifyUrl: "https://qsign.example/verify/CODE",
			signerRows: [{ name: "Chano Montesor", identity: "Passport No. P1", issuance: "Cebu" }],
			clauseFacts: { totalPages: 2, parcels: 1 },
		}
		resolveCertificatePage(
			pdf.getPage(1),
			values,
			{
				regular: await pdf.embedFont(StandardFonts.Helvetica),
				bold: await pdf.embedFont(StandardFonts.HelveticaBold),
				serifRegular: await pdf.embedFont(StandardFonts.TimesRoman),
				serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
			},
			null,
			layout
		)
		const saved = await pdf.save()
		const loaded = await PDFDocument.load(saved)
		expect(await logoCopies(saved)).toEqual({ notario: 1, quanby: 1 })
		expectHeader(imageDraws(loaded, 1))
		expectNoHeader(imageDraws(loaded, 0))
	})

	it("embeds both logos on the sealed v10 certificate and none on v9", async () => {
		// v10 is pinned: the default for a new jurat is v11, which draws the
		// reference logos and has its own spec.
		const sealed = await renderNotarialCertificate(hostInput(), { layoutVersion: 10 })
		const legacy = await renderNotarialCertificate(hostInput(), { layoutVersion: 9 })
		expect(await logoCopies(sealed)).toEqual({ notario: 1, quanby: 1 })
		expect(await logoCopies(legacy)).toEqual({ notario: 0, quanby: 0 })

		const sealedPdf = await PDFDocument.load(sealed)
		const legacyPdf = await PDFDocument.load(legacy)
		expectHeader(imageDraws(sealedPdf, 0))
		expectNoHeader(imageDraws(legacyPdf, 0))
	})

	it("leaves a composed v9 certificate without the header", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		await composeCertificateTemplate(pdf, certificateLayout(9, 1, "JURAT"), prefill())
		const saved = await pdf.save()
		const loaded = await PDFDocument.load(saved)
		expect(await logoCopies(saved)).toEqual({ notario: 0, quanby: 0 })
		expectNoHeader(imageDraws(loaded, 1))
	})

	it("does not embed a second pair when the frame runs after a v10 certificate", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		await composeCertificateTemplate(pdf, certificateLayout(10, 1, "JURAT"), prefill())
		await renderNotarialFrame(pdf, {
			notary: { name: "Simon Simone", rollNumber: "29395" },
			sealImage: SEAL,
			verifyUrl: "https://qsign.example/verify/CODE",
			totalPages: 2,
			certificatePages: 1,
			layoutVersion: 10,
		})
		const saved = await pdf.save()
		const loaded = await PDFDocument.load(saved)
		expect(await logoCopies(saved)).toEqual({ notario: 1, quanby: 1 })
		// The certificate keeps the reference band. The registration frame
		// still paints its own band on the content page, from the same XObjects.
		expectHeader(imageDraws(loaded, 1))
		const legacy = layoutNotarialFrame(
			A4_PAGE_WIDTH,
			A4_PAGE_HEIGHT,
			pngSize(loadNotarialAssets().notarioPhLogo),
			pngSize(loadNotarialAssets().quanbyLegalLogo)
		)
		const content = imageDraws(loaded, 0)
		expect(content.filter(draw => near(draw, legacy.leftLogo))).toHaveLength(1)
		expect(content.filter(draw => near(draw, legacy.rightLogo))).toHaveLength(1)
	})
})
