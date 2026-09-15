import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { getClientIp } from "@/common/http/client-ip"
import { v1 } from "@/config/api-versions.config"

import { ChatbotService } from "./chatbot.service"

@Controller()
export class ChatbotController {
	constructor(private readonly service: ChatbotService) {}

	@Implement(v1.chatbot.chat)
	@AllowAnonymous()
	async chat(@Req() req: Request) {
		return implement(v1.chatbot.chat).handler(({ input }) =>
			this.service.chat(getClientIp(req), input)
		)
	}

	@Implement(v1.chatbot.featuredQuestions)
	@AllowAnonymous()
	async featuredQuestions() {
		return implement(v1.chatbot.featuredQuestions).handler(() =>
			this.service.getFeaturedQuestions()
		)
	}
}
