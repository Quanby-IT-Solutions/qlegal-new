import { describe, expect, it } from "vitest"

import type { UserProfile } from "@repo/contracts"

import type { RegistryAct } from "./fixtures"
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

function registerAct(purposeOfNotarization: string | null): RegistryAct {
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
		fee: 110,
		feeRemarks: null,
		scSync: "pending",
		nrid: "—",
		nrn: "—",
		bookNo: "10",
		pageNo: "1",
		appointmentId: "appt-1",
		appointmentPurpose: null,
		purposeOfNotarization,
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
	}
}

describe("buildNotarialRegisterHtml purpose of request", () => {
	it("prints the upload purpose when the entry has no ENB request", () => {
		const html = buildNotarialRegisterHtml([registerAct("Bank requirement")], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).toContain('<div class="req">Bank requirement</div>')
	})

	it("leaves the purpose cell empty when the upload did not record one", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).not.toContain('<div class="req">')
	})
})

describe("buildNotarialRegisterHtml ENP remarks", () => {
	it("prints the remark chosen on a zero-fee quote", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					fee: 0,
					feeRemarks: "Re-notarization after the notary's own error",
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Re-notarization after the notary's own error")
	})

	it("prints the client's place of signing when the session has no verified location", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					sessionMode: "in_person",
					notarizationLocation: null,
					location: "",
					partySigningLocations: ["Quezon City"],
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Quezon City")
		expect(html).toContain("All parties are within the Philippines")
	})

	it("keeps a verified session location ahead of the client's place of signing", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					sessionMode: "in_person",
					notarizationLocation: "Within the Philippines (Pasay City)",
					location: "Within the Philippines (Pasay City)",
					partySigningLocations: ["Quezon City"],
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Within the Philippines (Pasay City)")
		expect(html).not.toContain("Quezon City")
	})

	it("does not invent a remark for a paid row", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).not.toContain("Re-notarization after the notary's own error")
	})
})
