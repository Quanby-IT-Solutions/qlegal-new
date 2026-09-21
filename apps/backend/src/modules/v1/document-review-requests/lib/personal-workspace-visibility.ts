/**
 * Personal lists keep null and non-firm stamps (including the other party's personal
 * sub-org). Firm-tagged rows stay hidden so personal never leaks firm work.
 */
export function isVisibleInPersonalWorkspace(
	workspaceSubOrgId: string | null | undefined,
	firmWorkspaceIds: ReadonlySet<string>
): boolean {
	const id = workspaceSubOrgId?.trim()
	if (!id) return true
	return !firmWorkspaceIds.has(id)
}
