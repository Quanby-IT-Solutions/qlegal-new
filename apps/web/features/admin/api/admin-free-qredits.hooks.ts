import { useQuery } from "@tanstack/react-query"

import type {
	AdminListFreeQreditUsageInput,
	AdminListFreeQreditUsageResult,
	AdminListFreeQreditsInput,
	AdminListFreeQreditsResult,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminFreeQreditsQuery(input: AdminListFreeQreditsInput, enabled = true) {
	return useQuery<AdminListFreeQreditsResult>({
		...api.admin.listFreeQredits.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
		enabled,
	})
}

export function useAdminFreeQreditUsageQuery(
	input: AdminListFreeQreditUsageInput,
	enabled = true
) {
	return useQuery<AdminListFreeQreditUsageResult>({
		...api.admin.listFreeQreditUsage.queryOptions({
			input,
			staleTime: 60 * 1000,
		}),
		enabled,
	})
}
