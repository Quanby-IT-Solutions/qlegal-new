import { eq, or, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

import { enpProfiles, secretarySubOrgMemberships } from "@repo/db/schema"

/**
 * Secretaries are assigned to the firm org. Firm ENPs live on a personal org with
 * `firm_sub_org_id` → firm (legacy ENPs still sit on the firm org directly), so match both.
 */
export function enpInSubOrg(subOrgId: AnyPgColumn | string): SQL {
	return or(eq(enpProfiles.subOrgId, subOrgId), eq(enpProfiles.firmSubOrgId, subOrgId))!
}

/** Join condition: `enp_profiles` ↔ `secretary_sub_org_memberships`. */
export function enpInSecretaryOrg(): SQL {
	return enpInSubOrg(secretarySubOrgMemberships.subOrgId)
}
