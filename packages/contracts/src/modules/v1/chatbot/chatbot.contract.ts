import { oc } from "@orpc/contract"

import { ChatSiteBotInputSchema, ChatSiteBotResultSchema } from "./chatbot.schema.js"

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
}
