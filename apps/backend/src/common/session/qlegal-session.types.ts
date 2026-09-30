export type QlegalRole =
	| "enp"
	| "client"
	| "none"
	| "admin"
	| "super_admin"
	| "sub_org_admin"
	| "secretary"
	| "warehouse"
	| "accounting"
	| "sales"

export type ActiveWorkspace = "personal" | "firm"

export interface QlegalSessionContext {
	platformId?: string
	userId: string
	sessionId: string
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
		platformId: partial.platformId ?? "qlegal",
		userId: partial.userId,
		sessionId: partial.sessionId ?? "unknown",
		role: partial.role ?? "none",
		subOrgIds: partial.subOrgIds ?? [],
		complianceAuditAccess: partial.complianceAuditAccess ?? false,
		activeContext: partial.activeContext ?? "personal",
		activeSubOrgId: partial.activeSubOrgId ?? null,
		availableContexts: partial.availableContexts ?? { personal: true, firm: null },
	}
}
