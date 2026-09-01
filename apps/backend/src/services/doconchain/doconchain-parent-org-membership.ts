/** DocOnChain parent-org roster row is a member only when organization_id matches configured org. */
export function isDoconchainParentOrgMemberRow(
	organizationId: string | null | undefined,
	configuredOrganizationId: string
): boolean {
	const configured = configuredOrganizationId.trim()
	if (!configured) return false
	const rowOrg = organizationId?.trim()
	if (!rowOrg) return false
	if (rowOrg === configured) return true
	const rowNum = Number(rowOrg)
	const configuredNum = Number(configured)
	return Number.isFinite(rowNum) && Number.isFinite(configuredNum) && rowNum === configuredNum
}
