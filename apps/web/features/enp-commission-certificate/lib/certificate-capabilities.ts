/**
 * What the signed-in reviewer may do on this page, from the bootstrap capabilities (T-008 §6).
 * Super Admin and Operations Admin get all four; Admin reviews pending certificates only.
 */
export type CommissionCertificateCapabilities = {
	revoke: boolean
	reapproveRevoked: boolean
	npnLookup: boolean
	/** Upload on behalf approves and clears a revocation, so it rides on re-approval. */
	uploadOnBehalf: boolean
}

export const NO_CERTIFICATE_CAPABILITIES: CommissionCertificateCapabilities = {
	revoke: false,
	reapproveRevoked: false,
	npnLookup: false,
	uploadOnBehalf: false,
}

export function certificateCapabilitiesFrom(
	capabilities: readonly string[] | null | undefined
): CommissionCertificateCapabilities {
	const has = (c: string) => Boolean(capabilities?.includes(c))
	return {
		revoke: has("certificates.revoke"),
		reapproveRevoked: has("certificates.reapproveRevoked"),
		npnLookup: has("certificates.npnLookup"),
		uploadOnBehalf: has("certificates.reapproveRevoked"),
	}
}
