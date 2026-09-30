import type { DBAdapter, Where } from "@better-auth/core/db/adapter"

type AdapterQuery = {
	model: string
	where?: Where[]
	[key: string]: unknown
}

export type AuthAdapterLike = {
	findOne?: DBAdapter["findOne"]
	findMany?: DBAdapter["findMany"]
	transaction?: (callback: (adapter: AuthAdapterLike) => Promise<unknown>) => Promise<unknown>
	[key: string]: unknown
}

function isUserEmailLookup(query: AdapterQuery): boolean {
	return query.model === "user" && (query.where ?? []).some(where => where.field === "email")
}

function isAccountLookup(query: AdapterQuery): boolean {
	return (
		query.model === "account" &&
		(query.where ?? []).some(where => where.field === "accountId" || where.field === "userId")
	)
}

function hasPlatformPredicate(query: AdapterQuery): boolean {
	return (query.where ?? []).some(where => where.field === "platformId")
}

function scopeTenantLookup(query: AdapterQuery, platformId: string): AdapterQuery {
	if ((!isUserEmailLookup(query) && !isAccountLookup(query)) || hasPlatformPredicate(query)) return query
	return {
		...query,
		where: [...(query.where ?? []), { field: "platformId", value: platformId }],
	}
}

export function withTenantScopedAuthAdapter<TAdapter extends AuthAdapterLike>(
	adapter: TAdapter,
	resolvePlatformId: () => Promise<string> | string
): TAdapter {
	return {
		...adapter,
		findOne: async <T>(query: Parameters<DBAdapter["findOne"]>[0]) => {
			const scopedQuery = scopeTenantLookup(query, await resolvePlatformId())
			return adapter.findOne?.<T>(scopedQuery as Parameters<DBAdapter["findOne"]>[0]) ?? null
		},
		findMany: async <T>(query: Parameters<DBAdapter["findMany"]>[0]) => {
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
