export type DetachEnpFromFirmDecision =
	| { action: "noop" }
	| { action: "skip-owner" }
	| { action: "detach"; restorePersonalId: string | null }

/**
 * Removing a DocOnChain sub-org member must also drop QLegal firm membership.
 * The firm owner (sub-org admin) stays on the firm even if they appear in the roster.
 */
export function decideDetachEnpFromFirm(args: {
	enp: { subOrgId: string } | null
	firm: { id: string; ownerId: string | null } | null
	personalSub: { id: string } | null
	userId: string
	firmSubOrgId: string
}): DetachEnpFromFirmDecision {
	if (!args.enp || !args.firm) return { action: "noop" }
	if (args.enp.subOrgId !== args.firmSubOrgId) return { action: "noop" }
	if (args.firm.id !== args.firmSubOrgId) return { action: "noop" }
	if (args.firm.ownerId && args.firm.ownerId === args.userId) return { action: "skip-owner" }
	return { action: "detach", restorePersonalId: args.personalSub?.id ?? null }
}
