import { PDFDocument, StandardFonts } from "pdf-lib"

import { CERTIFICATE_CLAUSE_KEYS } from "@repo/qsign-contracts/jurat-layout"

import {
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_LAYOUT_VERSION,
	CERTIFICATE_LAYOUT_VERSIONS,
	CERTIFICATE_SIGNER_CAPACITY,
	CERTIFICATE_SIGNER_COLUMNS,
	CERTIFICATE_SIGNER_COLUMNS_V2,
	CERTIFICATE_V2,
	CERTIFICATE_V4,
	CERTIFICATE_V5,
	CERTIFICATE_V6,
	CERTIFICATE_V8,
	certificateIsPrefilled,
	certificateLayout,
	certificateLayoutFor,
	certificateLayoutVersionOf,
	certificateRects,
	certificateUsesSignerCount,
	type Rect,
} from "./certificate-layout.js"

/**
 * The composed certificate's geometry, for every version the product can
 * still resolve.
 *
 * Every assertion here is about a failure that is INVISIBLE until a sealed
 * certificate is printed. A rect that escapes the content bounds overprints
 * the frame's logo band or seal card; two rects that overlap mean one
 * white-out erases the other's value; a rect outside its own table column
 * means the overlay paints the affiant's ID over the neighbouring cell's rule.
 * None of that is caught by a test that renders and looks for strings.
 *
 * The suite runs over EVERY version rather than the current one, because the
 * old versions are the ones with sealed documents behind them: a change that
 * broke v1's budget would be a change to documents nobody can re-issue.
 */
const versions = [...CERTIFICATE_LAYOUT_VERSIONS]

const top = (rect: Rect) => rect.y + rect.height
const right = (rect: Rect) => rect.x + rect.width

function overlaps(a: Rect, b: Rect): boolean {
	return a.x < right(b) && b.x < right(a) && a.y < top(b) && b.y < top(a)
}

const key = (rect: Rect) =>
	`${rect.x.toFixed(2)},${rect.y.toFixed(2)},${rect.width.toFixed(2)},${rect.height.toFixed(2)}`

describe("certificateLayout", () => {
	it("builds the current version by default, and that version is v6", () => {
		expect(CERTIFICATE_LAYOUT_VERSION).toBe(6)
		expect(certificateLayout().version).toBe(CERTIFICATE_LAYOUT_VERSION)
	})

	it.each(versions)("v%i is a pure function of nothing", (version: number) => {
		// The property the whole design rests on. If this ever stopped holding,
		// a document composed in one process and resolved in another would be
		// painted against different boxes — and the only symptom would be a
		// sliver of "assigned at notarization" under the real ENB number.
		expect(certificateLayout(version)).toEqual(certificateLayout(version))
		expect(certificateLayout(version).version).toBe(version)
	})

	it("refuses a version it does not know, rather than guessing a geometry", () => {
		// A document records the version that composed it. Silently falling back
		// to the current layout for a version this build has never heard of
		// would white out the wrong places on a file that is already hashed and
		// CAdES-sealed.
		expect(() => certificateLayout(12)).toThrow(/Unknown certificate layout version/)
		expect(() => certificateLayout(0)).toThrow(/Unknown certificate layout version/)
	})

	it("gives v3 v2's geometry, to the point, and only a different version", () => {
		// v3 is a COMPOSITION change, not a geometry change: it prints the
		// notary's real details at registration instead of reserving boxes for
		// them. Sharing one computation is what guarantees a v2 and a v3
		// document have their white-outs in identical places — a second copy of
		// the numbers under a v3 name is a copy that can drift, and a drift of
		// one point leaves a sliver of the old value on a sealed certificate.
		const v2 = certificateLayout(2)
		const v3 = certificateLayout(3)

		expect(v3.version).toBe(3)
		expect({ ...v3, version: 2 }).toEqual(v2)
	})

	it("changes NOTHING but the eDST box between v5 and v6", () => {
		// v6 is a measured correction to one box. Everything else is v5, built by
		// the same function, which is the only way "the rest of the page cannot
		// drift between them" is a property rather than a claim — and the reason
		// the two versions can coexist on documents that are already sealed.
		const v5 = certificateLayout(5, 2)
		const v6 = certificateLayout(6, 2)

		const strip = (layout: typeof v5) => {
			const rects = { ...layout.rects }
			delete (rects as { edst?: Rect }).edst
			delete rects.edstDetails
			return { ...layout, version: 0, rects }
		}
		expect(strip(v6)).toEqual(strip(v5))

		// And the eDST box IS what changed, to the reference's own numbers.
		expect(v5.rects.edstDetails).toBeUndefined()
		expect(v5.rects.edst.height).toBe(CERTIFICATE_V5.edstHeight)
		expect(v6.rects.edst.height).toBe(CERTIFICATE_V6.edstHeight)
		expect(v6.rects.edst.x).toBe(v5.rects.edst.x)
		// The header band's TOP is where v5 put it; the growth is downward, into
		// space the right-hand column had spare.
		expect(top(v6.rects.edst)).toBeCloseTo(top(v5.rects.edst))

		const details = v6.rects.edstDetails!
		expect(details.height).toBe(CERTIFICATE_V6.edstDetailsHeight)
		expect(details.x).toBe(v6.rects.edst.x)
		expect(details.width).toBe(v6.rects.edst.width)
		// The rule lives in the gap between the two. Tiling without overlapping
		// is what lets the act erase both regions and keep the rule it draws
		// between them: a rule straddling either boundary would be half-erased
		// at the act and come back at half weight.
		expect(top(details)).toBeCloseTo(v6.rects.edst.y - CERTIFICATE_V6.edstRuleWidth)
		expect(overlaps(details, v6.rects.edst)).toBe(false)
		// The reference's whole box is 56.6pt tall, border to border.
		expect(top(v6.rects.edst) - details.y).toBeCloseTo(56.7, 1)
	})

	it("says which versions PREFILL, rather than letting a number imply it", () => {
		// The predicate every branch reads. v1 and v2 compose pending chrome and
		// are framed at the act; v3 composes real values and is framed at
		// registration. A future geometry-only v4 has to state which it is here
		// instead of inheriting an answer from being greater than 3.
		expect(certificateIsPrefilled(1)).toBe(false)
		expect(certificateIsPrefilled(2)).toBe(false)
		expect(certificateIsPrefilled(3)).toBe(true)
		expect(certificateIsPrefilled(6)).toBe(true)
		expect(certificateIsPrefilled(certificateLayoutVersionOf(null))).toBe(false)
	})

	it.each(versions)(
		"v%i keeps every resolvable rect inside the content bounds",
		(version: number) => {
			const layout = certificateLayout(version)
			const { left, right: rightBound, top: topBound, scLinkTop } = layout.bounds

			for (const rect of certificateRects(layout)) {
				expect(rect.width).toBeGreaterThan(0)
				expect(rect.height).toBeGreaterThan(0)
				expect(rect.x).toBeGreaterThanOrEqual(left)
				expect(right(rect)).toBeLessThanOrEqual(rightBound)
				// The frame draws a logo band above and a seal card below, and the
				// certificate's own SC link box sits on the bottom edge; a rect past
				// any of them is overprinted on a sealed document.
				expect(top(rect)).toBeLessThanOrEqual(topBound)
				expect(rect.y).toBeGreaterThanOrEqual(scLinkTop)
			}
		}
	)

	it.each(versions)(
		"v%i reserves the full signer capacity, ordered top-down",
		(version: number) => {
			const layout = certificateLayout(version)

			expect(layout.signerCapacity).toBe(CERTIFICATE_SIGNER_CAPACITY)
			expect(layout.rects.signerRows).toHaveLength(CERTIFICATE_SIGNER_CAPACITY)

			// Equal heights, evenly pitched: a row that resized when filled would
			// move every row beneath it out from under its own white-out.
			const heights = new Set(layout.rects.signerRows.map(row => row.identity.height))
			expect(heights.size).toBe(1)

			for (const [index, row] of layout.rects.signerRows.entries()) {
				// Three cells per row, left to right, in print order.
				expect(row.name.x).toBeLessThan(row.identity.x)
				expect(row.identity.x).toBeLessThan(row.issuance.x)
				expect(overlaps(row.name, row.identity)).toBe(false)
				expect(overlaps(row.identity, row.issuance)).toBe(false)
				expect(row.identity.y).toBeCloseTo(row.name.y)
				expect(row.issuance.y).toBeCloseTo(row.name.y)

				const previous = layout.rects.signerRows[index - 1]
				if (previous) {
					expect(row.name.y).toBeLessThan(previous.name.y)
					expect(overlaps(row.name, previous.name)).toBe(false)
				}
			}
		}
	)

	it.each(versions)("v%i insets each signer cell inside its own column", (version: number) => {
		const layout = certificateLayout(version)
		const columns = version === 1 ? CERTIFICATE_SIGNER_COLUMNS : CERTIFICATE_SIGNER_COLUMNS_V2
		const row = layout.rects.signerRows[0]!

		// Inset, not flush: a pending slot drawn flush would put its dashed
		// border on the table rule, and the white-out would erase the rule.
		expect(row.name.width).toBeLessThan(columns[0]!)
		expect(row.identity.width).toBeLessThan(columns[1]!)
		expect(row.issuance.width).toBeLessThan(columns[2]!)
		expect(row.name.x).toBeGreaterThan(layout.bounds.left - 0.001)
	})

	it.each([1, 2, 3])("v%i gives the notary's ink the legacy slot size", (version: number) => {
		// A composed certificate and a legacy appended one must put an ink
		// signature in a box of the same shape, or the same act would produce
		// visibly different documents on the two paths. Frozen for these three:
		// their documents carry the box in bytes that are hashed and sealed.
		const { signature } = certificateLayout(version).rects
		expect(signature.width).toBe(90)
		expect(signature.height).toBe(28)
	})

	it.each([4, 5, 6])(
		"gives v%i's ink the size the editor gives every other signature field",
		version => {
			// 90x28 was the legacy APPENDED renderer's box, inherited by v1-v3 for
			// consistency with it — and a quarter the area of the 200x60 the editor
			// hands any palette-placed signature field. The notary was being asked
			// to sign into a slot nobody else got. The editor stores page points
			// (it divides client pixels by its page scale), so these are 1:1 with
			// PDF user space and the number can simply match.
			const { signature } = certificateLayout(version, 1).rects
			expect(signature.width).toBe(200)
			expect(signature.height).toBe(60)
		}
	)

	it.each(versions)("v%i flattens to one entry per rect, with no duplicates", (version: number) => {
		// `certificateRects` is what the resolver's spec compares its painted
		// rectangles against. A duplicated entry there would make a missing
		// white-out pass, and an omitted one would make an extra white-out pass.
		const layout = certificateLayout(version)
		const rects = certificateRects(layout)

		// Ten named rects — eleven from v6, which reserves the eDST detail area
		// as well, and twelve on a v8 clause with a closing — then either the
		// commission COLUMN (v1) or its nine per-label slots (v2), then three
		// cells per reserved signer row.
		// v11 erases the whole inside of its commission box as one region.
		const commission = version === 11 ? 1 : layout.rects.notaryDetailRows.length || 1
		const named = 10 + (layout.rects.edstDetails ? 1 : 0) + (layout.rects.clauseClosing ? 1 : 0)
		expect(rects).toHaveLength(named + commission + CERTIFICATE_SIGNER_CAPACITY * 3)
		expect(new Set(rects.map(key)).size).toBe(rects.length)
	})

	it.each(versions)("v%i occupies exactly one page", (version: number) => {
		expect(certificateLayout(version).pageCount).toBe(1)
	})
})

describe("the commission values", () => {
	it("v1 reserves one block, so its overlay erases one rectangle", () => {
		const layout = certificateLayout(1)

		expect(layout.rects.notaryDetailRows).toHaveLength(0)
		expect(certificateRects(layout).map(key)).toContain(key(layout.rects.notaryDetails))
	})

	it.each([2, 3])("v%i reserves one slot per printed label, on its own baseline", version => {
		const layout = certificateLayout(version)
		const rows = layout.rects.notaryDetailRows

		// One per label, in the labels' own order — the order is the contract
		// between the template's printed labels and the overlay's values, and a
		// mismatch prints the PTR number against the IBP label.
		expect(rows).toHaveLength(CERTIFICATE_DETAIL_LABELS.length)
		for (const [index, rect] of rows.entries()) {
			expect(rect.height).toBeCloseTo(CERTIFICATE_V2.detailsSlotHeight)
			const previous = rows[index - 1]
			if (previous) {
				expect(rect.y).toBeLessThan(previous.y)
				expect(overlaps(rect, previous)).toBe(false)
			}
		}

		// The block is NOT resolved on v2 or v3: erasing both would white out the
		// whole column and then write nine values into nine strips of it, which
		// works by accident and would hide a drifting row pitch.
		expect(certificateRects(layout).map(key)).not.toContain(key(layout.rects.notaryDetails))
	})
})

describe("v2's inline sworn date", () => {
	it("leaves room for the lead sentence before the slot", async () => {
		// `certificateLayout` cannot embed a font, so the slot's x is a
		// constant: the measured width of the lead, rounded up. That constant is
		// the one number in v2 that a font change could invalidate — and the
		// symptom would be the sentence printed over the date on every
		// certificate composed afterwards. Measured here instead.
		const pdf = await PDFDocument.create()
		const times = await pdf.embedFont(StandardFonts.TimesRoman)
		const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
		const size = CERTIFICATE_V2.swornSize

		const lead =
			bold.widthOfTextAtSize("SUBSCRIBED AND SWORN", size) +
			times.widthOfTextAtSize(" to before me through electronic means this ", size)

		expect(lead).toBeLessThanOrEqual(CERTIFICATE_V2.swornDateOffset)
		// And not absurdly short either: a slot parked 40pt past the end of the
		// sentence reads as a detached box, which is exactly what v2 replaced.
		expect(CERTIFICATE_V2.swornDateOffset - lead).toBeLessThan(12)
	})

	it("sits on the first line of the clause, inside the sworn box", () => {
		const layout = certificateLayout(2)
		const date = layout.rects.swornDate

		expect(top(date)).toBeLessThanOrEqual(layout.bounds.swornTop)
		expect(date.y).toBeGreaterThan(layout.bounds.swornTop - CERTIFICATE_V2.swornHeight)
		// Clear of the right margin, so the tail can resume after it.
		expect(right(date)).toBeLessThan(layout.bounds.right)
	})
})

describe("certificateLayoutVersionOf", () => {
	it("reads a missing version as v1, never as the current one", () => {
		// The column was added after v1 had already composed documents, so every
		// row that predates it carries v1's boxes in its bytes. Reading NULL as
		// "current" would paint v2's rectangles onto a v1 page — the exact
		// orphaning the version exists to prevent.
		expect(certificateLayoutVersionOf(null)).toBe(1)
		expect(certificateLayoutVersionOf(undefined)).toBe(1)
		expect(certificateLayoutVersionOf(1)).toBe(1)
		expect(certificateLayoutVersionOf(2)).toBe(2)
		expect(certificateLayoutVersionOf(3)).toBe(3)
		expect(certificateLayoutVersionOf(6)).toBe(6)
	})
})

/**
 * v4: the layout sized to its contents.
 *
 * The whole of v4 is that the blocks below the identity table flow from its
 * real bottom, so these cases are about the RELATIONSHIP between the count and
 * the rest of the page — not about any particular coordinate.
 */
describe.each([4, 5, 6])("v%i flows from the table's real bottom", version => {
	const counts = [1, 2, 3, 4, 5, 6]

	it.each(counts)("reserves exactly %i identity row(s) and nothing beyond", count => {
		const layout = certificateLayout(version, count)

		// Exactly as many rects as rows. A phantom seventh would sit ON the
		// notary card now that the card has moved up, and the act's white-out
		// would erase it — which is why this is the half that matters.
		expect(layout.rects.signerRows).toHaveLength(count)
		expect(layout.signerCapacity).toBe(count)
		// Eleven named rects from v6, which reserves the eDST detail area too.
		const named = layout.rects.edstDetails ? 11 : 10
		expect(certificateRects(layout)).toHaveLength(
			named + CERTIFICATE_DETAIL_LABELS.length + count * 3
		)
	})

	it("closes the gap v3 left under a short table", () => {
		// The bug, stated as the measurement. v3 parks the notary card at the
		// bottom of six reserved rows whatever the document holds, so a
		// one-affiant jurat shows five empty rows' worth of dead paper between
		// the table and the card.
		const one = certificateLayout(version, 1)
		const six = certificateLayout(version, 6)
		const previous = certificateLayout(version - 1)

		// Five rows of slack recovered, to the point.
		const rowHeight = version >= 5 ? CERTIFICATE_V5.signerRowHeight : CERTIFICATE_V2.signerRowHeight
		expect(one.bounds.notaryTop - six.bounds.notaryTop).toBeCloseTo(5 * rowHeight)
		// And at full capacity v4 sits where v3 did, minus nothing: the table is
		// the same size, so only the taller card moves anything.
		// At full capacity v4 sits where v3 did. v5 moves it — its table rows
		// are the reference's taller 24/23.5pt — so the claim there is only that
		// the short table still recovers five rows, asserted above.
		if (version === 4) expect(six.bounds.notaryTop).toBeCloseTo(previous.bounds.notaryTop)

		// The card is taller, and the space the short table freed pays for it.
		expect(CERTIFICATE_V4.notaryCardHeight).toBeGreaterThan(CERTIFICATE_V2.notaryCardHeight)
		expect(one.bounds.detailsTop).toBeGreaterThan(six.bounds.detailsTop)
	})

	it.each(counts)("keeps every rect inside the content bounds at %i signer(s)", count => {
		// The budget has to hold at BOTH extremes: the tallest card with the
		// longest table, and a one-row table that pulls everything upward.
		const layout = certificateLayout(version, count)
		const { left, right: rightBound, top: topBound, scLinkTop } = layout.bounds

		for (const rect of certificateRects(layout)) {
			expect(rect.width).toBeGreaterThan(0)
			expect(rect.height).toBeGreaterThan(0)
			expect(rect.x).toBeGreaterThanOrEqual(left)
			expect(right(rect)).toBeLessThanOrEqual(rightBound)
			expect(top(rect)).toBeLessThanOrEqual(topBound)
			expect(rect.y).toBeGreaterThanOrEqual(scLinkTop)
		}
	})

	it.each(counts)("never overlaps two rects at %i signer(s)", count => {
		// One white-out must never erase another's value. Checked here rather
		// than only at capacity because v4 is the first version where the
		// spacing changes with the data.
		const rects = certificateRects(certificateLayout(version, count))
		for (const [index, rect] of rects.entries()) {
			for (const other of rects.slice(index + 1)) {
				expect(overlaps(rect, other)).toBe(false)
			}
		}
	})

	it("keeps the ink box and the two status lines apart inside the card", () => {
		// The reference card's arrangement: a big ink box with "Digitally
		// signed on …" and "IP Geolocation: …" beneath it. v2 could not have
		// it — its box was 28pt tall and sat beside them.
		const { signature, signedStamp, ipLocation } = certificateLayout(4, 2).rects

		expect(overlaps(signature, signedStamp)).toBe(false)
		expect(overlaps(signature, ipLocation)).toBe(false)
		expect(signature.y).toBeGreaterThan(top(signedStamp))
		expect(signedStamp.y).toBeGreaterThan(top(ipLocation))
	})

	it("clamps a count the page cannot honour, rather than overflowing", () => {
		// Zero would make `signerCapacity` zero and the overlay draw nothing;
		// past the capacity there is no room on the page. Both are refused
		// upstream — the contract requires 1..6 — so this is the floor under a
		// caller that got it wrong, not a feature.
		expect(certificateLayout(version, 0).rects.signerRows).toHaveLength(1)
		expect(certificateLayout(version, -3).rects.signerRows).toHaveLength(1)
		expect(certificateLayout(version, 99).rects.signerRows).toHaveLength(
			CERTIFICATE_SIGNER_CAPACITY
		)
	})
})

describe("certificateLayoutFor", () => {
	it("reads a stored row, and falls back the way each version expects", () => {
		// The one place a document row becomes a geometry. NULL version means
		// v1; a NULL count means a version that reserved the full capacity, and
		// reading it as the capacity is the answer those versions already gave.
		expect(
			certificateLayoutFor({ certificateLayoutVersion: null, certificateSignerCount: null }).version
		).toBe(1)
		expect(
			certificateLayoutFor({ certificateLayoutVersion: 3, certificateSignerCount: null })
				.signerCapacity
		).toBe(CERTIFICATE_SIGNER_CAPACITY)

		// And for v4 the stamped count is the geometry.
		const two = certificateLayoutFor({ certificateLayoutVersion: 4, certificateSignerCount: 2 })
		expect(two.signerCapacity).toBe(2)
		expect(two).toEqual(certificateLayout(4, 2))
	})

	it("says which versions read the count at all", () => {
		expect(certificateUsesSignerCount(2)).toBe(false)
		expect(certificateUsesSignerCount(3)).toBe(false)
		expect(certificateUsesSignerCount(4)).toBe(true)
		expect(certificateUsesSignerCount(5)).toBe(true)
		expect(certificateUsesSignerCount(6)).toBe(true)
	})
})

describe("v8: one framed certificate for every act but the jurat", () => {
	const clauses = CERTIFICATE_CLAUSE_KEYS.filter(clause => clause !== "JURAT")
	const counts = [1, 2, 3, 4, 5, 6]

	it.each(clauses)("%s stacks title, opening, table, closing and notary card", clause => {
		for (const count of counts) {
			const layout = certificateLayout(8, count, clause)
			const { swornDate: opening, clauseClosing, signerRows, notaryQr, signature } = layout.rects
			const closing = clauseClosing!
			const containers = layout.bounds.containers!
			expect(containers).toHaveLength(1)
			const box = containers[0]!

			// Top to bottom, never touching.
			expect(top(opening)).toBeLessThan(layout.bounds.swornTop)
			expect(opening.y).toBeGreaterThan(layout.bounds.tableTop)
			const lastRow = signerRows[signerRows.length - 1]!
			expect(top(closing)).toBeLessThan(lastRow.name.y)
			expect(closing.y).toBeGreaterThan(layout.bounds.notaryTop)
			expect(top(signature)).toBeLessThanOrEqual(layout.bounds.notaryTop)
			expect(top(notaryQr)).toBeLessThanOrEqual(layout.bounds.notaryTop)

			// All of it inside the one box; the commission block below it.
			for (const rect of [opening, closing, notaryQr, signature]) {
				expect(rect.y).toBeGreaterThan(box.y)
				expect(top(rect)).toBeLessThan(top(box))
			}
			expect(layout.bounds.detailsTop).toBeLessThan(box.y)
		}
	})

	it.each(clauses)("%s fits 1-6 signers above the SC footer with no overlaps", clause => {
		for (const count of counts) {
			const layout = certificateLayout(8, count, clause)
			const rects = certificateRects(layout)
			for (const rect of rects) {
				expect(rect.width).toBeGreaterThan(0)
				expect(rect.height).toBeGreaterThan(0)
				expect(rect.x).toBeGreaterThanOrEqual(layout.bounds.left)
				expect(right(rect)).toBeLessThanOrEqual(layout.bounds.right)
				expect(top(rect)).toBeLessThanOrEqual(layout.bounds.top)
				// The commission table's frame runs ~12pt below its last value slot.
				expect(rect.y - 12).toBeGreaterThanOrEqual(layout.bounds.scLinkTop)
			}
			// Two white-outs that overlap would erase each other's values.
			for (const [i, a] of rects.entries()) {
				for (const b of rects.slice(i + 1)) expect(overlaps(a, b)).toBe(false)
			}
			expect(new Set(rects.map(key)).size).toBe(rects.length)
		}
	})

	it("reuses v6's notary card and lower blocks, only moved", () => {
		// Built by the same helpers as v5-v7: the card is v6's card relative to
		// its own top, and the commission / ENB / eDST / QR blocks are v6's
		// relative to the details top. A drift here would mean two copies.
		const v6 = certificateLayout(6, 3)
		const v8 = certificateLayout(8, 3, "ACKNOWLEDGMENT")
		const shift = (rect: Rect, dy: number) => ({ ...rect, y: rect.y + dy })

		const cardDy = v6.bounds.notaryTop - v8.bounds.notaryTop
		for (const name of ["signature", "notarySeal", "notaryIdentity", "notaryQr"] as const) {
			expect(shift(v8.rects[name], cardDy)).toEqual(v6.rects[name])
		}
		const lowerDy = v6.bounds.detailsTop - v8.bounds.detailsTop
		for (const name of ["enb", "edst", "verifyQr", "notaryDetails"] as const) {
			expect(shift(v8.rects[name], lowerDy)).toEqual(v6.rects[name])
		}
		expect(shift(v8.rects.edstDetails!, lowerDy)).toEqual(v6.rects.edstDetails)
		expect(v8.rects.signature.width).toBe(200)
		expect(v8.rects.signature.height).toBe(60)
	})

	it("sizes each section to its reserved lines, and the jurat reserves no closing", () => {
		const layout = certificateLayout(8, 2, "ACKNOWLEDGMENT_LAND")
		expect(layout.clause).toBe("ACKNOWLEDGMENT_LAND")
		expect(layout.rects.clauseClosing!.height).toBeGreaterThan(
			certificateLayout(8, 2, "ACKNOWLEDGMENT").rects.clauseClosing!.height
		)
		expect(layout.rects.clauseClosing!.height).toBeGreaterThan(CERTIFICATE_V8.clauseSize)
		expect(certificateLayout(8, 2, "JURAT").rects.clauseClosing).toBeUndefined()
	})

	it("is prefilled and reads the stamped signer count", () => {
		expect(certificateIsPrefilled(8)).toBe(true)
		expect(certificateUsesSignerCount(8)).toBe(true)
		expect(
			certificateLayoutFor({
				certificateLayoutVersion: 8,
				certificateSignerCount: 2,
				notarialLayout: "OATH_AFFIRMATION",
			})
		).toEqual(certificateLayout(8, 2, "OATH_AFFIRMATION"))
	})
})
