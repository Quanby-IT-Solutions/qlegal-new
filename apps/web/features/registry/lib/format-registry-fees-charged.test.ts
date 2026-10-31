import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { generateCsvContent, type RegistryAct } from "./fixtures"
import {
	formatRegistryBookFee,
	formatRegistryCsvFee,
	formatRegistryScreenFee,
} from "./format-registry-fees-charged"
import { buildNotarialRegisterHtml } from "./notarial-register-export"

const profile = {
	name: "Clarence Ballerass Vega",
	namePrefix: null,
	rollNumber: "12345",
	commissionNumber: "NPN-1",
	rollDate: null,
	commissionExpiry: null,
	officeAddress: "Pasay",
} as UserProfile

function registerAct(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		id: "act-1",
		registryNo: "ACT-2026-001",
		entryNumber: "1-1-10-2026",
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-10-21T02:00:00.000Z",
		date: "2026-10-21",
		documentTitle: "Affidavit of Loss",
		actType: "acknowledgment",
		fee: 500,
		feeRemarks: null,
		scSync: "pending",
		nrid: "—",
		nrn: "—",
		bookNo: "10",
		pageNo: "1",
		appointmentId: "appt-1",
		appointmentPurpose: null,
		purposeOfNotarization: null,
		sessionMode: "remote",
		signingMode: null,
		notarizationLocation: "Pasay",
		principals: [{ name: "Ana Cruz", role: "principal" }],
		principalEnbSignatures: [],
		ienNotarialAttestations: [],
		partyIdentityEvidence: [],
		witnesses: [],
		location: "Pasay",
		documentUrl: "",
		documentFileObjectId: "file-1",
		projectUuid: null,
		documentCode: null,
		documentPassword: null,
		enbAccessRequests: [],
		storageExpiresAt: "2027-01-21T02:00:00.000Z",
		storageStatus: "active",
		storageDaysRemaining: 90,
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
		...overrides,
	}
}

describe("registry Fees Charged", () => {
	const waivedWithEdst = registerAct({
		fee: 0,
		quotedFeePhp: 0,
		edstAmountPhp: 30,
		documentTitle: "Waived with EDST",
	})
	const paidWithEdst = registerAct({
		fee: 500,
		quotedFeePhp: 500,
		edstAmountPhp: 30,
		documentTitle: "Paid with EDST",
	})
	const waivedWithoutEdst = registerAct({
		fee: 0,
		quotedFeePhp: 0,
		edstAmountPhp: null,
		documentTitle: "Waived without EDST",
	})
	const legacy = registerAct({
		fee: 0,
		quotedFeePhp: null,
		edstAmountPhp: null,
		documentTitle: "Legacy",
	})

	it("prints a waived fee plus eDST on screen, in the book, and in CSV", () => {
		expect(formatRegistryScreenFee(waivedWithEdst)).toBe("PHP 0.00 + PHP 30.00 EDST")
		expect(formatRegistryBookFee(waivedWithEdst)).toBe("PHP 0.00 + PHP 30.00 EDST")
		expect(formatRegistryCsvFee(waivedWithEdst)).toBe("PHP 0.00 + PHP 30.00 EDST")
	})

	it("leaves a positive fee with eDST on the previous label", () => {
		expect(formatRegistryScreenFee(paidWithEdst)).toBe(`₱${(500).toLocaleString()}`)
		expect(formatRegistryBookFee(paidWithEdst)).toBe(`PHP ${(500).toLocaleString("en-PH")}`)
		expect(formatRegistryCsvFee(paidWithEdst)).toBe("500")
	})

	it("prints PHP 0.00 when the fee is waived and eDST is missing", () => {
		expect(formatRegistryScreenFee(waivedWithoutEdst)).toBe("PHP 0.00")
		expect(formatRegistryBookFee(waivedWithoutEdst)).toBe("PHP 0.00")
		expect(formatRegistryCsvFee(waivedWithoutEdst)).toBe("PHP 0.00")
	})

	it("keeps an em dash when the row has no quote", () => {
		expect(formatRegistryScreenFee(legacy)).toBe("—")
		expect(formatRegistryBookFee(legacy)).toBe("—")
		expect(formatRegistryCsvFee(legacy)).toBe("—")
	})

	it("uses the same labels in the HTML register and CSV export", () => {
		const rows = [waivedWithEdst, paidWithEdst, waivedWithoutEdst, legacy]
		const html = buildNotarialRegisterHtml(rows, {
			profile,
			assetOrigin: "https://example.test",
			autoPrint: false,
		})
		const csv = generateCsvContent(rows)

		expect(html).toContain("PHP 0.00 + PHP 30.00 EDST")
		expect(html).toContain(`PHP ${(500).toLocaleString("en-PH")}`)
		expect(html).toContain("PHP 0.00")
		expect(html).not.toContain("PHP 0.00 + PHP 0.00")
		expect(csv).toContain('"PHP 0.00 + PHP 30.00 EDST"')
		expect(csv).toContain('"500"')
		expect(csv).toContain('"PHP 0.00"')
		expect(csv).toContain('"—"')
	})
})
