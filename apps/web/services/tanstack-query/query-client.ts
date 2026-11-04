import { cache } from "react"
import { StandardRPCJsonSerializer } from "@orpc/client/standard"
import * as Sentry from "@sentry/nextjs"
import {
	defaultShouldDehydrateQuery,
	isServer,
	MutationCache,
	QueryCache,
	QueryClient,
} from "@tanstack/react-query"

import { isUnauthorizedQueryError } from "@/core/lib/is-unauthorized-query-error"

const serializer = new StandardRPCJsonSerializer({ customJsonSerializers: [] })

const DEFAULT_QUERY_RETRIES = 3

/** Best-effort HTTP status across the client error shapes (oRPC native, OpenAPI, fetch). */
function queryErrorStatus(error: unknown): number | undefined {
	if (!error || typeof error !== "object") return undefined
	const record = error as Record<string, unknown>
	for (const candidate of [
		record.status,
		record.statusCode,
		(record.response as Record<string, unknown> | undefined)?.status,
		(record.data as Record<string, unknown> | undefined)?.status,
	]) {
		if (typeof candidate === "number") return candidate
	}
	return undefined
}

/**
 * Backend 5xx and unexpected client-side failures go to Sentry; 4xx are expected
 * client errors (validation, auth, not-found) and stay unreported. Backend 500s are
 * also captured server-side — the duplicate pair is linked by trace id.
 */
function reportQueryError(error: unknown, extra: Record<string, unknown>): void {
	if (isUnauthorizedQueryError(error)) return
	const status = queryErrorStatus(error)
	if (status !== undefined && status < 500) return
	Sentry.captureException(error, { extra })
}

/**
 * Creates a QueryClient with oRPC-compatible key hashing and dehydration/hydration.
 * Safe for both oRPC and non-oRPC queries (e.g. session).
 */
export const createQueryClient = () =>
	new QueryClient({
		queryCache: new QueryCache({
			onError: (error, query) => {
				reportQueryError(error, { queryKey: query.queryKey })
			},
		}),
		mutationCache: new MutationCache({
			onError: (error, _variables, _context, mutation) => {
				reportQueryError(error, { mutationKey: mutation.options.mutationKey })
			},
		}),
		defaultOptions: {
			queries: {
				queryKeyHashFn(queryKey) {
					const [json, meta] = serializer.serialize(queryKey)
					return JSON.stringify({ json, meta })
				},
				// With SSR, we usually want to set some default staleTime
				// above 0 to avoid refetching immediately on the client
				staleTime: 30 * 1000,
				retry: (failureCount, error) => {
					if (isUnauthorizedQueryError(error)) return false
					return failureCount < DEFAULT_QUERY_RETRIES
				},
			},
			dehydrate: {
				shouldDehydrateQuery: query =>
					defaultShouldDehydrateQuery(query) || query.state.status === "pending",
				serializeData(data) {
					const [json, meta] = serializer.serialize(data)
					return { json, meta }
				},
			},
			hydrate: {
				deserializeData(data: { json: unknown; meta: unknown }) {
					return serializer.deserialize(
						data.json,
						data.meta as Parameters<typeof serializer.deserialize>[1]
					)
				},
			},
		},
	})

const getServerQueryClient = cache(createQueryClient)

let clientQueryClientSingleton: QueryClient | undefined = undefined

/**
 * Returns a QueryClient: per-request cached on server, singleton on client.
 */
export const getQueryClient = () => {
	if (isServer) return getServerQueryClient()
	clientQueryClientSingleton ??= createQueryClient()
	return clientQueryClientSingleton
}
