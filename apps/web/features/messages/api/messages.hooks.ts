import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { Conversation, Message } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useConversationsQuery() {
	return useQuery(
		api.message.listConversations.queryOptions({
			staleTime: 30 * 1000,
		})
	)
}

export function useConversationMessagesQuery(conversationId: string | null) {
	return useQuery({
		...api.message.getMessages.queryOptions({ input: { id: conversationId ?? "__none__" } }),
		enabled: Boolean(conversationId),
		staleTime: 15 * 1000,
	})
}

export function useSendMessageMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			conversationId: string
			content: string
			type?: "text" | "file"
		}) =>
			(orpcClient as any).message.send({
				...input,
				type: input.type ?? "text",
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useMarkConversationReadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (conversationId: string) =>
			(orpcClient as any).message.markRead({ id: conversationId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useOpenDmConversationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (peerUserId: string) =>
			(orpcClient as any).message.openConversation({ peerUserId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function getPeerName(conversation: Conversation, currentUserId: string): string {
	const idx = conversation.participantIds.findIndex(id => id !== currentUserId)
	const i = idx >= 0 ? idx : 0
	return conversation.participantNames[i] ?? "Conversation"
}

export type { Conversation, Message }
