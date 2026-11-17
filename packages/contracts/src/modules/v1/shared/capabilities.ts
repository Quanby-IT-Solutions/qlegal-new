import type { PlatformRole } from "./role-labels.js"

/**
 * T-008 §3.2: server-computed capabilities. Bootstrap sends `capabilities`; the web renders from
 * them and never checks `role === "…"` for privilege. The server enforces each one regardless.
 */
export const CAPABILITIES = [
	"qchat.staff",
	"qchat.archive",
	"certificates.review",
	"certificates.revoke",
	"certificates.reapproveRevoked",
	"certificates.npnLookup",
	"users.view",
	"users.changeRole",
	"postpaid.view",
	"postpaid.markPaid",
	"postpaid.decideWaive",
	"postpaid.void",
	"postpaid.limits",
	"postpaid.reload",
	"postpaid.liftSuspension",
	"postpaid.export",
	"professionals.view",
	"admin.overview",
	"account.security",
] as const
export type Capability = (typeof CAPABILITIES)[number]

const SUPER_ADMIN: readonly Capability[] = CAPABILITIES

/** Operations Admin (internal `maxwell`): exactly the plan §3.1 allow-list. */
const OPERATIONS_ADMIN: readonly Capability[] = [
	"qchat.staff",
	"qchat.archive",
	"certificates.review",
	"certificates.revoke",
	"certificates.reapproveRevoked",
	"certificates.npnLookup",
	"users.view",
	"users.changeRole",
	"postpaid.view",
	"postpaid.markPaid",
	"postpaid.decideWaive",
	"professionals.view",
	"account.security",
]

const ADMIN: readonly Capability[] = [
	"certificates.review",
	"users.view",
	"users.changeRole",
	"admin.overview",
	"account.security",
]

const SUB_ORG_ADMIN: readonly Capability[] = ["admin.overview", "account.security"]

const ACCOUNTING: readonly Capability[] = [
	"postpaid.view",
	"postpaid.markPaid",
	"postpaid.decideWaive",
	"postpaid.export",
]

export const CAPABILITIES_BY_ROLE = {
	super_admin: SUPER_ADMIN,
	maxwell: OPERATIONS_ADMIN,
	admin: ADMIN,
	sub_org_admin: SUB_ORG_ADMIN,
	accounting: ACCOUNTING,
	secretary: [],
	warehouse: [],
	sales: [],
	none: [],
} as const satisfies Record<PlatformRole, readonly Capability[]>

/** Capabilities for a session/platform role. Non-staff roles (enp/client/…) get none. */
export function capabilitiesFor(role: string | null | undefined): Capability[] {
	if (!role || !Object.prototype.hasOwnProperty.call(CAPABILITIES_BY_ROLE, role)) return []
	return [...CAPABILITIES_BY_ROLE[role as PlatformRole]]
}

export function can(role: string | null | undefined, capability: Capability): boolean {
	return capabilitiesFor(role).includes(capability)
}

/** Platform roles that work the shared staff QChat inbox (team threads). */
export const QCHAT_STAFF_ROLES = ["super_admin", "maxwell"] as const
export function isQchatStaffRole(role: string | null | undefined): boolean {
	return role === "super_admin" || role === "maxwell"
}

/** Admin routes the Operations Admin may open (layout allow-list, design §4). */
export const OPERATIONS_ADMIN_PATH_PREFIXES = [
	"/admin/messages",
	"/admin/commission-certificates",
	"/admin/users",
	"/admin/postpaid-statements",
	"/admin/professionals",
	"/admin/profile",
	"/admin/security",
] as const
export function isOperationsAdminPathAllowed(pathname: string): boolean {
	return OPERATIONS_ADMIN_PATH_PREFIXES.some(p => pathname === p || pathname.startsWith(`${p}/`))
}
