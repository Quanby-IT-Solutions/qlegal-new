export type DetachEnpFromFirmDecision =
	| { action: "noop" }
	| { action: "detach"; restorePersonalId: string | null }

/**
 * Removing a DocOnChain sub-org member must also drop QLegal firm membership
 * (ENP branding, leftovers roster, project-create sub-org rejoin).
 *
 * Firm ownership (`sub_orgs.ownerId` / sub-org admin) is unchanged — only the
 * ENP profile is moved back to a personal workspace.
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
	return { action: "detach", restorePersonalId: args.personalSub?.id ?? null }
}
