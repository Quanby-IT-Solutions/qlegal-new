/** DocOnChain move/auto-join `organization_id` is an integer (example: 26), not a UUID. */

export function isNumericDoconchainId(value: string | null | undefined): boolean {
	if (!value) return false
	const trimmed = value.trim()
	return /^\d+$/.test(trimmed) && Number(trimmed) > 0
}

export function pickNumericDoconchainId(
	...values: Array<string | number | null | undefined>
): string | null {
	for (const value of values) {
		if (typeof value === "number" && Number.isInteger(value) && value > 0) {
			return String(value)
		}
		if (typeof value === "string") {
			const trimmed = value.trim()
			if (/^\d+$/.test(trimmed) && Number(trimmed) > 0) return trimmed
		}
	}
	return null
}

/** Prefer integer member/org ids; keep UUIDs as fallback. */
export function preferNumericDoconchainIds(ids: string[]): string[] {
	const numeric: string[] = []
	const rest: string[] = []
	const seen = new Set<string>()
	for (const id of ids) {
		const trimmed = id.trim()
		if (!trimmed || seen.has(trimmed)) continue
		seen.add(trimmed)
		if (isNumericDoconchainId(trimmed)) numeric.push(trimmed)
		else rest.push(trimmed)
	}
	return [...numeric, ...rest]
}

export function matchLiveSubOrganization<T extends { id: string; uuid: string }>(
	orgs: T[],
	...keys: Array<string | null | undefined>
): T | null {
	const needles = [...new Set(keys.map(key => key?.trim()).filter((key): key is string => Boolean(key)))]
	if (needles.length === 0) return null
	return (
		orgs.find(org => needles.some(key => org.id === key || org.uuid === key)) ?? null
	)
}

export function resolveNumericOrganizationId(args: {
	liveId?: string | null
	storedId?: string | null
	storedUuid?: string | null
}): string | null {
	return pickNumericDoconchainId(args.liveId, args.storedId, args.storedUuid)
}

/**
 * Move/update-role paths need the organization-member row id (example: 36),
 * not a nested user/client id from generate-token.
 */
export function pickDoconchainMemberId(args: {
	memberId?: string | number | null
	id?: string | number | null
	userId?: string | number | null
}): string | null {
	return (
		pickNumericDoconchainId(args.memberId, args.id) ??
		(typeof args.memberId === "string" && args.memberId.trim() ? args.memberId.trim() : null) ??
		(typeof args.id === "string" && args.id.trim() ? args.id.trim() : null)
	)
}

const MEMBER_LIST_KEYS = [
	"members",
	"data",
	"users",
	"items",
	"rows",
	"list",
	"results",
	"result",
	"joined",
	"pending",
	"declined",
	"previous",
	"organization_members",
	"organizationMembers",
	"sub_org_members",
	"subOrganizationMembers",
	"sub_organization_members",
] as const

function asPlainRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null
	return value as Record<string, unknown>
}

/** Collect every member-shaped array, including joined/pending buckets and paginator `data.data`. */
export function collectMemberListCandidates(json: unknown): unknown[] {
	const candidates: unknown[] = []
	const seen = new Set<unknown>()
	const enqueue = (value: unknown) => {
		if (value === undefined || seen.has(value)) return
		seen.add(value)
		candidates.push(value)
	}
	enqueue(json)
	for (let i = 0; i < candidates.length; i++) {
		const rec = asPlainRecord(candidates[i])
		if (!rec) continue
		for (const key of MEMBER_LIST_KEYS) {
			if (key in rec) enqueue(rec[key])
		}
	}
	return candidates
}

/** Concatenate object rows from every candidate list (do not stop at the first empty `data: []`). */
export function collectMemberRows(candidates: unknown[]): Array<Record<string, unknown>> {
	const rows: Array<Record<string, unknown>> = []
	const seen = new Set<Record<string, unknown>>()
	for (const candidate of candidates) {
		if (!Array.isArray(candidate)) continue
		for (const item of candidate) {
			if (!item || typeof item !== "object" || Array.isArray(item)) continue
			const row = item as Record<string, unknown>
			if (seen.has(row)) continue
			seen.add(row)
			rows.push(row)
		}
	}
	return rows
}

/** Prefer a populated member list over an empty `data: []` wrapper. */
export function firstMemberRowArray(candidates: unknown[]): Array<Record<string, unknown>> {
	return collectMemberRows(candidates)
}

export function paginatorLastPage(json: unknown): number {
	const records = [
		asPlainRecord(json),
		asPlainRecord(asPlainRecord(json)?.data),
		asPlainRecord(asPlainRecord(json)?.meta),
		asPlainRecord(asPlainRecord(asPlainRecord(json)?.data)?.meta),
	].filter((row): row is Record<string, unknown> => !!row)
	for (const rec of records) {
		for (const key of ["last_page", "lastPage", "total_pages", "totalPages"] as const) {
			const value = rec[key]
			const n =
				typeof value === "number"
					? value
					: typeof value === "string" && value.trim()
						? Number(value)
						: NaN
			if (Number.isInteger(n) && n > 0) return n
		}
		const total = readPositiveNumber(rec, "total", "total_count", "totalCount")
		const perPage = readPositiveNumber(rec, "per_page", "perPage", "limit")
		if (total && perPage) return Math.max(1, Math.ceil(total / perPage))
	}
	return 1
}

function readPositiveNumber(record: Record<string, unknown>, ...keys: string[]): number | null {
	for (const key of keys) {
		const value = record[key]
		const n =
			typeof value === "number"
				? value
				: typeof value === "string" && value.trim()
					? Number(value)
					: NaN
		if (Number.isFinite(n) && n > 0) return n
	}
	return null
}
