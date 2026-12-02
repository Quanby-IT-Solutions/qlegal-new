import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

/**
 * Whether the ENP may correct one signer's email from the roster (QUA-716).
 *
 * This is the UI's copy of the server's eligibility rule, and it exists only to
 * avoid offering an action that would be refused. The server decides for real,
 * under the row locks that perform the revocation (QUA-711), so a stale tab
 * that still shows the button cannot bypass anything — it just gets a 409.
 */

export type RosterSigner = ListMeetingDocumentSignersResult["signers"][number]

export type SignerEmailCorrectionBlock =
	| "no-slot"
	| "notary"
	| "signed"
	| "session-closed"
	| "not-permitted"

/** Why the action is unavailable, in one short line for a tooltip. */
export const SIGNER_EMAIL_CORRECTION_BLOCK_REASON: Record<SignerEmailCorrectionBlock, string> = {
	"no-slot": "This signer is not on the in-house signing roster yet.",
	notary: "The notary public's own address is not corrected here.",
	signed: "This signer has already signed.",
	"session-closed": "This signing session has closed.",
	"not-permitted": "Only the notary public on this document can correct a signer's email.",
}

/** Project statuses where a correction is still meaningful, mirroring the server's. */
const OPEN_STATUSES = new Set<string>(["pending_signatures", "partially_signed"])

export type SignerEmailCorrectionContext = {
	/** The owning ENP, or a secretary who may act for them. */
	canCorrect: boolean
	quicksignProjectId: string | null | undefined
	notarizationStatus: ListMeetingDocumentSignersResult["notarizationStatus"] | undefined
}

/**
 * Null when the correction may be offered, otherwise the reason it may not.
 *
 * Order matters: permission is checked first so the control is simply absent
 * for someone who could never use it, rather than teasing a disabled button.
 */
export function signerEmailCorrectionBlock(
	signer: RosterSigner,
	context: SignerEmailCorrectionContext
): SignerEmailCorrectionBlock | null {
	if (!context.canCorrect) return "not-permitted"
	if (!context.quicksignProjectId || !signer.quicksignSignerId) return "no-slot"
	if (signer.role === "notary") return "notary"
	if (signer.status === "signed" || signer.signedAt) return "signed"
	// A missing status means the project row has not been read yet; the server
	// still guards it, so an unknown status is treated as open rather than
	// hiding a control the ENP legitimately needs mid-session.
	if (context.notarizationStatus && !OPEN_STATUSES.has(context.notarizationStatus)) {
		return "session-closed"
	}
	return null
}

export function canCorrectSignerEmail(
	signer: RosterSigner,
	context: SignerEmailCorrectionContext
): boolean {
	return signerEmailCorrectionBlock(signer, context) === null
}

/** The same shape the server accepts, so an obviously bad address never leaves the dialog. */
export function isPlausibleEmail(value: string): boolean {
	const email = value.trim().toLowerCase()
	if (!email || email.length > 254 || /\s/.test(email)) return false
	const parts = email.split("@")
	if (parts.length !== 2) return false
	const [local, domain] = parts as [string, string]
	if (!local || !domain || !domain.includes(".")) return false
	return !domain.startsWith(".") && !domain.endsWith(".")
}

/** What the ENP must understand before confirming. */
export const SIGNER_EMAIL_CORRECTION_CONSEQUENCES = [
	"The person at the old address loses access to this signing session immediately, even if they have it open.",
	"A new invitation with a fresh link is sent to the corrected address.",
	"Fields already placed for this signer are kept. Other signers are not affected.",
] as const
