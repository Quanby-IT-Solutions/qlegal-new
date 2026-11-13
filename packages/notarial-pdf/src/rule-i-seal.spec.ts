import jsQR from "jsqr"
import { PDFDocument, StandardFonts } from "pdf-lib"

import { type NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import {
	CERTIFICATE_LAYOUT_VERSIONS,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	CERTIFICATE_V4,
	certificateLayout,
	type Rect,
} from "./certificate-layout.js"
import { NotarialRenderError } from "./errors.js"
import { renderNotarialFrame } from "./render-frame.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import {
	drawRuleIElectronicSeal,
	layoutRuleISealName,
	planRuleISeal,
	RULE_I_SEAL_FONT_PT,
	RULE_I_SEAL_HEIGHT_PT,
	RULE_I_SEAL_MIN_FONT_PT,
	RULE_I_SEAL_MIN_PAGE_HEIGHT_PT,
	RULE_I_SEAL_MIN_PAGE_WIDTH_PT,
	RULE_I_SEAL_WIDTH_PT,
	ruleIPageSealBox,
	ruleISealFont,
	ruleISealQrText,
} from "./rule-i-seal.js"
import { measurePdfLines, type StyleRect, type TextRun } from "./testing/pdf-style.js"

/** 1×1 PNG. The seal image is not part of the Rule I box. */
const SEAL = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		"base64"
	)
)

const NAME = "Elena Cruz Santos"
const ROLL = "ENP-88421"
const VERIFY = "https://notario.example/verify/QS-HOST-14"

function hostInput(fullName = NAME): NotarialRenderInput {
	return {
		enp: {
			fullName,
			rollNumber: ROLL,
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
		edst: { status: "PAID", reference: "BIR-REF-7781", amount: "PHP 250.00" },
		affiants: [
			{
				fullName: "Pedro Alvarez",
				competentEvidence: {
					idType: "Driver's License",
					idNumber: "DL-100",
					issuedOn: "2020-01-15",
					issuedPlace: "Cebu City",
				},
			},
		],
		actType: "ACKNOWLEDGMENT",
		verifyUrl: VERIFY,
		qrPayload: VERIFY,
		sealImage: SEAL,
		notarizedAt: new Date("2026-06-01T00:00:00.000Z"),
		mode: "REN",
	}
}

function sealRect(rects: StyleRect[]): StyleRect {
	const found = rects.find(
		rect =>
			Math.abs(rect.width - RULE_I_SEAL_WIDTH_PT) <= 2 &&
			Math.abs(rect.height - RULE_I_SEAL_HEIGHT_PT) <= 2
	)
	if (!found) throw new Error("Rule I seal box was not painted")
	return found
}

function within(actual: number, expected: number, tolerance = 2): void {
	expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance)
}

/** Rasterise the seal's filled modules and decode the QR. */
function decodeSealQr(rects: StyleRect[], box: Rect): string {
	const scale = 8
	const width = Math.ceil(box.width * scale)
	const height = Math.ceil(box.height * scale)
	const data = new Uint8ClampedArray(width * height * 4)
	data.fill(255)
	for (const rect of rects) {
		if (!rect.filled || rect.grey > 0.4) continue
		if (rect.width > 20 || rect.height > 20) continue
		const x0 = Math.floor((rect.x - box.x) * scale)
		const y0 = Math.floor((box.y + box.height - (rect.y + rect.height)) * scale)
		const rw = Math.max(1, Math.ceil(rect.width * scale))
		const rh = Math.max(1, Math.ceil(rect.height * scale))
		for (let yy = 0; yy < rh; yy++) {
			for (let xx = 0; xx < rw; xx++) {
				const px = x0 + xx
				const py = y0 + yy
				if (px < 0 || py < 0 || px >= width || py >= height) continue
				const index = (py * width + px) * 4
				data[index] = 0
				data[index + 1] = 0
				data[index + 2] = 0
				data[index + 3] = 255
			}
		}
	}
	const decoded = jsQR(data, width, height, { inversionAttempts: "attemptBoth" })
	if (!decoded) throw new Error("QR in the Rule I seal did not decode")
	return decoded.data
}

function runsInside(
	runs: TextRun[],
	box: Rect,
	font: { widthOfTextAtSize(text: string, size: number): number }
) {
	for (const run of runs) {
		expect(run.size).toBeGreaterThanOrEqual(RULE_I_SEAL_MIN_FONT_PT - 0.01)
		expect(run.x).toBeGreaterThanOrEqual(box.x - 0.5)
		expect(run.x + font.widthOfTextAtSize(run.text, run.size)).toBeLessThanOrEqual(
			box.x + box.width + 0.5
		)
		expect(run.y).toBeGreaterThanOrEqual(box.y - 0.5)
		expect(run.y + run.size).toBeLessThanOrEqual(box.y + box.height + 1)
	}
}

describe("Rule I §4(h) electronic seal", () => {
	it("paints the ENP name, roll, both literals, and a Times 12 pt face on the certificate and the per-page card", async () => {
		const certificate = await renderNotarialCertificate(hostInput(), { layoutVersion: 10 })
		const framed = await PDFDocument.create()
		framed.addPage([595, 842])
		await renderNotarialFrame(framed, {
			notary: { name: NAME, rollNumber: ROLL },
			sealImage: SEAL,
			verifyUrl: VERIFY,
			totalPages: 1,
			layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
		})
		const frameBytes = await framed.save()

		const certificateLines = (await measurePdfLines(certificate)).lines
		const frameLines = (await measurePdfLines(frameBytes)).lines
		for (const lines of [certificateLines, frameLines]) {
			const flat = lines
				.map(line => line.text)
				.join(" ")
				.replace(/\s+/g, " ")
			expect(flat).toContain(ROLL)
			expect(flat).toContain("Republic of the Philippines")
			expect(flat).toContain("Electronic Notary Public")
			for (const literal of ["Republic of the Philippines", "Electronic Notary Public"]) {
				const run = lines.find(line => line.text === literal)
				expect(run, literal).toBeDefined()
				expect(run!.font).toContain("Times")
				expect(run!.size).toBeCloseTo(RULE_I_SEAL_FONT_PT, 1)
			}
		}
		const certificateFlat = certificateLines
			.map(line => line.text)
			.join(" ")
			.replace(/\s+/g, " ")
		expect(certificateFlat).toContain(NAME.toUpperCase())

		// The per-page card prints the name as the host supplied it.
		const cardName = frameLines.find(line => line.text === NAME)
		expect(cardName).toBeDefined()
		expect(cardName!.font).toContain("Times")
		expect(cardName!.size).toBeCloseTo(RULE_I_SEAL_FONT_PT, 1)
	})

	it("measures 3.0 in × 1.5 in on the per-page card and on the certificate page", async () => {
		const certificate = await renderNotarialCertificate(hostInput(), { layoutVersion: 10 })
		const framed = await PDFDocument.create()
		framed.addPage([595, 842])
		await renderNotarialFrame(framed, {
			notary: { name: NAME, rollNumber: ROLL },
			sealImage: SEAL,
			verifyUrl: VERIFY,
			totalPages: 1,
			layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
		})

		const certificateBox = sealRect((await measurePdfLines(certificate)).rects)
		const frameBox = sealRect((await measurePdfLines(await framed.save())).rects)
		const expectedCard = ruleIPageSealBox(595)
		for (const box of [certificateBox, frameBox]) {
			within(box.width, RULE_I_SEAL_WIDTH_PT)
			within(box.height, RULE_I_SEAL_HEIGHT_PT)
			expect(box.width / 72).toBeCloseTo(3, 1)
			expect(box.height / 72).toBeCloseTo(1.5, 1)
		}
		within(frameBox.x, expectedCard.x, 0.5)
		within(frameBox.y, expectedCard.y, 0.5)

		const layout = certificateLayout(CERTIFICATE_RULE_I_LAYOUT_VERSION, 1, "ACKNOWLEDGMENT")
		expect(layout.electronicSeal).toEqual({
			x: layout.rects.notarySeal.x,
			y: layout.bounds.notaryTop - RULE_I_SEAL_HEIGHT_PT,
			width: RULE_I_SEAL_WIDTH_PT,
			height: RULE_I_SEAL_HEIGHT_PT,
		})
		within(certificateBox.width, layout.electronicSeal!.width, 0.5)
		within(certificateBox.height, layout.electronicSeal!.height, 0.5)
	})

	it("encodes the host's name, roll, and verification URL in the QR", async () => {
		const expected = ruleISealQrText({ fullName: NAME, rollNumber: ROLL, verification: VERIFY })
		const certificate = await renderNotarialCertificate(hostInput(), { layoutVersion: 10 })
		const framed = await PDFDocument.create()
		framed.addPage([595, 842])
		await renderNotarialFrame(framed, {
			notary: { name: NAME, rollNumber: ROLL },
			sealImage: SEAL,
			verifyUrl: VERIFY,
			totalPages: 1,
			layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
		})
		const frameBytes = await framed.save()

		for (const bytes of [certificate, frameBytes]) {
			const { rects } = await measurePdfLines(bytes)
			const decoded = decodeSealQr(rects, sealRect(rects))
			expect(decoded).toBe(expected)
			expect(decoded).toContain(NAME)
			expect(decoded).toContain(ROLL)
			expect(decoded).toContain(VERIFY)
		}
	})

	it("shrinks and wraps a long name down to the documented minimum and keeps it inside the box", async () => {
		const longName = "Maria Cecilia Magdalena Santos Villanueva Aguilar de la Cruz"
		const midName = "Maria Cecilia Magdalena Santos"
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.TimesRoman)
		const page = pdf.addPage([595, 842])
		const box = ruleIPageSealBox(595)
		const column = box.width - 6 - 6 - 60 - 6

		const mid = layoutRuleISealName(midName, font, column)
		expect(mid.size).toBeLessThan(RULE_I_SEAL_FONT_PT)
		expect(mid.size).toBeGreaterThanOrEqual(RULE_I_SEAL_MIN_FONT_PT)
		expect(mid.lines).toEqual([midName])

		const shrunk = layoutRuleISealName(longName, font, column)
		expect(shrunk.size).toBe(RULE_I_SEAL_MIN_FONT_PT)
		expect(shrunk.lines.length).toBeGreaterThan(1)

		drawRuleIElectronicSeal(page, font, box, {
			fullName: longName,
			rollNumber: ROLL,
			verification: VERIFY,
		})
		const { lines, rects } = await measurePdfLines(await pdf.save())
		const painted = sealRect(rects)
		runsInside(lines, painted, font)
		const nameRuns = lines.filter(
			line => longName.includes(line.text) && !line.text.includes("Roll")
		)
		expect(nameRuns.length).toBeGreaterThan(1)
		for (const run of nameRuns) {
			expect(run.size).toBeCloseTo(RULE_I_SEAL_MIN_FONT_PT, 1)
			expect(run.font).toContain("Times")
		}
		const flat = lines
			.map(line => line.text)
			.join(" ")
			.replace(/\s+/g, " ")
		expect(flat).toContain("Republic of the Philippines")
		expect(flat).toContain("Electronic Notary Public")
		expect(flat).toContain(ROLL)

		const framed = await PDFDocument.create()
		framed.addPage([595, 842])
		await renderNotarialFrame(framed, {
			notary: { name: longName, rollNumber: ROLL },
			sealImage: SEAL,
			verifyUrl: VERIFY,
			totalPages: 1,
			layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
		})
		const frameMeasure = await measurePdfLines(await framed.save())
		const frameFont = font
		const cardRuns = frameMeasure.lines.filter(line => longName.includes(line.text))
		expect(cardRuns.length).toBeGreaterThan(1)
		runsInside(cardRuns, sealRect(frameMeasure.rects), frameFont)
		for (const run of cardRuns)
			expect(run.size).toBeGreaterThanOrEqual(RULE_I_SEAL_MIN_FONT_PT - 0.01)
	})

	function exactName(length: number, tail = "AGUILAR ISABELA"): string {
		const word = "MARIA "
		let head = ""
		const room = length - tail.length - 1
		while (head.length + word.length <= room) head += word
		head += "N".repeat(Math.max(0, room - head.length))
		return `${head} ${tail}`
	}

	async function frameName(name: string, page: [number, number] = [595, 842]) {
		const pdf = await PDFDocument.create()
		pdf.addPage(page)
		await renderNotarialFrame(pdf, {
			notary: { name, rollNumber: ROLL },
			sealImage: SEAL,
			verifyUrl: VERIFY,
			totalPages: 1,
			layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
		})
		return pdf.save()
	}

	function textInside(
		lines: TextRun[],
		box: { x: number; y: number; width: number; height: number }
	) {
		return lines
			.filter(
				line =>
					line.x >= box.x - 0.5 &&
					line.x <= box.x + box.width + 0.5 &&
					line.y >= box.y - 0.5 &&
					line.y + line.size <= box.y + box.height + 1
			)
			.map(line => line.text)
			.join(" ")
			.replace(/\s+/g, " ")
	}

	it.each([
		["140 characters", exactName(140)],
		["300 characters", exactName(300)],
		["a 200-character word", "W".repeat(200)],
	])(
		"%s is printed in full on both surfaces or both refuse before any bytes",
		async (_label, name) => {
			const create = vi.spyOn(PDFDocument, "create")
			let frameError: unknown
			let certificateError: unknown
			let frameBytes: Uint8Array | undefined
			let certificateBytes: Uint8Array | undefined
			try {
				frameBytes = await frameName(name)
			} catch (error) {
				frameError = error
			}
			const createdBeforeCertificate = create.mock.calls.length
			try {
				certificateBytes = await renderNotarialCertificate(hostInput(name))
			} catch (error) {
				certificateError = error
			}

			const refused = frameError !== undefined || certificateError !== undefined
			if (refused) {
				expect(frameError).toBeInstanceOf(NotarialRenderError)
				expect(certificateError).toBeInstanceOf(NotarialRenderError)
				expect((frameError as NotarialRenderError).code).toBe("SEAL_NAME_TOO_LONG")
				expect((certificateError as NotarialRenderError).code).toBe("SEAL_NAME_TOO_LONG")
				expect(create.mock.calls.length).toBe(createdBeforeCertificate)
				create.mockRestore()
				return
			}

			for (const bytes of [frameBytes!, certificateBytes!]) {
				const { lines, rects } = await measurePdfLines(bytes)
				const inside = textInside(lines, sealRect(rects))
				expect(inside.replace(/\s+/g, "")).toContain(name.replace(/\s+/g, ""))
			}
			create.mockRestore()
		}
	)

	it("fits 125 characters of a spaced name and 114 capital M, and refuses the next character", () => {
		const font = ruleISealFont()
		const spaced = (length: number) => exactName(length)
		expect(() =>
			planRuleISeal(
				{ fullName: spaced(125), rollNumber: ROLL, verification: "", displayName: spaced(125) },
				font
			)
		).not.toThrow()
		expect(() =>
			planRuleISeal(
				{ fullName: spaced(126), rollNumber: ROLL, verification: "", displayName: spaced(126) },
				font
			)
		).toThrow(expect.objectContaining({ code: "SEAL_NAME_TOO_LONG" }))
		expect(() =>
			planRuleISeal(
				{
					fullName: "M".repeat(114),
					rollNumber: "1",
					verification: "",
					displayName: "M".repeat(114),
				},
				font
			)
		).not.toThrow()
		expect(() =>
			planRuleISeal(
				{
					fullName: "M".repeat(115),
					rollNumber: "1",
					verification: "",
					displayName: "M".repeat(115),
				},
				font
			)
		).toThrow(expect.objectContaining({ code: "SEAL_NAME_TOO_LONG" }))
	})

	it("refuses a 200 by 280 pt page before drawing, and keeps the seal on the smallest page that holds it", async () => {
		const tooSmall = await PDFDocument.create()
		tooSmall.addPage([200, 280])
		await expect(
			renderNotarialFrame(tooSmall, {
				notary: { name: NAME, rollNumber: ROLL },
				sealImage: SEAL,
				verifyUrl: VERIFY,
				totalPages: 1,
				layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
			})
		).rejects.toMatchObject({ name: "NotarialRenderError", code: "SEAL_PAGE_TOO_SMALL" })
		const untouched = await measurePdfLines(await tooSmall.save())
		expect(untouched.rects.some(rect => rect.width > 200)).toBe(false)

		const fitted = await frameName(NAME, [
			RULE_I_SEAL_MIN_PAGE_WIDTH_PT,
			RULE_I_SEAL_MIN_PAGE_HEIGHT_PT,
		])
		const { rects } = await measurePdfLines(fitted)
		const box = sealRect(rects)
		expect(box.x).toBeGreaterThanOrEqual(0)
		expect(box.y).toBeGreaterThanOrEqual(0)
		expect(box.x + box.width).toBeLessThanOrEqual(RULE_I_SEAL_MIN_PAGE_WIDTH_PT + 0.5)
		expect(box.y + box.height).toBeLessThanOrEqual(RULE_I_SEAL_MIN_PAGE_HEIGHT_PT + 0.5)
		within(box.width, RULE_I_SEAL_WIDTH_PT)
		within(box.height, RULE_I_SEAL_HEIGHT_PT)
	})

	it("keeps the Rule I card off the commission table and the signature slot", () => {
		const clauses = [
			"JURAT",
			"ACKNOWLEDGMENT",
			"ACKNOWLEDGMENT_LAND",
			"OATH_AFFIRMATION",
			"SIGNATURE_WITNESSING",
			"COPY_CERTIFICATION",
		] as const
		const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
			a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
		for (const version of [9, CERTIFICATE_RULE_I_LAYOUT_VERSION]) {
			for (const count of [1, 2, 3, 4, 5, 6]) {
				for (const clause of clauses) {
					const layout = certificateLayout(version, count, clause)
					const seal = layout.electronicSeal!
					const rows = layout.rects.notaryDetailRows
					const tableBottom = Math.min(...rows.map(row => row.y))
					const commission = {
						x: layout.bounds.left,
						y: tableBottom,
						width: layout.bounds.contentWidth * 0.54,
						height: layout.bounds.detailsTop - tableBottom,
					}
					expect(overlaps(seal, layout.rects.signature)).toBe(false)
					expect(overlaps(seal, commission)).toBe(false)
					expect(layout.bounds.notaryTop - seal.y).toBe(RULE_I_SEAL_HEIGHT_PT)
					expect(seal.y).toBeGreaterThanOrEqual(layout.bounds.detailsTop)
					expect(seal.x + seal.width).toBeLessThanOrEqual(layout.rects.signature.x)
				}
			}
		}
	})

	it("keeps a v9 signature slot on the geometry that slot was stored with", () => {
		const overflow = RULE_I_SEAL_HEIGHT_PT - CERTIFICATE_V4.notaryCardHeight
		for (const count of [1, 3, 6]) {
			for (const clause of ["JURAT", "ACKNOWLEDGMENT"] as const) {
				const prior = certificateLayout(clause === "JURAT" ? 6 : 8, count, clause)
				const v9 = certificateLayout(9, count, clause)
				const v10 = certificateLayout(10, count, clause)
				expect(v9.rects.signature).toEqual(prior.rects.signature)
				expect(v9.rects.signedStamp).toEqual(prior.rects.signedStamp)
				expect(v9.rects.ipLocation).toEqual(prior.rects.ipLocation)
				expect(v10.rects.signature.y).toBe(v9.rects.signature.y - overflow)
				expect(v10.rects.signedStamp.y).toBe(v9.rects.signedStamp.y - overflow)
				expect(v10.rects.ipLocation.y).toBe(v9.rects.ipLocation.y - overflow)
				expect(v10.rects.signature.x).toBe(v9.rects.signature.x)
				expect(v10.rects.signature.width).toBe(v9.rects.signature.width)
				expect(v10.rects.signature.height).toBe(v9.rects.signature.height)
			}
		}
	})

	it("draws an old v9 certificate's stamp on the unshifted line", async () => {
		const input = hostInput()
		const overflow = RULE_I_SEAL_HEIGHT_PT - CERTIFICATE_V4.notaryCardHeight
		const [oldBytes, nextBytes] = await Promise.all([
			renderNotarialCertificate(input, { layoutVersion: 9 }),
			renderNotarialCertificate(input, { layoutVersion: 10 }),
		])
		const oldLine = (await measurePdfLines(oldBytes)).lines.find(line =>
			line.text.includes("Digitally signed on")
		)
		const nextLine = (await measurePdfLines(nextBytes)).lines.find(line =>
			line.text.includes("Digitally signed on")
		)
		expect(oldLine).toBeDefined()
		expect(nextLine).toBeDefined()
		expect(oldLine!.y - nextLine!.y).toBeCloseTo(overflow, 0)
	})

	it("leaves v1–v8 without a Rule I seal so those layouts stay the ones already sealed", () => {
		for (const version of CERTIFICATE_LAYOUT_VERSIONS) {
			if (version >= 9) continue
			expect(certificateLayout(version).electronicSeal).toBeUndefined()
		}
		for (const count of [1, 2, 3, 4, 5, 6]) {
			for (const clause of ["JURAT", "ACKNOWLEDGMENT"] as const) {
				const layout = certificateLayout(9, count, clause)
				const seal = layout.electronicSeal!
				expect(seal.width).toBe(RULE_I_SEAL_WIDTH_PT)
				expect(seal.height).toBe(RULE_I_SEAL_HEIGHT_PT)
				expect(seal.y).toBeGreaterThanOrEqual(layout.bounds.scLinkTop)
				expect(seal.x).toBeGreaterThanOrEqual(layout.bounds.left)
				expect(seal.x + seal.width).toBeLessThanOrEqual(layout.bounds.right)
				expect(seal.x + seal.width).toBeLessThanOrEqual(layout.rects.signature.x)
			}
		}
	})
})
