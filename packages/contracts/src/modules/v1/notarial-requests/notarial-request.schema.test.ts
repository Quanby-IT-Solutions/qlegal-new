import { describe, expect, it } from "vitest"

import {
	buildNotarialCtcAcknowledgment,
	buildNotarialCtcApprovalNotice,
	buildNotarialCtcDenialNotice,
	buildNotarialCtcRequestLetter,
	NOTARIAL_CTC_REQUEST_PROCESSING_NOTE,
	notarialRequestDocumentFilename,
} from "./notarial-request-letters.js"
import {
	ENP_AGREE_SIGNATURE_REQUIRED_MESSAGE,
	isNotarialRequestOpen,
	NOTARIAL_REQUEST_FEE_INVALID_MESSAGE,
	NOTARIAL_REQUEST_STATUSES,
	NotarialRequestEnpDecisionInputSchema,
	NotarialRequestEnpFeeInputSchema,
	NotarialRequestEntryMatchResultSchema,
	SubmitCtcNotarialRequestSchema,
} from "./notarial-request.schema.js"

const SIGNATURE = { imageDataUrl: "data:image/png;base64,iVBORw0KGgo=", signatureType: "drawn" }

const validSubmit = {
	enpUserId: "enp-1",
	entryNumber: "1-001-04-2026",
	letter: {
		dateOfRequest: "December 7, 2026",
		requestingPartyName: "Juan Dela Cruz",
		address: "Legazpi City",
		email: "juan@example.com",
		contactNumber: "09171234567",
		purpose: "verification",
		record: {},
	},
	files: { validIdFileObjectId: "file-id", actingOnBehalf: false },
	signature: SIGNATURE,
}

describe("SubmitCtcNotarialRequestSchema", () => {
	it("accepts a complete request with the notarized document upload left out", () => {
		expect(SubmitCtcNotarialRequestSchema.safeParse(validSubmit).success).toBe(true)
	})

	it("requires the valid ID", () => {
		const r = SubmitCtcNotarialRequestSchema.safeParse({
			...validSubmit,
			files: { validIdFileObjectId: "", actingOnBehalf: false },
		})
		expect(r.success).toBe(false)
	})

	it("requires proof of authority when acting for someone else", () => {
		const r = SubmitCtcNotarialRequestSchema.safeParse({
			...validSubmit,
			files: { validIdFileObjectId: "file-id", actingOnBehalf: true },
		})
		expect(r.success).toBe(false)
		expect(JSON.stringify(r.error?.issues)).toContain("authorityFileObjectId")
	})

	it("requires the ENB entry number and the ENP", () => {
		expect(
			SubmitCtcNotarialRequestSchema.safeParse({ ...validSubmit, entryNumber: " " }).success
		).toBe(false)
		expect(
			SubmitCtcNotarialRequestSchema.safeParse({ ...validSubmit, enpUserId: "" }).success
		).toBe(false)
	})
})

describe("NotarialRequestEnpDecisionInputSchema", () => {
	it("needs verification results to agree", () => {
		const r = NotarialRequestEnpDecisionInputSchema.safeParse({
			id: "r1",
			decision: "agreed",
			note: "Matches my ENB",
		})
		expect(r.success).toBe(false)
	})

	const AGREE = {
		id: "r1",
		decision: "agreed",
		note: "Matches my ENB",
		verification: {
			commissionResult: "valid",
			recordResults: ["enb_matched"],
			releaseItems: ["notarized_document"],
		},
		feePhp: 750,
	}

	it("accepts a signed agreement with verification results", () => {
		const r = NotarialRequestEnpDecisionInputSchema.safeParse({ ...AGREE, signature: SIGNATURE })
		expect(r.success).toBe(true)
	})

	it("needs the ENP's e-signature to agree", () => {
		const r = NotarialRequestEnpDecisionInputSchema.safeParse(AGREE)
		expect(r.success).toBe(false)
		expect(r.error?.issues.map(i => i.message)).toContain(ENP_AGREE_SIGNATURE_REQUIRED_MESSAGE)
	})

	it("needs the ENP to set the processing fee (whole pesos, 1 to 50,000) to agree", () => {
		const noFee: Partial<typeof AGREE> = { ...AGREE }
		delete noFee.feePhp
		const missing = NotarialRequestEnpDecisionInputSchema.safeParse({
			...noFee,
			signature: SIGNATURE,
		})
		expect(missing.success).toBe(false)
		expect(missing.error?.issues.map(i => i.message)).toContain(NOTARIAL_REQUEST_FEE_INVALID_MESSAGE)
		for (const bad of [0, -1, 10.5, 50_001]) {
			expect(
				NotarialRequestEnpDecisionInputSchema.safeParse({ ...AGREE, feePhp: bad, signature: SIGNATURE })
					.success
			).toBe(false)
		}
		for (const ok of [1, 550, 50_000]) {
			expect(
				NotarialRequestEnpDecisionInputSchema.safeParse({ ...AGREE, feePhp: ok, signature: SIGNATURE })
					.success
			).toBe(true)
		}
	})

	it("does not ask for a fee when the ENP disagrees", () => {
		expect(
			NotarialRequestEnpDecisionInputSchema.safeParse({
				id: "r1",
				decision: "disagreed",
				note: "No",
				reasons: ["no_matching_records"],
			}).success
		).toBe(true)
	})

	it("needs at least one reason to disagree", () => {
		expect(
			NotarialRequestEnpDecisionInputSchema.safeParse({
				id: "r1",
				decision: "disagreed",
				note: "Does not match",
			}).success
		).toBe(false)
		expect(
			NotarialRequestEnpDecisionInputSchema.safeParse({
				id: "r1",
				decision: "disagreed",
				note: "Does not match",
				reasons: ["no_matching_records"],
			}).success
		).toBe(true)
	})
})

describe("NotarialRequestEnpFeeInputSchema", () => {
	it("takes a whole-peso fee from 1 to 50,000", () => {
		expect(NotarialRequestEnpFeeInputSchema.safeParse({ id: "r1", feePhp: 900 }).success).toBe(true)
		expect(NotarialRequestEnpFeeInputSchema.safeParse({ id: "r1", feePhp: 0 }).success).toBe(false)
		expect(NotarialRequestEnpFeeInputSchema.safeParse({ id: "r1", feePhp: 50_001 }).success).toBe(false)
		expect(NotarialRequestEnpFeeInputSchema.safeParse({ id: "r1" }).success).toBe(false)
	})
})

describe("no eDST in the Notarial Request flow", () => {
	it("has no eDST status (a Certified True Copy is eDST exempt)", () => {
		expect(NOTARIAL_REQUEST_STATUSES.some(s => /edst/i.test(s))).toBe(false)
	})
})

describe("entry match privacy", () => {
	it("allows only the matched flag", () => {
		expect(NotarialRequestEntryMatchResultSchema.safeParse({ matched: true }).success).toBe(true)
		expect(
			NotarialRequestEntryMatchResultSchema.safeParse({ matched: true, principals: "X" }).success
		).toBe(false)
	})
})

describe("letters", () => {
	it("fills the request letter with the template wording", () => {
		const doc = buildNotarialCtcRequestLetter({
			requestingPartyName: "Juan Dela Cruz",
			enpName: "Atty. Maria Santos",
			purpose: "due diligence",
			enbEntryNo: "1-001-04-2026",
		})
		const text = JSON.stringify(doc.blocks)
		expect(text).toContain("I/We, Juan Dela Cruz, respectfully request verification")
		expect(text).toContain("Whether Atty. Maria Santos held a valid and subsisting")
		expect(text).toContain("This request is being made for due diligence.")
		expect(text).toContain(NOTARIAL_CTC_REQUEST_PROCESSING_NOTE)
		// The fee is set by the ENP now, not fixed.
		expect(NOTARIAL_CTC_REQUEST_PROCESSING_NOTE).not.toMatch(/Qredit|500|550/)
	})

	it("shows the ENP-set fee as the total on the Acknowledgment, with no Qredit line", () => {
		const doc = buildNotarialCtcAcknowledgment({
			dateLabel: "December 8, 2026",
			referenceNo: "CTC-20261207-ABC123",
			requester: { name: "Juan", address: "Legazpi", email: "j@example.com" },
			dateOfRequest: "December 7, 2026",
			record: {
				enpName: "Atty. Maria Santos",
				commissionNo: "2026-001",
				dateOfNotarization: "April 1, 2026",
				documentType: "Affidavit",
				principals: "Juan",
				enbEntryNo: "1-001-04-2026",
			},
			feePhp: 750,
		})
		const feeRows = doc.blocks.find(
			b =>
				b.type === "rows" &&
				b.rows.some(r => r.label === "Standard Verification and Records Processing Fee")
		)
		expect(feeRows && "rows" in feeRows ? feeRows.rows : []).toEqual([
			{ label: "Description", value: "Amount" },
			{ label: "Standard Verification and Records Processing Fee", value: "₱750.00" },
			{ label: "Total", value: "₱750.00" },
		])
		const text = JSON.stringify(doc.blocks)
		expect(text).not.toMatch(/Qredit|Platform Fee|550|₱50\b/)
		expect(text).toContain("II. PROCESSING FEE")
	})

	it("ticks only the chosen verification results and signs as the ENP", () => {
		const doc = buildNotarialCtcApprovalNotice({
			dateOfApproval: "December 8, 2026",
			referenceNo: "CTC-20261207-ABC123",
			requester: { name: "Juan", address: "Legazpi", email: "j@example.com" },
			dateOfRequest: "December 7, 2026",
			record: {
				enpName: "Atty. Maria Santos",
				commissionNo: "2026-001",
				dateOfNotarization: "April 1, 2026",
				documentType: "Affidavit",
				principals: "Juan",
				enbEntryNo: "1-001-04-2026",
			},
			commissionResult: "valid",
			commissionValidFrom: "",
			commissionValidTo: "",
			recordResults: ["enb_matched"],
			releaseItems: ["notarized_document"],
			releaseOther: "",
			modeOfRelease: "Electronic",
			dateOfRelease: "December 8, 2026",
			enpSignatory: { name: "Atty. Maria Santos", address: "Legazpi", email: "m@example.com" },
			attachments: [],
		})
		const checked = doc.blocks.filter(b => b.type === "check" && b.checked)
		expect(checked).toHaveLength(3)
		const signature = doc.blocks.find(b => b.type === "signature")
		expect(signature && "name" in signature ? signature.name : "").toBe("ATTY. MARIA SANTOS")
	})

	it("lists three requirement lines on the denial notice", () => {
		const doc = buildNotarialCtcDenialNotice({
			dateOfDenial: "December 8, 2026",
			denialReferenceNo: "CTC-20261207-ABC123-D",
			requester: { name: "Juan", address: "", email: "" },
			dateOfRequest: "December 7, 2026",
			record: {
				enpName: "",
				commissionNo: "",
				dateOfNotarization: "",
				documentType: "",
				principals: "",
				enbEntryNo: "",
			},
			reasons: ["no_matching_records"],
			reasonOther: "",
			explanation: "No entry found",
			requirements: ["Submit a copy of the document"],
		})
		const numbered = doc.blocks.find(b => b.type === "numbered")
		expect(numbered && "items" in numbered ? numbered.items : []).toHaveLength(3)
	})

	it("names files by kind and reference", () => {
		expect(notarialRequestDocumentFilename("approval", "CTC-20261207-ABC123")).toBe(
			"CTC-Notice-of-Approval-CTC-20261207-ABC123.pdf"
		)
	})

	it("treats released, declined and cancelled as closed", () => {
		expect(isNotarialRequestOpen("submitted")).toBe(true)
		expect(isNotarialRequestOpen("approved_released")).toBe(false)
		expect(isNotarialRequestOpen("declined")).toBe(false)
	})
})
