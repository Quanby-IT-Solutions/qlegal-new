type AdapterQuery = {
	model: string
	where: AdapterWhere[]
	[key: string]: unknown
}

type AdapterWhereValue = string | number | boolean | string[] | number[] | Date | null

type AdapterWhere = {
	field: string
	value: AdapterWhereValue
	[key: string]: unknown
}

type AdapterMethod = <T>(query: AdapterQuery) => Promise<T | null>
type AdapterListMethod = <T>(query: AdapterQuery) => Promise<T[]>

export type AuthAdapterLike = {
	findOne?: AdapterMethod
	findMany?: AdapterListMethod
	transaction?: (callback: (adapter: AuthAdapterLike) => Promise<unknown>) => Promise<unknown>
	[key: string]: unknown
}

type UserEmailPlatformRow = {
	email?: string | null
	platformId?: string | null
}

export type CaseInsensitiveUserEmailLookup = (
	query: AdapterQuery,
	input: { email: string; platformId: string }
) => Promise<unknown | null>

function isUserEmailLookup(query: AdapterQuery): boolean {
	return query.model === "user" && query.where.some(where => where.field === "email")
}

function isAccountLookup(query: AdapterQuery): boolean {
	return (
		query.model === "account" &&
		query.where.some(where => where.field === "accountId" || where.field === "userId")
	)
}

function hasPlatformPredicate(query: AdapterQuery): boolean {
	return query.where.some(where => where.field === "platformId")
}

function findWhere(query: AdapterQuery, field: string): AdapterWhere | undefined {
	return query.where.find(where => where.field === field)
}

function normalizeEmailLookupValue(value: AdapterWhereValue | undefined): string | null {
	return typeof value === "string" ? value.trim().toLowerCase() || null : null
}

function matchesCaseInsensitiveUserEmail(
	row: unknown,
	email: string | null,
	platformId: string | null
): row is UserEmailPlatformRow {
	if (!email || !row || typeof row !== "object") return false
	const candidate = row as UserEmailPlatformRow
	if (candidate.email?.trim().toLowerCase() !== email) return false
	return !platformId || candidate.platformId === platformId
}

function scopeTenantLookup(query: AdapterQuery, platformId: string): AdapterQuery {
	if ((!isUserEmailLookup(query) && !isAccountLookup(query)) || hasPlatformPredicate(query))
		return query
	return {
		...query,
		where: [...query.where, { field: "platformId", value: platformId }],
	}
}

export function withTenantScopedAuthAdapter<TAdapter extends AuthAdapterLike>(
	adapter: TAdapter,
	resolvePlatformId: () => Promise<string> | string,
	findUserByEmailCaseInsensitive?: CaseInsensitiveUserEmailLookup
): TAdapter {
	return {
		...adapter,
		findOne: async <T>(query: AdapterQuery) => {
			const platformId = await resolvePlatformId()
			const scopedQuery = scopeTenantLookup(query, platformId)
			const result = (await adapter.findOne?.<T>(scopedQuery)) ?? null
			if (result || !isUserEmailLookup(scopedQuery)) return result

			const normalizedEmail = normalizeEmailLookupValue(findWhere(scopedQuery, "email")?.value)
			const scopedPlatformId = findWhere(scopedQuery, "platformId")?.value
			const normalizedPlatformId =
				typeof scopedPlatformId === "string" ? scopedPlatformId : platformId
			if (normalizedEmail && findUserByEmailCaseInsensitive) {
				const fallback = await findUserByEmailCaseInsensitive(scopedQuery, {
					email: normalizedEmail,
					platformId: normalizedPlatformId,
				})
				if (fallback) return fallback as T
			}

			if (!adapter.findMany) return null
			const platformOnlyQuery = {
				...scopedQuery,
				where: scopedQuery.where.filter(where => where.field !== "email"),
			}
			const fallbackRows = await adapter.findMany<T>(platformOnlyQuery)
			return (
				fallbackRows.find(row =>
					matchesCaseInsensitiveUserEmail(row, normalizedEmail, normalizedPlatformId)
				) ?? null
			)
		},
		findMany: async <T>(query: AdapterQuery) => {
			const scopedQuery = scopeTenantLookup(query, await resolvePlatformId())
			return adapter.findMany?.<T>(scopedQuery) ?? []
		},
		transaction: adapter.transaction
			? async callback =>
					adapter.transaction!(async transactionAdapter =>
						callback(
							withTenantScopedAuthAdapter(
								transactionAdapter,
								resolvePlatformId,
								findUserByEmailCaseInsensitive
							)
						)
					)
			: undefined,
	} as TAdapter
}
