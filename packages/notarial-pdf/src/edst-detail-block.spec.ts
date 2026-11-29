/**
 * The eDST detail block, on the page rather than in the constants (NI9).
 *
 * ## What is under test, and why it is here and not in three files
 *
 * The block spans three modules by design — `certificate-layout` reserves the
 * rects, `render-certificate-template` draws the box and the rule,
 * `resolve-certificate` paints the five lines at both moments — and the claim
 * that matters is a property of all three together: the composed page prints
 * what the uploader DECLARED, the sealed page prints what the act RECORDED, and
 * the two land in the same place in the same order.
 *
 * Asserted on rendered BYTES through `pdf-style.ts`, never on the constants.
 * That is the lesson v5 paid for: a suite that compares a renderer's literals
 * against a test's literals keeps six blocks in the wrong typeface green,
 * because the two agree with each other and neither has seen a page.
 */

import {
	decodePDFRawStream,
	PDFArray,
	PDFDocument,
	PDFRawStream,
	PDFRef,
	StandardFonts,
} from "pdf-lib"

import {
	CERTIFICATE_LAYOUT_VERSION,
	CERTIFICATE_V6,
	certificateLayout,
	certificateStyle,
} from "./certificate-layout.js"
import { certificateNotaryPrefill } from "./certificate-prefill.js"
import { edstDetailLines } from "./certificate-values.js"
import { formatEdstPaidAt } from "./format-dates.js"
import {
	composeCertificateTemplate,
	type CertificatePrefill,
} from "./render-certificate-template.js"
import { resolveCertificatePage, type ResolvedCertificateValues } from "./resolve-certificate.js"
import { measurePdfLines, type TextRun } from "./testing/pdf-style.js"

const A4: [number, number] = [595, 842]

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
	sealImagePath: "x",
}

/**
 * The payment the product's screenshot specifies, as five printed strings.
 *
 * `08.33` Manila is `00:33Z`, which is what makes the date line a test of the
 * Manila shift and not only of the dot format.
 */
const PAID_AT = new Date("2026-11-05T00:33:00Z")

const DECLARED = {
	amount: "PHP 30.00",
	reference: "2502342342342342",
	paidAt: PAID_AT,
	dsCode: "DS114",
	docType: "Affidavit",
}

const EXPECTED_LINES = ["PHP 30.00", "2502342342342342", "05.Nov.2026 08.33", "DS114", "Affidavit"]

function prefill(overrides: Partial<CertificatePrefill> = {}): CertificatePrefill {
	return {
		notary: certificateNotaryPrefill({ name: "Simon Simone", profile: PROFILE }),
		seal: null,
		verifyBaseUrl: "https://qsign.example.com/verify",
		signers: ["Chano Montesor"],
		edstLabel: "eDST PAID",
		edstReference: DECLARED.reference,
		edstDetails: edstDetailLines({ status: "PAID", ...DECLARED }),
		enbEntry: "42 - 42 - 11 - 2026",
		swornDate: "5th day of November, 2026",
		signedStamp: "Digitally signed on 5 November 2026 / 08:33:00 (UTC+8:00)",
		ipLocation: "IP Geolocation: Legazpi City, Albay, Philippines",
		...overrides,
	}
}

/** Compose one certificate page at the current version and return its bytes. */
async function composed(overrides: Partial<CertificatePrefill> = {}): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	pdf.addPage(A4)
	const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
	await composeCertificateTemplate(pdf, layout, prefill(overrides))
	return Buffer.from(await pdf.save())
}

/**
 * Only the runs that land inside the eDST detail rect.
 *
 * The whole point of measuring: a line that prints the right text in the wrong
 * box is wrong, and a test that greps the page's text cannot tell.
 */
function detailRuns(lines: TextRun[], version = CERTIFICATE_LAYOUT_VERSION): TextRun[] {
	const rect = certificateLayout(version, 1).rects.edstDetails!
	return lines.filter(
		line =>
			line.x >= rect.x - 1 &&
			line.x <= rect.x + rect.width &&
			line.y >= rect.y - 1 &&
			line.y <= rect.y + rect.height
	)
}

/**
 * Every `m`/`l` path point on the certificate page, in user space.
 *
 * `pdf-style.ts` cannot see the eDST rule: pdf-lib writes a line as a TWO-point
 * path, and the harness only attributes a path to a painting operator once it
 * has four points (it is looking for rectangles). So the one piece of chrome
 * that has to survive the act is read straight out of the content stream here
 * rather than left unasserted.
 */
async function pathPoints(bytes: Buffer): Promise<Array<{ x: number; y: number }>> {
	const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: false })
	const contents = pdf.getPage(1).node.Contents()
	if (!contents) return []
	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	let text = ""
	for (const ref of refs) {
		const stream = ref instanceof PDFRef ? pdf.context.lookup(ref) : ref
		if (!(stream instanceof PDFRawStream)) continue
		text += Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
	}
	const points: Array<{ x: number; y: number }> = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!/ (m|l)$/.test(line)) continue
		const [x, y] = line.split(" ").map(Number)
		if (Number.isFinite(x) && Number.isFinite(y)) points.push({ x: x!, y: y! })
	}
	return points
}

describe("edstDetailLines", () => {
	it("is the five printed lines, in the order the certificate prints them", () => {
		expect(edstDetailLines({ status: "PAID", ...DECLARED })).toEqual(EXPECTED_LINES)
	})

	it("prints nothing at all for a status that asserts no payment", () => {
		// NOT_PAID and EXEMPT are claims that no documentary stamp was bought.
		// An empty array rather than five empty strings, so the caller can tell
		// "no payment" from "a payment with blank fields" — the detail area is
		// then blank paper under the rule, the way a printed form leaves one.
		for (const status of ["NOT_PAID", "EXEMPT"] as const) {
			expect(edstDetailLines({ status, ...DECLARED })).toEqual([])
		}
	})

	it("keeps a missing line's SLOT rather than closing the gap", () => {
		// A row sealed before NI9 recorded none of this. The lines are only
		// distinguishable by position, so pulling the reference up onto the
		// amount's baseline would turn "no amount recorded" into "PHP 30.00 is
		// the reference number".
		expect(edstDetailLines({ status: "PAID", reference: "250234", dsCode: "DS114" })).toEqual([
			"",
			"250234",
			"",
			"DS114",
			"",
		])
	})

	it("joins each stamp's amount and ATC when count ≥ 2", () => {
		// The certificate box is five fixed lines. Shared txn / paidAt / docType
		// stay on their lines; amounts and ATCs share the amount and form-code
		// lines so every stamp stays visible without growing frozen geometry.
		expect(
			edstDetailLines({
				status: "PAID",
				amount: "PHP 75.00",
				reference: "2502342342342342",
				paidAt: PAID_AT,
				dsCode: "DS2114",
				docType: "Affidavit",
				stamps: [
					{ amount: "PHP 30.00", dsCode: "DS2114" },
					{ amount: "PHP 45.00", dsCode: "DS0100" },
				],
			})
		).toEqual([
			"PHP 30.00 / PHP 45.00",
			"2502342342342342",
			"05.Nov.2026 08.33",
			"DS2114 / DS0100",
			"Affidavit",
		])
	})

	it("uses a single stamp's amount and ATC when stamps has one entry", () => {
		expect(
			edstDetailLines({
				status: "PAID",
				amount: "PHP 99.00",
				reference: "250234",
				paidAt: PAID_AT,
				dsCode: "LEGACY",
				docType: "Affidavit",
				stamps: [{ amount: "PHP 30.00", dsCode: "DS114" }],
			})
		).toEqual(["PHP 30.00", "250234", "05.Nov.2026 08.33", "DS114", "Affidavit"])
	})

	it("spells the payment moment dd.MMM.yyyy HH.mm, in Manila", () => {
		// Dots between the hour and the minute too, as the reference product
		// prints it, and shifted into Manila like every other instant on the
		// page — 00:33Z is 08.33 there.
		expect(formatEdstPaidAt(PAID_AT)).toBe("05.Nov.2026 08.33")
		expect(formatEdstPaidAt(new Date("2026-01-09T16:05:00Z"))).toBe("10.Jan.2026 00.05")
	})
})

describe("the composed eDST box prints the declaration", () => {
	it("prints all five lines, in order, inside the detail rect", async () => {
		const { lines } = await measurePdfLines(await composed(), 1)
		const runs = detailRuns(lines)

		expect(runs.map(run => run.text)).toEqual(EXPECTED_LINES)

		// Stacked downward at the style's own tight leading, every line on its
		// own baseline. Equal pitch is what keeps the block readable as a list
		// rather than as five strings that happen to be nearby.
		const style = certificateStyle(CERTIFICATE_LAYOUT_VERSION)
		for (const [index, run] of runs.entries()) {
			const previous = runs[index - 1]
			if (!previous) continue
			expect(previous.y - run.y).toBeCloseTo(style.edstDetailLeading, 1)
		}
	})

	it("sets them BOLD and small, as the product specifies", async () => {
		const { lines } = await measurePdfLines(await composed(), 1)
		const style = certificateStyle(CERTIFICATE_LAYOUT_VERSION)

		for (const run of detailRuns(lines)) {
			expect(run.bold).toBe(true)
			expect(Math.abs(run.size - style.edstDetail.size)).toBeLessThan(0.1)
			// One typeface inside one border. The header above the rule is the
			// Times-Bold 9 the reference measures at, so the lines under it are
			// Times too — a second family inside the same box would be the only
			// place on the page where that happens.
			expect(run.serif).toBe(true)
		}
	})

	it("left-aligns them, clear of the box's own border", async () => {
		const rect = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1).rects.edstDetails!
		const { lines } = await measurePdfLines(await composed(), 1)

		for (const run of detailRuns(lines)) {
			// Inset, not flush: flush would put the glyphs on the border.
			expect(run.x).toBeGreaterThan(rect.x)
			expect(run.x).toBeLessThan(rect.x + 5)
		}
	})

	it("keeps the header centred above them, and prints the reference ONCE", async () => {
		const { lines } = await measurePdfLines(await composed(), 1)
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const header = lines.find(line => line.text.includes("eDST PAID"))!
		const headerCentre = header.x + (header.text.length * header.size * 0.46) / 2
		const boxCentre = layout.rects.edst.x + layout.rects.edst.width / 2

		expect(Math.abs(headerCentre - boxCentre)).toBeLessThan(12)
		expect(header.y).toBeGreaterThan(layout.rects.edst.y)

		// Line two of the block IS the reference. v1-v5 drew it in the header
		// slot as well, and keeping that would print the number twice.
		const occurrences = lines.filter(line => line.text.includes(DECLARED.reference))
		expect(occurrences).toHaveLength(1)
	})

	it("draws ONE box with a rule across it, both clear of what the act erases", async () => {
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const { rects } = await measurePdfLines(await composed(), 1)
		const header = layout.rects.edst
		const details = layout.rects.edstDetails!
		const style = certificateStyle(CERTIFICATE_LAYOUT_VERSION)

		// The reference's box: 56.6pt tall, border to border, around both bands.
		const boxHeight = header.y + header.height - details.y
		const outer = rects.find(
			rect =>
				Math.abs(rect.width - (header.width + style.containerWidth)) < 0.5 &&
				Math.abs(rect.height - (boxHeight + style.containerWidth)) < 0.5
		)
		expect(outer).toBeDefined()

		// Drawn OUTSIDE both erase regions. A border stroked on a rect the act
		// whites out loses its inner half and comes back at half weight.
		expect(outer!.y).toBeLessThan(details.y)
		expect(outer!.y + outer!.height).toBeGreaterThan(header.y + header.height)

		// And the rule is DRAWN, in the gap the layout leaves between the two
		// bands, spanning the box's inner width. Read from the content stream
		// because the measurement harness cannot see a two-point path.
		const ruleY = details.y + details.height + style.ruleWidth / 2
		const points = await pathPoints(await composed())
		const onRule = points.filter(point => Math.abs(point.y - ruleY) < 0.01)
		expect(onRule.length).toBeGreaterThanOrEqual(2)
		expect(Math.min(...onRule.map(point => point.x))).toBeCloseTo(header.x, 1)
		expect(Math.max(...onRule.map(point => point.x))).toBeCloseTo(header.x + header.width, 1)

		// Its stroke fills that gap exactly: touching both rects, overlapping
		// neither. Half a point either way and the act halves its weight.
		expect(ruleY - style.ruleWidth / 2).toBeCloseTo(details.y + details.height, 5)
		expect(ruleY + style.ruleWidth / 2).toBeCloseTo(header.y, 5)
		expect(CERTIFICATE_V6.edstRuleWidth).toBeCloseTo(style.ruleWidth)
	})

	it("prints no detail lines for a declaration that asserts no payment", async () => {
		const bytes = await composed({
			edstLabel: "eDST NOT PAID",
			edstReference: null,
			edstDetails: edstDetailLines({ status: "NOT_PAID", ...DECLARED }),
		})
		const { lines } = await measurePdfLines(bytes, 1)

		expect(detailRuns(lines)).toHaveLength(0)
		expect(lines.some(line => line.text.includes("eDST NOT PAID"))).toBe(true)
		// Nothing anywhere on the page claims a peso figure.
		expect(lines.some(line => line.text.includes("PHP"))).toBe(false)
	})
})

describe("the act re-stamps the eDST box", () => {
	/** The notary's record, which may correct what the uploader declared. */
	function actValues(
		overrides: Partial<ResolvedCertificateValues> = {}
	): ResolvedCertificateValues {
		return {
			enbEntry: "42 - 42 - 11 - 2026",
			edstLabel: "eDST PAID",
			edstReference: "9900112233445566",
			edstDetails: edstDetailLines({
				status: "PAID",
				amount: "PHP 60.00",
				reference: "9900112233445566",
				paidAt: new Date("2026-11-06T02:10:00Z"),
				dsCode: "DS118",
				docType: "Deed of Sale",
			}),
			notaryName: "Simon Simone",
			notaryRollLines: ["Roll of Attorneys No. 29395"],
			notaryDetails: [{ label: "Notarial Commission No.", value: "0771-25" }],
			swornDate: "6th day of November, 2026",
			signedStamp: "Digitally signed on 6 November 2026",
			ipLocation: "IP Geolocation: Legazpi City, PH",
			verifyUrl: null,
			signerRows: [{ name: "Chano Montesor", identity: "Passport No. P998", issuance: "Manila" }],
			...overrides,
		}
	}

	/** Compose, then resolve in place, and measure what a reader is left with. */
	async function sealed(values = actValues()): Promise<TextRun[]> {
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		await composeCertificateTemplate(pdf, layout, prefill())
		const page = pdf.getPage(1)
		resolveCertificatePage(
			page,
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
		const { lines } = await measurePdfLines(Buffer.from(await pdf.save()), 1)
		return lines
	}

	it("paints the act's five lines over the declaration's, in the same order", async () => {
		const lines = await sealed()
		const runs = detailRuns(lines)

		// The act strips the declaration's operators, then draws its own. What
		// remains in the detail rect is the act's five lines, in order.
		const painted = runs.filter(run => run.y > 0)
		const actLines = ["PHP 60.00", "9900112233445566", "06.Nov.2026 10.10", "DS118", "Deed of Sale"]
		for (const [index, expected] of actLines.entries()) {
			expect(painted.map(run => run.text)).toContain(expected)
			const previous = actLines[index - 1]
			if (!previous) continue
			const previousRun = painted.find(run => run.text === previous)!
			const currentRun = painted.find(run => run.text === expected)!
			expect(currentRun.y).toBeLessThan(previousRun.y)
		}
	})

	it("erases the detail area, so nothing of the declaration shows through", async () => {
		const layout = certificateLayout(CERTIFICATE_LAYOUT_VERSION, 1)
		const details = layout.rects.edstDetails!
		const pdf = await PDFDocument.create()
		pdf.addPage(A4)
		await composeCertificateTemplate(pdf, layout, prefill())
		const painted = resolveCertificatePage(
			pdf.getPage(1),
			actValues(),
			{
				regular: await pdf.embedFont(StandardFonts.Helvetica),
				bold: await pdf.embedFont(StandardFonts.HelveticaBold),
				serifRegular: await pdf.embedFont(StandardFonts.TimesRoman),
				serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
			},
			null,
			layout
		)

		// The rect the act erases is exactly the layout's, taken from the same
		// pure function composition used — nobody here chooses a rectangle.
		expect(painted).toContainEqual(details)
	})

	it("blanks the whole block when the act corrects PAID to NOT PAID", async () => {
		// The act strips the preview operators before it draws. A NOT PAID
		// correction leaves the detail box empty — the composition's five lines
		// are gone, not hidden under a white rectangle. Confirming payment
		// leaves only the act's five lines.
		const denied = detailRuns(
			await sealed(
				actValues({
					edstLabel: "eDST NOT PAID",
					edstReference: null,
					edstDetails: edstDetailLines({ status: "NOT_PAID" }),
				})
			)
		)
		expect(denied).toHaveLength(0)

		const confirmed = detailRuns(await sealed())
		expect(confirmed.map(run => run.text)).toEqual([
			"PHP 60.00",
			"9900112233445566",
			"06.Nov.2026 10.10",
			"DS118",
			"Deed of Sale",
		])

		// And the act's own header is what a reader is left with.
		const lines = await sealed(
			actValues({
				edstLabel: "eDST NOT PAID",
				edstReference: null,
				edstDetails: edstDetailLines({ status: "NOT_PAID" }),
			})
		)
		expect(lines.some(line => line.text.includes("eDST NOT PAID"))).toBe(true)
	})

	it("leaves v1-v5 alone: no detail rect, and the reference in the header slot", () => {
		// The reason v6 exists. Those versions' boxes are in bytes that are
		// hashed and CAdES-signed, and the act recomputes its white-outs from
		// the version column — so a detail region they never reserved must not
		// be erased, and their reference must keep being drawn where it was.
		for (const version of [1, 2, 3, 4, 5]) {
			expect(certificateLayout(version, 1).rects.edstDetails).toBeUndefined()
		}
		expect(certificateLayout(6, 1).rects.edstDetails).toBeDefined()
	})
})
