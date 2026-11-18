export type QlegalRole =
	| "enp"
	| "client"
	| "none"
	| "admin"
	| "super_admin"
	| "maxwell"
	| "sub_org_admin"
	| "secretary"
	| "warehouse"
	| "accounting"
	| "sales"

export type ActiveWorkspace = "personal" | "firm"

export interface QlegalSessionContext {
	userId: string
	sessionId: string
	/** Deactivated accounts may read bootstrap once so the web app can show support guidance. */
	accountStatus?: "active" | "deactivated"
	role: QlegalRole
	subOrgIds: string[]
	complianceAuditAccess: boolean
	/** Personal vs Firm active workspace for isolation. */
	activeContext: ActiveWorkspace
	/** Sub-org id for the active workspace (wallet / bookings stamp). */
	activeSubOrgId: string | null
	availableContexts: {
		personal: boolean
		firm: { subOrgId: string; name: string } | null
	}
}

/** Fallback / test session shape when middleware has not hydrated workspace fields. */
export function qlegalSessionFallback(
	partial: Pick<QlegalSessionContext, "userId"> &
		Partial<Omit<QlegalSessionContext, "userId" | "availableContexts">> & {
			availableContexts?: QlegalSessionContext["availableContexts"]
		}
): QlegalSessionContext {
	return {
		userId: partial.userId,
		sessionId: partial.sessionId ?? "unknown",
		accountStatus: partial.accountStatus ?? "active",
		role: partial.role ?? "none",
		subOrgIds: partial.subOrgIds ?? [],
		complianceAuditAccess: partial.complianceAuditAccess ?? false,
		activeContext: partial.activeContext ?? "personal",
		activeSubOrgId: partial.activeSubOrgId ?? null,
		availableContexts: partial.availableContexts ?? { personal: true, firm: null },
	}
}
