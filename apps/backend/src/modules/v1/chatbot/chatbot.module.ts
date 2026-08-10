import { Module } from "@nestjs/common"

import { ChatbotController } from "./chatbot.controller"
import { ChatbotService } from "./chatbot.service"
import { ChatbotKnowledgeIndexService } from "./knowledge-index.service"
import { ChatbotOpenAiClient } from "./openai.client"
import { ChatbotRateLimitService } from "./rate-limit.service"

@Module({
	controllers: [ChatbotController],
	providers: [ChatbotService, ChatbotOpenAiClient, ChatbotKnowledgeIndexService, ChatbotRateLimitService],
	exports: [ChatbotKnowledgeIndexService, ChatbotOpenAiClient],
})
export class ChatbotModule {}
