import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"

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

export function useRequestCertifiedTrueCopyMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: {
			appointmentId: string
			documentFileId: string
			requesterAddress: string
			lawfulPurpose: string
			signatureImageData: string
		}) => (orpcClient as any).signed.requestCertifiedTrueCopy(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.signed.listDocuments.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.list.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.listEnbAccessRequests.key() })
		},
	})
}
