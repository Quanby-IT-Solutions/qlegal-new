"use client"

import { useEffect } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

export function useAllMeetingRecordingsQuery() {
	const queryClient = useQueryClient()

	useEffect(() => {
		const invalidate = () => {
			void queryClient.invalidateQueries({
				queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
			})
		}
		const offAdded = subscribeQlegalEvent("appointments:meeting-recording-added", invalidate)
		const offRemoved = subscribeQlegalEvent("appointments:meeting-recording-removed", invalidate)
		return () => {
			offAdded()
			offRemoved()
		}
	}, [queryClient])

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
