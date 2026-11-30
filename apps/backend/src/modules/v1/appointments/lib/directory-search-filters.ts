import { and, eq, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm"

import type { DirectorySearchInput } from "@repo/contracts"
import { enpProfiles, subOrgs, users } from "@repo/db/schema"

export type DirectoryFirmAudience =
	| {
			mode: "firm"
			subOrgId: string
			/** T-014: the firm plus its active sub-enterprises (ENP pool). Defaults to `[subOrgId]`. */
			poolSubOrgIds?: string[]
	  }
	| { mode: "marketplace" }

/**
 * Public/independent search hides firm ENPs; joined clients see their firm's ENP pool
 * (the firm and its active sub-enterprises, T-014).
 */
export function resolveDirectoryFirmAudience(
	viewerClientFirmId: string | null | undefined,
	poolSubOrgIds?: string[]
): DirectoryFirmAudience {
	const id = viewerClientFirmId?.trim()
	if (id) {
		const pool = [...new Set([id, ...(poolSubOrgIds ?? [])])]
		return pool.length > 1
			? { mode: "firm", subOrgId: id, poolSubOrgIds: pool }
			: { mode: "firm", subOrgId: id }
	}
	return { mode: "marketplace" }
}

export function buildDirectoryFirmScopeClause(audience: DirectoryFirmAudience): SQL {
	if (audience.mode === "firm") {
		const pool = audience.poolSubOrgIds?.length ? audience.poolSubOrgIds : [audience.subOrgId]
		// Dual membership (firm_sub_org_id) or legacy ENP still sitting on the firm org.
		return (
			and(
				or(
					pool.length === 1
						? eq(enpProfiles.firmSubOrgId, pool[0]!)
						: inArray(enpProfiles.firmSubOrgId, pool),
					and(
						pool.length === 1
							? eq(enpProfiles.subOrgId, pool[0]!)
							: inArray(enpProfiles.subOrgId, pool),
						eq(subOrgs.kind, "firm")
					)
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

/** ENP status comes from the approved commission certificate, never from its certificate ID. */
export function buildApprovedEnpFilter(): SQL {
	return eq(enpProfiles.commissionCertificateStatus, "approved")
}

/**
 * SQL mirror of `hasCompleteNotarialCertificateFields`: a profile can be selected for
 * notarization only when every field printed on the notarial certificate is present.
 * The MCLE number is not required for newly admitted lawyers, whose certificate prints
 * their admission status instead.
 */
export function buildCompleteNotarialCredentialsFilter(): SQL {
	return sql`(
		nullif(btrim(${enpProfiles.rollNo}), '') is not null
		and ${enpProfiles.rollDate} is not null
		and nullif(btrim(${enpProfiles.npnCommissionNo}), '') is not null
		and ${enpProfiles.commissionValidUntil} is not null
		and nullif(btrim(${enpProfiles.ptrNo}), '') is not null
		and nullif(btrim(${enpProfiles.ptrLocation}), '') is not null
		and ${enpProfiles.ptrDate} is not null
		and nullif(btrim(${enpProfiles.ibpNo}), '') is not null
		and ${enpProfiles.ibpDate} is not null
		and nullif(btrim(${enpProfiles.ibpChapter}), '') is not null
		and nullif(btrim(${enpProfiles.mcleStatus}), '') is not null
		and nullif(btrim(${enpProfiles.mclePeriod}), '') is not null
		and (
			${enpProfiles.mcleStatus} = 'newly_admitted'
			or nullif(btrim(${enpProfiles.mcleNo}), '') is not null
		)
		and ${enpProfiles.mcleDate} is not null
		and nullif(btrim(${enpProfiles.notaryAddress}), '') is not null
		and nullif(btrim(${enpProfiles.cityProvince}), '') is not null
		and nullif(btrim(${enpProfiles.ulasCompliance}), '') is not null
	)`
}

/** The shared directory predicate for selecting an ENP to perform notarization. */
export function buildNotarizationReadyEnpFilter(): SQL {
	return and(buildApprovedEnpFilter(), buildCompleteNotarialCredentialsFilter()) ?? sql`false`
}

/**
 * A directory lawyer is a course-completed profile that does not meet the same approved
 * certificate and credential requirements used to select an ENP for notarization.
 */
export function buildDirectoryLawyerOnlyFilter(): SQL {
	return sql`not coalesce((${buildNotarizationReadyEnpFilter()}), false)`
}

export function buildDirectorySearchConditions(input: DirectorySearchInput): SQL[] {
	const conditions: SQL[] = [isNull(users.deletedAt)]

	/**
	 * Lawyers become consultation-capable after finishing the certification course. Their
	 * commission certificate is a separate ENP/notarization gate and may still be pending.
	 */
	if (input.listing === "lawyers") {
		conditions.push(isNotNull(enpProfiles.courseCompletedAt))
		conditions.push(buildDirectoryLawyerOnlyFilter())
	} else if (input.purpose === "consultation") {
		conditions.push(
			or(
				eq(enpProfiles.certificateStatus, "certified"),
				isNotNull(enpProfiles.courseCompletedAt)
			) ?? sql`true`
		)
	} else {
		conditions.push(buildNotarizationReadyEnpFilter())
	}

	if (input.purpose) {
		conditions.push(buildDirectoryServiceClause(input.purpose))
	}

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

/**
 * An ENP is listed for a service unless they have said otherwise.
 *
 * `services_provided` is a question nobody was asked until recently, so an empty array
 * means "has not answered" and keeps the ENP in every listing they are in today. Once they
 * tick a box, the answer is theirs: a notary who did not tick Online Consultation stops
 * appearing to clients looking for one.
 */
export function buildDirectoryServiceClause(purpose: "consultation" | "notarization"): SQL {
	return sql`(
		jsonb_array_length(${enpProfiles.servicesProvided}) = 0
		or ${enpProfiles.servicesProvided} @> ${JSON.stringify([purpose])}::jsonb
	)`
}

export function buildDirectorySearchWhereClause(input: DirectorySearchInput): SQL {
	return and(...buildDirectorySearchConditions(input)) ?? sql`true`
}

/** `lawyer` when the row matches the Lawyer-only filter, otherwise `enp`. */
export function buildDirectoryKindSelect(): SQL<"lawyer" | "enp"> {
	return sql<
		"lawyer" | "enp"
	>`case when ${buildDirectoryLawyerOnlyFilter()} then 'lawyer' else 'enp' end`
}
