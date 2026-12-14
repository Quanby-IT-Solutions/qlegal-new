import { useQuery } from "@tanstack/react-query"

import type {
	AdminTopEnpsByNotarizationsInput,
	AdminTopEnpsByNotarizationsResult,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminTopEnpsByNotarizationsQuery(input: AdminTopEnpsByNotarizationsInput) {
	return useQuery<AdminTopEnpsByNotarizationsResult>({
		...api.admin.topEnpsByNotarizations.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
	})
}
