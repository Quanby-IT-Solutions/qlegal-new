import { CTC_ENF_NAME, SubmitCtcRequestSchema } from "@repo/contracts"

import {
	applyCtcRecordPrefill,
	buildCtcRecordPrefill,
	CTC_OPEN_STAGES,
	ctcOpenRequestConflictMessage,
	ctcPrincipalNames,
	ctcReviewRowIsOpen,
	ctcSupportingFileIds,
	formatCtcLetterDate,
	normalizeCtcSupportingFiles,
	pickCtcReviewForRecord,
} from "./ctc-request"

/** 1×1 transparent PNG. */
const PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

const act = {
	enpUserId: "enp-1",
	executedAt: new Date("2026-11-10T02:00:00.000Z"),
	title: "Deed of Absolute Sale",
	parties: [
		{ name: "Juan Dela Cruz", role: "principal" },
		{ name: "Maria Dela Cruz", role: "Principal" },
		{ name: "Pedro Witness", role: "witness" },
	],
}

const prefill = buildCtcRecordPrefill({
	act,
	entryNumber: "62-23-11-2026",
	enpName: "Atty. Ana Santos",
	commissionNo: "NPN-2026-00013",
	client: {
		firstName: "Juan",
		middleName: null,
		lastName: "Dela Cruz",
		phoneE164: "+639171234567",
		homeStreet: "1 Rizal St",
		barangay: "San Roque",
		cityProvince: "Quezon City",
		email: "juan@example.com",
	},
})

const validLetter = {
	dateOfRequest: "November 23, 2026",
	requestingPartyName: "Juan Dela Cruz",
	enpName: "tampered",
	dateOfNotarization: "tampered",
	commissionNo: "tampered",
	documentType: "tampered",
	principals: "tampered",
	enfName: "tampered",
	enbDocEntryNo: "tampered",
	purpose: "Bank requirement",
	attachments: "Valid ID",
	address: "1 Rizal St",
	email: "juan@example.com",
	contactNumber: "+639171234567",
	signature: { imageDataUrl: PNG, signatureType: "drawn" as const },
}

describe("RON-127 Certified True Copy request", () => {
	it("prefills the letter from the ENB record and the principal's profile", () => {
		expect(prefill).toEqual({
			enpUserId: "enp-1",
			enpName: "Atty. Ana Santos",
			dateOfNotarization: "November 10, 2026",
			commissionNo: "NPN-2026-00013",
			documentType: "Deed of Absolute Sale",
			principals: "Juan Dela Cruz, Maria Dela Cruz",
			enfName: CTC_ENF_NAME,
			enbDocEntryNo: "62-23-11-2026",
			requestingPartyName: "Juan Dela Cruz",
			address: "1 Rizal St, San Roque, Quezon City",
			email: "juan@example.com",
			contactNumber: "+639171234567",
		})
	})

	it("formats letter dates in Manila time", () => {
		// 23:30 UTC on Nov 9 is already Nov 10 in Manila.
		expect(formatCtcLetterDate(new Date("2026-11-09T23:30:00.000Z"))).toBe("November 10, 2026")
	})

	it("lists principals once and leaves out witnesses and the notary", () => {
		expect(
			ctcPrincipalNames([
				{ name: "A", role: "principal" },
				{ name: "A", role: "principal" },
				{ name: "N", role: "ENP" },
				{ name: "W", role: "witness" },
			])
		).toBe("A")
	})

	it("always takes the record fields from the record, not the client", () => {
		const applied = applyCtcRecordPrefill(validLetter, prefill)
		expect(applied).toMatchObject({
			enpName: "Atty. Ana Santos",
			dateOfNotarization: "November 10, 2026",
			commissionNo: "NPN-2026-00013",
			documentType: "Deed of Absolute Sale",
			principals: "Juan Dela Cruz, Maria Dela Cruz",
			enfName: CTC_ENF_NAME,
			enbDocEntryNo: "62-23-11-2026",
			purpose: "Bank requirement",
		})
	})

	describe("submit validation", () => {
		const base = {
			appointmentId: "6f1b0c3e-7d55-4f63-9a48-2f2b58f2a0e1",
			documentFileId: "file-1",
			letter: validLetter,
			supportingFiles: { validIdFileObjectId: "id-1", actingOnBehalf: false },
		}

		it("accepts a complete, signed letter with a valid ID", () => {
			expect(SubmitCtcRequestSchema.safeParse(base).success).toBe(true)
		})

		it("rejects a submit without the end-of-form signature", () => {
			const unsigned: Partial<typeof validLetter> = { ...validLetter }
			delete unsigned.signature
			expect(SubmitCtcRequestSchema.safeParse({ ...base, letter: unsigned }).success).toBe(false)
		})

		it("rejects the profile 'default' signature: it must be drawn, typed or uploaded", () => {
			const letter = { ...validLetter, signature: { imageDataUrl: PNG, signatureType: "default" } }
			expect(SubmitCtcRequestSchema.safeParse({ ...base, letter }).success).toBe(false)
		})

		it("rejects a submit without a valid ID", () => {
			const supportingFiles = { validIdFileObjectId: "", actingOnBehalf: false }
			expect(SubmitCtcRequestSchema.safeParse({ ...base, supportingFiles }).success).toBe(false)
		})

		it("requires proof of authority when acting for someone else", () => {
			const supportingFiles = { validIdFileObjectId: "id-1", actingOnBehalf: true }
			expect(SubmitCtcRequestSchema.safeParse({ ...base, supportingFiles }).success).toBe(false)
			expect(
				SubmitCtcRequestSchema.safeParse({
					...base,
					supportingFiles: { ...supportingFiles, authorityFileObjectId: "auth-1" },
				}).success
			).toBe(true)
		})

		it.each(["purpose", "attachments", "address", "contactNumber"] as const)(
			"rejects an incomplete form (%s missing)",
			field => {
				const letter = { ...validLetter, [field]: "" }
				expect(SubmitCtcRequestSchema.safeParse({ ...base, letter }).success).toBe(false)
			}
		)
	})

	it("drops proof of authority when not acting for someone else and dedupes file ids", () => {
		const stored = normalizeCtcSupportingFiles({
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: "auth-1",
			principalCopyFileObjectId: "id-1",
		})
		expect(stored).toEqual({
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			principalCopyFileObjectId: "id-1",
		})
		expect(ctcSupportingFileIds(stored)).toEqual(["id-1"])
	})

	it("treats denied and released requests as closed", () => {
		expect(CTC_OPEN_STAGES).not.toContain("denied")
		expect(CTC_OPEN_STAGES).not.toContain("certified_released")
	})
})

describe("RON-237: repeat Certified True Copy requests on one record", () => {
	type Row = Parameters<typeof pickCtcReviewForRecord>[0][number]
	const row = (id: string, stage: Row["stage"], day: number, status = "pending"): Row => ({
		id,
		stage,
		status,
		referenceNo: `CTC-REF-${id}`,
		createdAt: new Date(`2026-12-0${day}T00:00:00.000Z`),
	})

	it.each([
		["certified_released", "completed"],
		["denied", "rejected"],
		["cancelled", "cancelled"],
	] as const)("a %s request no longer blocks a new one", (stage, status) => {
		expect(ctcReviewRowIsOpen({ stage, status })).toBe(false)
	})

	it.each(["received", "under_review", "approved_awaiting_payment", "paid_ready"] as const)(
		"a %s request blocks a new one",
		stage => {
			expect(ctcReviewRowIsOpen({ stage, status: "pending" })).toBe(true)
		}
	)

	it("a closed review whose stage was never repaired does not block (RON-149)", () => {
		expect(ctcReviewRowIsOpen({ stage: "received", status: "cancelled" })).toBe(false)
	})

	it("names the open request in the refusal", () => {
		expect(ctcOpenRequestConflictMessage("CTC-20261204-ABC")).toBe(
			"You already have an open Certified True Copy request (CTC-20261204-ABC) for this record. You can request another once it is released, denied or cancelled."
		)
	})

	it("shows the open request over a later closed one, and keeps the latest release", () => {
		const picked = pickCtcReviewForRecord([
			row("r1", "certified_released", 1, "completed"),
			row("open", "under_review", 2),
			row("r3", "denied", 3, "rejected"),
		])
		expect(picked.shown?.id).toBe("open")
		expect(picked.latestRelease).toEqual({ reviewRequestId: "r1", referenceNo: "CTC-REF-r1" })
	})

	it("shows the latest request when none is open, with the latest of several releases", () => {
		const picked = pickCtcReviewForRecord([
			row("r1", "certified_released", 1, "completed"),
			row("r2", "certified_released", 3, "completed"),
			row("c4", "cancelled", 4, "cancelled"),
		])
		expect(picked.shown?.id).toBe("c4")
		expect(picked.latestRelease).toEqual({ reviewRequestId: "r2", referenceNo: "CTC-REF-r2" })
	})

	it("shows a closed review with an unrepaired open stage as cancelled", () => {
		const picked = pickCtcReviewForRecord([row("x", "paid_ready", 1, "cancelled")])
		expect(picked.shown?.stage).toBe("cancelled")
		expect(picked.latestRelease).toBeNull()
	})

	it("is empty for a record with no CTC", () => {
		expect(pickCtcReviewForRecord([])).toEqual({ shown: null, latestRelease: null })
	})
})
