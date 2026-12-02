import { inflateSync } from "node:zlib"
import { PDFDocument, StandardFonts } from "pdf-lib"

import { ENB_FACILITY_NAME, NOTARIOPH_ENB_FACILITY_NAME, type RegistryAct } from "@repo/contracts"

import {
	buildEnbBookPdf,
	documentDescription,
	layoutEnbCertification,
	partiesWithEvidence,
	requestedDocumentInfo,
} from "./enb-book-pdf"
import { joinEnpRemarks } from "./enp-remarks"
import { requestPurposes } from "./request-purposes"
import { mapRegistryActTypeToSc, resolveModeOfNotarization } from "./supreme-court-client"

jest.mock("./supreme-court-client", () => ({
	mapRegistryActTypeToSc: jest.fn(),
	resolveModeOfNotarization: jest.fn(),
}))

function act(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		purposeOfNotarization: null,
		enbAccessRequests: [],
		...overrides,
	} as RegistryAct
}

describe("requestPurposes", () => {
	it("prints the upload purpose when the entry has no ENB request", () => {
		expect(requestPurposes(act({ purposeOfNotarization: "Bank requirement" }))).toBe(
			"Bank requirement"
		)
	})

	it("prints the upload purpose before an inspect or copy purpose", () => {
		expect(
			requestPurposes(
				act({
					purposeOfNotarization: "Bank requirement",
					enbAccessRequests: [
						{
							lawfulPurpose: "Inspect the entry",
							enbComplianceForm: null,
						},
					] as RegistryAct["enbAccessRequests"],
				})
			)
		).toBe("Bank requirement | Inspect the entry")
	})

	it("keeps a dash when neither purpose is recorded", () => {
		expect(requestPurposes(act())).toBe("-")
	})
})

describe("joinEnpRemarks", () => {
	it("prints the remark chosen on a zero-fee quote", () => {
		expect(joinEnpRemarks("-", 0, "Re-notarization after the notary's own error")).toBe(
			"Re-notarization"
		)
	})

	it("puts the zero-fee remark before a not-completed note", () => {
		expect(joinEnpRemarks("Incomplete", 0, "Re-notarization after the notary's own error")).toBe(
			"Re-notarization. Incomplete"
		)
	})

	it("keeps a charged or free remark regardless of fee amount", () => {
		for (const feePhp of [110, 0]) {
			expect(joinEnpRemarks("-", feePhp, "Collected at the office\nAfter reviewing the copy")).toBe(
				"Collected at the office\nAfter reviewing the copy"
			)
		}
	})
})

describe("Electronic Notarial Book ENP remarks", () => {
	const header = {
		enpName: "Atty. Ana Cruz",
		rollNumber: "12345",
		notaryPublicNumber: "NPN-1",
		commissionValidUntil: null,
		notaryFacilityNumber: "ENF-1",
		bookNumber: 10,
		year: 2026,
		month: 10,
	}

	beforeEach(() => {
		jest.mocked(mapRegistryActTypeToSc).mockReturnValue("acknowledgments")
		jest.mocked(resolveModeOfNotarization).mockReturnValue("REN")
	})

	async function remarksText(row: Partial<RegistryAct>): Promise<string> {
		const pdf = await buildEnbBookPdf(
			[
				act({
					parties: [],
					title: "Affidavit of Loss",
					actType: "acknowledgment",
					executedAt: "2026-10-30T02:00:00.000Z",
					entryNumber: "80-080-10-2026",
					actNumber: "ACT-2026-080",
					completionStatus: "completed",
					feePhp: 500,
					feeRemarks: null,
					signingMode: null,
					notarizationLocation: "Pasay",
					sessionMode: "remote",
					principalEnbSignatures: [],
					partyIdentityEvidence: [],
					scExternalRef: null,
					...row,
				}),
			],
			header
		)
		return pdfTextOperands(inflatePdfStreams(pdf)).join(" ")
	}

	it("prints Completed when a notarized entry has no ENP remark", async () => {
		const text = await remarksText({})
		expect(text).toContain("Completed")
	})

	it("keeps an explicit remark on a notarized entry", async () => {
		const text = await remarksText({
			feePhp: 0,
			feeRemarks: "Re-notarization after the notary's own error",
		})
		expect(text).toContain("Re-notarization")
		expect(text).not.toContain("after the notary")
		expect(text).not.toContain("Completed")
	})

	it("keeps a paid entry's explicit remark", async () => {
		const text = await remarksText({ feePhp: 500, feeRemarks: "Collected at the office" })
		expect(text).toContain("Collected at the office")
		expect(text).not.toContain("Completed")
	})

	it("leaves a void reason unchanged", async () => {
		const text = await remarksText({
			completionStatus: "void",
			voidReason: "Wrong principal name",
			feeRemarks: null,
		})
		expect(text).toContain("Wrong principal name")
		expect(text).not.toContain("Completed")
	})
})

describe("Electronic Notarial Book ENP Digital Signature", () => {
	const header = {
		enpName: "Atty. Ana Cruz",
		rollNumber: "12345",
		notaryPublicNumber: "NPN-1",
		commissionValidUntil: null,
		notaryFacilityNumber: "ENF-1",
		bookNumber: 10,
		year: 2026,
		month: 10,
	}

	beforeEach(() => {
		jest.mocked(mapRegistryActTypeToSc).mockReturnValue("acknowledgments")
		jest.mocked(resolveModeOfNotarization).mockReturnValue("REN")
	})

	it("prints a typed profile signature in the certification box", async () => {
		const pdf = await buildEnbBookPdf([], {
			...header,
			enpSignatureTypedText: "Atty. Ana Cruz",
		})
		const text = pdfTextOperands(inflatePdfStreams(pdf)).join(" ")
		expect(text).toContain("Atty. Ana Cruz")
		expect(text).toContain("ENP Digital Signature - Atty. Ana Cruz")
	})

	it("labels the box when a raster signature is embedded", async () => {
		const pdf = await buildEnbBookPdf([], {
			...header,
			enpSignatureImageData:
				"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
		})
		const text = pdfTextOperands(inflatePdfStreams(pdf)).join(" ")
		expect(text).toContain("ENP Digital Signature - Atty. Ana Cruz")
	})

	it("leaves the box untitled when no signature is available", async () => {
		const pdf = await buildEnbBookPdf([], header)
		const text = pdfTextOperands(inflatePdfStreams(pdf)).join(" ")
		expect(text).toContain("ENP Digital Signature")
		expect(text).not.toContain("ENP Digital Signature - Atty. Ana Cruz")
	})
})

describe("Electronic Notarial Book facility name", () => {
	const pageWidth = 841.89 - 48

	async function font() {
		const doc = await PDFDocument.create()
		return doc.embedFont(StandardFonts.Helvetica)
	}

	it("underlines the full facility name on the English and Filipino lines without breaking it", async () => {
		const helvetica = await font()
		const paragraphs = [
			[
				{
					text: "I certify that the instruments listed above were sworn to or acknowledged before me pursuant to the Rules on Electronic Notarization, and to the accuracy and chronology of the entries in this Electronic Notarial Book, using the facility ",
				},
				{ text: ENB_FACILITY_NAME, underline: true },
			],
			[
				{ text: "Sa aklat na ito, na isinagawa gamit ang pasilidad " },
				{ text: ENB_FACILITY_NAME, underline: true },
			],
		]

		for (const parts of paragraphs) {
			const lines = layoutEnbCertification(parts, helvetica, 6.5, pageWidth)
			const underlined = lines.flat().filter(segment => segment.underline)
			expect(underlined).toHaveLength(1)
			expect(underlined[0]?.text).toBe(ENB_FACILITY_NAME)
			expect(underlined[0]?.width).toBe(helvetica.widthOfTextAtSize(ENB_FACILITY_NAME, 6.5))
			expect((underlined[0]?.x ?? 0) + (underlined[0]?.width ?? 0)).toBeLessThanOrEqual(pageWidth)
			expect(
				lines.every(line => line.every(segment => segment.x + segment.width <= pageWidth))
			).toBe(true)
		}
	})

	it("moves the facility name intact to the next line when the current line is too short", async () => {
		const helvetica = await font()
		const nameWidth = helvetica.widthOfTextAtSize(ENB_FACILITY_NAME, 6.5)
		const lines = layoutEnbCertification(
			[
				{ text: "using the facility " },
				{ text: ENB_FACILITY_NAME, underline: true },
				{ text: "." },
			],
			helvetica,
			6.5,
			nameWidth + 8
		)
		const nameLine = lines.find(line => line.some(segment => segment.underline))
		const name = nameLine?.find(segment => segment.underline)
		expect(name?.text).toBe(ENB_FACILITY_NAME)
		expect(name?.x).toBe(0)
		expect(lines.some(line => line.some(segment => segment.text.includes("facility")))).toBe(true)
	})

	it("prints the underlined facility name in the generated register PDF", async () => {
		const pdf = await buildEnbBookPdf([], {
			enpName: "Atty. Ana Cruz",
			rollNumber: "12345",
			notaryPublicNumber: "NPN-1",
			commissionValidUntil: null,
			notaryFacilityNumber: "ENF-1",
			bookNumber: 10,
			year: 2026,
			month: 10,
		})
		const content = inflatePdfStreams(pdf)
		const shown = pdfTextOperands(content)
		expect(shown.filter(value => value === ENB_FACILITY_NAME)).toHaveLength(2)
		expect(shown.join("")).toContain(`Facility: ${ENB_FACILITY_NAME}`)
		expect(shown.join("")).toContain("Sa aklat na ito, na isinagawa gamit ang pasilidad ")
		expect(shown.join("")).toContain("in this Electronic Notarial Book, using the facility ")
		expect(shown.join("")).not.toContain("Electronic Notarial Facility")
		expect(shown.join("")).not.toContain("Quanby Legal - Electronic")
		expect(shown.join("")).not.toContain("Inc..")

		const helvetica = await font()
		const nameWidth = helvetica.widthOfTextAtSize(ENB_FACILITY_NAME, 6.5)
		const underlines = horizontalRuleWidths(content).filter(
			width => Math.abs(width - nameWidth) < 0.02
		)
		expect(underlines).toHaveLength(2)
	})

	it("prints Notario.PH by QLegal when that brand's facility name is passed", async () => {
		const pdf = await buildEnbBookPdf([], {
			enpName: "Atty. Ana Cruz",
			rollNumber: "12345",
			notaryPublicNumber: "NPN-1",
			commissionValidUntil: null,
			notaryFacilityNumber: "ENF-1",
			bookNumber: 10,
			year: 2026,
			month: 10,
			facilityName: NOTARIOPH_ENB_FACILITY_NAME,
		})
		const shown = pdfTextOperands(inflatePdfStreams(pdf)).join("")
		expect(shown).toContain(`Facility: ${NOTARIOPH_ENB_FACILITY_NAME}`)
		expect(shown).toContain(NOTARIOPH_ENB_FACILITY_NAME)
		expect(shown).not.toContain(ENB_FACILITY_NAME)
	})
})

function inflatePdfStreams(pdf: Buffer): string {
	const raw = pdf.toString("latin1")
	const parts: string[] = []
	for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)\nendstream/g)) {
		const body = Buffer.from(match[1] ?? "", "latin1")
		try {
			parts.push(inflateSync(body).toString("latin1"))
		} catch {
			parts.push(body.toString("latin1"))
		}
	}
	return parts.join("\n")
}

function pdfTextOperands(content: string): string[] {
	return [...content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].map(match =>
		Buffer.from(match[1] ?? "", "hex").toString("latin1")
	)
}

function horizontalRuleWidths(content: string): number[] {
	const widths: number[] = []
	const re = /([\d.]+) ([\d.]+) m\n(?:[\d.]+ [\d.]+ m\n)?([\d.]+) ([\d.]+) l/g
	for (const match of content.matchAll(re)) {
		const y1 = Number(match[2])
		const y2 = Number(match[4])
		const x1 = Number(match[1])
		const x2 = Number(match[3])
		if (Math.abs(y1 - y2) < 0.01 && x2 > x1) widths.push(x2 - x1)
	}
	return widths
}

describe("Electronic Notarial Book document title column", () => {
	it("prints the document title and Pre-signed with its date and place", () => {
		expect(
			documentDescription({
				title: "Calling Cards.pdf",
				signingMode: "pre_signed",
				preSignedFacts: [
					{ signedAt: "2026-10-21", signedLocation: "Quezon City" },
					{ signedAt: "2026-10-22", signedLocation: "Makati" },
				],
			})
		).toBe(
			"Calling Cards.pdf\nPre-signed; Signed 21 October 2026, Quezon City; Signed 22 October 2026, Makati"
		)
		expect(
			documentDescription({
				title: "Calling Cards.pdf",
				signingMode: "pre_signed",
				preSignedFacts: [],
			})
		).toBe("Calling Cards.pdf\nPre-signed; Signed date not recorded, place not recorded")
	})

	it("prints the document title and For Signature for an entry signed in the session or with no stored mode", () => {
		expect(documentDescription({ title: "Calling Cards.pdf", signingMode: "live" })).toBe(
			"Calling Cards.pdf\nFor Signature"
		)
		expect(documentDescription({ title: "Calling Cards.pdf", signingMode: null })).toBe(
			"Calling Cards.pdf\nFor Signature"
		)
	})
})

describe("Electronic Notarial Book principal column", () => {
	const address = (homeStreet: string) => ({
		homeStreet,
		barangay: "Brgy 1",
		cityProvince: "Pasay",
	})

	it("prints a principal's name, address and verified ID type", () => {
		const row = act({
			parties: [{ name: "Ana Cruz", role: "principal", address: address("1 Rizal St") }],
			partyIdentityEvidence: [
				{ name: "Ana Cruz", role: "principal", governmentIdType: "LTO Driver's License" },
			],
		} as Partial<RegistryAct>)
		expect(partiesWithEvidence(row, false)).toBe(
			"Ana Cruz, 1 Rizal St, Brgy 1, Pasay (LTO Driver's License)"
		)
	})

	it("prints the ID number after the ID type for a principal and a witness (QUA-621)", () => {
		const row = act({
			parties: [
				{ name: "Maria Santos", role: "principal", address: address("1 Rizal St") },
				{ name: "Liza Cruz", role: "witness", address: address("9 Bonifacio St") },
			],
			partyIdentityEvidence: [
				{
					name: "Maria Santos",
					role: "principal",
					governmentIdType: "Philippine National ID",
					governmentIdNumber: "CRN-2026-00012345",
				},
				{
					name: "Liza Cruz",
					role: "witness",
					governmentIdType: "Philippine Passport",
					governmentIdNumber: "P1234567A",
				},
			],
		} as Partial<RegistryAct>)
		expect(partiesWithEvidence(row, false)).toBe(
			"Maria Santos, 1 Rizal St, Brgy 1, Pasay (Philippine National ID, No. CRN-2026-00012345)"
		)
		expect(partiesWithEvidence(row, true)).toBe(
			"Liza Cruz, 9 Bonifacio St, Brgy 1, Pasay (Philippine Passport, No. P1234567A)"
		)
	})

	it("lists each of several principals with their own address and ID type", () => {
		const row = act({
			parties: [
				{ name: "Ana Cruz", role: "principal", address: address("1 Rizal St") },
				{ name: "Ben Reyes", role: "principal", address: address("2 Mabini St") },
			],
			partyIdentityEvidence: [
				{ name: "Ben Reyes", role: "principal", governmentIdType: "Philippine Passport" },
				{ name: "Ana Cruz", role: "principal", governmentIdType: "UMID" },
			],
		} as Partial<RegistryAct>)
		expect(partiesWithEvidence(row, false)).toBe(
			"Ana Cruz, 1 Rizal St, Brgy 1, Pasay (UMID); Ben Reyes, 2 Mabini St, Brgy 1, Pasay (Philippine Passport)"
		)
	})

	it("says clearly when the address or ID type is missing", () => {
		const row = act({
			parties: [{ name: "Ana Cruz", role: "principal", address: null }],
			partyIdentityEvidence: [],
		} as Partial<RegistryAct>)
		const text = partiesWithEvidence(row, false)
		expect(text).toBe("Ana Cruz, Address not on file (ID type not recorded)")
		expect(text).not.toMatch(/evidence of identity on file/i)
	})

	it("keeps a witness address placeholder so the cell matches the HTML register", () => {
		const row = act({
			parties: [{ name: "Ben Reyes", role: "witness", address: null }],
			partyIdentityEvidence: [{ name: "Ben Reyes", role: "witness", governmentIdType: "UMID" }],
		} as Partial<RegistryAct>)
		expect(partiesWithEvidence(row, true)).toBe("Ben Reyes, — (UMID)")
	})
})

describe("Electronic Notarial Book document information", () => {
	it("always prints the act's document details even when there is no inspect/copy request", () => {
		const row = act({
			title: "Deed of Absolute Sale.pdf",
			executedAt: "2020-01-19T04:00:00.000Z",
			parties: [
				{ name: "Ana Cruz", role: "principal", address: null },
				{ name: "Ben Reyes", role: "witness", address: null },
			],
			enbAccessRequests: [],
		} as Partial<RegistryAct>)
		const text = requestedDocumentInfo(row)
		expect(text).toContain("Deed of Absolute Sale")
		expect(text).toContain("Principal: Ana Cruz")
		expect(text).toContain("Witness: Ben Reyes")
		expect(text).not.toBe("-")
	})
})

describe("Electronic Notarial Book cancelled status", () => {
	const header = {
		enpName: "Atty. Ana Cruz",
		rollNumber: "12345",
		notaryPublicNumber: "NPN-1",
		commissionValidUntil: null,
		notaryFacilityNumber: "ENF-1",
		bookNumber: 10,
		year: 2026,
		month: 10,
	}

	beforeEach(() => {
		jest.mocked(mapRegistryActTypeToSc).mockReturnValue("acknowledgments")
		jest.mocked(resolveModeOfNotarization).mockReturnValue("REN")
	})

	it("prints Cancelled with the appointment cancel reason, not the mid-session placeholder", async () => {
		const pdf = await buildEnbBookPdf(
			[
				act({
					parties: [],
					title: "Affidavit of Loss",
					actType: "acknowledgment",
					executedAt: "2026-10-30T02:00:00.000Z",
					entryNumber: "80-080-10-2026",
					actNumber: "ACT-2026-080",
					completionStatus: "incomplete",
					incompleteReason: "Awaiting end of notarization session",
					appointmentStatus: "cancelled",
					appointmentCancelReason: "Client unresponsive (no-show after session start)",
					feePhp: 500,
					feeRemarks: null,
					signingMode: null,
					notarizationLocation: "Pasay",
					sessionMode: "remote",
					principalEnbSignatures: [],
					partyIdentityEvidence: [],
					scExternalRef: null,
					enbAccessRequests: [],
				}),
			],
			header
		)
		const text = pdfTextOperands(inflatePdfStreams(pdf)).join(" ")
		expect(text).toContain("Cancelled")
		expect(text).toContain("Client unresponsive")
		expect(text).not.toContain("Awaiting end of notarization session")
		expect(text).not.toContain("Completed")
	})
})
