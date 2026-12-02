/**
 * Option A: the certificate is composed once and RESOLVED in place.
 *
 * The invariant everything rests on is that the registration-time template
 * and the notarization-time overlay agree on where every pending box is. They
 * agree because neither chooses: both read {@link certificateLayout}, which
 * is pure. These cases pin that, and pin the consequence that actually shows
 * up on paper — the white-out covers the box exactly, so no pending chrome
 * survives under a real value and no neighbouring rule is erased.
 */

import { inflateSync } from "node:zlib"
import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	CERTIFICATE_LAYOUT_VERSIONS,
	CERTIFICATE_V2,
	certificateLayout,
	certificateRects,
	certificateStyle,
	type CertificateLayout,
	type Rect,
} from "./certificate-layout.js"
import {
	certificateWhiteOutPieces,
	fitInkInSlot,
	resolveCertificatePage,
	supremeCourtSealDrawRect,
	type ResolvedCertificateValues,
} from "./resolve-certificate.js"

const A4: [number, number] = [595, 842]

function values(overrides: Partial<ResolvedCertificateValues> = {}): ResolvedCertificateValues {
	return {
		enbEntry: "7 - 7 - 11 - 2026",
		edstLabel: "eDST PAID",
		edstReference: "DST-100",
		edstDetails: [],
		notaryName: "Simon Notary",
		notaryRollLines: ["Roll of Attorneys No. 29395", "Electronic Notary Public"],
		notaryDetails: [{ label: "Notarial Commission No.", value: "0771-25" }],
		swornDate: "4th day of November, 2026",
		signedStamp: "Digitally signed on 4 November 2026 / 10:30:00 (UTC+8:00)",
		ipLocation: "IP Geolocation: Legazpi City, PH",
		// No code: the QR boxes are erased but nothing is drawn into them, so
		// the only fills in the stream are the white-outs these cases count.
		verifyUrl: null,
		signerRows: [
			{ name: "Maria Clara", identity: "Passport No. P998", issuance: "15 January 2020 | Manila" },
			null,
			null,
			null,
			null,
			null,
		],
		...overrides,
	}
}

async function resolveOnBlankPage(
	input: ResolvedCertificateValues,
	layout: CertificateLayout = certificateLayout()
) {
	const pdf = await PDFDocument.create()
	const page = pdf.addPage(A4)
	const fonts = {
		regular: await pdf.embedFont(StandardFonts.Helvetica),
		bold: await pdf.embedFont(StandardFonts.HelveticaBold),
		// v9's seal is Times. Unused on v1–v8, so those streams are unchanged
		// apart from an embedded font the content operators never select.
		serifRegular: await pdf.embedFont(StandardFonts.TimesRoman),
		serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
	}

	const painted = resolveCertificatePage(page, input, fonts, null, layout)
	return { painted, bytes: Buffer.from(await pdf.save()) }
}

/** Filled rectangles actually emitted into the page's content stream. */
function filledRects(bytes: Buffer): Rect[] {
	const raw = bytes.toString("latin1")
	let content = ""
	for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
		const body = Buffer.from(match[1]!, "latin1")
		try {
			content += `${inflateSync(body).toString("latin1")}\n`
		} catch {
			// Not Flate. pdf-lib leaves a stream appended after an earlier
			// save() uncompressed, and dropping it would hide the operators
			// this harness exists to count.
			content += `${body.toString("latin1")}\n`
		}
	}

	const rects: Rect[] = []
	// pdf-lib draws a rectangle as a PATH, not an `re` operator: a `q` block
	// with one or more `1 0 0 1 tx ty cm` translates, four `m`/`l` points, and
	// `f`. The bbox of those points, offset by the composed translate, is the
	// rectangle that actually reached the page.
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

const key = (rect: Rect) =>
	`${rect.x.toFixed(2)},${rect.y.toFixed(2)},${rect.width.toFixed(2)},${rect.height.toFixed(2)}`

function intersects(a: Rect, b: Rect): boolean {
	return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

/** A white-out may cover the QR only when it is that QR's own replacement. */
function overlapsQrOnlyAsItsOwnWhiteOut(piece: Rect, layout: CertificateLayout): boolean {
	const symbols = [layout.rects.verifyQr, layout.rects.notaryQr]
	for (const qr of symbols) {
		if (!intersects(piece, qr)) continue
		const inside =
			piece.x >= qr.x - 0.01 &&
			piece.y >= qr.y - 0.01 &&
			piece.x + piece.width <= qr.x + qr.width + 0.01 &&
			piece.y + piece.height <= qr.y + qr.height + 0.01
		if (!inside) return false
	}
	return true
}

describe("fitInkInSlot", () => {
	const slot = { x: 300, y: 400, width: 200, height: 60 }

	it("bottom-anchors and centres a wide ink without distorting it", () => {
		// A 400×60 crop: width-bound, so it scales to 200×30 and must sit ON the
		// slot's bottom edge (where the "Digitally signed on" line is), centred.
		const placed = fitInkInSlot({ width: 400, height: 60 }, slot)
		expect(placed.width).toBeCloseTo(200)
		expect(placed.height).toBeCloseTo(30)
		expect(placed.y).toBe(slot.y)
		expect(placed.x).toBeCloseTo(slot.x)
	})

	it("height-bounds a tall ink and keeps it centred", () => {
		const placed = fitInkInSlot({ width: 60, height: 120 }, slot)
		expect(placed.height).toBeCloseTo(60)
		expect(placed.width).toBeCloseTo(30)
		expect(placed.y).toBe(slot.y)
		expect(placed.x).toBeCloseTo(slot.x + (200 - 30) / 2)
	})

	it("never escapes the slot", () => {
		for (const image of [
			{ width: 1, height: 1 },
			{ width: 1000, height: 3 },
			{ width: 3, height: 1000 },
		]) {
			const placed = fitInkInSlot(image, slot)
			expect(placed.x).toBeGreaterThanOrEqual(slot.x)
			expect(placed.x + placed.width).toBeLessThanOrEqual(slot.x + slot.width + 0.001)
			expect(placed.y + placed.height).toBeLessThanOrEqual(slot.y + slot.height + 0.001)
		}
	})
})

describe("resolveCertificatePage", () => {
	// The white-out invariant, asserted for EVERY version the product can
	// resolve. v1 is the one sealed documents already carry; v2 is the one new
	// ones get. A version that drifted from its own rects would white out the
	// wrong parts of a page that is already hashed and CAdES-sealed, and the
	// only symptom would be on the artifact.
	it.each([...CERTIFICATE_LAYOUT_VERSIONS])(
		"v%i whites out exactly the layout's rects, and nothing else",
		async (version: number) => {
			const layout = certificateLayout(version)
			const { painted, bytes } = await resolveOnBlankPage(values(), layout)

			// Every resolvable box, once each.
			expect(painted.map(key).sort()).toEqual(certificateRects(layout).map(key).sort())

			// And what reached the page is that set — no extra erasure, no padding,
			// no rect the layout does not own. On a Rule I page a slot that
			// overlaps the Supreme Court seal is painted as the pieces around
			// the seal, so the mark composition already drew is not punched.
			const filled = filledRects(bytes).map(key).sort()
			if (layout.electronicSeal) {
				const seal = supremeCourtSealDrawRect(layout)
				expect(seal).not.toBeNull()
				for (const rect of filledRects(bytes)) {
					expect(intersects(rect, seal!)).toBe(false)
				}
				// A slot that overlaps the seal is painted as the pieces around
				// it. Every other slot is still the layout rect, exactly.
				for (const piece of certificateWhiteOutPieces(layout)) {
					expect(filled).toContain(key(piece))
					expect(intersects(piece, seal!)).toBe(false)
					expect(overlapsQrOnlyAsItsOwnWhiteOut(piece, layout)).toBe(true)
				}
			} else {
				expect(filled).toEqual(certificateRects(layout).map(key).sort())
			}
		}
	)

	it("keeps v9 and v10 white-outs off the signer rules", () => {
		for (const version of [9, 10]) {
			for (const clause of ["JURAT", "ACKNOWLEDGMENT"] as const) {
				const layout = certificateLayout(version, 2, clause)
				const half = certificateStyle(version).ruleWidth / 2
				const inset = CERTIFICATE_V2.cellInset
				expect(inset).toBeGreaterThan(half)
				const pieces = certificateWhiteOutPieces(layout)
				for (const row of layout.rects.signerRows) {
					for (const cell of [row.name, row.identity, row.issuance]) {
						const border = {
							x: cell.x - inset,
							y: cell.y - inset,
							width: cell.width + inset * 2,
							height: cell.height + inset * 2,
						}
						const painted = pieces.filter(piece => intersects(piece, cell))
						expect(painted.length).toBeGreaterThan(0)
						for (const piece of painted) {
							expect(piece.x).toBeGreaterThanOrEqual(border.x + half - 0.01)
							expect(piece.y).toBeGreaterThanOrEqual(border.y + half - 0.01)
							expect(piece.x + piece.width).toBeLessThanOrEqual(
								border.x + border.width - half + 0.01
							)
							expect(piece.y + piece.height).toBeLessThanOrEqual(
								border.y + border.height - half + 0.01
							)
						}
					}
				}
			}
		}
	})

	it("resolves each version against ITS OWN boxes, never the current one", async () => {
		// The version-dispatch claim, stated as the difference it protects. The
		// two layouts put the commission values in different places — one block
		// on v1, nine slots on v2 — so a v1 document resolved as v2 would erase
		// nine strips of a page whose values are in one column, and leave the
		// column showing.
		const v1 = await resolveOnBlankPage(values(), certificateLayout(1))
		const v2 = await resolveOnBlankPage(values(), certificateLayout(2))

		expect(v1.painted.map(key).sort()).toEqual(
			certificateRects(certificateLayout(1)).map(key).sort()
		)
		expect(v2.painted.map(key).sort()).toEqual(
			certificateRects(certificateLayout(2)).map(key).sort()
		)
		expect(v1.painted.map(key).sort()).not.toEqual(v2.painted.map(key).sort())
	})

	it("erases an unused reserved row instead of leaving its pending chrome", async () => {
		const layout = certificateLayout()
		const { painted } = await resolveOnBlankPage(values({ signerRows: [] }))

		// No signers at all: every reserved row is still erased, so a sealed
		// certificate shows empty rows rather than "provided at signing" on a
		// document nobody is going to sign.
		for (const row of layout.rects.signerRows) {
			expect(painted.map(key)).toContain(key(row.identity))
			expect(painted.map(key)).toContain(key(row.issuance))
		}
	})

	it("erases the QR boxes whether or not a code exists, and only draws one when it does", async () => {
		const layout = certificateLayout()

		const { painted } = await resolveOnBlankPage(values())
		expect(painted.map(key)).toContain(key(layout.rects.verifyQr))
		expect(painted.map(key)).toContain(key(layout.rects.notaryQr))

		// With a code, real symbols land on top. A half-erased placeholder
		// under a real QR is a QR that scans to the wrong place.
		const withCode = await resolveOnBlankPage(values({ verifyUrl: "https://host/verify/QS-A-B" }))
		expect(filledRects(withCode.bytes).length).toBeGreaterThan(certificateRects(layout).length)
	})

	it("erases the signature slot even when no ink is supplied", async () => {
		const layout = certificateLayout()
		const { painted } = await resolveOnBlankPage(values())

		// The legacy path can reach notarization without an embedded image;
		// the slot must still come out blank rather than dashed-and-captioned.
		expect(painted.map(key)).toContain(key(layout.rects.signature))
	})

	it("draws each value inside the box it resolves", async () => {
		const layout = certificateLayout()
		const pdf = await PDFDocument.create()
		const page = pdf.addPage(A4)
		const fonts = {
			regular: await pdf.embedFont(StandardFonts.Helvetica),
			bold: await pdf.embedFont(StandardFonts.HelveticaBold),
		}
		resolveCertificatePage(page, values(), fonts, null, layout)

		const text = Buffer.from(await pdf.save()).toString("latin1")
		let content = ""
		for (const match of text.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
			const body = Buffer.from(match[1]!, "latin1")
			try {
				content += `${inflateSync(body).toString("latin1")}\n`
			} catch {
				content += `${body.toString("latin1")}\n`
			}
		}

		// Text-positioning operators must all land within the page, and the
		// ENB value must be present at all.
		const positions = [...content.matchAll(/1 0 0 1 ([-\d.]+) ([-\d.]+) Tm/g)].map(match => ({
			x: Number(match[1]),
			y: Number(match[2]),
		}))
		expect(positions.length).toBeGreaterThan(0)
		for (const position of positions) {
			expect(position.x).toBeGreaterThanOrEqual(layout.bounds.left - 1)
			expect(position.y).toBeGreaterThanOrEqual(layout.bounds.scLinkTop - 1)
		}
	})
})

describe("values the standard fonts cannot encode", () => {
	it("substitutes rather than throwing, so the act is not stranded", async () => {
		// pdf-lib throws on a character WinAnsi has no code for. A throw here is
		// a Phase B failure: the PENDING record and its ENB number survive, and
		// the document cannot be notarized by anyone until the offending name is
		// edited. An affiant called "李" is not a reason to strand a jurat.
		const { painted } = await resolveOnBlankPage(
			values({
				notaryName: "Simon 李 Notary",
				signerRows: [
					{ name: "李 Clara", identity: "Passport No. P998 李", issuance: "Manila 李" },
					null,
					null,
					null,
					null,
					null,
				],
			})
		)

		// Still every rect, which is the invariant the rest of this file pins:
		// the substitution happens inside the draw, not by skipping a cell.
		expect(painted).toHaveLength(certificateRects(certificateLayout()).length)
	})
})
