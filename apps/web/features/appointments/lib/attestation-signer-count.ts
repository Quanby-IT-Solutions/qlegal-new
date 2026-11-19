import type { AttestationSignerCount } from "@repo/contracts"

/**
 * "individual" or "multiple" for a document's attestation templates: its principals
 * (affiants), not witnesses or the notary. Same rule as the backend's
 * `resolveDocumentAttestationSignerCount`. Unknown signers read as "individual",
 * the backend default.
 */
export function attestationSignerCountFromSigners(
	signers:
		| ReadonlyArray<{ userId?: string | null; email?: string | null; role: string }>
		| undefined
): AttestationSignerCount {
	const principals = new Set(
		(signers ?? [])
			.filter(signer => signer.role === "principal")
			.map(signer => signer.userId?.trim() || signer.email?.trim().toLowerCase() || "")
			.filter(Boolean)
	)
	return principals.size > 1 ? "multiple" : "individual"
}
