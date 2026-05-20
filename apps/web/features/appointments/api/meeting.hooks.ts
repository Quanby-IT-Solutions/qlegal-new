import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { AppointmentAttachment, SessionChatMessage } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

export function useAppointmentAttachmentsQuery(appointmentId: string | undefined) {
	return useQuery({
		...api.appointment.listAttachments.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId),
		staleTime: 15 * 1000,
		retry: 1,
	})
}

export function useSessionChatQuery(sessionRoomId: string | undefined) {
	return useQuery({
		...api.session.listSessionChat.queryOptions({
			input: { id: sessionRoomId ?? "__skip__" },
		}),
		enabled: Boolean(sessionRoomId),
		staleTime: 5 * 1000,
	})
}

export function useSendSessionChatMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { sessionRoomId: string; body: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.sendSessionChat({
				id: input.sessionRoomId,
				body: input.body,
			}) as Promise<SessionChatMessage>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export type { AppointmentAttachment }
