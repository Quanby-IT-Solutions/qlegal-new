import { and, eq, ilike, isNull, lte, sql, type SQL } from "drizzle-orm"

import type { DirectorySearchInput } from "@repo/contracts"
import { enpProfiles, users } from "@repo/db/schema"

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
