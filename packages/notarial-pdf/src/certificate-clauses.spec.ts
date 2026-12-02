/**
 * v7 and v8: the certificate for every act other than the jurat.
 *
 * The jurat's sentence is chrome with one measured date slot. Every other act
 * has longer wording whose blanks move with it, so v7 sizes the clause block to
 * the act and resolves the whole body at the act. v8 (what those acts compose
 * at today) splits the same wording around the signer table and resolves both
 * halves. These cases pin the three things that can go wrong without any
 * string-level test noticing: the longer clause pushing the page into the SC
 * footer, the clause overflowing the rect the act erases, and composition and
 * the act disagreeing about the wording.
 */

import { PDFDocument, PDFPage, StandardFonts } from "pdf-lib"

import {
	CERTIFICATE_CLAUSE_KEYS,
	certificateClause,
	certificateClauseSections,
	NOTARIAL_LAYOUT_KEYS,
	NOTARIAL_LAYOUTS,
	type CertificateClauseKey,
} from "@repo/qsign-contracts/jurat-layout"

import {
	CERTIFICATE_CLAUSE_LAYOUT_VERSION,
	CERTIFICATE_LAYOUT_VERSION,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	CERTIFICATE_SECTIONED_LAYOUT_VERSION,
	CERTIFICATE_SIGNER_CAPACITY,
	CERTIFICATE_V7,
	CERTIFICATE_V8,
	certificateClauseOf,
	certificateLayout,
	certificateLayoutFor,
	certificateLayoutVersionForLayout,
	certificateRects,
	type Rect,
} from "./certificate-layout.js"
import { composeCertificateTemplate } from "./render-certificate-template.js"
import {
	drawClauseBody,
	drawClauseParagraphs,
	drawClauseSections,
	resolveCertificatePage,
} from "./resolve-certificate.js"
import { extractPdfText } from "./testing/pdf-text.js"

const clauses = CERTIFICATE_CLAUSE_KEYS.filter(clause => clause !== "JURAT")

/** Deliberately long blanks: the longest month, a two-word page count. */
const WORST_FACTS = { date: "23rd day of September, 2026", totalPages: 77, parcels: 77 }

const top = (rect: Rect) => rect.y + rect.height

async function fonts(pdf: PDFDocument) {
	return {
		regular: await pdf.embedFont(StandardFonts.Helvetica),
		bold: await pdf.embedFont(StandardFonts.HelveticaBold),
		serifRegular: await pdf.embedFont(StandardFonts.TimesRoman),
		serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
	}
}

/** Every drawText on a page, with its size and baseline. */
function recordText(page: PDFPage) {
	const drawn: Array<{ text: string; y: number; size: number }> = []
	const original = page.drawText.bind(page)
	page.drawText = (text, options) => {
		drawn.push({ text, y: options?.y ?? 0, size: options?.size ?? 0 })
		original(text, options)
	}
	return drawn
}

describe("which version a format composes at", () => {
	it("composes a new jurat at the v11 reference page, and still resolves a sealed v6 jurat as v6", () => {
		expect(certificateLayoutVersionForLayout("AFFIDAVIT_OF_LOSS_JURAT")).toBe(
			CERTIFICATE_REFERENCE_LAYOUT_VERSION
		)
		expect(certificateLayoutVersionForLayout("AFFIDAVIT_JURAT")).toBe(
			CERTIFICATE_REFERENCE_LAYOUT_VERSION
		)
		expect(
			certificateLayoutFor({
				certificateLayoutVersion: CERTIFICATE_LAYOUT_VERSION,
				certificateSignerCount: 2,
				notarialLayout: "AFFIDAVIT_OF_LOSS_JURAT",
			}).version
		).toBe(CERTIFICATE_LAYOUT_VERSION)
	})

	it.each(NOTARIAL_LAYOUT_KEYS.filter(key => NOTARIAL_LAYOUTS[key].act !== "JURAT"))(
		"composes %s at the v11 reference layout with its own clause",
		key => {
			expect(CERTIFICATE_SECTIONED_LAYOUT_VERSION).toBe(8)
			expect(CERTIFICATE_RULE_I_LAYOUT_VERSION).toBe(10)
			expect(certificateLayoutVersionForLayout(key)).toBe(CERTIFICATE_REFERENCE_LAYOUT_VERSION)
			expect(certificateClauseOf(key)).toBe(NOTARIAL_LAYOUTS[key].clause)
		}
	)

	it("keeps resolving a document already composed at v7 against v7 geometry", () => {
		expect(CERTIFICATE_CLAUSE_LAYOUT_VERSION).toBe(7)
		const layout = certificateLayoutFor({
			certificateLayoutVersion: 7,
			certificateSignerCount: 3,
			notarialLayout: "DEED_OF_SALE_ACKNOWLEDGMENT",
		})
		expect(layout.version).toBe(7)
		expect(layout.rects.clauseClosing).toBeUndefined()
		expect(layout.bounds.containers).toHaveLength(2)
	})

	it("rebuilds a stored v7 document's clause from its format", () => {
		const layout = certificateLayoutFor({
			certificateLayoutVersion: 7,
			certificateSignerCount: 2,
			notarialLayout: "LAND_CONTRACT_ACKNOWLEDGMENT",
		})
		expect(layout.clause).toBe("ACKNOWLEDGMENT_LAND")
		expect(layout).toEqual(certificateLayout(7, 2, "ACKNOWLEDGMENT_LAND"))
	})
})

describe.each(clauses)("v7 %s", (clause: CertificateClauseKey) => {
	it("fits a full six-signer table above the SC footer", () => {
		const layout = certificateLayout(7, CERTIFICATE_SIGNER_CAPACITY, clause)
		const { left, right, top: topBound, scLinkTop } = layout.bounds
		for (const rect of certificateRects(layout)) {
			expect(rect.x).toBeGreaterThanOrEqual(left)
			expect(rect.x + rect.width).toBeLessThanOrEqual(right)
			expect(top(rect)).toBeLessThanOrEqual(topBound)
			// The commission table's frame runs ~12pt below its last value slot.
			expect(rect.y - 12).toBeGreaterThanOrEqual(scLinkTop)
		}
	})

	it("keeps the clause body clear of the table below it", () => {
		const layout = certificateLayout(7, CERTIFICATE_SIGNER_CAPACITY, clause)
		const body = layout.rects.swornDate
		const firstRow = layout.rects.signerRows[0]!
		expect(body.y).toBeGreaterThan(top(firstRow.name))
		expect(body.y).toBeGreaterThan(layout.bounds.tableTop)
	})

	it("sets the longest realistic wording at full size inside the erased rect", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage([595, 842])
		const layout = certificateLayout(7, CERTIFICATE_SIGNER_CAPACITY, clause)
		const drawn = recordText(page)

		drawClauseBody(page, layout.rects.swornDate, clause, WORST_FACTS, await fonts(pdf))

		expect(drawn.length).toBeGreaterThan(0)
		for (const run of drawn) {
			// No shrink: the reservation in CERTIFICATE_CLAUSE_LINES holds.
			expect(run.size).toBe(CERTIFICATE_V7.clauseSize)
			expect(run.y).toBeGreaterThanOrEqual(layout.rects.swornDate.y)
			expect(run.y + run.size).toBeLessThanOrEqual(top(layout.rects.swornDate) + 0.01)
		}
	})

	it("shrinks rather than overflows when a value is longer than any reserved", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage([595, 842])
		const layout = certificateLayout(7, 1, clause)
		const drawn = recordText(page)

		drawClauseBody(
			page,
			layout.rects.swornDate,
			clause,
			{ ...WORST_FACTS, totalPages: 777, parcels: 777 },
			await fonts(pdf)
		)

		for (const run of drawn) expect(run.y).toBeGreaterThanOrEqual(layout.rects.swornDate.y)
	})
})

describe("composition and the act print the same wording", () => {
	it.each(clauses)("%s: composed title and clause, resolved date", async clause => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		const layout = certificateLayout(7, 1, clause)
		await composeCertificateTemplate(pdf, layout, {
			notary: null,
			seal: null,
			verifyBaseUrl: "",
			signers: [],
			edstLabel: "",
			edstReference: null,
			edstDetails: [],
			enbEntry: "",
			swornDate: "1st day of May, 2026",
			clauseFacts: { totalPages: 2, parcels: 3 },
			signedStamp: "",
			ipLocation: "",
		})
		const composed = await extractPdfText(Buffer.from(await pdf.save()))
		const wording = certificateClause(clause, {
			date: "1st day of May, 2026",
			totalPages: 2,
			parcels: 3,
		})
		expect(composed).toContain(wording.title)
		expect(composed).toContain("May,")

		const resolvedPdf = await PDFDocument.load(await pdf.save())
		const page = resolvedPdf.getPage(1)
		resolveCertificatePage(
			page,
			{
				enbEntry: "1 - 1 - 5 - 2026",
				edstLabel: "eDST EXEMPT",
				edstReference: null,
				edstDetails: [],
				notaryName: "Atty. Maria Santos",
				notaryRollLines: [],
				notaryDetails: [],
				swornDate: "9th day of June, 2026",
				clauseFacts: { totalPages: 2, parcels: 3 },
				signedStamp: "",
				ipLocation: "",
				verifyUrl: null,
				signerRows: [null],
			},
			await fonts(resolvedPdf),
			null,
			layout
		)
		const sealed = await extractPdfText(Buffer.from(await resolvedPdf.save()))
		expect(sealed).toContain("June,")
	})

	it("leaves the land acknowledgment's parcel blank empty and the others unchanged", () => {
		const facts = { date: "1st day of May, 2026", totalPages: 3, parcels: 2 }
		const text = (clause: CertificateClauseKey) =>
			certificateClause(clause, facts)
				.paragraphs.flat()
				.map(segment => segment.text)
				.join("")
		// QLegal host patch: the ENP plots and fills the land blanks; nothing is auto-filled.
		expect(text("ACKNOWLEDGMENT_LAND")).toContain(
			"involves ______________ (____) parcel(s) of land"
		)
		expect(text("ACKNOWLEDGMENT_LAND")).not.toContain("two (2)")
		expect(text("ACKNOWLEDGMENT")).not.toContain("parcel")
		expect(text("ACKNOWLEDGMENT")).toContain("three (3) pages")
		expect(text("COPY_CERTIFICATION")).toContain("two (2) pages, excluding this page")
	})
})

describe.each(clauses)("v8 %s", (clause: CertificateClauseKey) => {
	const sections = ["opening", "closing"] as const
	const rectOf = (layout: ReturnType<typeof certificateLayout>, section: "opening" | "closing") =>
		section === "opening" ? layout.rects.swornDate : layout.rects.clauseClosing!

	it.each(sections)(
		"sets the longest realistic %s at full size inside the erased rect",
		async section => {
			for (const count of [1, CERTIFICATE_SIGNER_CAPACITY]) {
				const pdf = await PDFDocument.create()
				const page = pdf.addPage([595, 842])
				const layout = certificateLayout(8, count, clause)
				const rect = rectOf(layout, section)
				const drawn = recordText(page)

				drawClauseParagraphs(
					page,
					rect,
					certificateClauseSections(clause, WORST_FACTS)[section],
					await fonts(pdf)
				)

				expect(drawn.length).toBeGreaterThan(0)
				for (const run of drawn) {
					// No shrink: the reservation in CERTIFICATE_CLAUSE_SECTION_LINES holds.
					expect(run.size).toBe(CERTIFICATE_V8.clauseSize)
					// Descenders and the blank's underline stay inside the rect too.
					expect(run.y - 2).toBeGreaterThanOrEqual(rect.y)
					expect(run.y + run.size).toBeLessThanOrEqual(top(rect) + 0.01)
				}
			}
		}
	)

	it("shrinks rather than overflows when a value is longer than any reserved", async () => {
		const pdf = await PDFDocument.create()
		const page = pdf.addPage([595, 842])
		const layout = certificateLayout(8, 1, clause)
		const drawn = recordText(page)

		drawClauseSections(
			page,
			layout,
			clause,
			{ ...WORST_FACTS, date: `${WORST_FACTS.date} ${WORST_FACTS.date}`, totalPages: 777 },
			await fonts(pdf)
		)

		const opening = layout.rects.swornDate
		const closing = layout.rects.clauseClosing!
		for (const run of drawn) {
			const inOpening = run.y >= opening.y && run.y + run.size <= top(opening) + 0.01
			const inClosing = run.y >= closing.y && run.y + run.size <= top(closing) + 0.01
			expect(inOpening || inClosing).toBe(true)
		}
	})

	it("composes the title once, the opening above the table and the closing below", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		const layout = certificateLayout(8, 2, clause)
		// The template adds the certificate page itself, so record every page.
		const drawn: Array<{ text: string; y: number }> = []
		const spy = vi.spyOn(PDFPage.prototype, "drawText").mockImplementation(function (
			this: PDFPage,
			text,
			options
		) {
			drawn.push({ text, y: options?.y ?? 0 })
		})
		await composeCertificateTemplate(pdf, layout, {
			notary: null,
			seal: null,
			verifyBaseUrl: "",
			signers: [],
			edstLabel: "",
			edstReference: null,
			edstDetails: [],
			enbEntry: "",
			swornDate: "1st day of May, 2026",
			clauseFacts: { totalPages: 2, parcels: 3 },
			signedStamp: "",
			ipLocation: "",
		})
		spy.mockRestore()
		const { title } = certificateClauseSections(clause, WORST_FACTS)
		expect(drawn.filter(run => run.text === title)).toHaveLength(1)

		const tableTop = layout.bounds.tableTop
		const opening = drawn.filter(
			run => run.text.startsWith("BEFORE") || run.text.startsWith("SWORN")
		)
		const witness = drawn.filter(run => run.text === "WITNESS ")
		if (opening[0]) expect(opening[0].y).toBeGreaterThan(tableTop)
		expect(witness.length).toBeGreaterThan(0)
		for (const run of witness) {
			expect(run.y).toBeLessThan(layout.rects.signerRows.at(-1)!.name.y)
			expect(run.y).toBeGreaterThan(layout.bounds.notaryTop)
		}
	})

	it("redraws both sections with the act's date", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([595, 842])
		const layout = certificateLayout(8, 1, clause)
		await composeCertificateTemplate(pdf, layout, {
			notary: null,
			seal: null,
			verifyBaseUrl: "",
			signers: [],
			edstLabel: "",
			edstReference: null,
			edstDetails: [],
			enbEntry: "",
			swornDate: "1st day of May, 2026",
			clauseFacts: { totalPages: 2, parcels: 3 },
			signedStamp: "",
			ipLocation: "",
		})

		const resolvedPdf = await PDFDocument.load(await pdf.save())
		const page = resolvedPdf.getPage(1)
		const painted = resolveCertificatePage(
			page,
			{
				enbEntry: "1 - 1 - 5 - 2026",
				edstLabel: "eDST EXEMPT",
				edstReference: null,
				edstDetails: [],
				notaryName: "Atty. Maria Santos",
				notaryRollLines: [],
				notaryDetails: [],
				swornDate: "9th day of June, 2026",
				clauseFacts: { totalPages: 2, parcels: 3 },
				signedStamp: "",
				ipLocation: "",
				verifyUrl: null,
				signerRows: [null],
			},
			await fonts(resolvedPdf),
			null,
			layout
		)
		// The closing carries the date too, so it is erased like the opening.
		expect(painted).toContainEqual(layout.rects.clauseClosing)
		expect(painted).toContainEqual(layout.rects.swornDate)

		const sealed = await extractPdfText(Buffer.from(await resolvedPdf.save()))
		expect(sealed).toContain("June,")
		expect(sealed).toContain("WITNESS")
	})
})
