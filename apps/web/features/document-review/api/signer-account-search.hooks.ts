import { useQuery } from "@tanstack/react-query"

import {
	SIGNER_ACCOUNT_SEARCH_MIN_LENGTH,
	type SearchSignerAccountsResponse,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

/**
 * QUA-762: registered accounts for the signer email field (email + legal-name parts only).
 * The caller debounces; no request fires below the minimum length.
 */
export function useSearchSignerAccountsQuery(
	query: string,
	options?: {
		enabled?: boolean
		staleTime?: number
		refetchInterval?: number | false
	}
) {
	const normalized = query.trim()
	const longEnough = normalized.length >= SIGNER_ACCOUNT_SEARCH_MIN_LENGTH
	return useQuery<SearchSignerAccountsResponse>({
		...api.documentReviewRequest.searchSignerAccounts.queryOptions({
			input: { query: longEnough ? normalized : "aaa" },
		}),
		enabled: (options?.enabled ?? true) && longEnough,
		staleTime: options?.staleTime ?? 20 * 1000,
		refetchInterval: options?.refetchInterval,
		retry: false,
	})
}
