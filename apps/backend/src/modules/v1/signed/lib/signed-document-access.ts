export type SignedDocumentViewerRelation = "owner" | "invited_signer"

export type AssignedDocumentSignerRole =
	| "principal"
	| "witness"
	| "notary"
	| string
	| null
	| undefined

/**
 * Whether this completed document should appear in signed.listDocuments for the
 * current user. Booking clients see every document on their appointment.
 * Invited users see a row only when they were assigned as a principal (signer)
 * on that document — witnesses are viewers only and are excluded.
 */
export function isVisibleOnSignedDocumentList(input: {
	isBookingClient: boolean
	signerRole: AssignedDocumentSignerRole
}): boolean {
	if (input.isBookingClient) return true
	return input.signerRole === "principal"
}

export function resolveSignedDocumentViewerRelation(input: {
	isBookingClient: boolean
	signerRole: AssignedDocumentSignerRole
}): SignedDocumentViewerRelation | null {
	if (!isVisibleOnSignedDocumentList(input)) return null
	return input.isBookingClient ? "owner" : "invited_signer"
}

/** Owners and invited principals may see the sealed-PDF password. Witnesses never do. */
export function shouldRevealSignedDocumentPassword(
	relation: SignedDocumentViewerRelation | null
): boolean {
	return relation === "owner" || relation === "invited_signer"
}

/** Certified true copy and void requests stay with the booking client. */
export function canRequestCertifiedTrueCopyOrVoid(
	relation: SignedDocumentViewerRelation | null
): boolean {
	return relation === "owner"
}
