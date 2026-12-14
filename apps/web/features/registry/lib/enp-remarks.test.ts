import { describe, expect, it } from "vitest"

import {
	formatLedgerEnpRemarks,
	formatNotCompletedReasons,
	generateCsvContent,
	isCancelledRegistryAct,
	type RegistryAct,
} from "./fixtures"

function ledgerAct(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		id: "act-1",
		registryNo: "ACT-2026-080",
		entryNumber: "80-080-10-2026",
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-10-30T02:00:00.000Z",
		date: "2026-10-30",
		documentTitle: "Affidavit of Loss",
		actType: "acknowledgment",
		fee: 500,
		feeRemarks: null,
		scSync: "synced",
		nrid: "NRID-1",
		nrn: "NRN-1",
		bookNo: "10",
		pageNo: "080",
		appointmentId: null,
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
		documentUrl: "https://example.test/doc.pdf",
		documentFileObjectId: null,
		projectUuid: null,
		documentCode: null,
		documentPassword: null,
		enbAccessRequests: [],
		storageExpiresAt: "2027-01-30T02:00:00.000Z",
		storageStatus: "active",
		storageDaysRemaining: 90,
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
		...overrides,
	}
}

describe("formatLedgerEnpRemarks", () => {
	it("shows Completed for a notarized row with no remark", () => {
		expect(formatLedgerEnpRemarks(ledgerAct())).toBe("Completed")
	})

	it("keeps an explicit remark on a notarized row", () => {
		expect(formatLedgerEnpRemarks(ledgerAct({ feeRemarks: "Collected at the office" }))).toBe(
			"Collected at the office"
		)
	})

	it("leaves a blank incomplete or void row unchanged", () => {
		expect(formatLedgerEnpRemarks(ledgerAct({ completionStatus: "incomplete" }))).toBe("—")
		expect(formatLedgerEnpRemarks(ledgerAct({ completionStatus: "void" }))).toBe("—")
	})

	it("keeps an explicit remark on a row that was not notarized", () => {
		expect(
			formatLedgerEnpRemarks(
				ledgerAct({ completionStatus: "incomplete", feeRemarks: "Session ended early" })
			)
		).toBe("Session ended early")
	})
})

describe("notarial book CSV ENP remarks", () => {
	it("exports Completed for a notarized entry with no remark", () => {
		expect(generateCsvContent([ledgerAct()])).toContain('"Completed"')
	})

	it("exports an explicit remark instead of Completed", () => {
		const csv = generateCsvContent([ledgerAct({ fee: 0, feeRemarks: "Pro bono or legal aid" })])
		expect(csv).toContain('"Pro bono or legal aid"')
		expect(csv).not.toContain('"Completed"')
	})

	it("keeps a void or incomplete reason", () => {
		expect(
			formatNotCompletedReasons(
				ledgerAct({ completionStatus: "void", voidReason: "Wrong principal name" })
			)
		).toBe("Void. Reason: Wrong principal name")
		expect(
			formatNotCompletedReasons(
				ledgerAct({
					completionStatus: "incomplete",
					incompleteReason: "Signing stopped before the jurat",
				})
			)
		).toBe("Signing stopped before the jurat")
	})

	it("exports the verified ID type or a clear missing label, never a blank evidence cell", () => {
		expect(
			generateCsvContent([
				ledgerAct({
					partyIdentityEvidence: [
						{ name: "Ana Cruz", role: "principal", governmentIdType: "UMID" },
					],
				}),
			])
		).toContain('"Ana Cruz: UMID"')
		expect(generateCsvContent([ledgerAct()])).toContain('"Ana Cruz: ID type not recorded"')
		expect(generateCsvContent([ledgerAct()])).not.toMatch(/Ana Cruz: (principal|on file|"")/)
	})

	it("fills principal address and Philippines location instead of leaving those cells blank", () => {
		const csv = generateCsvContent([
			ledgerAct({
				principals: [{ name: "Ana Cruz", role: "principal", address: null }],
				notarizationLocation: null,
				location: "—",
			}),
		])
		expect(csv).toContain('"Ana Cruz, Address not on file"')
		expect(csv).toContain('"All parties are within the Philippines"')
	})

	it("exports Cancelled with the appointment cancel reason", () => {
		expect(
			formatNotCompletedReasons(
				ledgerAct({
					completionStatus: "incomplete",
					incompleteReason: "Awaiting end of notarization session",
					appointmentStatus: "cancelled",
					appointmentCancelReason: "Client unresponsive (no-show after session start)",
				})
			)
		).toBe("Cancelled. Reason: Client unresponsive (no-show after session start)")
	})

	it("keeps Cancelled tag after seal but still records the cancel reason", () => {
		expect(
			formatNotCompletedReasons(
				ledgerAct({
					completionStatus: "completed",
					appointmentStatus: "cancelled",
					appointmentCancelReason: "Client cancelled after notarization",
				})
			)
		).toBe("Cancelled. Reason: Client cancelled after notarization")
		expect(
			isCancelledRegistryAct({
				appointmentStatus: "cancelled",
			})
		).toBe(true)
	})
})
