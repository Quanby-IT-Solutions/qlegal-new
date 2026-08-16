export type AttachEnpToFirmDecision =
	| { action: "noop" }
	| { action: "already-member" }
	| { action: "move"; softDeletePersonalId: string | null }

/**
 * Firm membership is set when the person joins a DocOnChain sub-org, including
 * certified ENPs. Independent personal workspaces are retired when they move.
 */
export function decideAttachEnpToFirm(args: {
	enp: { subOrgId: string } | null
	currentSub: {
		id: string
		kind: string
		ownerId: string | null
		deletedAt: Date | null
	} | null
	userId: string
	firmSubOrgId: string
}): AttachEnpToFirmDecision {
	if (!args.enp) return { action: "noop" }
	if (args.enp.subOrgId === args.firmSubOrgId) return { action: "already-member" }

	const current = args.currentSub
	const softDeletePersonalId =
		current &&
		!current.deletedAt &&
		current.kind === "personal" &&
		current.ownerId === args.userId &&
		current.id !== args.firmSubOrgId
			? current.id
			: null

	return { action: "move", softDeletePersonalId }
}
