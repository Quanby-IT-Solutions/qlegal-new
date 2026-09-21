export type AttachEnpToFirmDecision =
	| { action: "noop" }
	| { action: "already-member" }
	| { action: "attach" }

/**
 * Firm membership is recorded on `enpProfiles.firmSubOrgId` while keeping the
 * personal `subOrgId` for Personal ↔ Firm workspace switching.
 */
export function decideAttachEnpToFirm(args: {
	enp: { subOrgId: string; firmSubOrgId?: string | null } | null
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
	if (args.enp.firmSubOrgId === args.firmSubOrgId) return { action: "already-member" }
	// Legacy: ENP still sitting directly on the firm org
	if (args.enp.subOrgId === args.firmSubOrgId && !args.enp.firmSubOrgId) {
		return { action: "already-member" }
	}

	return { action: "attach" }
}
