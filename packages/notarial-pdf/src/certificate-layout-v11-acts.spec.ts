/**
 * v11 for every act (QUA-561).
 *
 * The reference is a jurat, so the jurat is the base case; every other act
 * keeps its own template content (title, wording, rows) inside the same
 * layout, and a box whose content needs more height grows and moves what is
 * under it. These tests pin that rule act by act:
 *
 *  - the geometry is the reference's, shifted only by the documented growth;
 *  - nothing reaches the footer, for every signer count;
 *  - the page prints the act's own title and wording and not the jurat's;
 *  - the certificate page has no footer seal card;
 *  - a document is pinned to the layout it was composed with.
 */

import { PDFDocument, StandardFonts, type PDFFont } from "pdf-lib"
import { describe, expect, it } from "vitest"

import {
	CERTIFICATE_CLAUSE_KEYS,
	certificateClauseSections,
} from "@repo/qsign-contracts/jurat-layout"

import {
	BODY_LIMIT_T,
	CARD_GAP,
	CERTIFICATE_V11,
	CERTIFICATE_V11_CLAUSE_LINES,
	CLOSING_FIRST_BASELINE,
	closingGrowth,
	layoutV11,
	openingGrowth,
	ROW_PITCH,
	yOf,
} from "./certificate-layout-v11.js"
import {
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
	certificateLayoutFor,
	certificateLayoutVersionForClause,
	certificateRects,
	type CertificateLayout,
	type Rect,
} from "./certificate-layout.js"
import { V11_CLAUSE_METRICS } from "./certificate-v11-render.js"
import { wrapClauseParagraph } from "./clause-paragraphs.js"
import { CertificateLayoutOverflowError } from "./errors.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import { ACT_FIXTURES, composeAndResolve, prefill } from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages, type PageStyle, type TextRun } from "./testing/pdf-style.js"

const V = CERTIFICATE_V11
const PAGE_H = 842
const tOf = (run: TextRun) => PAGE_H - run.y
const SIGNER_COUNTS = [1, 2, 3, 4, 5, 6]

function expectRect(actual: Rect | undefined, expected: Rect, label: string) {
	expect(actual, label).toBeDefined()
	expect(actual!.x, `${label} x`).toBeCloseTo(expected.x, 6)
	expect(actual!.y, `${label} y`).toBeCloseTo(expected.y, 6)
	expect(actual!.width, `${label} width`).toBeCloseTo(expected.width, 6)
	expect(actual!.height, `${label} height`).toBeCloseTo(expected.height, 6)
}

const down = (rect: Rect, by: number): Rect => ({ ...rect, y: rect.y - by })

/**
 * The layout the body is drawn in. A clause with the left-margin signature
 * strip (the land acknowledgment) draws the unchanged v11 body scaled; its
 * geometry is pinned on that base, and the mapping on its own (below).
 */
const bodyOf = (layout: CertificateLayout): CertificateLayout => layout.body?.base ?? layout

/** A page's runs in the body's own units, so the reference's numbers apply to a scaled body. */
function inBodyUnits(page: PageStyle, layout: CertificateLayout): PageStyle {
	const body = layout.body
	if (!body) return page
	return {
		...page,
		runs: page.runs
			.map(run => ({
				...run,
				x: (run.x - body.dx) / body.scale,
				y: (run.y - body.dy) / body.scale,
				size: run.size / body.scale,
			}))
			// The strip's captions sit left of the body; they are not the act's wording.
			.filter(run => run.x >= V.boxLeft),
	}
}

/** The page's words in reading order: rows top to bottom, runs left to right. */
function readingOrder(runs: TextRun[]): string {
	const rows: Array<{ y: number; parts: TextRun[] }> = []
	for (const run of [...runs].sort((a, b) => b.y - a.y || a.x - b.x)) {
		const row = rows.find(item => Math.abs(item.y - run.y) <= 1.5)
		if (row) row.parts.push(run)
		else rows.push({ y: run.y, parts: [run] })
	}
	return rows
		.map(row =>
			row.parts
				.sort((a, b) => a.x - b.x)
				.map(part => part.text)
				.join("")
		)
		.join(" ")
		.replace(/\s+/g, " ")
}

describe.each(ACT_FIXTURES)("v11 layout for $clause", act => {
	const growth = closingGrowth(act.clause)

	it("is the reference geometry; only the documented growth moves a box", () => {
		for (const count of SIGNER_COUNTS) {
			const jurat = certificateLayout(11, count, "JURAT")
			const layout = bodyOf(certificateLayout(11, count, act.clause))
			expect(layout.version).toBe(11)
			expect(layout.clause).toBe(act.clause)
			expect(layout.bounds.shifts).toEqual({
				top: openingGrowth(act.clause),
				rows: (count - 1) * ROW_PITCH,
				closing: growth,
			})
			expect(openingGrowth(act.clause)).toBe(0)

			// Above the closing: identical to the jurat's.
			expectRect(layout.rects.swornDate, jurat.rects.swornDate, "swornDate")
			layout.rects.signerRows.forEach((row, index) => {
				expectRect(row.name, jurat.rects.signerRows[index]!.name, `row ${index} name`)
				expectRect(row.identity, jurat.rects.signerRows[index]!.identity, `row ${index} id`)
				expectRect(row.issuance, jurat.rects.signerRows[index]!.issuance, `row ${index} issued`)
			})

			// Under it: the same rects, the same sizes, moved down by the closing.
			for (const name of [
				"signature",
				"notarySeal",
				"notaryIdentity",
				"notaryDetails",
				"enb",
				"edst",
				"edstDetails",
				"signedStamp",
				"ipLocation",
				"verifyQr",
				"notaryQr",
			] as const) {
				expectRect(layout.rects[name], down(jurat.rects[name]!, growth), name)
			}
			layout.rects.notaryDetailRows.forEach((row, index) =>
				expectRect(row, down(jurat.rects.notaryDetailRows[index]!, growth), `detail ${index}`)
			)

			// The boxes: A is the reference's, B grows by the closing, C moves.
			const [a, b, c] = layout.bounds.containers!
			const [ja, jb, jc] = jurat.bounds.containers!
			expectRect(a, ja!, "box A")
			expectRect(b, { ...jb!, y: jb!.y - growth, height: jb!.height + growth }, "box B")
			expectRect(c, down(jc!, growth), "box C")
		}
	})

	it("never reaches the footer, at any signer count", () => {
		for (const count of SIGNER_COUNTS) {
			const layout = certificateLayout(11, count, act.clause)
			const [, , c] = layout.bounds.containers!
			const bottomT = PAGE_H - c!.y
			expect(bottomT, `${count} signers`).toBeLessThanOrEqual(BODY_LIMIT_T)
			// The footer rule is at t 788 (reference) / 789 (this page).
			expect(BODY_LIMIT_T).toBeLessThan(788)
			for (const rect of certificateRects(layout)) {
				expect(PAGE_H - rect.y, `${count} signers`).toBeLessThanOrEqual(BODY_LIMIT_T)
			}
		}
	})

	it("keeps every overlay rect disjoint from the others", () => {
		for (const count of SIGNER_COUNTS) {
			const rects = certificateRects(certificateLayout(11, count, act.clause))
			rects.forEach((one, i) =>
				rects.slice(i + 1).forEach((two, j) => {
					const overlapX = Math.min(one.x + one.width, two.x + two.width) - Math.max(one.x, two.x)
					const overlapY = Math.min(one.y + one.height, two.y + two.height) - Math.max(one.y, two.y)
					// The commission box's whole-column rect holds its own rows; skip that pair.
					const holdsRow =
						(one.height > 100 && one.width < 275) || (two.height > 100 && two.width < 275)
					if (holdsRow) return
					expect(
						overlapX > 0.01 && overlapY > 0.01,
						`${count} signers: rect ${i} overlaps rect ${i + 1 + j}`
					).toBe(false)
				})
			)
		}
	})

	it("puts the closing between the table and the notary card, inside box B", () => {
		for (const count of SIGNER_COUNTS) {
			const layout = bodyOf(certificateLayout(11, count, act.clause))
			const closing = layout.rects.clauseClosing
			const lines = CERTIFICATE_V11_CLAUSE_LINES[act.clause].closing
			if (lines.length === 0) {
				expect(closing).toBeUndefined()
				continue
			}
			expect(closing).toBeDefined()
			const tableBottomT = V.table.firstRowBottomT + (count - 1) * ROW_PITCH
			const cardTopT = V.card.t0 + (count - 1) * ROW_PITCH + growth
			expect(PAGE_H - (closing!.y + closing!.height)).toBeGreaterThan(tableBottomT)
			expect(PAGE_H - closing!.y).toBeLessThan(cardTopT)
			expect(cardTopT - tableBottomT).toBeCloseTo(CARD_GAP + growth, 6)
			const [, b] = layout.bounds.containers!
			expect(closing!.x).toBeGreaterThan(b!.x)
			expect(closing!.x + closing!.width).toBeLessThan(b!.x + b!.width)
		}
	})

	it("reserves the lines its wording needs (worst-case facts, the real font)", async () => {
		const pdf = await PDFDocument.create()
		const faces: { regular: PDFFont; bold: PDFFont } = {
			regular: await pdf.embedFont(StandardFonts.TimesRoman),
			bold: await pdf.embedFont(StandardFonts.TimesRomanBold),
		}
		// Plural (2+ signers) and the one-signer wording both fit.
		for (const signerCount of [undefined, 1, 2]) {
			const facts = {
				date: "23rd day of September, 2026",
				totalPages: 77,
				parcels: 77,
				signerCount,
			}
			const sections = certificateClauseSections(act.clause, facts)
			const room = V.clause.x1 - V.clause.x0 + V.clause.wrapTolerance
			for (const section of ["opening", "closing"] as const) {
				const counts = sections[section].map(
					paragraph => wrapClauseParagraph(paragraph, faces, V11_CLAUSE_METRICS.size, room).length
				)
				const reserved = CERTIFICATE_V11_CLAUSE_LINES[act.clause][section]
				expect(counts.length, `${section} paragraphs`).toBe(reserved.length)
				counts.forEach((count, index) =>
					expect(
						count,
						`${section} paragraph ${index} (signers: ${signerCount ?? "unknown"})`
					).toBeLessThanOrEqual(reserved[index]!)
				)
			}
		}
	})

	describe.each(SIGNER_COUNTS.filter(count => count === 1 || count === 3))(
		"%i signer(s), composed and sealed",
		count => {
			const names = ["Grace Hopper", "Alan Turing", "Ada Fixture"].slice(0, count)
			const pagesOf = async () => {
				const { composed, resolved } = await composeAndResolve(act.clause, act.key, names)
				return {
					composed: inBodyUnits(
						(await measurePdfStyleAllPages(composed.bytes))[1]!,
						composed.layout
					),
					resolved: inBodyUnits(
						(await measurePdfStyleAllPages(resolved.bytes))[1]!,
						composed.layout
					),
				}
			}

			it("prints the act's own title and wording, never the jurat's (unless it is the jurat)", async () => {
				const { composed, resolved } = await pagesOf()
				for (const page of [composed, resolved]) {
					const title = page.runs.find(run => Math.abs(tOf(run) - V.title.baselineT) < 0.06)
					expect(title?.text).toBe(act.title)
					// Centred on the page, where the reference centres its title.
					const font = await (async () => {
						const pdf = await PDFDocument.create()
						return pdf.embedFont(StandardFonts.TimesRomanBold)
					})()
					expect(title!.x + font.widthOfTextAtSize(title!.text, title!.size) / 2).toBeCloseTo(
						V.pageCenterX,
						1
					)
					const text = readingOrder(page.runs)
					expect(text).toContain(act.signature)
					const isJurat = act.clause === "JURAT"
					expect(text.includes("SUBSCRIBED AND SWORN")).toBe(isJurat)
					expect(page.runs.some(run => run.text.trim() === "JURAT")).toBe(isJurat)
					// No other act's own wording leaks in.
					for (const other of ACT_FIXTURES) {
						if (other.signature === act.signature) continue
						// The two acknowledgments share "free act and voluntary deed"; only the
						// land one names parcels.
						if (other.clause === "ACKNOWLEDGMENT" && act.clause === "ACKNOWLEDGMENT_LAND") continue
						expect(text, `${act.clause} must not print ${other.clause}'s wording`).not.toContain(
							other.signature
						)
					}
				}
			})

			it("sets the opening where the reference sets the clause, and the closing under the table", async () => {
				const { resolved } = await pagesOf()
				const opening = resolved.runs.filter(
					run => tOf(run) > V.title.baselineT + 5 && tOf(run) < V.a.t1 + 1
				)
				expect(Math.min(...opening.map(tOf))).toBeCloseTo(V.clause.firstBaselineT, 1)
				const lines = CERTIFICATE_V11_CLAUSE_LINES[act.clause].closing
				if (lines.length === 0) return
				const tableBottomT = V.table.firstRowBottomT + (count - 1) * ROW_PITCH
				const cardTopT = V.card.t0 + (count - 1) * ROW_PITCH + growth
				const closing = resolved.runs.filter(run => tOf(run) > tableBottomT && tOf(run) < cardTopT)
				expect(Math.min(...closing.map(tOf))).toBeCloseTo(tableBottomT + CLOSING_FIRST_BASELINE, 1)
				expect(Math.max(...closing.map(tOf))).toBeLessThan(cardTopT)
			})

			it("has no footer seal card, and the compact notary card sits inside box B", async () => {
				const { composed, resolved } = await pagesOf()
				for (const page of [composed, resolved] as PageStyle[]) {
					const footer = page.runs.filter(run => tOf(run) > 790)
					expect(footer.map(run => run.text).sort()).toEqual(
						[
							"Page 2 of 2",
							"SC Microsite Page showing the ENP Verification Portals",
							"https://sc.judiciary.gov.ph/accredited-enp-verification-portals",
						].sort()
					)
					for (const rect of page.rects) {
						expect(rect.width === 216 && rect.height === 108).toBe(false)
					}
					const roll = page.runs.filter(run => run.text.startsWith("Roll of Attorneys"))
					expect(roll).toHaveLength(1)
					const cardTopT = V.card.t0 + (count - 1) * ROW_PITCH + growth
					expect(tOf(roll[0]!)).toBeGreaterThan(cardTopT)
					expect(tOf(roll[0]!)).toBeLessThan(cardTopT + 70)
				}
			})
		}
	)
})

describe("v11 growth rule", () => {
	it("covers every clause the code supports", () => {
		expect(ACT_FIXTURES.map(act => act.clause).sort()).toEqual([...CERTIFICATE_CLAUSE_KEYS].sort())
	})

	it("the jurat is the reference: no growth at any signer count but the rows", () => {
		expect(closingGrowth("JURAT")).toBe(0)
		expect(openingGrowth("JURAT")).toBe(0)
		expect(certificateLayout(11, 1, "JURAT").rects.clauseClosing).toBeUndefined()
	})

	it("a closing grows box B by exactly its own height, and a longer one grows it more", () => {
		const base = layoutV11(1, 6, "ACKNOWLEDGMENT")
		const longer = layoutV11(1, 6, "ACKNOWLEDGMENT", {
			opening: [3],
			closing: [3, 2, 4],
		})
		const extra = 4 * V.clause.leading + 8
		const [, b0] = base.bounds.containers!
		const [, b1] = longer.bounds.containers!
		expect(b1!.height - b0!.height).toBeCloseTo(extra, 6)
		expect(longer.rects.signature.y).toBeCloseTo(base.rects.signature.y - extra, 6)
	})

	describe("body ceiling guard", () => {
		it("throws the named overflow error when a closing reservation pushes an edge past 780 pt", () => {
			// ACKNOWLEDGMENT at full capacity ends at 747.6; ten more closing lines
			// cannot fit above the footer.
			let caught: unknown
			try {
				layoutV11(6, 6, "ACKNOWLEDGMENT", { opening: [3], closing: [3, 2, 10] })
			} catch (thrown) {
				caught = thrown
			}
			expect(caught).toBeInstanceOf(CertificateLayoutOverflowError)
			const error = caught as CertificateLayoutOverflowError
			expect(error.name).toBe("CertificateLayoutOverflowError")
			expect(error.code).toBe("LAYOUT_OVERFLOW")
			expect(error.limitT).toBe(BODY_LIMIT_T)
			expect(error.edgeT).toBeGreaterThan(BODY_LIMIT_T)
			expect(error.message).toContain("past the 780 pt body ceiling")
			expect(error.message).toContain(error.edge)
		})

		it("throws when growth from signer rows alone would cross it", () => {
			// Row capacity is the layout's own cap. Nine rows at the land act's
			// closing is past the ceiling; the same act at six rows is not.
			expect(() => layoutV11(6, 6, "ACKNOWLEDGMENT_LAND")).not.toThrow()
			expect(() => layoutV11(9, 9, "ACKNOWLEDGMENT_LAND")).toThrow(CertificateLayoutOverflowError)
		})

		it("throws when a long opening pushes everything down", () => {
			expect(() => layoutV11(6, 6, "COPY_CERTIFICATION", { opening: [12], closing: [2] })).toThrow(
				CertificateLayoutOverflowError
			)
		})

		it("does not throw for any act at the full six-signer capacity", () => {
			for (const clause of CERTIFICATE_CLAUSE_KEYS) {
				expect(() => layoutV11(6, 6, clause), clause).not.toThrow()
			}
		})

		it("the production entry point caps signers at the capacity the guard was sized for", () => {
			for (const clause of CERTIFICATE_CLAUSE_KEYS) {
				expect(() => certificateLayout(11, 99, clause), clause).not.toThrow()
			}
		})
	})

	it("a long opening grows box A and moves everything under it, consistently", () => {
		const base = layoutV11(2, 6, "ACKNOWLEDGMENT")
		const grown = layoutV11(2, 6, "ACKNOWLEDGMENT", { opening: [6], closing: [3, 2] })
		const extra = 2 * V.clause.leading
		const [a0, b0, c0] = base.bounds.containers!
		const [a1, b1, c1] = grown.bounds.containers!
		expect(a1!.height - a0!.height).toBeCloseTo(extra, 6)
		expect(a1!.y).toBeCloseTo(a0!.y - extra, 6)
		// B starts where it did, relative to A's floor, and ends `extra` lower.
		expect(b1!.y + b1!.height).toBeCloseTo(b0!.y + b0!.height - extra, 6)
		expect(b1!.height).toBeCloseTo(b0!.height, 6)
		expect(c1!.y).toBeCloseTo(c0!.y - extra, 6)
		// Table rows, closing, card and the column beside box C all moved by it.
		expect(grown.rects.signerRows[0]!.name.y).toBeCloseTo(
			base.rects.signerRows[0]!.name.y - extra,
			6
		)
		expect(grown.rects.clauseClosing!.y).toBeCloseTo(base.rects.clauseClosing!.y - extra, 6)
		expect(grown.rects.enb.y).toBeCloseTo(base.rects.enb.y - extra, 6)
		expect(grown.rects.verifyQr.y).toBeCloseTo(base.rects.verifyQr.y - extra, 6)
		// The opening's own rect is taller by the same amount.
		expect(grown.rects.swornDate.height - base.rects.swornDate.height).toBeCloseTo(extra, 6)
		expect(yOf(0)).toBe(PAGE_H)
	})

	it("holds the footer margin at the full signer capacity for the longest act", () => {
		const worst = Math.max(
			...CERTIFICATE_CLAUSE_KEYS.map(clause => {
				const [, , c] = certificateLayout(11, 6, clause).bounds.containers!
				return PAGE_H - c!.y
			})
		)
		expect(worst).toBeLessThanOrEqual(BODY_LIMIT_T)
	})

	it("a freak value that wraps past its reservation shrinks inside its rect, never past it", async () => {
		// 999 pages and 999 parcels spell out longer than any reservation allows.
		const layout = certificateLayout(11, 1, "ACKNOWLEDGMENT_LAND")
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		await composeCertificateTemplate(pdf, layout, {
			...prefill(["Grace Hopper"]),
			clauseFacts: { totalPages: 999, parcels: 999 },
		})
		const page = inBodyUnits((await measurePdfStyleAllPages(await pdf.save()))[1]!, layout)
		const closing = bodyOf(layout).rects.clauseClosing!
		const tableBottomT = V.table.firstRowBottomT
		const cardTopT = V.card.t0 + closingGrowth("ACKNOWLEDGMENT_LAND")
		const runs = page.runs.filter(run => tOf(run) > tableBottomT && tOf(run) < cardTopT)
		expect(runs.length).toBeGreaterThan(5)
		for (const run of runs) {
			expect(run.y).toBeGreaterThanOrEqual(closing.y - 0.01)
			expect(run.y + run.size).toBeLessThanOrEqual(closing.y + closing.height + 0.01)
		}
	})
})

describe("v11 gating and pinning for every act", () => {
	it("every new act composes at v11", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			expect(certificateLayoutVersionForClause(clause)).toBe(11)
		}
	})

	it("a stored v10 (or v9) certificate keeps its own layout for every act and signer count", () => {
		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			const key = ACT_FIXTURES.find(act => act.clause === clause)!.key
			for (const count of SIGNER_COUNTS) {
				for (const stored of [9, CERTIFICATE_RULE_I_LAYOUT_VERSION]) {
					const layout = certificateLayoutFor({
						certificateLayoutVersion: stored,
						certificateSignerCount: count,
						notarialLayout: key,
					})
					expect(layout.version).toBe(stored)
					expect(layout).toEqual(certificateLayout(stored, count, clause))
				}
				expect(
					certificateLayoutFor({
						certificateLayoutVersion: 11,
						certificateSignerCount: count,
						notarialLayout: key,
					})
				).toEqual(certificateLayout(11, count, clause))
			}
		}
	})

	it("the notary ink slots of v9, v10 and v11 never collide, for any act and signer count", () => {
		// The backend pins a document by matching its stored notary field to the slot
		// of each version within 0.6 pt. Two versions can only be confused if all four
		// numbers are within that of each other; the sizes alone keep them apart.
		const TOL = 0.6
		const near = (a: Rect, b: Rect) =>
			Math.abs(a.x - b.x) <= TOL &&
			Math.abs(a.y - b.y) <= TOL &&
			Math.abs(a.width - b.width) <= TOL &&
			Math.abs(a.height - b.height) <= TOL
		for (const clause of CERTIFICATE_CLAUSE_KEYS) {
			for (const count of SIGNER_COUNTS) {
				const slots = [9, 10, 11].map(v => certificateLayout(v, count, clause).rects.signature)
				for (let i = 0; i < slots.length; i++) {
					for (let j = i + 1; j < slots.length; j++) {
						expect(
							near(slots[i]!, slots[j]!),
							`${clause} x${count}: v${[9, 10, 11][i]} vs v${[9, 10, 11][j]}`
						).toBe(false)
					}
				}
			}
		}
	})

	it("renders each host act at v11 by default and at a pinned v10 on request", async () => {
		const base = hostInput()
		for (const [actType, title] of [
			["JURAT", "JURAT"],
			["ACKNOWLEDGMENT", "ACKNOWLEDGMENT"],
			["OATH", "AFFIRMATION OR OATH"],
			["SIGNATURE_WITNESSING", "SIGNATURE WITNESSING"],
		] as const) {
			const input = { ...base, actType }
			const page = (await measurePdfStyleAllPages(await renderNotarialCertificate(input)))[0]!
			expect(
				page.runs.find(run => Math.abs(tOf(run) - V.title.baselineT) < 0.06)?.text,
				actType
			).toBe(title)
			const pinned = (
				await measurePdfStyleAllPages(await renderNotarialCertificate(input, { layoutVersion: 10 }))
			)[0]!
			expect(pinned.runs.find(run => Math.abs(tOf(run) - V.title.baselineT) < 0.06)).toBeUndefined()
		}
	})
})

function hostInput() {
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
		enb: { docNo: 14, pageNo: 2, book: "IX", series: "MMXXVI", display: "Doc 14 / Page 2" },
		edst: {
			status: "PAID" as const,
			reference: "BIR-REF-7781",
			amount: "PHP 250.00",
			paidAt: new Date("2026-04-15T02:00:00Z"),
			dsCode: "DS-HOST",
			docType: "Special Power",
		},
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
		actType: "JURAT" as const,
		clauseText: undefined,
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: Uint8Array.from(
			Buffer.from(
				"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
				"base64"
			)
		),
		notarizedAt: new Date("2026-04-15T02:00:00Z"),
		ipLocation: "Cebu City",
		mode: "IEN" as const,
	}
}
