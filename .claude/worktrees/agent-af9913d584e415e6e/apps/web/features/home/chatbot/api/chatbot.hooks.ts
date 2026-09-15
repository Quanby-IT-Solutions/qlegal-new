"use client"

import { useMutation, useQuery } from "@tanstack/react-query"

import type { ChatbotFeaturedQuestion, ChatSiteBotInput, ChatSiteBotResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useChatbotMutation() {
	return useMutation<ChatSiteBotResult, Error, ChatSiteBotInput>(api.chatbot.chat.mutationOptions())
}

export function useFeaturedQuestionsQuery() {
	return useQuery<ChatbotFeaturedQuestion[]>({
		...api.chatbot.featuredQuestions.queryOptions({ staleTime: 60 * 1000 }),
	})
}
