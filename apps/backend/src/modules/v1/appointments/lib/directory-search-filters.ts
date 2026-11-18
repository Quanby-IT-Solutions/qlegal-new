import { and, eq, ilike, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm"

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

/**
 * ENP = Superadmin-approved commission certificate. Course-only users are Lawyers.
 * Shared by the notarization directory and admin ENP notarial-book oversight.
 */
export function buildApprovedEnpFilter(): SQL {
	return eq(enpProfiles.commissionCertificateStatus, "approved")
}

/**
 * Admin-promoted test ENPs use `ADMIN-ENP-*` certificate IDs (see `promoteUserToEnp`).
 * Keep them loggable and bookable by direct id / invite, but hide them from Find a
 * Notary / Lawyer browse so clients never pick them from the public list.
 */
export function buildExcludeAdminTestEnpFilter(): SQL {
	return sql`(coalesce(${enpProfiles.certificateId}, '') not ilike 'ADMIN-ENP-%')`
}

/**
 * Lawyer directory: course-completed applicants who cannot notarize yet —
 * no Superadmin-approved commission certificate, missing Roll Number / NPN, or
 * expired / SC-blocked commission.
 * Mirrors `resolveAccountRoleBadge` → `"lawyer"`.
 */
export function buildDirectoryLawyerOnlyFilter(): SQL {
	return sql`(
		${enpProfiles.commissionCertificateStatus} <> 'approved'
		or coalesce(nullif(btrim(${enpProfiles.rollNo}), ''), null) is null
		or coalesce(nullif(btrim(${enpProfiles.npnCommissionNo}), ''), null) is null
		or ${enpProfiles.commissionValidUntil} is null
		or ${enpProfiles.commissionValidUntil} < now()
		or lower(coalesce(${enpProfiles.scCommissionStatus}, '')) in (
			'inactive', 'cancelled', 'canceled', 'revoked', 'disqualified', 'suspended', 'unknown'
		)
	)`
}

export function buildDirectorySearchConditions(input: DirectorySearchInput): SQL[] {
	const conditions: SQL[] = [isNull(users.deletedAt), buildExcludeAdminTestEnpFilter()]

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
		// Only Superadmin-approved commission certificates may notarize.
		conditions.push(buildApprovedEnpFilter())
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
