import { describe, expect, it } from "vitest"

import {
	IDENTITY_SUPPORT_TICKET_URL,
	identitySupportTicketUrl,
	KYC_DUPLICATE_ACCOUNT_BLOCKED_MESSAGE,
	kycDeclinedCustomerMessage,
	kycDuplicateCustomerMessage,
	kycReasonLine,
	kycUnderReviewCustomerMessage,
} from "./kyc-customer-reason"

const link = identitySupportTicketUrl({
	reference: "hv-42",
	reasonCode: "id_unreadable",
})

describe("kyc customer copy", () => {
	it("uses the approved declined sentence and reason lines", () => {
		expect(kycReasonLine("id_unreadable")).toBe("your ID photo was unclear or incomplete")
		expect(kycReasonLine("id_expired")).toBe("the ID you used appears to be expired")
		expect(kycReasonLine("face_mismatch")).toBe("your selfie couldn't be matched to your ID photo")
		expect(kycReasonLine("liveness_failed")).toBe("we couldn't confirm your selfie was taken live")
		expect(kycReasonLine("other")).toBe("we couldn't complete the check with the photos provided")
		expect(kycDeclinedCustomerMessage("id_expired", link)).toBe(
			`We couldn't verify your identity: the ID you used appears to be expired. You can retake your verification anytime. Need help? File a ticket with our support team: ${link}`
		)
	})

	it("uses the approved duplicate sentence and does not offer a retake", () => {
		const duplicate = kycDuplicateCustomerMessage(link)
		expect(duplicate).toBe(
			`This identity is already registered to another Notario.PH account. Please sign in with that account. If you think this is a mistake, file a ticket and we'll look into it: ${link}`
		)
		expect(duplicate.toLowerCase()).not.toContain("try again")
		expect(duplicate.toLowerCase()).not.toContain("pro bono")
		expect(duplicate.toLowerCase()).not.toContain("office hour")
		expect(KYC_DUPLICATE_ACCOUNT_BLOCKED_MESSAGE.startsWith(duplicate.slice(0, 40))).toBe(true)
	})

	it("uses the approved under-review sentence", () => {
		const text = kycUnderReviewCustomerMessage(IDENTITY_SUPPORT_TICKET_URL)
		expect(text).toBe(
			"Your identity verification is under review by our team. This page and your email will update as soon as it's decided. No action needed. Questions? File a ticket: https://support.notario.ph/contact?category=identity"
		)
		expect(text.toLowerCase()).not.toContain("office hour")
		expect(text.toLowerCase()).not.toContain("pro bono")
	})

	it("appends a url-encoded message with the reference and reason code", () => {
		const url = identitySupportTicketUrl({ reference: "hv 1", reasonCode: "face_mismatch" })
		expect(url.startsWith(`${IDENTITY_SUPPORT_TICKET_URL}&message=`)).toBe(true)
		const message = decodeURIComponent(url.split("message=")[1] ?? "")
		expect(message).toContain("Verification reference: hv 1")
		expect(message).toContain("Reason code: face_mismatch")
	})
})
