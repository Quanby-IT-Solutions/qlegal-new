import { useQuery } from "@tanstack/react-query"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useSignedDocumentsQuery(enabled: boolean) {
	return useQuery({
		...api.signed.listDocuments.queryOptions({
			staleTime: 30 * 1000,
			refetchOnWindowFocus: true,
		}),
		enabled,
	})
}
