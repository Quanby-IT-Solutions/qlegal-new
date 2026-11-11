import { PDFDocument } from "pdf-lib"

import { type NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import { NotarialRenderError } from "./errors.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import { measurePdfLines } from "./testing/pdf-style.js"
import { extractPdfText } from "./testing/pdf-text.js"

/** 1×1 PNG. Enough for the seal embed; the text under test is not the image. */
const SEAL = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		"base64"
	)
)

function hostInput(overrides: Partial<NotarialRenderInput> = {}): NotarialRenderInput {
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
		enb: {
			docNo: 14,
			pageNo: 2,
			book: "IX",
			series: "MMXXVI",
			display: "Doc 14 / Page 2 / Book IX / Series MMXXVI",
		},
		edst: {
			status: "PAID",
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
			{
				fullName: "Rosa Villanueva",
				competentEvidence: {
					idType: "UMID",
					idNumber: "UM-200",
					issuedOn: "2018-07-12",
					issuedPlace: "Davao",
				},
			},
		],
		actType: "ACKNOWLEDGMENT",
		clauseText: {
			acknowledgment:
				"HOST CLAUSE: the parties acknowledged this instrument before the commissioned officer.",
		},
		verifyUrl: "https://verify.notario.example/act",
		qrPayload: "https://verify.notario.example/act/ENB-14",
		sealImage: SEAL,
		notarizedAt: new Date("2026-04-15T02:00:00Z"),
		ipLocation: "Cebu City",
		mode: "IEN",
		...overrides,
	}
}

type DrawnLine = { x: number; y: number; text: string }

/**
 * The jurat paints the date into the sentence blank after the chrome run, so
 * a left-to-right join reads "this ," and then the date. Compare baselines
 * instead: the date shares the sworn line, and the closing "on this" line.
 */
function expectActDate(lines: DrawnLine[], sworn: string, signed: string, act: string): void {
	const signedLine = lines.find(line => line.text.includes("Digitally signed on"))
	expect(signedLine?.text).toContain(signed)
	const dates = lines.filter(line => line.text.includes(sworn))
	expect(dates.length).toBeGreaterThan(0)
	for (const date of dates) {
		expect(date.text.trim()).toBe(sworn)
		expect(date.y).toBeGreaterThan(signedLine?.y ?? 0)
	}
	if (act === "JURAT") {
		const lead = lines.find(line => line.text.includes("electronic means this"))
		expect(lead).toBeTruthy()
		expect(Math.abs((lead?.y ?? 0) - (dates[0]?.y ?? 0))).toBeLessThanOrEqual(2)
		expect(dates[0]?.x ?? 0).toBeGreaterThan(lead?.x ?? 0)
		return
	}
	expect(dates).toHaveLength(2)
	const closing = lines.find(line => line.text.includes("on this "))
	expect(closing).toBeTruthy()
	const closingDate = dates.find(date => Math.abs(date.y - (closing?.y ?? 0)) <= 1)
	expect(closingDate).toBeTruthy()
	expect(closingDate?.x ?? 0).toBeGreaterThan(closing?.x ?? 0)
	expect(`${closing?.text ?? ""}${closingDate?.text ?? ""}`.replace(/\s+/g, " ")).toContain(
		`on this ${sworn}`
	)
	const openingDate = dates.find(date => date !== closingDate)
	expect(openingDate?.y ?? 0).toBeGreaterThan(closing?.y ?? 0)
	const openingThis = lines.find(
		line =>
			line.text.includes("this") &&
			!line.text.includes("on this") &&
			line.y >= (openingDate?.y ?? 0) &&
			line.y - (openingDate?.y ?? 0) <= 16
	)
	expect(openingThis?.text).toMatch(/this/)
}

describe("renderNotarialCertificate", () => {
	it("prints a host's clause, ENP, ENB, eDST and both affiants, and not Qsign template headings", async () => {
		const text = extractPdfText(Buffer.from(await renderNotarialCertificate(hostInput())))
		const flat = text.replace(/\s+/g, " ")

		expect(flat).toContain("ELENA CRUZ SANTOS")
		expect(flat).toContain("ENP-88421")
		expect(flat).toContain("Doc 14 / Page 2 / Book IX / Series MMXXVI")
		expect(flat).toContain("PHP 250.00")
		expect(flat).toContain("BIR-REF-7781")
		expect(flat).toContain("Pedro Alvarez")
		expect(flat).toContain("Rosa Villanueva")
		expect(flat).toContain("DL-100")
		expect(flat).toContain("UM-200")
		expect(flat).toContain(
			"HOST CLAUSE: the parties acknowledged this instrument before the commissioned officer."
		)
		expect(flat).not.toContain("QSIGN")
		expect(flat).not.toContain("SUBSCRIBED AND SWORN")
		expect(flat).not.toContain("BEFORE ME,")
	})

	it("uses Qsign's current jurat template when the host omits clause text", async () => {
		const text = extractPdfText(
			Buffer.from(
				await renderNotarialCertificate(
					hostInput({
						actType: "JURAT",
						clauseText: undefined,
						affiants: [hostInput().affiants[0]!],
					})
				)
			)
		)

		expect(text).toContain("SUBSCRIBED AND SWORN")
		expect(text).toContain("JURAT")
		expect(text).not.toContain("HOST CLAUSE")
	})

	it("prints the Manila act date in the clause and on the signature line", async () => {
		const notarizedAt = new Date("2026-11-10T16:30:00.000Z")
		const sworn = "11th day of November, 2026"
		const signed = "Digitally signed on 11 November 2026 / 00:30:00 (UTC+8:00)"
		const acts = ["JURAT", "ACKNOWLEDGMENT", "OATH", "SIGNATURE_WITNESSING"] as const
		const modes = ["IEN", "REN"] as const

		for (const actType of acts) {
			for (const mode of modes) {
				const { lines } = await measurePdfLines(
					await renderNotarialCertificate(
						hostInput({
							actType,
							mode,
							clauseText: undefined,
							notarizedAt,
							affiants: [hostInput().affiants[0]!],
						})
					)
				)
				expectActDate(lines, sworn, signed, actType)
			}
		}

		const { lines: tenth } = await measurePdfLines(
			await renderNotarialCertificate(
				hostInput({
					actType: "JURAT",
					mode: "IEN",
					clauseText: undefined,
					notarizedAt: new Date("2026-11-10T15:30:00.000Z"),
					affiants: [hostInput().affiants[0]!],
				})
			)
		)
		expectActDate(
			tenth,
			"10th day of November, 2026",
			"Digitally signed on 10 November 2026 / 23:30:00 (UTC+8:00)",
			"JURAT"
		)
		expect(tenth.some(line => line.text.includes("11th day of November"))).toBe(false)
	})

	it("throws NotarialRenderError before any PDF bytes when the roll number is missing", async () => {
		const create = vi.spyOn(PDFDocument, "create")
		const input = hostInput()
		input.enp.rollNumber = ""

		await expect(renderNotarialCertificate(input)).rejects.toBeInstanceOf(NotarialRenderError)
		await expect(renderNotarialCertificate(input)).rejects.toThrow(/roll number/i)
		expect(create).not.toHaveBeenCalled()
		create.mockRestore()
	})

	it("throws NotarialRenderError before any PDF bytes when the QR payload is malformed", async () => {
		const create = vi.spyOn(PDFDocument, "create")
		const input = hostInput({ qrPayload: "not a url" })

		await expect(renderNotarialCertificate(input)).rejects.toBeInstanceOf(NotarialRenderError)
		await expect(renderNotarialCertificate(input)).rejects.toThrow(/malformed QR payload/)
		expect(create).not.toHaveBeenCalled()
		create.mockRestore()
	})
})
