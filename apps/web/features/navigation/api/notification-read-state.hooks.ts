"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { NotificationReadState } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

import {
	EMPTY_READ_STATE,
	markAllNotificationsRead,
	markNotificationRead,
} from "../lib/notification-read-state"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const client = orpcClient as any

function readStateKey() {
	return api.notificationReadState.getMine.key()
}

/** What this account has seen in the bell — stored on the server, so it follows the user. */
export function useNotificationReadStateQuery(enabled: boolean) {
	return useQuery<NotificationReadState>({
		...api.notificationReadState.getMine.queryOptions({ input: {} }),
		enabled,
		staleTime: 30 * 1000,
		placeholderData: EMPTY_READ_STATE,
	})
}

/**
 * Write a read mark: show it at once, send it, and put the old state back if it fails.
 */
function useOptimisticReadMutation<TInput>(
	send: (input: TInput) => Promise<NotificationReadState>,
	apply: (current: NotificationReadState, input: TInput) => NotificationReadState
) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: send,
		onMutate: async (input: TInput) => {
			await queryClient.cancelQueries({ queryKey: readStateKey() })
			const previous = queryClient.getQueryData<NotificationReadState>(readStateKey())
			queryClient.setQueryData(readStateKey(), apply(previous ?? EMPTY_READ_STATE, input))
			return { previous }
		},
		onError: (_error, _input, context) => {
			queryClient.setQueryData(readStateKey(), context?.previous ?? EMPTY_READ_STATE)
		},
		onSuccess: saved => {
			queryClient.setQueryData(readStateKey(), saved)
		},
	})
}

export function useMarkAllNotificationsReadMutation() {
	return useOptimisticReadMutation<void>(
		() => client.notificationReadState.markAllRead({}),
		() => markAllNotificationsRead()
	)
}

export function useMarkNotificationReadMutation() {
	return useOptimisticReadMutation<{ id: string; currentIds: string[] }>(
		input => client.notificationReadState.markRead(input),
		(current, input) => markNotificationRead(current, input.id, input.currentIds)
	)
}
