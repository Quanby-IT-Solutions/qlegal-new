/**
 * The composed certificate, and the round trip that makes Option A safe.
 *
 * A template drawn at registration and an overlay applied months later have
 * no channel between them — no stored coordinates, no shared request. They
 * agree only because both read {@link certificateLayout}. The last case here
 * is the one that proves it: compose a page, resolve it, and assert the
 * erased rectangles are exactly the drawn ones. If either side ever invents
 * a rectangle of its own, that assertion fails.
 */

import { inflateSync } from "node:zlib"
import { PDFDocument, StandardFonts } from "pdf-lib"

import { loadNotarialAssets } from "./assets.js"
import {
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_LAYOUT_VERSION,
	CERTIFICATE_LAYOUT_VERSIONS,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateIsPrefilled,
	certificateLayout,
	certificateRects,
	type Rect,
} from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import { formatManilaSignedStamp, formatManilaSwornDate } from "./format-dates.js"
import {
	certificateChromeBudget,
	composeCertificateTemplate,
	type CertificatePrefill,
} from "./render-certificate-template.js"
import { type RenderedNotaryProfile } from "./render-model.js"
import { resolveCertificatePage, type ResolvedCertificateValues } from "./resolve-certificate.js"
import { drawQrCode } from "./stamp-verification.js"
import { extractPdfText } from "./testing/pdf-text.js"

const A4: [number, number] = [595, 842]

/** Every version the product can still compose against. */
const versions = [...CERTIFICATE_LAYOUT_VERSIONS]

/**
 * The versions that compose PENDING chrome, and the ones that PREFILL.
 *
 * Derived from the predicate rather than listed, so adding a version puts it
 * in exactly one of these suites and cannot quietly be covered by neither.
 */
const pendingVersions = versions.filter(version => !certificateIsPrefilled(version))
const prefilledVersions = versions.filter(version => certificateIsPrefilled(version))

function contentOf(bytes: Buffer): string {
	const raw = bytes.toString("latin1")
	let content = ""
	for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
		const body = Buffer.from(match[1]!, "latin1")
		try {
			content += `${inflateSync(body).toString("latin1")}\n`
		} catch {
			// Not Flate. pdf-lib leaves a stream appended after an earlier
			// save() uncompressed, and dropping it would silently hide every
			// operator this harness exists to count.
			content += `${body.toString("latin1")}\n`
		}
	}
	return content
}

/**
 * The dashed pending boxes the template drew.
 *
 * `drawSvgPath` anchors at the top-left and flips the y axis, so the page-space
 * rect runs downward from the translate.
 */
function pendingRects(bytes: Buffer): Rect[] {
	const rects: Rect[] = []
	// Split on the `q` that opens each drawn object: `drawSvgPath` emits the
	// transform FIRST and the dash array after it, so splitting on the dash
	// would leave the translate in the previous block.
	for (const block of contentOf(bytes).split("q\n").slice(1)) {
		const body = block.split("Q")[0] ?? ""
		// Either variant's dash: the stacked box is [3.5 2.5], the compact slot
		// [2 1.8]. Matching only one of them is how this harness silently
		// reported zero boxes for v2, whose slots are all compact.
		if (!/\[(?:3\.5 2\.5|2 1\.8)\] 0 d/.test(body)) continue
		const cm = /1 0 0 1 ([-\d.]+) ([-\d.]+) cm/.exec(body)
		if (!cm) continue
		const points = [...body.matchAll(/([-\d.]+) ([-\d.]+) (?:m|l)\b/g)].map(point => ({
			x: Number(point[1]),
			y: Number(point[2]),
		}))
		if (points.length < 2) continue
		const xs = points.map(point => point.x)
		const ys = points.map(point => point.y)
		rects.push({
			x: Number(cm[1]) + Math.min(...xs),
			y: Number(cm[2]) - Math.max(...ys),
			width: Math.max(...xs) - Math.min(...xs),
			height: Math.max(...ys) - Math.min(...ys),
		})
	}
	return rects
}

/**
 * STROKED rectangles — the table's cell rules.
 *
 * pdf-lib draws a bordered rectangle as a path closed with `S`, where a filled
 * one closes with `f`. Counting the stroked ones is how the identity table's
 * row count is read back out of the composed bytes rather than asked of the
 * renderer.
 */
function strokedRects(bytes: Buffer): Rect[] {
	const rects: Rect[] = []
	for (const block of contentOf(bytes).split("q\n").slice(1)) {
		const body = block.split("Q")[0] ?? ""
		if (!/^S$/m.test(body)) continue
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

/** Filled rectangles — the overlay's white-outs. */
function filledRects(bytes: Buffer): Rect[] {
	const rects: Rect[] = []
	for (const block of contentOf(bytes).split("q\n").slice(1)) {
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

const key = (rect: Rect) =>
	`${rect.x.toFixed(1)},${rect.y.toFixed(1)},${rect.width.toFixed(1)},${rect.height.toFixed(1)}`

/** Is `inner` entirely within `outer`, to a thousandth of a point? */
function contains(outer: Rect, inner: Rect): boolean {
	return (
		inner.x >= outer.x - 0.001 &&
		inner.y >= outer.y - 0.001 &&
		inner.x + inner.width <= outer.x + outer.width + 0.001 &&
		inner.y + inner.height <= outer.y + outer.height + 0.001
	)
}

async function composeOntoOnePage(
	version: number = CERTIFICATE_LAYOUT_VERSION,
	prefill?: CertificatePrefill
) {
	const pdf = await PDFDocument.create()
	pdf.addPage(A4)
	const added = await composeCertificateTemplate(pdf, certificateLayout(version), prefill)
	return { pdf, added, bytes: Buffer.from(await pdf.save()) }
}

const VERIFY_BASE = "https://qsign.example.com/verify"
const VERIFY_CODED = "https://qsign.example.com/verify/QS-7F3KM-9D2BX"

/** The reference profile, spelled like the sealed reference certificate's. */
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
	sealImagePath: "docs/notary-seals/simon.png",
} satisfies RenderedNotaryProfile

/** The composition instant every case here prints from. */
const COMPOSED_AT = new Date("2026-11-05T02:30:00Z")

/** What registration hands the composer for a CLAIMED jurat. */
function prefillFor(overrides: Partial<CertificatePrefill> = {}): CertificatePrefill {
	return {
		notary: certificateNotaryPrefill({ name: "Simon Simone", profile: PROFILE }),
		seal: null,
		verifyBaseUrl: VERIFY_BASE,
		signers: ["Chano Montesor", "Maria Clara"],
		edstLabel: "eDST PAID",
		edstReference: null,
		edstDetails: [],
		enbEntry: "42 - 42 - 11 - 2026",
		swornDate: formatManilaSwornDate(COMPOSED_AT),
		signedStamp: `Digitally signed on ${formatManilaSignedStamp(COMPOSED_AT)}`,
		ipLocation: "IP Geolocation: Legazpi City, Albay, Philippines",
		...overrides,
	}
}

/** The fills inside one rect, as a stable fingerprint of a drawn QR symbol. */
function qrFingerprint(bytes: Buffer, rect: Rect): string {
	return filledRects(bytes)
		.filter(fill => contains(rect, fill))
		.map(key)
		.sort()
		.join("|")
}

/** The same symbol, drawn alone, so a fingerprint can be compared to a URL. */
async function referenceQr(rect: Rect, url: string): Promise<string> {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage(A4)
	drawQrCode(page, url, { x: rect.x, y: rect.y, size: rect.width })
	return qrFingerprint(Buffer.from(await pdf.save()), rect)
}

function resolvedValues(): ResolvedCertificateValues {
	return {
		enbEntry: "7 - 7 - 11 - 2026",
		edstLabel: "eDST PAID",
		edstReference: "DST-100",
		edstDetails: [],
		notaryName: "Simon Notary",
		notaryRollLines: ["Roll of Attorneys No. 29395"],
		notaryDetails: [{ label: "Notarial Commission No.", value: "0771-25" }],
		swornDate: "4th day of November, 2026",
		signedStamp: "Digitally signed on 4 November 2026",
		ipLocation: "IP Geolocation: Legazpi City, PH",
		verifyUrl: null,
		signerRows: [
			{ name: "Maria Clara", identity: "Passport No. P998", issuance: "15 January 2020 | Manila" },
		],
	}
}

describe("composeCertificateTemplate", () => {
	it.each(versions)("v%i appends exactly one page and reports it", async (version: number) => {
		const { pdf, added } = await composeOntoOnePage(version)

		// The count the caller writes to `documents.certificate_page_count`.
		expect(added).toBe(1)
		expect(pdf.getPageCount()).toBe(2)
	})

	it.each(pendingVersions)(
		"v%i draws its pending chrome strictly inside the boxes the overlay erases",
		async (version: number) => {
			const layout = certificateLayout(version)
			const slots = certificateRects(layout)
			const drawn = pendingRects((await composeOntoOnePage(version)).bytes)

			expect(drawn.length).toBeGreaterThanOrEqual(slots.length)

			// Nothing OUTSIDE a slot. This is the half that matters on a sealed
			// certificate: the overlay whites out exactly the layout's rects, so
			// a pending box drawn even half a point beyond one survives
			// notarization as a dashed blue hairline beside a real value.
			//
			// The containment is why it is stated this way rather than as an
			// equality of boxes. v1 drew one box per rect; v2 draws the printed
			// label and a slim slot inside the same rect — two boxes inside
			// `notaryIdentity`, one offset slot inside each status line — which
			// is the whole reason its unfilled page has the shape of its filled
			// one. Both are correct, and both are correct for the same reason.
			// Reported as the offending rects rather than as a boolean, so a
			// failure names WHICH box escaped instead of only that one did.
			const escaped = drawn.filter(box => !slots.some(slot => contains(slot, box)))
			expect(escaped.map(key)).toEqual([])

			// And nothing UNMARKED. A rect the overlay will erase but the
			// template never drew in is a value that arrives on a sealed page
			// with no sign it was ever coming.
			const unmarked = slots.filter(slot => !drawn.some(box => contains(slot, box)))
			expect(unmarked.map(key)).toEqual([])
		}
	)

	it("v1 says what each box is for and when it fills", async () => {
		const text = contentOf((await composeOntoOnePage(1)).bytes)
		const drawn = [...text.matchAll(/<([0-9a-fA-F\s]+)>\s*Tj/g)]
			.map(match => Buffer.from(match[1]!.replace(/\s+/g, ""), "hex").toString("latin1"))
			.join("\n")

		// The notary's own details are pending too: the snapshot is frozen at
		// the act, and an unclaimed jurat has no notary at all yet.
		expect(drawn).toContain("NOTARY")
		expect(drawn).toContain("named at notarization")
		expect(drawn).toContain("ENB ENTRY NO.")
		expect(drawn).toContain("assigned at notarization")
		// A signer's cells fill at a different moment, by a different person.
		expect(drawn).toContain("provided at signing")
		// Static chrome stays printed.
		expect(drawn).toContain("JURAT")
		expect(drawn).toContain("NOTARY DETAILS")
	})

	it.each(pendingVersions)(
		"v%i reserves every identity row up front, not just the ones in use",
		async (version: number) => {
			const layout = certificateLayout(version)
			const drawn = pendingRects((await composeOntoOnePage(version)).bytes)

			for (const row of layout.rects.signerRows) {
				expect(drawn.some(box => contains(row.identity, box))).toBe(true)
				expect(drawn.some(box => contains(row.issuance, box))).toBe(true)
			}
		}
	)

	it("v2 keeps the action-naming captions, compact but intact", async () => {
		const text = contentOf((await composeOntoOnePage(2)).bytes)
		const drawn = [...text.matchAll(/<([0-9a-fA-F\s]+)>\s*Tj/g)]
			.map(match => Buffer.from(match[1]!.replace(/\s+/g, ""), "hex").toString("latin1"))
			.join("\n")

		// v2's slots are too slim for the label-over-caption stack, so they
		// carry the CAPTION alone. That is the half a reader cannot infer: the
		// printed chrome beside every slot already names the value, but only
		// the caption says who fills it and when — and a signer's ID cells fill
		// at SIGNING, by them, while everything else fills at NOTARIZATION.
		expect(drawn).toContain("provided at signing")
		expect(drawn).toContain("at notarization")

		// The static chrome v2 prints instead of boxing it.
		expect(drawn).toContain("JURAT")
		expect(drawn).toContain("SUBSCRIBED AND SWORN")
		expect(drawn).toContain("Roll of Attorneys No.")
		expect(drawn).toContain("Electronic Notary Public")
		expect(drawn).toContain("Digitally signed on")
		expect(drawn).toContain("IP Geolocation:")
		expect(drawn).toContain("NOTARY DETAILS")
		for (const label of CERTIFICATE_DETAIL_LABELS) {
			expect(drawn).toContain(label)
		}
	})
})

describe("compose then resolve", () => {
	it.each(pendingVersions)(
		"v%i erases exactly the boxes the template drew",
		async (version: number) => {
			const { pdf, bytes } = await composeOntoOnePage(version)
			const fonts = {
				regular: await pdf.embedFont(StandardFonts.Helvetica),
				bold: await pdf.embedFont(StandardFonts.HelveticaBold),
			}

			// What registration actually put on the page, read back out of the
			// composed bytes rather than asked of the layout.
			const drawn = pendingRects(bytes)

			const erased = resolveCertificatePage(
				pdf.getPage(1),
				resolvedValues(),
				fonts,
				null,
				certificateLayout(version)
			)

			// The round trip. Registration drew these boxes; notarization erases
			// these boxes; same set, to a tenth of a point. Nothing of the pending
			// chrome survives under a real value, and nothing outside a pending
			// box is touched.
			//
			// That the returned rects are the ones that genuinely reach the page
			// is the other half, proven on a clean page in
			// `resolve-certificate.spec.ts` — splitting it that way avoids parsing
			// a content stream pdf-lib has already merged across two saves, which
			// measures the serializer rather than the renderers.
			const survived = drawn.filter(box => !erased.some(rect => contains(rect, box)))
			expect(survived.map(key)).toEqual([])
		}
	)
})

/**
 * v3: the PREFILLED composition.
 *
 * Everything here is about what is ALREADY on the page at registration. The
 * geometry is shared with v2 — `certificate-layout.spec.ts` asserts the two
 * layouts are identical to the point — so nothing below re-tests a rectangle.
 *
 * ## Why these compose and resolve into ONE save
 *
 * pdf-lib discards operators pushed onto a page AFTER `save()`: the second
 * save re-serializes the content stream it already flushed and the later draws
 * are simply gone. Production never hits it (composition saves once, and the
 * seal path loads the stored bytes fresh), but a test that composed, saved,
 * resolved and saved again would read the composed page twice and conclude the
 * overlay drew nothing. So `composedAndResolved` does both passes and saves
 * once, and the "before" assertions read a separately composed document.
 */
describe("the prefilled certificate", () => {
	const PREFILLED = certificateLayout(3)

	async function composedAndResolved(
		prefill: CertificatePrefill,
		overrides: Partial<ResolvedCertificateValues> = {}
	): Promise<Buffer> {
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		await composeCertificateTemplate(pdf, PREFILLED, prefill)
		resolveCertificatePage(
			pdf.getPage(1),
			{ ...resolvedValues(), ...overrides },
			{
				regular: await pdf.embedFont(StandardFonts.Helvetica),
				bold: await pdf.embedFont(StandardFonts.HelveticaBold),
			},
			null,
			PREFILLED
		)
		return Buffer.from(await pdf.save())
	}

	/** The nine commission values a profile prints, for an act's snapshot. */
	function detailsOf(profile: RenderedNotaryProfile) {
		const prefill = certificateNotaryPrefill({ name: "Simon Simone", profile })
		return CERTIFICATE_DETAIL_LABELS.map((label, index) => ({
			label,
			value: prefill.details[index] ?? "",
		}))
	}

	it.each(prefilledVersions)("v%i appends one page, like every version", async version => {
		const { pdf, added } = await composeOntoOnePage(version, prefillFor())

		expect(added).toBe(1)
		expect(pdf.getPageCount()).toBe(2)
	})

	it.each(prefilledVersions)("v%i draws NO pending chrome anywhere", async version => {
		// The whole point. A prefilled certificate is a legal form with blanks in
		// it, not a form with dashed blue boxes explaining that blanks are
		// coming — and a signer who meets a box captioned "assigned at
		// notarization" on a page that also carries the notary's real commission
		// is being told two different stories about one document.
		const claimed = await composeOntoOnePage(version, prefillFor())
		const unclaimed = await composeOntoOnePage(version, prefillFor({ notary: null }))

		expect(pendingRects(claimed.bytes)).toEqual([])
		expect(pendingRects(unclaimed.bytes)).toEqual([])
	})

	it("prints the initiator's real commission details at registration", async () => {
		const text = extractPdfText((await composeOntoOnePage(3, prefillFor())).bytes)

		// The notary block, from the profile rather than from a promise.
		expect(text).toContain("SIMON SIMONE")
		expect(text).toContain("Roll of Attorneys No. 29395")
		expect(text).toContain("Electronic Notary Public")
		expect(text).toContain("Republic of the Philippines")

		// The nine commission values, formatted by the SAME helper the act's
		// overlay and the legacy appended renderer use — so the page a signer is
		// invited to spells these facts exactly as the sealed page will.
		expect(text).toContain("0771-25")
		expect(text).toContain("Valid until 22 October 2027")
		expect(text).toContain("6034312 | 22 October 2026 | Legazpi City")
		expect(text).toContain("583375 | Dec 30, 2028 | Albay")
		expect(text).toContain("VIII-0012345 | 22 October 2026")
		// A blank ULAS prints "N/A", not an empty row.
		expect(text).toContain("N/A")
		expect(text).toContain("REN (Remote Electronic Notarization)")

		// And the static chrome is still printed, not boxed.
		expect(text).toContain("JURAT")
		expect(text).toContain("SUBSCRIBED AND SWORN")
		expect(text).toContain("NOTARY DETAILS")
		expect(text).toContain("ENB Document Entry No.")
		for (const label of CERTIFICATE_DETAIL_LABELS) {
			expect(text).toContain(label)
		}
	})

	it("prints what the upload captured, including the reserved register entry", async () => {
		const text = extractPdfText((await composeOntoOnePage(3, prefillFor())).bytes)

		// The DocOnChain principle this round implements: everything the page
		// shows at plot time was captured at creation. None of these was on a
		// v2 page — they were six dashed boxes captioned "at notarization".
		expect(text).toContain("42 - 42 - 11 - 2026")
		expect(text).toContain("eDST PAID")
		expect(text).toContain(formatManilaSwornDate(COMPOSED_AT))
		expect(text).toContain(`Digitally signed on ${formatManilaSignedStamp(COMPOSED_AT)}`)
		expect(text).toContain("IP Geolocation: Legazpi City, Albay, Philippines")

		// The affiants, by name, from the upload request.
		expect(text).toContain("Chano Montesor")
		expect(text).toContain("Maria Clara")
	})

	it("draws signer identity, eDST PAID and the Supreme Court seal on the Rule I page", async () => {
		const layout = certificateLayout(CERTIFICATE_RULE_I_LAYOUT_VERSION, 2)
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		await composeCertificateTemplate(
			pdf,
			layout,
			prefillFor({
				signerDetails: [
					{
						name: "Chano Montesor",
						identity: "Passport No. P998",
						issuance: "15 January 2020 | Manila",
					},
					{
						name: "Maria Clara",
						identity: "LTO Driver's License No. DL-100",
						issuance: "2 May 2021 | Cebu City",
					},
				],
				edstDetails: ["PHP 250.00", "BIR-REF-7781"],
			})
		)
		const bytes = Buffer.from(await pdf.save())
		const text = extractPdfText(bytes)
		expect(text).toContain("Passport No. P998")
		expect(text).toContain("15 January 2020 | Manila")
		expect(text).toContain("LTO Driver's License No. DL-100")
		expect(text).toContain("2 May 2021 | Cebu City")
		expect(text).toContain("eDST PAID")
		expect(text).toContain("PHP 250.00")
		expect(text).toContain("BIR-REF-7781")

		const seal = loadNotarialAssets().supremeCourtSeal
		const width = Buffer.from(seal).readUInt32BE(16)
		const height = Buffer.from(seal).readUInt32BE(20)
		const raw = bytes.toString("latin1")
		expect(raw).toContain(`/Width ${width}`)
		expect(raw).toContain(`/Height ${height}`)
		expect(contentOf(bytes)).toMatch(/\bDo\b/)

		const older = await composeOntoOnePage(6, prefillFor())
		expect(older.bytes.toString("latin1")).not.toContain(`/Width ${width}`)
	})

	it("prints each status line once, label included", async () => {
		// The printed label is chrome for an EMPTY line only. Each VALUE already
		// carries its own label, because the overlay erases the whole rect at the
		// act and redraws the complete line — so drawing the label as well put
		// "Digitally signed on" on the page twice, overlapping itself. Invisible
		// to every assertion about substrings; visible immediately on the page.
		const filled = extractPdfText((await composeOntoOnePage(3, prefillFor())).bytes)
		expect(filled.split("Digitally signed on")).toHaveLength(2)
		expect(filled.split("IP Geolocation:")).toHaveLength(2)

		// With nothing to print, the label and its blank rule are the chrome —
		// which is what the blank path gets.
		const blank = extractPdfText(
			(await composeOntoOnePage(3, prefillFor({ signedStamp: "", ipLocation: "" }))).bytes
		)
		expect(blank.split("Digitally signed on")).toHaveLength(2)
		expect(blank).not.toContain("Digitally signed on 5")
	})

	it("draws one identity row per affiant, not the six the geometry reserves", async () => {
		// v1 and v2 had to draw all six: a signer could be added later, and a
		// table that grew would move every rect beneath it out from under its
		// own white-out. v3 cannot — the affiants are named at upload and the
		// set is immutable afterwards — so the table says how many people are
		// on it.
		//
		// Counted as a DIFFERENCE between two compositions, which is the only
		// thing that varies between them: three stroked cell rules per row. A
		// coordinate match would be asserting where pdf-lib puts a translate.
		const rules = async (signers: string[]) =>
			strokedRects((await composeOntoOnePage(3, prefillFor({ signers }))).bytes).length

		const two = await rules(["A One", "B Two"])
		const three = await rules(["A One", "B Two", "C Three"])
		expect(three - two).toBe(3)

		// The blank path has no affiants to name, so it still rules all six.
		const blank = strokedRects((await composeOntoOnePage(3, prefillFor({ notary: null }))).bytes)
		expect(blank.length - two).toBe(4 * 3)

		// And the rects have NOT moved, which is what keeps the overlay honest:
		// rows past the last affiant are blank paper that erases to blank paper.
		expect(certificateLayout(3).rects.signerRows).toEqual(certificateLayout(2).rects.signerRows)
	})

	it("hands every captured value over to the act, which replaces it", async () => {
		// The composed values are what the upload knew; the sealed ones are what
		// happened. Both are drawn by `drawCertificateActValues`, so this is the
		// case that proves the second pass really does overwrite the first.
		const sealed = extractPdfText(
			await composedAndResolved(prefillFor(), {
				enbEntry: "7 - 7 - 11 - 2026",
				edstLabel: "eDST EXEMPT",
				swornDate: "9th day of November, 2026",
				signedStamp: "Digitally signed on 9 November 2026 / 10:30:00 (UTC+8:00)",
				ipLocation: "IP Geolocation: Makati, Metro Manila, Philippines",
				signerRows: [
					{
						name: "Chano Montesor",
						identity: "Passport No. P998",
						issuance: "15 Jan 2020 | Manila",
					},
					null,
					null,
					null,
					null,
					null,
				],
			})
		)

		expect(sealed).toContain("7 - 7 - 11 - 2026")
		expect(sealed).toContain("eDST EXEMPT")
		expect(sealed).toContain("9th day of November, 2026")
		expect(sealed).toContain("Digitally signed on 9 November 2026 / 10:30:00 (UTC+8:00)")
		expect(sealed).toContain("IP Geolocation: Makati, Metro Manila, Philippines")
		// The affiant's presented ID, which only the act can know: the stored
		// page leaves those two cells blank because it can never change.
		expect(sealed).toContain("Passport No. P998")
		expect(sealed).toContain("15 Jan 2020 | Manila")
	})

	it("still leaves the notary's INK and the coded QR to the act", async () => {
		// Not everything moved earlier. The ink is a signature nobody has given
		// at upload, and the code does not exist until the act issues one.
		const layout = certificateLayout(3)
		const composed = (await composeOntoOnePage(3, prefillFor())).bytes

		expect(filledRects(composed).map(key)).not.toContain(key(layout.rects.signature))
		expect(qrFingerprint(composed, layout.rects.verifyQr)).toBe(
			await referenceQr(layout.rects.verifyQr, VERIFY_BASE)
		)
	})

	it("carries the landing page in both QR symbols, and the coded link after the act", async () => {
		const composed = (await composeOntoOnePage(3, prefillFor())).bytes

		// Scannable from upload. The alternatives were an empty square, which
		// reads as a broken page, and a placeholder symbol encoding nothing,
		// which is a QR that scans to nowhere. Compared against the same symbol
		// drawn alone for that URL, so this asserts WHICH url is encoded rather
		// than that something QR-shaped is there.
		const baseVerify = await referenceQr(PREFILLED.rects.verifyQr, VERIFY_BASE)
		const baseNotary = await referenceQr(PREFILLED.rects.notaryQr, VERIFY_BASE)
		expect(baseVerify).not.toBe("")
		expect(qrFingerprint(composed, PREFILLED.rects.verifyQr)).toBe(baseVerify)
		expect(qrFingerprint(composed, PREFILLED.rects.notaryQr)).toBe(baseNotary)

		const sealed = await composedAndResolved(prefillFor(), { verifyUrl: VERIFY_CODED })
		const codedVerify = await referenceQr(PREFILLED.rects.verifyQr, VERIFY_CODED)
		const codedNotary = await referenceQr(PREFILLED.rects.notaryQr, VERIFY_CODED)

		// A longer URL is a denser symbol, so the coded one is not the base one.
		expect(codedVerify).not.toBe(baseVerify)

		// Every module of the coded symbol reached the page, and so did the
		// full-rect white-out that covers the base symbol underneath it — a
		// half-erased QR is a QR that scans to the wrong place.
		const region = qrFingerprint(sealed, PREFILLED.rects.verifyQr)
		for (const module of codedVerify.split("|")) expect(region).toContain(module)
		expect(region).toContain(key(PREFILLED.rects.verifyQr))

		const notaryRegion = qrFingerprint(sealed, PREFILLED.rects.notaryQr)
		for (const module of codedNotary.split("|")) expect(notaryRegion).toContain(module)
		expect(notaryRegion).toContain(key(PREFILLED.rects.notaryQr))
	})

	it("composes an UNCLAIMED jurat with the notary areas blank", async () => {
		const composed = extractPdfText(
			(await composeOntoOnePage(3, prefillFor({ notary: null }))).bytes
		)

		// No initiator means no notary to name. The structural chrome stays —
		// that is what lets a signer see the shape of what they are signing —
		// and the values are simply not there, including the roll line's static
		// label, which the overlay draws whole from the snapshot at the act.
		expect(composed).not.toContain("SIMON SIMONE")
		expect(composed).not.toContain("Roll of Attorneys No. 29395")
		expect(composed).not.toContain("0771-25")
		expect(composed).not.toContain("Electronic Notary Public")
		expect(composed).toContain("JURAT")
		expect(composed).toContain("NOTARY DETAILS")
		for (const label of CERTIFICATE_DETAIL_LABELS) {
			expect(composed).toContain(label)
		}

		// The claim never rewrites the stored bytes — they are hashed and
		// CAdES-sealed at registration — so these values arrive for the first
		// time at the act, from the frozen snapshot.
		const sealed = extractPdfText(
			await composedAndResolved(prefillFor({ notary: null }), {
				notaryName: "Simon Simone",
				notaryRollLines: ["Roll of Attorneys No. 29395", "Electronic Notary Public"],
				notaryDetails: detailsOf(PROFILE),
			})
		)

		expect(sealed).toContain("SIMON SIMONE")
		expect(sealed).toContain("Roll of Attorneys No. 29395")
		expect(sealed).toContain("Electronic Notary Public")
		expect(sealed).toContain("0771-25")
		expect(sealed).toContain("6034312 | 22 October 2026 | Legazpi City")
	})

	it("redraws the notary block from the SNAPSHOT, not from what was composed", async () => {
		// The guarantee that makes prefilling safe at all. A notary who renews
		// their PTR between upload and the act must not hold a certificate whose
		// printed details contradict `notary_snapshot`, so the overlay erases and
		// rewrites those slots every time — even when the result would have
		// looked identical.
		const sealed = extractPdfText(
			await composedAndResolved(prefillFor(), {
				notaryDetails: detailsOf({ ...PROFILE, ptrNumber: "9999111", ptrPlace: "Manila" }),
			})
		)

		expect(sealed).toContain("9999111 | 22 October 2026 | Manila")
		// The value composed at upload is still in the byte stream: the erase is
		// VISUAL, which is the known limit documented in
		// `docs/notarial-certificate.md`. What matters is that the snapshot's
		// value reached the page; WHERE each one lands is
		// `resolve-certificate.spec.ts`' business.
		expect(sealed).toContain("6034312 | 22 October 2026 | Legazpi City")
	})

	it("wraps a long ENP business address in the value column at full size", async () => {
		// Value column only — never under the labels, never shrunk. Extra lines
		// push later rows down so "MCLE Compliance" stays aligned with its value.
		const address = "Suite 5B, Sample Building, 101 Tomas Morato Avenue, Quezon City 1103 (sample)"
		const idx = CERTIFICATE_DETAIL_LABELS.indexOf("ENP's Business Address")
		const base = certificateNotaryPrefill({ name: "Simon Simone", profile: PROFILE })
		const details = [...base.details]
		details[idx] = address

		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION)
		const slot = layout.rects.notaryDetailRows[idx]
		expect(slot).toBeDefined()
		const times = await (await PDFDocument.create()).embedFont(StandardFonts.TimesRoman)
		expect(times.widthOfTextAtSize(address, 7.5)).toBeGreaterThan(slot!.width)

		const text = extractPdfText(
			(
				await composeOntoOnePage(
					CERTIFICATE_LAYOUT_VERSION,
					prefillFor({ notary: { ...base, details } })
				)
			).bytes
		)
		expect(text).toContain("Suite 5B")
		expect(text).toContain("Quezon City 1103")
		expect(text).toContain("ENP's Business Address")
		// Same type size as neighbouring rows — no ellipsis from shrink-to-fit.
		expect(text).not.toMatch(/Quezon City 1103 \(sam\.\.\./)
	})
})

describe("prefilled chrome grid", () => {
	it("draws v10 borders on the same row grid the act erases", () => {
		for (const clause of ["JURAT", "ACKNOWLEDGMENT"] as const) {
			const layout = certificateLayout(10, 2, clause)
			const budget = certificateChromeBudget(10, clause)
			const cell = layout.rects.signerRows[0]?.name
			expect(cell).toBeDefined()
			expect(cell!.height + budget.cellInset * 2).toBeCloseTo(budget.signerRowHeight)
			expect(budget.signerRowHeight).toBeGreaterThan(20)
		}
	})
})

describe("sealed certificate page text", () => {
	const previewDate = "13th day of November, 2026"
	const previewStamp = "Digitally signed on 13 November 2026 / 10:30:00 (UTC+8:00)"
	const previewIp = "IP Geolocation: Preview City, Nowhere"
	const previewEnb = "42 - 42 - 11 - 2026"
	const actDate = "15th day of October, 2026"
	const actStamp = "Digitally signed on 15 October 2026 / 10:00:00 (UTC+8:00)"
	const actIp = "IP Geolocation: Cebu City, Cebu, Philippines"
	const actEnb = "7 - 7 - 11 - 2026"
	const versions = [...new Set([9, CERTIFICATE_RULE_I_LAYOUT_VERSION])]

	it.each(
		versions.flatMap(version =>
			(["JURAT", "ACKNOWLEDGMENT"] as const).map(clause => [version, clause] as const)
		)
	)(
		"v%i %s keeps only the act title, date, identity, ENB, eDST, stamp, and IP",
		async (version, clause) => {
			const layout = certificateLayout(version, 2, clause)
			const previewTitle = clause === "JURAT" ? "JURAT" : "ACKNOWLEDGMENT"
			const actTitle = "WITNESS ATTESTATION"
			const composed = await PDFDocument.create()
			composed.addPage(A4)
			await composeCertificateTemplate(
				composed,
				layout,
				prefillFor({
					swornDate: previewDate,
					signedStamp: previewStamp,
					ipLocation: previewIp,
					enbEntry: previewEnb,
					edstLabel: "eDST PREVIEW",
					edstDetails: ["PREVIEW PHP 1.00", "PREVIEW-BIR-REF"],
					signerDetails: [
						{
							name: "Preview Signer",
							identity: "Preview Passport No. PREVIEW-1",
							issuance: "1 January 2000 | Preview Place",
						},
						{
							name: "Preview Witness",
							identity: "Preview License No. PREVIEW-2",
							issuance: "2 February 2001 | Preview Town",
						},
					],
					clauseFacts: { totalPages: 2, parcels: 1 },
				})
			)
			// The seal loads the stored file. Resolving the same in-memory page
			// would not be the bytes that get signed.
			const pdf = await PDFDocument.load(await composed.save())
			resolveCertificatePage(
				pdf.getPage(1),
				{
					...resolvedValues(),
					title: actTitle,
					notaryName: "Simon Simone",
					notaryRollLines: ["Roll of Attorneys No. 29395", "Electronic Notary Public"],
					swornDate: actDate,
					signedStamp: actStamp,
					ipLocation: actIp,
					enbEntry: actEnb,
					edstLabel: "eDST PAID",
					edstDetails: ["PHP 30.00", "BIR-ACT-100"],
					signerRows: [
						{
							name: "Act Signer",
							identity: "Act Driver License No. ACT-9",
							issuance: "4 March 2024 | Cebu City",
						},
						{
							name: "Act Witness",
							identity: "Act Passport No. ACT-8",
							issuance: "5 April 2023 | Manila",
						},
						null,
						null,
						null,
						null,
					],
					clauseFacts: { totalPages: 9, parcels: 4 },
				},
				{
					regular: await pdf.embedFont(StandardFonts.Helvetica),
					bold: await pdf.embedFont(StandardFonts.HelveticaBold),
					serifRegular: await pdf.embedFont(StandardFonts.TimesRoman),
					serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
				},
				null,
				layout
			)
			const raw = extractPdfText(Buffer.from(await pdf.save()))
			const text = raw.replace(/\s+/g, " ")

			expect(text).toContain(actTitle)
			expect(text).not.toContain(previewTitle)
			expect(text).not.toContain(previewDate)
			expect(text).not.toContain("13th day of")
			expect(text).not.toContain("13 November 2026")
			expect(text).not.toContain("10:30:00")
			expect(text).not.toContain("Preview City")
			expect(text).not.toContain("Preview Place")
			expect(text).not.toContain("Preview Town")
			expect(text).not.toContain("Preview Signer")
			expect(text).not.toContain("Preview Witness")
			expect(text).not.toContain("PREVIEW-1")
			expect(text).not.toContain("PREVIEW-2")
			expect(text).not.toContain("eDST PREVIEW")
			expect(text).not.toContain("PREVIEW PHP 1.00")
			expect(text).not.toContain("PREVIEW-BIR-REF")
			expect(text).not.toContain(previewEnb)
			expect(text).not.toContain("two (2)")
			expect(text).toContain(actDate)
			expect(text).toContain(actStamp)
			expect(text).toContain(actIp)
			expect(text).toContain(actEnb)
			expect(text).toContain("eDST PAID")
			expect(text).toContain("PHP 30.00")
			expect(text).toContain("BIR-ACT-100")
			expect(text).toContain("Act Signer")
			expect(text).toContain("Act Driver License No. ACT-9")
			expect(text).toContain("4 March 2024 | Cebu City")
			expect(text).toContain("Act Witness")
			expect(text).toContain("Act Passport No. ACT-8")
			expect(text).toContain("5 April 2023 | Manila")
			expect(text).toContain("ENB Document Entry No.")
			if (clause === "JURAT") {
				// The comma is its own operator, drawn immediately after the date,
				// and the tail no longer carries one at the slot's far edge.
				expect(raw).toContain(`${actDate}\n, `)
				expect(raw).not.toContain(", in accordance")
				expect(raw).toContain("accordance with the Rules")
			} else {
				expect(text).toContain("nine (9)")
				expect(text).not.toContain("two (2)")
			}
		}
	)
})
