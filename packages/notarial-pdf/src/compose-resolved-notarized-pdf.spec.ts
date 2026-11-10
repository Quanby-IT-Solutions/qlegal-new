/**
 * Sealing a COMPOSED jurat: what the act draws, and what it must NOT redraw.
 *
 * The overlay's rectangles are pinned by `resolve-certificate.spec.ts`. What
 * is pinned here is the FRAME decision, which is new with v3 and is the one
 * thing neither the layout nor the overlay can check for itself:
 *
 *  - a v1/v2 document has an unframed stored file, so the act frames it;
 *  - a v3 document was framed at REGISTRATION, so the act must not frame it
 *    again — a second pass would embed a second pair of logo XObjects and
 *    print "Page 1 of 2" on top of itself — but it must still repaint each
 *    page's seal card, because the card carries the notary's name and a QR
 *    that only now has a code to encode.
 */

import { deflateSync, inflateSync } from "node:zlib"
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib"

import { loadNotarialAssets } from "./assets.js"
import {
	CERTIFICATE_LAYOUT_VERSION,
	certificateClauseOf,
	certificateIsPrefilled,
	certificateLayout,
	certificateLayoutVersionForLayout,
} from "./certificate-layout.js"
import { certificateNotaryPrefill, type CertificateNotaryPrefill } from "./certificate-prefill.js"
import { edstDetailLines } from "./certificate-values.js"
import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import { NotarialRenderError } from "./errors.js"
import { formatManilaSignedStamp, formatManilaSwornDate } from "./format-dates.js"
import { CARD_PAD, SEAL_SLOT } from "./frame-geometry.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import {
	layoutNotarialFrame,
	renderNotarialFrame,
	renderNotarialFrameChrome,
} from "./render-frame.js"
import { embedSeal, type JuratSnapshot } from "./render-jurat.js"
import {
	EDST_STATUS_LABELS,
	type EdstStatus,
	type RenderedAffiant,
	type RenderedNotary,
} from "./render-model.js"
import { ruleIPageSealBox, ruleISealQrBox, ruleISealQrText } from "./rule-i-seal.js"
import { drawQrCode } from "./stamp-verification.js"
import { extractPdfText } from "./testing/pdf-text.js"
import { formatVerificationCode } from "./verification-code.js"

const VERIFY_BASE = "https://qsign.example.com/verify"
const CODE = "7F3KM9D2BX"

/**
 * What the upload request DECLARES, shared by every context below.
 *
 * All six are printed onto the composed page and all six are redrawn at the
 * act — so a case about composition reads them here, and a case about the seal
 * asserts they were replaced.
 */
const DECLARED_AT_UPLOAD = {
	verifyBaseUrl: VERIFY_BASE,
	signers: ["Chano Montesor"],
	edstStatus: "PAID" as const,
	edstReference: null,
	edstAmount: null,
	edstPaidAt: null,
	edstDsCode: null,
	edstDocType: null,
	enbEntry: "42 - 42 - 11 - 2026",
	composedAt: new Date("2026-11-05T02:30:00Z"),
	ipLocation: "Legazpi City, Albay, Philippines",
}

/** A small opaque-ish PNG, for the seal and the notary's ink. */
function png(width: number, height: number): Uint8Array {
	const raw = Buffer.alloc(height * (1 + width * 4))
	for (let y = 0; y < height; y++) {
		raw[y * (1 + width * 4)] = 0
		for (let x = 0; x < width; x++) {
			const o = y * (1 + width * 4) + 1 + x * 4
			raw[o] = 30
			raw[o + 1] = 70
			raw[o + 2] = 140
			raw[o + 3] = 255
		}
	}
	const ihdr = Buffer.alloc(13)
	ihdr.writeUInt32BE(width, 0)
	ihdr.writeUInt32BE(height, 4)
	ihdr[8] = 8
	ihdr[9] = 6
	const crc = (body: Buffer) => {
		let c = ~0
		for (let i = 0; i < body.length; i++) {
			c ^= body[i]!
			for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
		}
		return ~c >>> 0
	}
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data])
		const out = Buffer.alloc(12 + data.length)
		out.writeUInt32BE(data.length, 0)
		body.copy(out, 4)
		out.writeUInt32BE(crc(body), 8 + data.length)
		return out
	}
	return new Uint8Array(
		Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk("IHDR", ihdr),
			chunk("IDAT", deflateSync(raw)),
			chunk("IEND", Buffer.alloc(0)),
		])
	)
}

const SEAL = png(40, 40)
const SIGNATURE = `data:image/png;base64,${Buffer.from(png(60, 24)).toString("base64")}`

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
	sealImagePath: "docs/notary-seals/simon.png",
}

const NOTARY: RenderedNotary = {
	name: "Simon Simone",
	...PROFILE,
	signatureDataUrl: SIGNATURE,
}

const SIGNER: RenderedAffiant = {
	name: "Chano Montesor",
	idType: "Passport",
	idNumber: "P9988776655",
	idIssuedOn: "2020-01-15",
	idIssuedPlace: "Manila",
}

function snapshot(overrides: Partial<JuratSnapshot> = {}): JuratSnapshot {
	return {
		notary: NOTARY,
		signers: [SIGNER],
		notarizedAt: new Date("2026-10-27T15:05:40Z"),
		ipLocation: "Southern Manila District, Metro Manila, Philippines",
		mode: "REN",
		edstStatus: "PAID",
		edstReference: null,
		enb: { docNo: 42, pageNo: 42, month: 10, seriesYear: 2026 },
		verifyUrl: "",
		sealImage: SEAL,
		...overrides,
	}
}

function claimedContext(): CertificateCompositionContext {
	return {
		...DECLARED_AT_UPLOAD,
		notary: {
			prefill: certificateNotaryPrefill({ name: "Simon Simone", profile: PROFILE }),
			sealImage: SEAL,
		},
	}
}

async function onePagePdf(): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	pdf.addPage([595, 842])
	return pdf.save()
}

/**
 * What registration hands the composer, minus the storage round-trip.
 *
 * The same fields `CertificateCompositionService.compose` reads after it has
 * downloaded the upload. This spec builds that page in memory.
 */
type CertificateCompositionContext = {
	notary: { prefill: CertificateNotaryPrefill; sealImage: Uint8Array } | null
	verifyBaseUrl: string
	signers: string[]
	edstStatus: EdstStatus | null
	edstReference: string | null
	edstAmount: string | null
	edstPaidAt: Date | null
	edstDsCode: string | null
	edstDocType: string | null
	enbEntry: string
	composedAt: Date
	ipLocation: string | null
	notarialLayout?: string | null
	parcelCount?: number | null
}

/**
 * Compose a jurat the way registration does, and return the stored bytes.
 *
 * The steps after the download in `CertificateCompositionService.compose`:
 * layout, one seal embed, the certificate template, then the frame. No
 * storage client — the bytes are what that service would upload.
 */
async function composed(context: CertificateCompositionContext) {
	const pdf = await PDFDocument.load(await onePagePdf())
	const layout = certificateLayout(
		certificateLayoutVersionForLayout(context.notarialLayout),
		context.signers.length,
		certificateClauseOf(context.notarialLayout)
	)
	const prefilled = certificateIsPrefilled(layout.version)
	const totalPages = pdf.getPageCount() + layout.pageCount
	const notary = prefilled ? context.notary : null
	const seal = notary ? await embedSeal(pdf, notary.sealImage) : null
	const certificatePageCount = await composeCertificateTemplate(pdf, layout, {
		notary: notary?.prefill ?? null,
		seal,
		verifyBaseUrl: context.verifyBaseUrl,
		signers: context.signers,
		edstLabel: context.edstStatus ? EDST_STATUS_LABELS[context.edstStatus] : "",
		edstReference: context.edstReference?.trim() ? context.edstReference.trim() : null,
		edstDetails: context.edstStatus
			? edstDetailLines({
					status: context.edstStatus,
					amount: context.edstAmount,
					reference: context.edstReference,
					paidAt: context.edstPaidAt,
					dsCode: context.edstDsCode,
					docType: context.edstDocType,
				})
			: [],
		enbEntry: context.enbEntry,
		swornDate: prefilled ? formatManilaSwornDate(context.composedAt) : "",
		clauseFacts: { totalPages, parcels: context.parcelCount ?? 1 },
		signedStamp: prefilled
			? `Digitally signed on ${formatManilaSignedStamp(context.composedAt)}`
			: "",
		ipLocation: prefilled
			? `IP Geolocation: ${context.ipLocation?.trim() ? context.ipLocation : "Not available"}`
			: "",
	})
	if (prefilled) {
		if (notary) {
			await renderNotarialFrame(
				pdf,
				{
					notary: { name: notary.prefill.name, rollNumber: notary.prefill.rollNumber },
					sealImage: notary.sealImage,
					verifyUrl: context.verifyBaseUrl,
					totalPages,
					certificatePages: certificatePageCount,
					layoutVersion: layout.version,
				},
				{ seal: seal ?? undefined }
			)
		} else {
			await renderNotarialFrameChrome(pdf, {
				totalPages,
				certificatePages: certificatePageCount,
				layoutVersion: layout.version,
			})
		}
	}
	return {
		bytes: Buffer.from(await pdf.save()),
		certificatePages: certificatePageCount,
		layoutVersion: layout.version,
		// Carried from composition, never recounted: v4's white-outs below the
		// table land where this says they do.
		signerCount: layout.signerCapacity,
	}
}

function imageObjectCount(pdf: PDFDocument): number {
	let count = 0
	for (const [, object] of pdf.context.enumerateIndirectObjects()) {
		if (!(object instanceof PDFRawStream)) continue
		if (object.dict.get(PDFName.of("Subtype"))?.toString() === "/Image") count += 1
	}
	return count
}

async function imageObjectsIn(bytes: Buffer): Promise<number> {
	const pdf = await PDFDocument.load(bytes)
	// pdf-lib defers embeds until serialization, so a freshly loaded document
	// has to be re-saved before its image objects can be counted.
	await pdf.save()
	return imageObjectCount(pdf)
}

/**
 * How many copies of each frame LOGO a document holds.
 *
 * Counted by pixel dimensions, which identify these two images uniquely and
 * are stable across re-embeds. This is the sharpest statement of the
 * no-double-frame claim available: a second framing pass embeds a second
 * NotarioPH and a second Quanby Legal logo, and nothing else in the pipeline
 * embeds either.
 */
async function logoCopies(bytes: Buffer): Promise<{ notario: number; quanby: number }> {
	const assets = loadNotarialAssets()
	const notario = pngDimensions(assets.notarioPhLogo)
	const quanby = pngDimensions(assets.quanbyLegalLogo)
	const pdf = await PDFDocument.load(bytes)
	await pdf.save()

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

function occurrences(haystack: string, needle: string): number {
	return haystack.split(needle).length - 1
}

type Rect = { x: number; y: number; width: number; height: number }

function pngDimensions(bytes: Uint8Array): { width: number; height: number } {
	const buffer = Buffer.from(bytes)
	return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

/** The seal card's QR square on an A4 page, from the frame's own geometry. */
function cardQrRect(): Rect {
	const assets = loadNotarialAssets()
	const layout = layoutNotarialFrame(
		595,
		842,
		pngDimensions(assets.notarioPhLogo),
		pngDimensions(assets.quanbyLegalLogo)
	)
	const slot = SEAL_SLOT * layout.scale
	const pad = CARD_PAD * layout.scale
	return {
		x: layout.card.x + layout.card.width - pad - slot,
		y: layout.card.y + (layout.card.height - slot) / 2,
		width: slot,
		height: slot,
	}
}

const key = (rect: Rect) =>
	`${rect.x.toFixed(1)},${rect.y.toFixed(1)},${rect.width.toFixed(1)},${rect.height.toFixed(1)}`

function contains(outer: Rect, inner: Rect): boolean {
	return (
		inner.x >= outer.x - 0.001 &&
		inner.y >= outer.y - 0.001 &&
		inner.x + inner.width <= outer.x + outer.width + 0.001 &&
		inner.y + inner.height <= outer.y + outer.height + 0.001
	)
}

/** Fills reaching a page, reconstructed from pdf-lib's path operators. */
function filledRects(content: string): Rect[] {
	const rects: Rect[] = []
	for (const block of content.split("q\n").slice(1)) {
		const body = block.split("Q")[0] ?? ""
		if (!/^f$/m.test(body)) continue
		let tx = 0
		let ty = 0
		for (const move of body.matchAll(/^1 0 0 1 ([-\d.]+) ([-\d.]+) cm$/gm)) {
			tx += Number(move[1])
			ty += Number(move[2])
		}
		const points = [...body.matchAll(/^([-\d.]+) ([-\d.]+) (?:m|l)$/gm)].map(point => ({
			x: Number(point[1]),
			y: Number(point[2]),
		}))
		if (points.length < 2) continue
		const xs = points.map(point => point.x)
		const ys = points.map(point => point.y)
		rects.push({
			x: tx + Math.min(...xs),
			y: ty + Math.min(...ys),
			width: Math.max(...xs) - Math.min(...xs),
			height: Math.max(...ys) - Math.min(...ys),
		})
	}
	return rects
}

/** Every content stream in a document, inflated, as one string. */
function allContent(bytes: Buffer): string {
	const raw = bytes.toString("latin1")
	let all = ""
	for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
		const body = Buffer.from(match[1]!, "latin1")
		try {
			all += `${inflateSync(body).toString("latin1")}\n`
		} catch {
			// Not Flate. Dropping it would hide the operators this reads.
			all += `${body.toString("latin1")}\n`
		}
	}
	return all
}

function qrFingerprint(content: string, rect: Rect): string {
	return filledRects(content)
		.filter(fill => contains(rect, fill))
		.map(key)
		.sort()
		.join("|")
}

async function referenceCardQr(url: string, rect: Rect = cardQrRect()): Promise<string> {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage([595, 842])
	drawQrCode(page, url, { x: rect.x, y: rect.y, size: rect.width })
	return qrFingerprint(allContent(Buffer.from(await pdf.save())), rect)
}

async function seal(
	context: CertificateCompositionContext,
	overrides: Partial<JuratSnapshot> = {}
) {
	const input = await composed(context)
	const result = await composeResolvedNotarizedPdf({
		merged: input.bytes,
		snapshot: snapshot(overrides),
		code: CODE,
		verifyBaseUrl: VERIFY_BASE,
		certificatePages: input.certificatePages,
		layoutVersion: input.layoutVersion,
		signerCount: input.signerCount,
	})
	return { input, sealed: result.bytes, pageCount: result.pageCount }
}

describe("composeResolvedNotarizedPdf, on a prefilled (v3) document", () => {
	it("does not frame a second time", async () => {
		const { input, sealed } = await seal(claimedContext())

		// Registration embedded the logos; the act must not embed them again.
		expect(await logoCopies(input.bytes)).toEqual({ notario: 1, quanby: 1 })
		expect(await logoCopies(sealed)).toEqual({ notario: 1, quanby: 1 })

		// And the page label is printed once, not twice on top of itself.
		const text = extractPdfText(sealed)
		expect(occurrences(text, "Page 1 of 2")).toBe(1)
		expect(occurrences(text, "Page 2 of 2")).toBe(1)
	})

	it("keeps the page count the composed document had", async () => {
		// Which is why the labels baked at registration are still true. If
		// anything on this path added a page, "Page 1 of 2" would be a lie on a
		// sealed document and the frame could not be baked early at all.
		const { input, pageCount } = await seal(claimedContext())
		const before = await PDFDocument.load(input.bytes)

		expect(pageCount).toBe(before.getPageCount())
	})

	it("recodes each content page's seal-card QR with the verification code", async () => {
		const { sealed } = await seal(claimedContext())
		const rect = ruleISealQrBox(ruleIPageSealBox(595))
		const content = allContent(sealed)
		const codedUrl = `${VERIFY_BASE}/${formatVerificationCode(CODE)}`
		const payload = (verification: string) =>
			ruleISealQrText({
				fullName: NOTARY.name,
				rollNumber: NOTARY.rollNumber,
				verification,
			})

		const coded = await referenceCardQr(payload(codedUrl), rect)
		const base = await referenceCardQr(payload(VERIFY_BASE), rect)
		expect(coded).not.toBe(base)

		// Composition drew the landing page here, because no code existed yet.
		// The act whites the card's interior out and draws the coded symbol: a
		// half-erased QR is a QR that scans to the wrong place.
		const region = qrFingerprint(content, rect)
		for (const module of coded.split("|")) expect(region).toContain(module)
	})

	it("fills the seal cards of an UNCLAIMED jurat at the act", async () => {
		const unclaimed: CertificateCompositionContext = {
			...DECLARED_AT_UPLOAD,
			notary: null,
		}
		const { input, sealed } = await seal(unclaimed)

		// Nothing named the notary at registration — there was no initiator —
		// and the claim never rewrites the stored bytes, so the card's name block
		// arrives here for the first time, from the frozen snapshot.
		expect(extractPdfText(input.bytes)).not.toContain("SIMON SIMONE")
		expect(extractPdfText(sealed)).toContain("SIMON SIMONE")
		expect(extractPdfText(sealed)).toContain("Roll of Attorneys No. 29395")
	})

	it("prints the SNAPSHOT's commission on the card, not the composed profile", async () => {
		// Same guarantee the certificate page gets. A notary who changed their
		// display name between upload and the act holds a sealed document that
		// agrees with `notary_snapshot`, not with their profile at upload.
		const { sealed } = await seal(claimedContext(), {
			notary: { ...NOTARY, name: "Simone The Second", rollNumber: "11111" },
		})
		const text = extractPdfText(sealed)

		expect(text).toContain("SIMONE THE SECOND")
		expect(text).toContain("Roll of Attorneys No. 11111")
	})

	it("refuses a document with no composed certificate to resolve", async () => {
		await expect(
			composeResolvedNotarizedPdf({
				merged: Buffer.from(await onePagePdf()),
				snapshot: snapshot(),
				code: CODE,
				verifyBaseUrl: VERIFY_BASE,
				certificatePages: 0,
				layoutVersion: CERTIFICATE_LAYOUT_VERSION,
				signerCount: 1,
			})
		).rejects.toBeInstanceOf(NotarialRenderError)
	})
})

describe("composeResolvedNotarizedPdf, on a pending (v2) document", () => {
	/** A v2 document, composed the way one was before v3 existed. */
	async function composedV2() {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		const pages = await composeCertificateTemplate(pdf, certificateLayout(2))
		return { bytes: Buffer.from(await pdf.save()), certificatePages: pages }
	}

	it("still frames at the act, because its stored file is unframed", async () => {
		const input = await composedV2()
		expect(extractPdfText(input.bytes)).not.toContain("Page 1 of 2")

		const result = await composeResolvedNotarizedPdf({
			merged: input.bytes,
			snapshot: snapshot(),
			code: CODE,
			verifyBaseUrl: VERIFY_BASE,
			certificatePages: input.certificatePages,
			layoutVersion: 2,
			signerCount: null,
		})
		const text = extractPdfText(result.bytes)

		// The behaviour every document composed before v3 keeps for ever: the
		// act is the only moment that can frame it.
		expect(occurrences(text, "Page 1 of 2")).toBe(1)
		expect(text).toContain("SIMON SIMONE")
		// Its stored file had no logos at all; the act supplies them.
		expect(await logoCopies(input.bytes)).toEqual({ notario: 0, quanby: 0 })
		expect(await logoCopies(result.bytes)).toEqual({ notario: 1, quanby: 1 })
		expect(await imageObjectsIn(result.bytes)).toBeGreaterThan(await imageObjectsIn(input.bytes))
	})
})
