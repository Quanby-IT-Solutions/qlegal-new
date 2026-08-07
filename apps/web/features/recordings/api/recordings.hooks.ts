"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

export function useAllMeetingRecordingsQuery() {
	return useQuery({
		...api.appointment.listAllMeetingRecordings.queryOptions({ input: {} }),
		staleTime: 15 * 1000,
		retry: 1,
	})
}

export function useDeleteMeetingRecordingGlobalMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { appointmentId: string; fileObjectId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.deleteMeetingRecording({
				id: input.appointmentId,
				fileObjectId: input.fileObjectId,
			}) as Promise<{ ok: boolean }>,
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listMeetingRecordings.key({
					input: { id: variables.appointmentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
			})
		},
	})
}
