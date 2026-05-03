import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"

import { MessagesService } from "./messages.service"

@Controller()
export class MessagesController {
	constructor(private readonly service: MessagesService) {}

	@Implement(v1.message.listConversations)
	async listConversations(@Req() req: any) {
		return implement(v1.message.listConversations).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Conversations")
			return this.service.listConversations()
		})
	}

	@Implement(v1.message.getMessages)
	async getMessages(@Req() req: any) {
		return implement(v1.message.getMessages).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Messages")
			return this.service.getMessages(input.id)
		})
	}

	@Implement(v1.message.send)
	async send(@Req() req: any) {
		return implement(v1.message.send).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Message")
			return this.service.sendMessage(input)
		})
	}
}
