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
	resolvePlatformId: () => Promise<string> | string
): TAdapter {
	return {
		...adapter,
		findOne: async <T>(query: AdapterQuery) => {
			const scopedQuery = scopeTenantLookup(query, await resolvePlatformId())
			return adapter.findOne?.<T>(scopedQuery) ?? null
		},
		findMany: async <T>(query: AdapterQuery) => {
			const scopedQuery = scopeTenantLookup(query, await resolvePlatformId())
			return adapter.findMany?.<T>(scopedQuery) ?? []
		},
		transaction: adapter.transaction
			? async callback =>
					adapter.transaction!(async transactionAdapter =>
						callback(withTenantScopedAuthAdapter(transactionAdapter, resolvePlatformId))
					)
			: undefined,
	} as TAdapter
}
