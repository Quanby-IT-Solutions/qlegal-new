import { useQuery } from "@tanstack/react-query"

import type { LivekitUsageEnpListResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export type LivekitUsagePeriod = "all" | string

export function useEnpLivekitUsageQuery(period: LivekitUsagePeriod = "all") {
	return useQuery<LivekitUsageEnpListResult>({
		...api.livekitUsage.listForEnp.queryOptions({
			input: period === "all" ? { month: "all" } : { month: period },
			staleTime: 60 * 1000,
		}),
	})
}

export function useLivekitUsageAppointmentDetailQuery(appointmentId: string | null) {
	return useQuery({
		...api.livekitUsage.getAppointmentDetail.queryOptions({
			input: { appointmentId: appointmentId ?? "" },
			enabled: Boolean(appointmentId),
			staleTime: 60 * 1000,
		}),
	})
}
