import {
	and,
	eq,
	ilike,
	isNotNull,
	isNull,
	lte,
	or,
	sql,
	type SQL,
	type SQLWrapper,
} from "drizzle-orm"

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

/** UTC midnight of `now`. A commission stays valid through the end of its UTC day. */
export function startOfUtcDay(now: Date): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

/**
 * Edges stripped by JavaScript `String.prototype.trim`: Postgres `\s` (tab, newline,
 * carriage return, form feed, vertical tab, space) plus NBSP and BOM, which `\s` misses.
 * Passed as a bound pattern so Postgres sees `\s` plus NBSP and BOM, not an ASCII-only `btrim`.
 */
export const JS_TRIM_EDGES = "^[\\s\u00a0\ufeff]+|[\\s\u00a0\ufeff]+$"

function jsTrimText(value: SQLWrapper): SQL {
	return sql`regexp_replace(coalesce(${value}, ''), ${JS_TRIM_EDGES}, '', 'g')`
}

/** SC `/cs` statuses that block the badge, trimmed like JS trim and compared case-insensitively. */
function blockedScCommissionStatusSql(): SQL {
	return sql`lower(${jsTrimText(enpProfiles.scCommissionStatus)}) in (
		'inactive', 'cancelled', 'canceled', 'revoked', 'disqualified', 'suspended', 'unknown'
	)`
}

/**
 * Badge rules other than course completion. A null commission date is not blocked.
 * Expiry is the UTC day of `commission_valid_until` ending before `now`
 * (`< startOfUtcDay(now)`), never SQL `now()`.
 */
function buildBadgeEnpWithoutCourseFilter(now: Date): SQL {
	const cutoff = startOfUtcDay(now)
	return (
		and(
			buildApprovedEnpFilter(),
			sql`nullif(${jsTrimText(enpProfiles.rollNo)}, '') is not null`,
			sql`nullif(${jsTrimText(enpProfiles.npnCommissionNo)}, '') is not null`,
			sql`not (
				${blockedScCommissionStatusSql()}
				or (
					${enpProfiles.commissionValidUntil} is not null
					and ${enpProfiles.commissionValidUntil} < ${cutoff}
				)
			)`
		) ?? sql`false`
	)
}

/**
 * `resolveAccountRoleBadge` → `"enp"`.
 * Course completed, approved `commission_certificate_status`, trimmed roll and NPN,
 * and a commission that is not SC-blocked or past the end of its UTC day.
 */
export function buildBadgeEnpFilter(now: Date = new Date()): SQL {
	return (
		and(sql`${enpProfiles.courseCompletedAt} is not null`, buildBadgeEnpWithoutCourseFilter(now)) ??
		sql`false`
	)
}

/** Same predicate as {@link buildBadgeEnpFilter}. */
export function buildNotarizationReadyEnpFilter(now: Date = new Date()): SQL {
	return buildBadgeEnpFilter(now)
}

/**
 * `resolveAccountRoleBadge` → `"lawyer"`: approved lawyer verification before the
 * course, or a course graduate who is not yet an ENP.
 */
export function buildDirectoryLawyerOnlyFilter(now: Date = new Date()): SQL {
	return sql`(
		(
			${enpProfiles.courseCompletedAt} is null
			and ${enpProfiles.lawyerVerificationStatus} = 'approved'
		)
		or (
			${enpProfiles.courseCompletedAt} is not null
			and not coalesce((${buildBadgeEnpWithoutCourseFilter(now)}), false)
		)
	)`
}

/** Rows the directory lists: badge ENP or badge Lawyer. A client badge is neither. */
export function buildDirectoryListableFilter(now: Date = new Date()): SQL {
	return sql`(
		coalesce((${buildBadgeEnpFilter(now)}), false)
		or coalesce((${buildDirectoryLawyerOnlyFilter(now)}), false)
	)`
}

export function buildDirectorySearchConditions(input: DirectorySearchInput): SQL[] {
	const conditions: SQL[] = [isNull(users.deletedAt)]

	/**
	 * Lawyers become consultation-capable after finishing the certification course. Their
	 * commission certificate is a separate ENP/notarization gate and may still be pending.
	 */
	if (input.listing === "lawyers") {
		conditions.push(buildDirectoryLawyerOnlyFilter())
	} else if (input.purpose === "consultation") {
		conditions.push(buildDirectoryListableFilter())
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

/**
 * `enp` or `lawyer` only for those badge results. A client badge (no course, and no
 * approved lawyer verification) is null so callers do not label it as either.
 */
export function buildDirectoryKindSelect(now: Date = new Date()): SQL<"lawyer" | "enp" | null> {
	return sql<"lawyer" | "enp" | null>`case
		when ${buildBadgeEnpFilter(now)} then 'enp'
		when ${buildDirectoryLawyerOnlyFilter(now)} then 'lawyer'
		else null
	end`
}
