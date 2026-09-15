export const CLIENT_ACCOUNT_ORG_INVITE_MESSAGE =
	"This email belongs to a client account. Sub-organization invites are for Electronic Notaries only. Ask a firm notary to invite this person as a client."

export const UNKNOWN_ACCOUNT_ORG_INVITE_MESSAGE =
	"This email does not have a Quanby Legal Electronic Notary account. Create and complete ENP setup first, then use this invite. Client accounts must be invited by a firm notary."

export function decideOrgInviteEligibility(args: {
	userExists: boolean
	hasEnpProfile: boolean
}): "allow" | "reject-client" | "reject-unknown" {
	if (!args.userExists) return "reject-unknown"
	if (args.hasEnpProfile) return "allow"
	return "reject-client"
}

export function messageForOrgInviteEligibility(
	decision: ReturnType<typeof decideOrgInviteEligibility>
): string | null {
	if (decision === "allow") return null
	if (decision === "reject-unknown") return UNKNOWN_ACCOUNT_ORG_INVITE_MESSAGE
	return CLIENT_ACCOUNT_ORG_INVITE_MESSAGE
}
