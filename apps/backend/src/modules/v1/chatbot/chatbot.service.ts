import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import type { ChatSiteBotInput, ChatSiteBotResult } from "@repo/contracts"

import { env } from "@/config/env.config"

import { ChatbotLoggingService } from "./chatbot-logging.service"
import {
	buildChatbotSystemPrompt,
	CHATBOT_OUT_OF_SCOPE_REPLY,
	CHATBOT_UNAVAILABLE_REPLY,
} from "./guardrails"
import { ChatbotKnowledgeIndexService } from "./knowledge-index.service"
import { ChatbotOpenAiClient } from "./openai.client"
import { ChatbotRateLimitService } from "./rate-limit.service"

const RETRIEVAL_TOP_K = 4

@Injectable()
export class ChatbotService {
	private readonly logger = new Logger(ChatbotService.name)

	constructor(
		private readonly openai: ChatbotOpenAiClient,
		private readonly knowledgeIndex: ChatbotKnowledgeIndexService,
		private readonly rateLimit: ChatbotRateLimitService,
		private readonly logging: ChatbotLoggingService
	) {}

	getFeaturedQuestions() {
		return this.knowledgeIndex.getFeaturedQuestions()
	}

	async chat(clientIp: string, input: ChatSiteBotInput): Promise<ChatSiteBotResult> {
		// Every path — including quick answers, which now write conversation/message
		// rows to the DB — must be rate-limited. This must run before any DB writes.
		await this.rateLimit.check(clientIp, input.sessionId)

		const message = input.message.trim().slice(0, env.CHATBOT_MAX_MESSAGE_LENGTH)

		const quickAnswer = this.knowledgeIndex.matchQuickAnswer(message)
		if (quickAnswer) {
			void this.logging.log({
				sessionId: input.sessionId,
				ip: clientIp,
				userMessage: message,
				assistantReply: quickAnswer.answerText,
				section: quickAnswer.section,
				matchedVia: "quick_answer",
			})
			return { reply: quickAnswer.answerText, section: quickAnswer.section }
		}

		if (!this.openai.isConfigured() || !this.knowledgeIndex.isReady()) {
			return { reply: CHATBOT_UNAVAILABLE_REPLY, section: null }
		}

		let queryEmbedding: number[]
		try {
			queryEmbedding = await this.openai.embed(message)
		} catch (error) {
			this.logger.error(
				`Chatbot embedding failed: ${error instanceof Error ? error.message : String(error)}`
			)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not process the question." })
		}

		const retrieved = this.knowledgeIndex.retrieve(queryEmbedding, RETRIEVAL_TOP_K)
		const topScore = retrieved[0]?.score ?? 0
		if (topScore < env.CHATBOT_RETRIEVAL_SCORE_THRESHOLD) {
			void this.logging.log({
				sessionId: input.sessionId,
				ip: clientIp,
				userMessage: message,
				assistantReply: CHATBOT_OUT_OF_SCOPE_REPLY,
				section: null,
				matchedVia: "out_of_scope",
			})
			return { reply: CHATBOT_OUT_OF_SCOPE_REPLY, section: null }
		}

		const context = retrieved
			.map(({ chunk }) => `[${chunk.section}] ${chunk.heading}: ${chunk.answerText}`)
			.join("\n\n")

		try {
			const reply = await this.openai.chat(buildChatbotSystemPrompt(context), message)
			const trimmedReply = reply.trim()
			const section = retrieved[0]!.chunk.section
			void this.logging.log({
				sessionId: input.sessionId,
				ip: clientIp,
				userMessage: message,
				assistantReply: trimmedReply,
				section,
				matchedVia: "llm",
			})
			return { reply: trimmedReply, section }
		} catch (error) {
			this.logger.error(
				`Chatbot completion failed: ${error instanceof Error ? error.message : String(error)}`
			)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Could not generate a reply." })
		}
	}
}
