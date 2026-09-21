import { and, eq, ilike, isNull, lte, or, sql, type SQL } from "drizzle-orm"

import type { DirectorySearchInput } from "@repo/contracts"
import { enpProfiles, subOrgs, users } from "@repo/db/schema"

export type DirectoryFirmAudience = { mode: "firm"; subOrgId: string } | { mode: "marketplace" }

/** Public/independent search hides firm ENPs; joined clients only see their firm's ENPs. */
export function resolveDirectoryFirmAudience(
	viewerClientFirmId: string | null | undefined
): DirectoryFirmAudience {
	const id = viewerClientFirmId?.trim()
	if (id) return { mode: "firm", subOrgId: id }
	return { mode: "marketplace" }
}

export function buildDirectoryFirmScopeClause(audience: DirectoryFirmAudience): SQL {
	if (audience.mode === "firm") {
		// Dual membership (firm_sub_org_id) or legacy ENP still sitting on the firm org.
		return (
			and(
				or(
					eq(enpProfiles.firmSubOrgId, audience.subOrgId),
					and(eq(enpProfiles.subOrgId, audience.subOrgId), eq(subOrgs.kind, "firm"))
				),
				isNull(subOrgs.deletedAt)
			) ?? sql`true`
		)
	}
	return and(eq(subOrgs.kind, "personal"), isNull(subOrgs.deletedAt)) ?? sql`true`
}

export function buildDirectorySearchSpecializationFilter(notarizationType: string): SQL {
	return sql`(cardinality(${enpProfiles.directorySpecializations}) = 0 OR ${enpProfiles.directorySpecializations} @> ARRAY[${notarizationType}]::text[])`
}

export function buildDirectorySearchSessionModeFilter(sessionMode: string): SQL {
	return sql`(${enpProfiles.directoryOfferedModes} @> ARRAY[${sessionMode}]::text[])`
}

export function buildDirectorySearchConditions(input: DirectorySearchInput): SQL[] {
	const conditions: SQL[] = [
		eq(enpProfiles.certificateStatus, "certified"),
		isNull(users.deletedAt),
	]

	if (input.city?.trim()) {
		conditions.push(ilike(enpProfiles.cityProvince, `%${input.city.trim()}%`))
	}
	if (input.maxBaseFee !== undefined) {
		conditions.push(lte(enpProfiles.directoryBaseFeePhp, input.maxBaseFee))
	}
	if (input.notarizationType) {
		conditions.push(buildDirectorySearchSpecializationFilter(input.notarizationType))
	}
	if (input.sessionMode) {
		conditions.push(buildDirectorySearchSessionModeFilter(input.sessionMode))
	}

	return conditions
}

export function buildDirectorySearchWhereClause(input: DirectorySearchInput): SQL {
	return and(...buildDirectorySearchConditions(input)) ?? sql`true`
}
