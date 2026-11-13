import { resolveAccountRoleBadge, type IntegrationEnterpriseClient } from "@repo/contracts"

type OrgKind = "personal" | "firm"
type EnterpriseTag = "department" | "client" | "partner" | "company"
type OrgStatus = "active" | "suspended" | "archived"
type PlatformRole = IntegrationEnterpriseClient["platformRole"]

export type EnterpriseClientRow = {
	userId: string
	name: string
	email: string
	accountTier: "normal" | "enterprise"
	platformRole: PlatformRole
	clientFirmId: string | null
	clientFirmName: string | null
	clientFirmKind: OrgKind | null
	clientFirmEnterpriseTag: EnterpriseTag | null
	clientFirmParentId: string | null
	clientFirmStatus: OrgStatus | null
	ownedFirmId: string | null
	ownedFirmName: string | null
	ownedFirmKind: OrgKind | null
	ownedFirmEnterpriseTag: EnterpriseTag | null
	ownedFirmParentId: string | null
	ownedFirmStatus: OrgStatus | null
}

function toOrg(org: {
	id: string | null
	name: string | null
	kind: OrgKind | null
	enterpriseTag: EnterpriseTag | null
	parentId: string | null
	status: OrgStatus | null
}): IntegrationEnterpriseClient["enterpriseOrg"] {
	if (!org.id || !org.name || !org.kind || !org.status) return null
	return {
		id: org.id,
		name: org.name,
		kind: org.kind,
		enterpriseTag: org.enterpriseTag,
		parentId: org.parentId,
		status: org.status,
	}
}

/**
 * Firm-client membership wins, then a firm the user owns as `sub_org_admin`.
 * `tier_only` has no org: the account is enterprise without either link.
 */
export function mapEnterpriseClient(row: EnterpriseClientRow): IntegrationEnterpriseClient {
	const clientOrg = toOrg({
		id: row.clientFirmId,
		name: row.clientFirmName,
		kind: row.clientFirmKind,
		enterpriseTag: row.clientFirmEnterpriseTag,
		parentId: row.clientFirmParentId,
		status: row.clientFirmStatus,
	})
	const ownedOrg = toOrg({
		id: row.ownedFirmId,
		name: row.ownedFirmName,
		kind: row.ownedFirmKind,
		enterpriseTag: row.ownedFirmEnterpriseTag,
		parentId: row.ownedFirmParentId,
		status: row.ownedFirmStatus,
	})

	const relation = clientOrg
		? "client"
		: row.platformRole === "sub_org_admin" && ownedOrg
			? "sub_org_admin"
			: "tier_only"

	return {
		id: row.userId,
		name: row.name,
		email: row.email,
		accountRoleBadge: resolveAccountRoleBadge({ hasEnpProfile: false }),
		accountTier: row.accountTier,
		platformRole: row.platformRole,
		enterpriseOrg:
			relation === "client" ? clientOrg : relation === "sub_org_admin" ? ownedOrg : null,
		relation,
	}
}
