import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import type { ChatbotSection } from "@repo/contracts"
import { chatbotConversations, chatbotMessages } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type ChatbotMatchedVia = "quick_answer" | "llm" | "out_of_scope"

/**
 * Fire-and-forget conversation/message logging for the admin panel. Never throws —
 * a logging failure must never block or fail the chat response.
 */
@Injectable()
export class ChatbotLoggingService {
	private readonly logger = new Logger(ChatbotLoggingService.name)

	async log(args: {
		sessionId?: string
		ip: string
		userMessage: string
		assistantReply: string
		section: ChatbotSection | null
		matchedVia: ChatbotMatchedVia
		/** Top retrieval cosine score for this turn (llm/out_of_scope only). */
		topScore?: number
	}): Promise<void> {
		if (!args.sessionId) return
		try {
			const conversationId = await this.upsertConversation(args.sessionId, args.ip)
			await db.insert(chatbotMessages).values([
				{
					conversationId,
					role: "user",
					content: args.userMessage,
					section: args.section,
					// Mirrored onto the user row too (not just assistant) so the admin panel can
					// query "unanswered questions" directly off role='user' without joining to
					// the paired assistant row.
					matchedVia: args.matchedVia,
					topScore: args.topScore ?? null,
				},
				{
					conversationId,
					role: "assistant",
					content: args.assistantReply,
					section: args.section,
					matchedVia: args.matchedVia,
					topScore: args.topScore ?? null,
				},
			])
		} catch (error) {
			this.logger.warn(
				`Chatbot logging failed (non-fatal): ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	private async upsertConversation(sessionId: string, ip: string): Promise<number> {
		const [existing] = await db
			.select({ id: chatbotConversations.id })
			.from(chatbotConversations)
			.where(eq(chatbotConversations.sessionId, sessionId))
			.limit(1)

		if (existing) {
			await db
				.update(chatbotConversations)
				.set({ lastMessageAt: new Date() })
				.where(eq(chatbotConversations.id, existing.id))
			return existing.id
		}

		const [created] = await db
			.insert(chatbotConversations)
			.values({ sessionId, ip })
			.returning({ id: chatbotConversations.id })
		return created!.id
	}
}
