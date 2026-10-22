import { HYBRID_MIN_SESSION_SIGNERS } from "@repo/contracts"

export { HYBRID_MIN_SESSION_SIGNERS }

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
