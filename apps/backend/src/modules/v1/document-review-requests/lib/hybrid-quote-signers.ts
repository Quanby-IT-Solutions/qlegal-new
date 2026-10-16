/** Hybrid sessions mix in-person and video signers, so they need more than the ENP and client. */
export const HYBRID_MIN_SESSION_SIGNERS = 3

/** Returns an error message when a hybrid notarization quote has too few signers. */
export function hybridQuoteSignerError(args: {
	sessionMode: "remote" | "in_person" | "hybrid"
	isConsultation: boolean
	signerCount: number
}): string | null {
	if (args.sessionMode !== "hybrid" || args.isConsultation) return null
	if (args.signerCount >= HYBRID_MIN_SESSION_SIGNERS) return null
	return `Hybrid sessions need at least ${HYBRID_MIN_SESSION_SIGNERS} signers (the notary, the client, and at least one more). Add a witness or another principal, or use a remote or in-person session.`
}
