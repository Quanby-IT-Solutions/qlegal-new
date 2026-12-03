import { deflateSync } from "node:zlib"
import {
	decodePDFRawStream,
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFName,
	PDFRawStream,
	PDFString,
	StandardFonts,
} from "pdf-lib"
import QRCode from "qrcode"

import { loadNotarialAssets } from "./assets.js"
import { NotarialRenderError } from "./errors.js"
import { A4_PAGE_HEIGHT, A4_PAGE_WIDTH } from "./frame-geometry.js"
import { renderNotarialFrame } from "./render-frame.js"
import {
	INK,
	renderJuratPage,
	signerColumnInnerWidth,
	signerRowHeight,
	wrapText,
	type JuratSnapshot,
} from "./render-jurat.js"
import { type RenderedAffiant, type RenderedNotary } from "./render-model.js"
import { MUTED } from "./stamp-verification.js"
import { extractPdfText } from "./testing/pdf-text.js"

const VERIFY_URL = "https://qsign.example.com/verify/QS-7F3KM-9D2BX"
const SC_URL = "https://sc.judiciary.gov.ph/accredited-enp-verification-portals"
const FULL_ID = "P9988776655"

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

function notary(overrides: Partial<RenderedNotary> = {}): RenderedNotary {
	return {
		name: "Simon Simone",
		rollNumber: "29395",
		commissionNumber: "0771-25",
		commissionValidUntil: "2027-10-22",
		ptrNumber: "6034312",
		ptrDate: "2026-10-22",
		ptrPlace: "Legazpi City",
		ibpNumber: "583375",
		ibpDate: "2028-12-30",
		ibpChapter: "Albay",
		enpEmail: "simon@example.com",
		businessAddress: "Notarial Office, Legazpi City",
		mcleComplianceNumber: "VIII-0012345",
		mcleComplianceDate: "2026-10-22",
		ulasCompliance: null,
		defaultMode: "REN",
		sealImagePath: null,
		signatureDataUrl: SIGNATURE,
		...overrides,
	}
}

function signer(index: number, idNumber = FULL_ID): RenderedAffiant {
	return {
		name: `Affiant ${index}`,
		idType: "Passport",
		idNumber,
		idIssuedOn: "2020-01-15",
		idIssuedPlace: "Manila",
	}
}

function snapshot(
	signers: RenderedAffiant[],
	overrides: Partial<JuratSnapshot> = {}
): JuratSnapshot {
	return {
		notary: notary(),
		signers,
		notarizedAt: new Date("2026-10-27T16:30:00.000Z"),
		ipLocation: "Southern Manila District, Metro Manila, Philippines",
		mode: "REN",
		edstStatus: "PAID",
		edstReference: "DST-100",
		enb: { docNo: 42, pageNo: 42, month: 10, seriesYear: 2026 },
		verifyUrl: VERIFY_URL,
		sealImage: SEAL,
		...overrides,
	}
}

async function linkUris(pdf: PDFDocument): Promise<string[]> {
	const uris: string[] = []
	for (const page of pdf.getPages()) {
		const annots = page.node.Annots()
		for (let i = 0; i < (annots?.size() ?? 0); i++) {
			const action = annots!.lookup(i, PDFDict).lookup(PDFName.of("A"), PDFDict)
			const uri = action?.lookup(PDFName.of("URI"), PDFString)
			if (uri) uris.push(uri.decodeText())
		}
	}
	return uris
}

describe("renderJuratPage", () => {
	it("prints the sworn statement, the full ID, the notary block, and the entry boxes", async () => {
		const pdf = await PDFDocument.create()
		const assets = loadNotarialAssets()
		const added = await renderJuratPage(pdf, snapshot([signer(1)]), assets)
		expect(added).toBe(1)
		expect(pdf.getPageCount()).toBe(1)

		const text = extractPdfText(Buffer.from(await pdf.save()))
		const jurat = text.indexOf("JURAT")
		const sworn = text.indexOf("SUBSCRIBED AND SWORN")
		const header = text.indexOf("NAME OF SIGNERS")
		expect(jurat).toBeGreaterThanOrEqual(0)
		expect(sworn).toBeGreaterThan(jurat)
		expect(header).toBeGreaterThan(sworn)
		expect(text).toContain("28th day of October, 2026")
		expect(text).toContain("VALID ID AND NUMBER")
		expect(text).toContain("DATE AND PLACE OF ISSUANCE")
		expect(text).toContain(`Passport No. ${FULL_ID}`)
		expect(text).toContain("15 January 2020 | Manila")
		expect(text).toContain("SIMON SIMONE")
		expect(text).toContain("Roll of Attorneys No. 29395")
		expect(text).toContain("Electronic Notary Public")
		expect(text).toContain("Republic of the Philippines")
		expect(text).toContain("Digitally signed on 28 October 2026 / 00:30:00 (UTC+8:00)")
		expect(text).toContain("IP Geolocation: Southern Manila District, Metro Manila, Philippines")
		expect(text).toContain("Notarial Commission No.")
		expect(text).toContain("Valid until 22 October 2027")
		expect(text).toContain("6034312 | 22 October 2026 | Legazpi City")
		expect(text).toContain("583375 | Dec 30, 2028 | Albay")
		expect(text).toContain("simon@example.com")
		expect(text).toContain("VIII-0012345 | 22 October 2026")
		expect(text).toContain("N/A")
		expect(text).toContain("REN (Remote Electronic Notarization)")
		expect(text).toContain("ENB Document Entry No.")
		expect(text).toContain("Doc No. · Page No. · Month No. · Series Year")
		expect(text).toContain("42 - 42 - 10 - 2026")
		expect(text).toContain("eDST PAID")
		expect(text).toContain("DST-100")
		expect(text).toContain("ENP Document Verification")
		expect(text).toContain("SC Microsite Page showing the ENP Verification Portals")
		expect(await linkUris(pdf)).toContain(SC_URL)
	})

	it("says the geolocation is not available when the snapshot has none", async () => {
		const pdf = await PDFDocument.create()
		await renderJuratPage(pdf, snapshot([signer(1)], { ipLocation: null }), loadNotarialAssets())
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).toContain("IP Geolocation: Not available")
	})

	it("prints the in-person mode and the other eDST labels", async () => {
		const cases = [
			["IEN", "EXEMPT", "IEN (In-person Electronic Notarization)", "eDST EXEMPT"],
			["REN", "NOT_PAID", "REN (Remote Electronic Notarization)", "eDST NOT PAID"],
		] as const
		for (const [mode, edstStatus, modeLabel, edstLabel] of cases) {
			const pdf = await PDFDocument.create()
			await renderJuratPage(
				pdf,
				snapshot([signer(1)], { mode, edstStatus, edstReference: null }),
				loadNotarialAssets()
			)
			const text = extractPdfText(Buffer.from(await pdf.save()))
			expect(text).toContain(modeLabel)
			expect(text).toContain(edstLabel)
		}
	})

	it("wraps a long business address inside the details column", async () => {
		const pdf = await PDFDocument.create()
		const address =
			"Unit 1204, Very Long Notarial Office Building, Legazpi City, Albay, Philippines"
		await renderJuratPage(
			pdf,
			snapshot([signer(1)], { notary: notary({ businessAddress: address }) }),
			loadNotarialAssets()
		)
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text.replace(/\n/g, " ").replace(/ +/g, " ")).toContain(address)
		expect(text).not.toContain("...")
	})

	it("replaces characters StandardFonts cannot encode", async () => {
		const pdf = await PDFDocument.create()
		await renderJuratPage(
			pdf,
			snapshot([signer(1)], {
				notary: notary({ businessAddress: "Office Ω Tower" }),
			}),
			loadNotarialAssets()
		)
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).toContain("Office ? Tower")
		expect(text).not.toContain("Ω")
	})

	it("continues nine signers onto a second page and repeats the header", async () => {
		const pdf = await PDFDocument.create()
		const signers = Array.from({ length: 9 }, (_, index) => signer(index + 1, `ID-${index + 1}`))
		const added = await renderJuratPage(pdf, snapshot(signers), loadNotarialAssets())
		expect(added).toBe(2)
		expect(pdf.getPageCount()).toBe(2)
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text.split("NAME OF SIGNERS").length - 1).toBe(2)
		expect(text).toContain("Affiant 1")
		expect(text).toContain("Affiant 9")
		expect(text).toContain("Passport No. ID-9")
	})

	it("prints a 40-character ID in full and grows the signer row", async () => {
		const id = "P9988776655-EXTRA-LONG-ID-VALUE-12345678"
		expect(id).toHaveLength(40)
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const idText = `Passport No. ${id}`
		const lines = wrapText(idText, font, 8, signerColumnInnerWidth(1))
		expect(lines.join("")).toContain(id)
		expect(lines.join(" ")).toContain("Passport No.")
		expect(lines.length).toBeGreaterThan(1)
		const height = signerRowHeight(lines.length)
		expect(height).toBeGreaterThan(18)

		await renderJuratPage(pdf, snapshot([signer(1, id)]), loadNotarialAssets())
		const saved = await PDFDocument.load(await pdf.save())
		const text = extractPdfText(Buffer.from(await saved.save()))
		expect(text.replace(/\n/g, "")).toContain(id)
		expect(text).toContain("Passport No.")
		expect(text).not.toContain("...")
		const columnWidth = signerColumnInnerWidth(1) + 8
		const row = filledRects(saved, 0).find(
			rect => Math.abs(rect.w - columnWidth) < 0.6 && Math.abs(rect.h - height) < 0.6
		)
		expect(row).toBeDefined()
	})

	it("wraps a long notary name instead of truncating it", async () => {
		const pdf = await PDFDocument.create()
		const name = "Simon Simone of the Very Long Notarial Household"
		await renderJuratPage(
			pdf,
			snapshot([signer(1)], { notary: notary({ name }) }),
			loadNotarialAssets()
		)
		const text = extractPdfText(Buffer.from(await pdf.save())).replace(/\n/g, " ")
		expect(text).toContain(name.toUpperCase())
		expect(text).not.toContain("...")
	})

	it("draws a 90pt verification QR above the SC link that decodes to verifyUrl", async () => {
		const pdf = await PDFDocument.create()
		await renderJuratPage(pdf, snapshot([signer(1)]), loadNotarialAssets())
		const saved = await PDFDocument.load(await pdf.save())
		const qr = verificationQr(saved, 0)
		expect(qr.y).toBeGreaterThanOrEqual(134)
		expect(matchesQr(saved, 0, qr, VERIFY_URL)).toBe(true)
	})

	it("keeps the 90pt QR above the SC link on a 12-row continuation page", async () => {
		const pdf = await PDFDocument.create()
		const signers = Array.from({ length: 20 }, (_, index) => signer(index + 1, `ID-${index + 1}`))
		const added = await renderJuratPage(pdf, snapshot(signers), loadNotarialAssets())
		expect(added).toBe(2)
		const saved = await PDFDocument.load(await pdf.save())
		const text = extractPdfText(Buffer.from(await saved.save()))
		expect(text).toContain("Affiant 9")
		expect(text).toContain("Affiant 20")
		const qr = verificationQr(saved, 1)
		expect(qr.y).toBeGreaterThanOrEqual(134)
		expect(matchesQr(saved, 1, qr, VERIFY_URL)).toBe(true)
	})

	it("rejects a missing, empty, or undecodable notary signature", async () => {
		const assets = loadNotarialAssets()
		for (const signatureDataUrl of [null, "", "   ", "not-a-data-url"]) {
			const pdf = await PDFDocument.create()
			await expect(
				renderJuratPage(
					pdf,
					snapshot([signer(1)], { notary: notary({ signatureDataUrl }) }),
					assets
				)
			).rejects.toBeInstanceOf(NotarialRenderError)
			expect(pdf.getPageCount()).toBe(0)
		}
	})

	it("rethrows a corrupt seal or signature embed as NotarialRenderError", async () => {
		const corrupt = Uint8Array.of(0xff, 0xd8, 0xff, 0x00, 0x11)
		const assets = loadNotarialAssets()
		const sealPdf = await PDFDocument.create()
		await expect(
			renderJuratPage(sealPdf, snapshot([signer(1)], { sealImage: corrupt }), assets)
		).rejects.toThrow(NotarialRenderError)
		await expect(
			renderJuratPage(sealPdf, snapshot([signer(1)], { sealImage: corrupt }), assets)
		).rejects.toThrow(/Seal image could not be embedded/)

		const signaturePdf = await PDFDocument.create()
		const signatureDataUrl = `data:image/jpeg;base64,${Buffer.from(corrupt).toString("base64")}`
		await expect(
			renderJuratPage(
				signaturePdf,
				snapshot([signer(1)], { notary: notary({ signatureDataUrl }) }),
				assets
			)
		).rejects.toThrow(/Notary signature could not be embedded/)
	})

	it.each([1103, 1439])(
		"paginates a %i-character business address without drawing below y=102",
		async length => {
			const pdf = await PDFDocument.create()
			const address = `${"Unit 1204 ".repeat(20)}${"a".repeat(length)}`.slice(0, length)
			expect(address).toHaveLength(length)
			const added = await renderJuratPage(
				pdf,
				snapshot([signer(1), signer(2)], { notary: notary({ businessAddress: address }) }),
				loadNotarialAssets()
			)
			expect(added).toBe(2)
			const saved = await PDFDocument.load(await pdf.save())
			expect(saved.getPageCount()).toBe(added)
			const pages = Array.from({ length: added }, (_, index) => pageShows(saved, index))
			const joined = pages.map(shows => shows.map(show => show.text).join("\n"))
			const last = joined[added - 1] ?? ""
			expect(joined.filter(text => text.includes("ENB Document Entry No."))).toHaveLength(1)
			expect(last).toContain("ENB Document Entry No.")
			expect(joined.filter(text => text.includes("eDST PAID"))).toHaveLength(1)
			expect(last).toContain("eDST PAID")
			expect(joined.filter(text => text.includes("ENP Document Verification"))).toHaveLength(1)
			expect(last).toContain("ENP Document Verification")
			expect(joined.filter(text => text.includes(SC_URL))).toHaveLength(1)
			expect(last).toContain(SC_URL)
			expect(joined.filter(text => text.includes("NOTARY DETAILS")).length).toBeGreaterThan(1)
			expect(last).toContain("NOTARY DETAILS")
			const qrPages = pages
				.map((_, index) => index)
				.filter(index =>
					filledRects(saved, index).some(
						rect => Math.abs(rect.w - 90) < 0.2 && Math.abs(rect.h - 90) < 0.2
					)
				)
			expect(qrPages).toEqual([added - 1])
			for (let index = 0; index < added; index++) {
				expect(saved.getPage(index).getSize()).toEqual({ width: 595, height: 842 })
				for (const show of pages[index] ?? []) {
					expect(show.y).toBeGreaterThanOrEqual(102)
					expect(show.y).toBeLessThanOrEqual(842)
					expect(show.x).toBeGreaterThanOrEqual(0)
					expect(show.x).toBeLessThanOrEqual(595)
				}
				for (const rect of filledRects(saved, index)) {
					expect(rect.y).toBeGreaterThanOrEqual(102)
					expect(rect.y + rect.h).toBeLessThanOrEqual(842)
					expect(rect.x).toBeGreaterThanOrEqual(0)
					expect(rect.x + rect.w).toBeLessThanOrEqual(595.1)
				}
			}
		}
	)

	it("paginates a 44-line business address onto three pages", async () => {
		const address = "a".repeat(1804)
		const pdf = await PDFDocument.create()
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		const valueWidth = (A4_PAGE_WIDTH - 28 - 8 - (28 + 8)) * 0.56 - 130
		expect(wrapText(address, font, 7, valueWidth)).toHaveLength(44)

		const added = await renderJuratPage(
			pdf,
			snapshot([signer(1), signer(2)], { notary: notary({ businessAddress: address }) }),
			loadNotarialAssets()
		)
		expect(added).toBe(3)
		const saved = await PDFDocument.load(await pdf.save())
		const pages = Array.from({ length: added }, (_, index) => pageShows(saved, index))
		const joined = pages.map(shows => shows.map(show => show.text).join("\n"))
		const last = joined[2] ?? ""
		expect(joined.filter(text => text.includes("ENB Document Entry No."))).toEqual([last])
		expect(joined.filter(text => text.includes("eDST PAID"))).toEqual([last])
		expect(joined.filter(text => text.includes("ENP Document Verification"))).toEqual([last])
		expect(joined.filter(text => text.includes(SC_URL))).toEqual([last])
		expect(
			filledRects(saved, 0).some(rect => Math.abs(rect.w - 90) < 0.2 && Math.abs(rect.h - 90) < 0.2)
		).toBe(false)
		expect(
			filledRects(saved, 1).some(rect => Math.abs(rect.w - 90) < 0.2 && Math.abs(rect.h - 90) < 0.2)
		).toBe(false)
		expect(
			filledRects(saved, 2).some(rect => Math.abs(rect.w - 90) < 0.2 && Math.abs(rect.h - 90) < 0.2)
		).toBe(true)
		for (const shows of pages) {
			for (const show of shows) {
				expect(show.y).toBeGreaterThanOrEqual(102)
			}
		}
	})

	it("throws before drawing when a 46-line address cannot fit a continuation page", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT])
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		pdf.getPage(0).drawText("Original page", { x: 72, y: 700, size: 12, font })
		const valueWidth = (A4_PAGE_WIDTH - 28 - 8 - (28 + 8)) * 0.56 - 130
		const address = "a".repeat(1886)
		expect(wrapText(address, font, 7, valueWidth)).toHaveLength(46)
		const before = Buffer.from(await pdf.save())

		await expect(
			renderJuratPage(
				pdf,
				snapshot([signer(1), signer(2)], { notary: notary({ businessAddress: address }) }),
				loadNotarialAssets()
			)
		).rejects.toThrow("Jurat details do not fit")

		expect(pdf.getPageCount()).toBe(1)
		expect(Buffer.from(await pdf.save())).toEqual(before)
	})

	it("throws before drawing when one detail row is taller than a page", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT])
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		pdf.getPage(0).drawText("Original page", { x: 72, y: 700, size: 12, font })
		const contents = pdf.getPage(0).node.Contents()
		await expect(
			renderJuratPage(
				pdf,
				snapshot([signer(1)], { notary: notary({ businessAddress: "W".repeat(8000) }) }),
				loadNotarialAssets()
			)
		).rejects.toThrow("Jurat details do not fit")
		expect(pdf.getPageCount()).toBe(1)
		expect(pdf.getPage(0).node.Contents()).toBe(contents)
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).toContain("Original page")
		expect(text).not.toContain("JURAT")
	})

	it("throws before drawing when the notary name cannot fit a page", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT])
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		pdf.getPage(0).drawText("Original page", { x: 72, y: 700, size: 12, font })
		const before = Buffer.from(await pdf.save())

		await expect(
			renderJuratPage(
				pdf,
				snapshot([signer(1)], { notary: notary({ name: "W".repeat(1000) }) }),
				loadNotarialAssets()
			)
		).rejects.toThrow(new NotarialRenderError("Jurat notary block does not fit"))

		expect(pdf.getPageCount()).toBe(1)
		expect(Buffer.from(await pdf.save())).toEqual(before)
	})

	it("throws before drawing when the roll number cannot fit a page", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT])
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		pdf.getPage(0).drawText("Original page", { x: 72, y: 700, size: 12, font })
		const before = Buffer.from(await pdf.save())

		await expect(
			renderJuratPage(
				pdf,
				snapshot([signer(1)], { notary: notary({ rollNumber: "9".repeat(4000) }) }),
				loadNotarialAssets()
			)
		).rejects.toThrow(new NotarialRenderError("Jurat notary block does not fit"))

		expect(pdf.getPageCount()).toBe(1)
		expect(Buffer.from(await pdf.save())).toEqual(before)
	})

	it("renders a 255-character name and roll number clear of the QR and signature", async () => {
		const name = "N".repeat(255)
		const rollNumber = "9".repeat(255)
		const pdf = await PDFDocument.create()
		const timesBold = await pdf.embedFont(StandardFonts.TimesRomanBold)
		const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
		await renderJuratPage(
			pdf,
			snapshot([signer(1), signer(2)], { notary: notary({ name, rollNumber }) }),
			loadNotarialAssets()
		)
		const saved = await PDFDocument.load(await pdf.save())
		let sawNotaryQr = false
		for (let index = 0; index < saved.getPageCount(); index++) {
			const shows = pageShows(saved, index)
			const qr = filledRects(saved, index).find(
				rect => Math.abs(rect.w - 46) < 0.2 && Math.abs(rect.h - 46) < 0.2
			)
			const signature = qr ? { x: qr.x + 46 + 10, y: qr.y + 24, w: 90, h: 28 } : null
			if (qr) sawNotaryQr = true
			for (const show of shows) {
				expect(show.y).toBeGreaterThanOrEqual(102)
				const font = show.size === 9 ? timesBold : helvetica
				const width = font.widthOfTextAtSize(show.text, show.size || 8)
				const box = { x: show.x, y: show.y, w: width, h: show.size || 8 }
				expect(box.x + box.w).toBeLessThanOrEqual(A4_PAGE_WIDTH)
				if (qr && signature) {
					expect(intersects(box, qr)).toBe(false)
					expect(intersects(box, signature)).toBe(false)
				}
			}
		}
		expect(sawNotaryQr).toBe(true)
		const text = extractPdfText(Buffer.from(await saved.save())).replace(/\s/g, "")
		expect(text).toContain(name.toUpperCase())
		expect(text).toContain(rollNumber)
	})

	it("keeps a capped notary block clear of the QR, the signature, and the page edge", async () => {
		const longName = "Wellington ".repeat(8).trim()
		const capped = {
			rollNumber: "1".repeat(16),
			commissionNumber: "C".repeat(64),
			ptrNumber: "P".repeat(64),
			ptrPlace: "L".repeat(120),
			ibpNumber: "I".repeat(64),
			ibpChapter: "A".repeat(120),
			enpEmail: `${"e".repeat(20)}@example.com`,
			businessAddress: "B".repeat(300),
			mcleComplianceNumber: "M".repeat(64),
			ulasCompliance: "U".repeat(120),
			name: longName,
		}
		for (const rollNumber of ["1".repeat(16), "9".repeat(64)]) {
			const pdf = await PDFDocument.create()
			const timesBold = await pdf.embedFont(StandardFonts.TimesRomanBold)
			const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
			await renderJuratPage(
				pdf,
				snapshot([signer(1), signer(2)], {
					notary: notary({ ...capped, rollNumber }),
				}),
				loadNotarialAssets()
			)
			const saved = await PDFDocument.load(await pdf.save())
			let sawNotaryQr = false
			for (let index = 0; index < saved.getPageCount(); index++) {
				const shows = pageShows(saved, index)
				const qr = filledRects(saved, index).find(
					rect => Math.abs(rect.w - 46) < 0.2 && Math.abs(rect.h - 46) < 0.2
				)
				const signature = qr ? { x: qr.x + 46 + 10, y: qr.y + 24, w: 90, h: 28 } : null
				if (qr) sawNotaryQr = true
				for (const show of shows) {
					expect(show.y).toBeGreaterThanOrEqual(102)
					const font = show.size === 9 ? timesBold : helvetica
					const width = font.widthOfTextAtSize(show.text, show.size || 8)
					const box = { x: show.x, y: show.y, w: width, h: show.size || 8 }
					expect(box.x + box.w).toBeLessThanOrEqual(A4_PAGE_WIDTH)
					if (qr && signature) {
						expect(intersects(box, qr)).toBe(false)
						expect(intersects(box, signature)).toBe(false)
					}
				}
			}
			expect(sawNotaryQr).toBe(true)
			const text = extractPdfText(Buffer.from(await saved.save())).replace(/\n/g, " ")
			expect(text).toContain(longName.toUpperCase())
			expect(text).toContain("Roll of Attorneys No.")
			expect(text.replace(/\s/g, "")).toContain(rollNumber)
		}
	})

	it("paints detail labels in MUTED and values in INK", async () => {
		const pdf = await PDFDocument.create()
		await renderJuratPage(pdf, snapshot([signer(1)]), loadNotarialAssets())
		const saved = await PDFDocument.load(await pdf.save())
		const shows = pageShows(saved, 0)
		const label = shows.find(show => show.text.includes("Notarial Commission No."))
		const value = shows.find(show => show.text.includes("0771-25"))
		expect(label?.fill).toEqual([MUTED.red, MUTED.green, MUTED.blue])
		expect(value?.fill).toEqual([INK.red, INK.green, INK.blue])
		expect(label?.fill).not.toEqual(value?.fill)
	})

	it("applies the notarial frame after the jurat so every page is numbered", async () => {
		const pdf = await PDFDocument.create()
		pdf.addPage([A4_PAGE_WIDTH, A4_PAGE_HEIGHT])
		const font = await pdf.embedFont(StandardFonts.Helvetica)
		pdf.getPage(0).drawText("Original page", { x: 72, y: 700, size: 12, font })
		const added = await renderJuratPage(pdf, snapshot([signer(1)]), loadNotarialAssets())
		expect(added).toBe(1)
		await renderNotarialFrame(pdf, {
			notary: { name: "Simon Simone", rollNumber: "29395" },
			sealImage: SEAL,
			verifyUrl: VERIFY_URL,
			totalPages: pdf.getPageCount(),
		})
		const text = extractPdfText(Buffer.from(await pdf.save()))
		expect(text).toContain("Page 1 of 2")
		expect(text).toContain("Page 2 of 2")
		expect(text).toContain("JURAT")
		expect(text).toContain("Roll of Attorneys No. 29395")
		expect(text).toContain(`Passport No. ${FULL_ID}`)
	})
})

type Show = {
	text: string
	x: number
	y: number
	size: number
	fill: [number, number, number] | null
}
type Rect = { x: number; y: number; w: number; h: number }

function pageShows(pdf: PDFDocument, pageIndex: number): Show[] {
	const shows: Show[] = []
	for (const content of pageStreams(pdf, pageIndex)) {
		const tokens =
			content.match(/[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)|<[0-9A-Fa-f\s]+>|[A-Za-z*]+/g) ?? []
		let fill: [number, number, number] | null = null
		let x = 0
		let y = 0
		let size = 0
		const nums: number[] = []
		for (const token of tokens) {
			if (token.startsWith("<")) {
				const text = Buffer.from(token.slice(1, -1).replace(/\s+/g, ""), "hex").toString("latin1")
				shows.push({ text, x, y, size, fill })
				nums.length = 0
				continue
			}
			if (/^[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)$/.test(token)) {
				nums.push(Number(token))
				continue
			}
			if (token === "rg" && nums.length >= 3) {
				fill = [nums[nums.length - 3]!, nums[nums.length - 2]!, nums[nums.length - 1]!]
			} else if (token === "Tf" && nums.length >= 1) {
				size = nums[nums.length - 1]!
			} else if (token === "Tm" && nums.length >= 2) {
				x = nums[nums.length - 2]!
				y = nums[nums.length - 1]!
			}
			nums.length = 0
		}
	}
	return shows
}

function pageStreams(pdf: PDFDocument, pageIndex: number): string[] {
	const contents = pdf.getPage(pageIndex).node.Contents()
	if (!contents) return []
	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	const streams: string[] = []
	for (const ref of refs) {
		const stream = pdf.context.lookup(ref)
		if (!(stream instanceof PDFRawStream)) continue
		streams.push(Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"))
	}
	return streams
}

type Matrix = [number, number, number, number, number, number]

function intersects(
	a: { x: number; y: number; w: number; h: number },
	b: { x: number; y: number; w: number; h: number }
): boolean {
	return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function verificationQr(pdf: PDFDocument, pageIndex: number): Rect {
	const qr = filledRects(pdf, pageIndex).find(
		rect => Math.abs(rect.w - 90) < 0.2 && Math.abs(rect.h - 90) < 0.2
	)
	if (!qr) throw new Error("verification QR square was not drawn")
	return qr
}

function matchesQr(pdf: PDFDocument, pageIndex: number, qr: Rect, url: string): boolean {
	const expected = QRCode.create(url, { errorCorrectionLevel: "M" })
	const quiet = 2
	const moduleSize = qr.w / (expected.modules.size + quiet * 2)
	const rects = filledRects(pdf, pageIndex).filter(rect => rect.w < qr.w / 2 && rect.h < qr.h / 2)
	for (let row = 0; row < expected.modules.size; row++) {
		for (let column = 0; column < expected.modules.size; column++) {
			const cx = qr.x + (column + quiet + 0.5) * moduleSize
			const cy = qr.y + qr.h - (row + quiet + 0.5) * moduleSize
			const dark = rects.some(
				rect => cx >= rect.x && cx <= rect.x + rect.w && cy >= rect.y && cy <= rect.y + rect.h
			)
			if (dark !== Boolean(expected.modules.get(row, column))) return false
		}
	}
	return true
}

function filledRects(pdf: PDFDocument, pageIndex: number): Rect[] {
	const contents = pdf.getPage(pageIndex).node.Contents()
	if (!contents) return []
	const refs = contents instanceof PDFArray ? contents.asArray() : [contents]
	const rects: Rect[] = []
	for (const ref of refs) {
		const stream = pdf.context.lookup(ref)
		if (!(stream instanceof PDFRawStream)) continue
		rects.push(
			...rectsInStream(Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"))
		)
	}
	return rects
}

function rectsInStream(content: string): Rect[] {
	const tokens = content.match(/[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)|[A-Za-z*]+/g) ?? []
	const rects: Rect[] = []
	const stack: Matrix[] = [[1, 0, 0, 1, 0, 0]]
	let ctm: Matrix = [1, 0, 0, 1, 0, 0]
	const nums: number[] = []
	let path: Array<[number, number]> = []
	let cursor: [number, number] = [0, 0]
	const closeSubpath = () => {
		if (path.length === 4) {
			const xs = path.map(point => point[0])
			const ys = path.map(point => point[1])
			rects.push({
				x: Math.min(...xs),
				y: Math.min(...ys),
				w: Math.max(...xs) - Math.min(...xs),
				h: Math.max(...ys) - Math.min(...ys),
			})
		}
		path = []
	}
	const paint = closeSubpath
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
		} else if (token === "m" && nums.length >= 2) {
			// A QR is one fill holding many rectangle subpaths: close the last one.
			closeSubpath()
			cursor = apply(ctm, nums[nums.length - 2]!, nums[nums.length - 1]!)
			path = [cursor]
		} else if (token === "l" && nums.length >= 2) {
			cursor = apply(ctm, nums[nums.length - 2]!, nums[nums.length - 1]!)
			path.push(cursor)
		} else if (token === "n") {
			// A clip, not ink: drop the path so the next `m` does not report it.
			path = []
		} else if (
			token === "f" ||
			token === "f*" ||
			token === "S" ||
			token === "s" ||
			token === "B" ||
			token === "b"
		)
			paint()
		nums.length = 0
	}
	return rects
}

function multiply(current: Matrix, operand: Matrix): Matrix {
	const [a, b, c, d, e, f] = current
	const [A, B, C, D, E, F] = operand
	return [
		A * a + B * c,
		A * b + B * d,
		C * a + D * c,
		C * b + D * d,
		E * a + F * c + e,
		E * b + F * d + f,
	]
}

function apply(m: Matrix, x: number, y: number): [number, number] {
	return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
}
