import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ChatbotFeaturedQuestionSchema,
	ChatSiteBotInputSchema,
	ChatSiteBotResultSchema,
} from "./chatbot.schema.js"

export const chatbotContract = {
	chat: oc
		.route({
			method: "POST",
			path: "/chatbot/chat",
			summary: "Ask the site chatbot a question scoped to public marketing content",
			tags: ["Chatbot"],
		})
		.input(ChatSiteBotInputSchema)
		.output(ChatSiteBotResultSchema),

	featuredQuestions: oc
		.route({
			method: "GET",
			path: "/chatbot/featured-questions",
			summary: "Admin-curated suggested questions shown in the chatbot widget's greeting",
			tags: ["Chatbot"],
		})
		.output(z.array(ChatbotFeaturedQuestionSchema)),
}
