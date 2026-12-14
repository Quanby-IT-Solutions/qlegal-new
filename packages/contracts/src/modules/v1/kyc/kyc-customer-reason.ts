import { z } from "zod"

/** One client-safe code. Raw HyperVerge flag text never uses this list. */
export const KYC_CLIENT_REASON_CODES = [
	"duplicate_account",
	"id_expired",
	"id_unreadable",
	"face_mismatch",
	"liveness_failed",
	"other",
] as const

export const KycClientReasonCodeSchema = z.enum(KYC_CLIENT_REASON_CODES)

export type KycClientReasonCode = z.infer<typeof KycClientReasonCodeSchema>

export const IDENTITY_SUPPORT_TICKET_URL = "https://support.notario.ph/contact?category=identity"

export function isKycClientReasonCode(value: unknown): value is KycClientReasonCode {
	return typeof value === "string" && (KYC_CLIENT_REASON_CODES as readonly string[]).includes(value)
}

/**
 * Ticket link. `message` carries the verification reference and reason code for support.
 * The category query is already on the base URL.
 */
export function identitySupportTicketUrl(input?: {
	reference?: string | null
	reasonCode?: string | null
}): string {
	const reference = input?.reference?.trim()
	const reasonCode = input?.reasonCode?.trim()
	if (!reference && !reasonCode) return IDENTITY_SUPPORT_TICKET_URL
	const message = [
		reference ? `Verification reference: ${reference}` : null,
		reasonCode ? `Reason code: ${reasonCode}` : null,
	]
		.filter((part): part is string => Boolean(part))
		.join(". ")
	return `${IDENTITY_SUPPORT_TICKET_URL}&message=${encodeURIComponent(message)}`
}

/** Approved reason lines. `duplicate_account` uses its own sentence. */
export function kycReasonLine(code: Exclude<KycClientReasonCode, "duplicate_account">): string {
	switch (code) {
		case "id_unreadable":
			return "your ID photo was unclear or incomplete"
		case "id_expired":
			return "the ID you used appears to be expired"
		case "face_mismatch":
			return "your selfie couldn't be matched to your ID photo"
		case "liveness_failed":
			return "we couldn't confirm your selfie was taken live"
		case "other":
			return "we couldn't complete the check with the photos provided"
	}
}

export function kycDeclinedCustomerMessage(code: KycClientReasonCode, link: string): string {
	if (code === "duplicate_account") return kycDuplicateCustomerMessage(link)
	return `We couldn't verify your identity: ${kycReasonLine(code)}. You can retake your verification anytime. Need help? File a ticket with our support team: ${link}`
}

export function kycDuplicateCustomerMessage(link: string): string {
	return `This identity is already registered to another Notario.PH account. Please sign in with that account. If you think this is a mistake, file a ticket and we'll look into it: ${link}`
}

export function kycUnderReviewCustomerMessage(link: string): string {
	return `Your identity verification is under review by our team. This page and your email will update as soon as it's decided. No action needed. Questions? File a ticket: ${link}`
}

/** API conflict when a duplicate block refuses another attempt. */
export const KYC_DUPLICATE_ACCOUNT_BLOCKED_MESSAGE = kycDuplicateCustomerMessage(
	IDENTITY_SUPPORT_TICKET_URL
)
