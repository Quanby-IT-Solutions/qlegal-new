import { createHash } from "node:crypto"
import { PDFDocument } from "pdf-lib"

import { type NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import { NotarialRenderError } from "./errors.js"
import { renderNotarialCertificate } from "./render-notarial-certificate.js"
import { measurePdfLines, measurePdfStyle, type TextRun } from "./testing/pdf-style.js"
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
function readingText(runs: TextRun[]): string {
	const clusters: { y: number; parts: { x: number; text: string }[] }[] = []
	const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x)
	for (const run of sorted) {
		const cluster = clusters.find(item => Math.abs(item.y - run.y) <= 1.5)
		if (cluster) cluster.parts.push({ x: run.x, text: run.text })
		else clusters.push({ y: run.y, parts: [{ x: run.x, text: run.text }] })
	}
	return clusters
		.map(cluster =>
			cluster.parts
				.sort((a, b) => a.x - b.x)
				.map(part => part.text)
				.join("")
		)
		.join(" ")
		.replace(/\s+/g, " ")
		.trim()
}

function sliceBetween(text: string, start: string, end: string): string {
	const from = text.indexOf(start)
	const to = text.indexOf(end, from + start.length)
	expect(from).toBeGreaterThanOrEqual(0)
	expect(to).toBeGreaterThan(from)
	return text.slice(from, to).replace(/\s+/g, " ").trim()
}

function expectActDate(lines: DrawnLine[], sworn: string, signed: string, act: string): void {
	const signedLine = lines.find(line => line.text.includes("Digitally signed on"))
	expect(signedLine?.text).toContain(signed)
	const dates = lines.filter(line => line.text.includes(sworn))
	expect(dates.length).toBeGreaterThan(0)
	for (const date of dates) {
		// The jurat draws the closing comma on the date. The sworn value itself
		// does not include it.
		expect(date.text.trim().replace(/,\s*$/, "")).toBe(sworn)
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
		// A new jurat composes at v11, which sets the clause word by word so it can
		// justify it; read it back in reading order rather than as drawn strings.
		const { runs } = await measurePdfStyle(
			await renderNotarialCertificate(
				hostInput({
					actType: "JURAT",
					clauseText: undefined,
					affiants: [hostInput().affiants[0]!],
				})
			)
		)
		const text = readingText(runs)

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

	it("prints each act's own recital, and leaves jurat and acknowledgment text unchanged", async () => {
		const sworn = "11th day of November, 2026"
		const opening = `BEFORE ME, an Electronic Notary Public in the Philippines, the following persons appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this ${sworn}:`
		const inWitness = `IN WITNESS of the foregoing, I have set my signature and seal on this instrument on this ${sworn}.`
		const oath =
			"The affiant was identified through competent evidence of identity and declared under oath (or affirmation) and under penalty of law that the statements in the foregoing electronic document are true and correct based on personal knowledge and/or authentic records."
		const witnessed =
			"The affiant was identified through competent evidence of identity and signed the foregoing electronic document in my full view."
		const acknowledgment = `They are known to me to be the same persons who executed the foregoing instrument and acknowledged that the same is their free act and voluntary deed. This instrument, consisting of one (1) page, including this page where the acknowledgment is written, has been signed by the parties and their instrumental witnesses. ${inWitness}`
		const title = {
			JURAT: "JURAT",
			ACKNOWLEDGMENT: "ACKNOWLEDGMENT",
			OATH: "AFFIRMATION OR OATH",
			SIGNATURE_WITNESSING: "SIGNATURE WITNESSING",
		} as const
		const expected = {
			JURAT: `JURAT SUBSCRIBED AND SWORN to before me through electronic means this ${sworn}, in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity.`,
			ACKNOWLEDGMENT: `ACKNOWLEDGMENT ${opening} ${acknowledgment}`,
			OATH: `AFFIRMATION OR OATH ${opening} ${oath} ${inWitness}`,
			SIGNATURE_WITNESSING: `SIGNATURE WITNESSING ${opening} ${witnessed} ${inWitness}`,
		} as const
		const pageHash = {
			"JURAT IEN": "1e8a6ba7ab080a97e9a339578e07b3def3382606b849f6f68e93143c737b79be",
			"JURAT REN": "416622f95d5ec5c550c4a5d07dec0d72a4efc53bbbb0be0c138f2fd6ce794e5c",
			"ACKNOWLEDGMENT IEN": "eb83a8d7de298d24af4dc7c4a9d0f305b25afa41783d3688be0083ae8c43097f",
			"ACKNOWLEDGMENT REN": "8954ddd28fa2fc4075de8028c63df19e2accd822c8f2b2ae28cf94f8b4cb2057",
		} as const

		for (const actType of ["JURAT", "ACKNOWLEDGMENT", "OATH", "SIGNATURE_WITNESSING"] as const) {
			for (const mode of ["IEN", "REN"] as const) {
				const bytes = await renderNotarialCertificate(
					hostInput({
						actType,
						mode,
						clauseText: undefined,
						notarizedAt: new Date("2026-11-10T16:30:00.000Z"),
						affiants: [hostInput().affiants[0]!],
						verifyUrl: "https://notario.ph/verify/document?actNumber=1",
						qrPayload: "https://notario.ph/verify/document?actNumber=1",
					}),
					// The hashes below are v10's page. v10 is frozen; v11 has its own spec.
					{ layoutVersion: 10 }
				)
				const { runs } = await measurePdfStyle(bytes)
				const text = readingText(runs)
				const openingSlice = sliceBetween(text, title[actType], "NAME OF SIGNERS")
				const recital =
					actType === "JURAT"
						? openingSlice
						: `${openingSlice} ${sliceBetween(text, actType === "ACKNOWLEDGMENT" ? "They are known to me" : "The affiant was identified", "ELENA CRUZ SANTOS")}`
				expect(recital.replace(/\s+/g, " ").trim()).toBe(expected[actType])
				if (actType === "JURAT" || actType === "ACKNOWLEDGMENT") {
					expect(createHash("sha256").update(text).digest("hex")).toBe(
						pageHash[`${actType} ${mode}`]
					)
				}
				if (actType === "OATH" || actType === "SIGNATURE_WITNESSING") {
					expect(recital.toLowerCase()).not.toContain("acknowledgment")
					expect(recital).not.toContain("free act and voluntary deed")
				}
				if (actType === "OATH") expect(recital).not.toContain("in my full view")
				if (
					actType === "SIGNATURE_WITNESSING" ||
					actType === "ACKNOWLEDGMENT" ||
					actType === "JURAT"
				) {
					expect(recital).not.toContain("penalty of law")
				}
				if (actType === "JURAT") expect(recital).not.toContain("free act and voluntary deed")
			}
		}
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
