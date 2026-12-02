/**
 * Profile/bootstrap `identityStatus` for UI gates. Bypass does not rewrite
 * `*_profiles.identity_status`; surfaces as verified so web KYC prompts stay clear.
 */
export function identityStatusForProfile(
	kycBypass: boolean | null | undefined,
	status: "unverified" | "pending" | "verified" | "failed"
): "unverified" | "pending" | "verified" | "failed" {
	return kycBypass === true ? "verified" : status
}
