/**
 * T-014 QA-2: which firm's branding (name, colors, logo) the profile carries. A sub_org_admin's
 * shell is their own enterprise's: a legacy client membership of another firm (the workspace's
 * firm) must not relabel it. Everyone else gets their firm workspace's branding, if any.
 */
export function profileBrandingFirmId(input: {
	role: string
	ownedFirmId: string | null
	workspaceActiveContext: "personal" | "firm" | null | undefined
	workspaceFirmSubOrgId: string | null | undefined
}): string | null {
	if (input.role === "sub_org_admin" && input.ownedFirmId) return input.ownedFirmId
	if (input.workspaceActiveContext !== "firm") return null
	return input.workspaceFirmSubOrgId ?? input.ownedFirmId
}
