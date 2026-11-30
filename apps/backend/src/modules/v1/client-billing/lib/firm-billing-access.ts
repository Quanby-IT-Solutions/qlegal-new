/** Whether an ENP may draw from this billing company on a quote. */
export function enpCanUseBillingAccount(args: {
	enpUserId: string
	account: { enpUserId: string | null; workspaceSubOrgId: string | null }
	managedFirmSubOrgId: string | null
}): boolean {
	if (args.account.enpUserId === args.enpUserId) return true
	if (
		!args.account.enpUserId &&
		args.account.workspaceSubOrgId &&
		args.managedFirmSubOrgId &&
		args.account.workspaceSubOrgId === args.managedFirmSubOrgId
	) {
		return true
	}
	return false
}

/** Firm-shared accounts are owned by workspace, not an individual ENP. */
export function isFirmSharedBillingAccount(account: {
	enpUserId: string | null
	workspaceSubOrgId: string | null
}): boolean {
	return (
		(account.enpUserId === null || account.enpUserId === undefined) &&
		Boolean(account.workspaceSubOrgId)
	)
}
