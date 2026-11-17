/**
 * Eligibility for correcting a mistyped signer email (QUA-711).
 *
 * Kept pure so every refusal is testable without a database: the service takes
 * the row locks, calls `signerEmailReassignRefusal`, and only writes when it
 * returns null.
 */

/** Project statuses where a correction is still meaningful. `draft` uses the add/set-signer flows. */
const OPEN_PROJECT_STATUSES = new Set(["pending_signatures", "partially_signed"])

/** The notary's own address is not corrected this way; see the ticket's out-of-scope list. */
const REASSIGNABLE_ROLES = new Set(["principal", "witness"])

export type SignerEmailReassignRefusalCode =
	| "PROJECT_NOT_QSIGN"
	| "PROJECT_CLOSED"
	| "CEREMONY_CLOSED"
	| "RECIPIENT_NOT_FOUND"
	| "ROLE_NOT_REASSIGNABLE"
	| "ALREADY_SIGNED"
	| "EMAIL_INVALID"
	| "EMAIL_UNCHANGED"
	| "EMAIL_IN_USE"
	| "NOT_AUTHORIZED"

export type SignerEmailReassignRefusal = {
	code: SignerEmailReassignRefusalCode
	/** 403 for authorization, 400 for a bad address, 409 for a closed or signed ceremony. */
	status: 400 | 403 | 409
	message: string
}

export type ReassignEligibilityInput = {
	project: { signingProvider: string | null; status: string }
	/** True when the linked appointment has closed the ceremony (ended, cancelled, declined). */
	ceremonyClosed: boolean
	recipient: { id: string; role: string; email: string; signedAt: Date | null } | null
	/** A linked `meeting_signature_requests` row for this slot already marked signed. */
	meetingSigned: boolean
	/**
	 * This slot already has ink on at least one field. `signed_at` on the slot is
	 * only stamped at Complete, so a signer who applied a mark and stopped short
	 * still has to block the correction: reassigning would leave their signature
	 * on the document attributed to whoever takes the slot next.
	 */
	hasSignedFields: boolean
	/** Every other slot's email on the same project, normalized. */
	otherEmails: string[]
	newEmail: string
	actor: { isOwningEnp: boolean; isAssignedSecretary: boolean }
}

/** Trim + lowercase. The stored address and every comparison use this form. */
export function normalizeSignerEmail(email: string): string {
	return email.trim().toLowerCase()
}

/**
 * Deliberately permissive: a single `@` with text either side and a dot in the
 * domain. The address is a delivery target chosen by the ENP, not a credential,
 * and over-strict validation refuses real addresses.
 */
export function isPlausibleSignerEmail(email: string): boolean {
	if (!email || email.length > 254 || /\s/.test(email)) return false
	const parts = email.split("@")
	if (parts.length !== 2) return false
	const [local, domain] = parts as [string, string]
	if (!local || !domain || !domain.includes(".")) return false
	return !domain.startsWith(".") && !domain.endsWith(".")
}

const REFUSALS: Record<SignerEmailReassignRefusalCode, Omit<SignerEmailReassignRefusal, "code">> = {
	PROJECT_NOT_QSIGN: {
		status: 409,
		message: "This document is not using in-house signing in Notario.PH by Qlegal.",
	},
	PROJECT_CLOSED: {
		status: 409,
		message: "This signing has closed, so signer emails can no longer be corrected.",
	},
	CEREMONY_CLOSED: {
		status: 409,
		message: "This session has ended, so signer emails can no longer be corrected.",
	},
	RECIPIENT_NOT_FOUND: { status: 409, message: "That signer is not on this document." },
	ROLE_NOT_REASSIGNABLE: {
		status: 409,
		message: "Only a principal's or witness's email can be corrected here.",
	},
	ALREADY_SIGNED: {
		status: 409,
		message: "This signer has already signed, so their email can no longer be corrected.",
	},
	EMAIL_INVALID: { status: 400, message: "Enter a valid email address for this signer." },
	EMAIL_UNCHANGED: { status: 400, message: "That is already this signer's email address." },
	EMAIL_IN_USE: {
		status: 400,
		message: "Another signer on this document already uses that email address.",
	},
	NOT_AUTHORIZED: {
		status: 403,
		message: "Only the notary public on this document can correct a signer's email.",
	},
}

function refuse(code: SignerEmailReassignRefusalCode): SignerEmailReassignRefusal {
	return { code, ...REFUSALS[code] }
}

/**
 * The first reason this correction must be refused, or null when it may proceed.
 *
 * Authorization is checked first so an unauthorized caller learns nothing about
 * the ceremony's state from the refusal they get back.
 */
export function signerEmailReassignRefusal(
	input: ReassignEligibilityInput
): SignerEmailReassignRefusal | null {
	if (!input.actor.isOwningEnp && !input.actor.isAssignedSecretary) return refuse("NOT_AUTHORIZED")
	if (input.project.signingProvider !== "qsign") return refuse("PROJECT_NOT_QSIGN")
	if (!OPEN_PROJECT_STATUSES.has(input.project.status)) return refuse("PROJECT_CLOSED")
	if (input.ceremonyClosed) return refuse("CEREMONY_CLOSED")
	if (!input.recipient) return refuse("RECIPIENT_NOT_FOUND")
	if (!REASSIGNABLE_ROLES.has(input.recipient.role)) return refuse("ROLE_NOT_REASSIGNABLE")
	if (input.recipient.signedAt || input.meetingSigned || input.hasSignedFields) {
		return refuse("ALREADY_SIGNED")
	}

	const next = normalizeSignerEmail(input.newEmail)
	if (!isPlausibleSignerEmail(next)) return refuse("EMAIL_INVALID")
	if (next === normalizeSignerEmail(input.recipient.email)) return refuse("EMAIL_UNCHANGED")
	if (input.otherEmails.some(email => normalizeSignerEmail(email) === next)) {
		return refuse("EMAIL_IN_USE")
	}
	return null
}
