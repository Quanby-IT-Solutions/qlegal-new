import { inflateSync } from "node:zlib"

import type { RegistryAct } from "@repo/contracts"

import { buildEnbBookPdf } from "./enb-book-pdf"

jest.mock("./supreme-court-client", () => ({
	mapRegistryActTypeToSc: jest.fn(() => "acknowledgments"),
	resolveModeOfNotarization: jest.fn(() => "REN"),
}))

function act(overrides: Partial<RegistryAct>): RegistryAct {
	return {
		id: "act-1",
		actNumber: "ACT-2026-001",
		entryNumber: "1-1-10-2026",
		title: "Affidavit of Loss",
		actType: "acknowledgment",
		parties: [],
		executedAt: "2026-10-21T02:00:00.000Z",
		completionStatus: "completed",
		feePhp: 500,
		feeRemarks: null,
		signingMode: null,
		notarizationLocation: "Pasay",
		sessionMode: "remote",
		enbAccessRequests: [],
		principalEnbSignatures: [],
		partyIdentityEvidence: [],
		purposeOfNotarization: null,
		...overrides,
	} as RegistryAct
}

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

describe("Electronic Notarial Book Fees Charged", () => {
	it("prints a waived fee with eDST and leaves a positive fee unchanged", async () => {
		const pdf = await buildEnbBookPdf(
			[
				act({ feePhp: 0, edstAmountPhp: 30, title: "Waived" }),
				act({ id: "act-2", feePhp: 500, edstAmountPhp: 30, title: "Paid" }),
				act({ id: "act-3", feePhp: 0, edstAmountPhp: null, title: "Waived plain" }),
				act({ id: "act-4", feePhp: null, edstAmountPhp: 30, title: "Legacy" }),
			],
			header
		)
		const shown = pdfTextOperands(inflatePdfStreams(pdf)).join("")
		const compact = shown.replace(/\s+/g, "")

		expect(compact).toContain("PHP0.00+PHP30.00EDST")
		expect(shown).toContain(`PHP ${(500).toLocaleString("en-PH")}`)
		expect(compact.replace("PHP0.00+PHP30.00EDST", "")).toContain("PHP0.00")
		expect(compact).not.toMatch(/PHP0(?!\.00)/)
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
