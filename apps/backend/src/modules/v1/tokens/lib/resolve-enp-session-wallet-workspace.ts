/**
 * ENP session Qredits belong on the firm wallet only when the appointment is
 * firm-stamped. Client personal stamps must not select an empty ENP wallet row.
 */
export function resolveEnpSessionWalletWorkspace(args: {
	stampedWorkspaceSubOrgId: string | null | undefined
	stampedKind: string | null | undefined
	enpPersonalWorkspaceSubOrgId: string
}): string {
	const stamped = args.stampedWorkspaceSubOrgId?.trim()
	if (stamped && args.stampedKind === "firm") return stamped
	return args.enpPersonalWorkspaceSubOrgId
}
