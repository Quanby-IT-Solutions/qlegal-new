import { PDFDocument } from "pdf-lib"
import { hex, pageContent, pageImageCount } from "./ctc-letterhead.test-utils"

import {
	ApproveCtcReviewSchema,
	CTC_COMMISSION_VERIFICATION_LABELS,
	CTC_DENIAL_REASON_DESCRIPTIONS,
	CTC_ENF_NAME,
	CTC_RECORD_FOR_RELEASE_LABELS,
	DenyCtcReviewSchema,
} from "@repo/contracts"

import { renderTransactionalEmail } from "@/services/email/transactional-templates"

import {
	CTC_DECISION_OPEN_STAGES,
	ctcLetterContext,
	ctcLetterFilename,
	isCtcDecisionOpen,
	normalizeCtcApproval,
} from "./ctc-decision"
import {
	buildCtcApprovalLetter,
	buildCtcDenialLetter,
	buildCtcReleaseNotice,
	CTC_APPROVAL_TITLE,
	CTC_DEFAULT_MODE_OF_RELEASE,
	CTC_DENIAL_TITLE,
	ctcLetterDocument,
	releaseNoticeDocument,
	renderLetterEmailBody,
	renderLetterPdf,
} from "./ctc-letters"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))
jest.mock("@/config/env.config", () => ({
	publicAppUrl: () => "http://localhost:3001",
	privacyPolicyUrl: () => "http://localhost:3001/privacy",
	termsUrl: () => "http://localhost:3001/terms",
}))

const issuedAt = new Date("2026-11-23T02:00:00.000Z")

const context = ctcLetterContext({
	issuedAt,
	referenceNo: "CTC-20261123-ABCDEF",
	requestLetter: {
		dateOfRequest: "November 20, 2026",
		requestingPartyName: "Juan Dela Cruz",
		enpName: "ignored",
		dateOfNotarization: "ignored",
		commissionNo: "NPN-LETTER",
		documentType: "ignored",
		principals: "ignored",
		enfName: "ignored",
		enbDocEntryNo: "ignored",
		purpose: "Bank requirement",
		attachments: "Valid ID",
		address: "1 Rizal St, Quezon City",
		email: "juan@example.com",
		contactNumber: "+639171234567",
		signature: { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "drawn" },
		signedAt: "2026-11-20T01:00:00.000Z",
	},
	clientEmail: "account@example.com",
	clientName: "Juan Profile",
	act: {
		executedAt: new Date("2026-11-10T02:00:00.000Z"),
		title: "Deed of Absolute Sale",
		parties: [
			{ name: "Juan Dela Cruz", role: "principal" },
			{ name: "Pedro Witness", role: "witness" },
		],
		entryNumber: "62-23-11-2026",
		actNumber: "62",
	},
	enp: {
		name: "Atty. Ana Santos",
		commissionNo: "NPN-2026-00013",
		address: "2 Ayala Ave, Makati",
		email: "ana@example.com",
	},
})

const approval = normalizeCtcApproval(
	ApproveCtcReviewSchema.parse({
		id: "r1",
		commissionVerification: ["valid_on_notarization_date"],
		commissionValidFrom: "2025-01-01",
		commissionValidTo: "2027-12-31",
		recordVerification: ["enb_entry_matched", "enb_entry_matched"],
		recordsApproved: ["notarized_document", "other"],
		recordsApprovedOther: "Audit trail",
		additionalAttachments: ["Official receipt"],
	})
)

const approvalLetter = buildCtcApprovalLetter({
	...context,
	approval: { ...approval, additionalAttachments: approval.additionalAttachments },
})

const denialLetter = buildCtcDenialLetter({
	...context,
	denial: {
		reasons: ["lack_of_authorization", "other"],
		otherReason: "Unreadable ID",
		explanation: "The ID could not be read.",
		requirements: ["Clear copy of a valid ID", "Special power of attorney"],
	},
})

function textOf(letter: Parameters<typeof ctcLetterDocument>[0]) {
	return renderLetterEmailBody(ctcLetterDocument(letter)).text
}

describe("RON-125 CTC letters", () => {
	it("fills the letter from the record, the Copy Request letter and the ENP profile", () => {
		expect(context.to).toEqual({
			name: "Juan Dela Cruz",
			address: "1 Rizal St, Quezon City",
			email: "juan@example.com",
		})
		expect(context.details).toEqual({
			enpName: "Atty. Ana Santos",
			commissionNo: "NPN-2026-00013",
			dateOfNotarization: "November 10, 2026",
			documentType: "Deed of Absolute Sale",
			principals: "Juan Dela Cruz",
			enf: CTC_ENF_NAME,
			enbEntryNo: "62-23-11-2026",
		})
		expect(context.signatory).toEqual({
			name: "Atty. Ana Santos",
			address: "2 Ayala Ave, Makati",
			email: "ana@example.com",
		})
	})

	it("issues the official Approval letter, signed by the ENP, with no placeholders", () => {
		const text = textOf(approvalLetter)
		expect(text).toContain(CTC_APPROVAL_TITLE)
		expect(text).toContain("Date of Approval: November 23, 2026")
		expect(text).toContain("Request Reference No.: CTC-20261123-ABCDEF")
		expect(text).toContain("Date of Request: November 20, 2026")
		expect(text).toContain("A.M. No. 24-10-14-SC")
		expect(text).toContain("Republic Act No. 10173")
		expect(text).toContain(`[X] ${CTC_COMMISSION_VERIFICATION_LABELS.valid_on_notarization_date}`)
		expect(text).toContain(`[ ] ${CTC_COMMISSION_VERIFICATION_LABELS.referred_to_oena}`)
		expect(text).toContain("From 2025-01-01 To 2027-12-31")
		expect(text).toContain("III. Records approved for release")
		expect(text).toContain(`[X] ${CTC_RECORD_FOR_RELEASE_LABELS.notarized_document}`)
		expect(text).toContain("[X] Other: Audit trail")
		expect(text).toContain("Atty. Ana Santos\n2 Ayala Ave, Makati\nana@example.com")
		expect(text).toContain("- Official receipt")
		expect(text).not.toMatch(/Mode of Release:|Date of Release:/)
		expect(text).toContain("will appear on a separate release notice")
		expect(text).not.toMatch(/\[(Name|Address|ENP|placeholder)/i)
		expect(text).not.toMatch(/chrisma|Maxwell/i)
		expect(text).not.toMatch(/payment has been received/i)
	})

	it("dedupes ticked results and keeps Other text only when Other is ticked", () => {
		expect(approval.recordVerification).toEqual(["enb_entry_matched"])
		const noOther = normalizeCtcApproval(
			ApproveCtcReviewSchema.parse({
				id: "r1",
				commissionVerification: ["referred_to_oena"],
				recordVerification: ["enb_entry_matched"],
				recordsApproved: ["enb_entry"],
				recordsApprovedOther: "ignored",
			})
		)
		expect(noOther.recordsApprovedOther).toBeNull()
	})

	it("issues the official Denial letter with the reasons, requirements and resubmit section", () => {
		const text = textOf(denialLetter)
		expect(text).toContain(CTC_DENIAL_TITLE)
		expect(text).toContain("Denial Reference No.: CTC-20261123-ABCDEF")
		expect(text).toContain(
			`[X] Lack of Authorization – ${CTC_DENIAL_REASON_DESCRIPTIONS.lack_of_authorization}`
		)
		expect(text).toContain("[X] Other: Unreadable ID")
		expect(text).toContain("[ ] No Matching Records Located")
		expect(text).toContain("1. Clear copy of a valid ID\n2. Special power of attorney")
		expect(text).toContain("IV. Right to Resubmit or Seek Further Clarification")
		expect(text).toContain("Subsequent platform and processing fee will apply during this process.")
		expect(text).toContain(`${CTC_ENF_NAME}\nwww.quanbylegal.com`)
		expect(text).toContain("Atty. Ana Santos")
		expect(text).not.toMatch(/chrisma|Maxwell/i)
		expect(text).not.toMatch(/non-refundable|fee paid/i)
	})

	it("renders both letters to PDF", async () => {
		for (const letter of [approvalLetter, denialLetter]) {
			const bytes = await renderLetterPdf(ctcLetterDocument(letter))
			expect(bytes.subarray(0, 5).toString()).toBe("%PDF-")
			expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1)
		}
		// RON-140: branded letterhead on every page, real checkboxes (no [X] text).
		for (const letter of [approvalLetter, denialLetter]) {
			const pdf = await PDFDocument.load(await renderLetterPdf(ctcLetterDocument(letter)))
			for (let i = 0; i < pdf.getPageCount(); i++) {
				expect(pageImageCount(pdf, i)).toBeGreaterThanOrEqual(2)
				expect(pageContent(pdf, i)).not.toContain(hex("[X]"))
			}
		}
		expect(ctcLetterFilename(approvalLetter)).toBe("Notice-of-Approval-CTC-20261123-ABCDEF.pdf")
		expect(ctcLetterFilename(denialLetter)).toBe(
			"Notice-of-Declined-Request-CTC-20261123-ABCDEF.pdf"
		)
	})

	it("emails the letter itself (the same snapshot), with a link to the request", () => {
		const email = renderTransactionalEmail("ctc_request_approved", {
			letter: JSON.stringify(approvalLetter),
			reviewUrl: "https://example.test/upload-document/r1",
		})
		expect(email.subject).toContain("CTC-20261123-ABCDEF")
		expect(email.text).toContain(CTC_APPROVAL_TITLE)
		expect(email.text).toContain("fee quote next")
		expect(email.html).toContain("https://example.test/upload-document/r1")
		const denied = renderTransactionalEmail("ctc_request_denied", {
			letter: JSON.stringify(denialLetter),
		})
		expect(denied.text).toContain("No fee is due")
	})

	it("builds the release notice with Mode and Date of Release (approval letter unchanged)", () => {
		const notice = buildCtcReleaseNotice({
			releasedAt: new Date("2026-11-25T03:00:00.000Z"),
			referenceNo: "CTC-20261123-ABCDEF",
			to: context.to,
			documentTitle: "Deed of Absolute Sale",
			downloadUrl: "https://example.test/download",
			signatory: context.signatory,
		})
		const text = renderLetterEmailBody(releaseNoticeDocument(notice)).text
		expect(text).toContain(`Mode of Release: ${CTC_DEFAULT_MODE_OF_RELEASE}`)
		expect(text).toContain("Date of Release: November 25, 2026")
		expect(text).toContain("https://example.test/download")
		const email = renderTransactionalEmail("ctc_release_notice", { notice: JSON.stringify(notice) })
		expect(email.text).toContain("Mode of Release")
		expect(textOf(approvalLetter)).not.toContain("Date of Release:")
	})

	it("lets the ENP decide only while the request is Received or Under Review", () => {
		expect(CTC_DECISION_OPEN_STAGES).toEqual(["received", "under_review"])
		expect(isCtcDecisionOpen({ ctcStage: "received", ctcDecision: null })).toBe(true)
		expect(isCtcDecisionOpen({ ctcStage: "under_review", ctcDecision: null })).toBe(true)
		expect(
			isCtcDecisionOpen({ ctcStage: "approved_awaiting_payment", ctcDecision: "approved" })
		).toBe(false)
		expect(isCtcDecisionOpen({ ctcStage: "denied", ctcDecision: "denied" })).toBe(false)
		expect(isCtcDecisionOpen({ ctcStage: null, ctcDecision: null })).toBe(false)
	})

	describe("decision input validation", () => {
		it("blocks a denial without a reason or an explanation, and Other without text", () => {
			const ok = { id: "r1", reasons: ["lack_of_authorization"], explanation: "x" }
			expect(DenyCtcReviewSchema.safeParse(ok).success).toBe(true)
			expect(DenyCtcReviewSchema.safeParse({ ...ok, reasons: [] }).success).toBe(false)
			expect(DenyCtcReviewSchema.safeParse({ ...ok, explanation: " " }).success).toBe(false)
			expect(DenyCtcReviewSchema.safeParse({ ...ok, reasons: ["other"] }).success).toBe(false)
			expect(DenyCtcReviewSchema.safeParse({ ...ok, reasons: ["missing_documents"] }).success).toBe(
				false
			)
		})

		it("requires verification results and records approved on an approval", () => {
			const ok = {
				id: "r1",
				commissionVerification: ["referred_to_oena"],
				recordVerification: ["enb_entry_matched"],
				recordsApproved: ["enb_entry"],
			}
			expect(ApproveCtcReviewSchema.safeParse(ok).success).toBe(true)
			expect(ApproveCtcReviewSchema.safeParse({ ...ok, commissionVerification: [] }).success).toBe(
				false
			)
			expect(ApproveCtcReviewSchema.safeParse({ ...ok, recordsApproved: [] }).success).toBe(false)
			expect(ApproveCtcReviewSchema.safeParse({ ...ok, recordsApproved: ["other"] }).success).toBe(
				false
			)
			expect(
				ApproveCtcReviewSchema.safeParse({
					...ok,
					commissionValidFrom: "2027-01-01",
					commissionValidTo: "2026-01-01",
				}).success
			).toBe(false)
		})
	})
})
