import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, getMockScenario } from "../mock-data/mock-scenario.util"
import { MessagesService } from "./messages.service"

/**
 * The platform session for this request. oRPC's `context.qlegal` is null on `@Implement` routes
 * (the context factory is called without the request), so fall back to what
 * `SessionContextMiddleware` resolved, as the other controllers do. Without it every call here
 * ran as the default platform, `qlegal`, and a NotarioPH user could not find or open a chat with
 * another NotarioPH user.
 */
function readQlegal(context: unknown, req: Request): QlegalSessionContext | null {
	const fromContext =
		context && typeof context === "object" && "qlegal" in context
			? ((context as { qlegal?: QlegalSessionContext | null }).qlegal ?? null)
			: null
	return fromContext ?? req.qlegalSessionContext ?? null
}

@Controller()
export class MessagesController {
	constructor(private readonly service: MessagesService) {}

	@Implement(v1.message.listConversations)
	async listConversations(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.listConversations).handler(
			async ({ context }: { context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				if (scenario === "empty") return []
				applyCommonScenario(scenario, "Conversations")
				const qlegal = readQlegal(context, req)
				return this.service.listConversations(userId, qlegal?.platformId)
			}
		)
	}

	@Implement(v1.message.getMessages)
	async getMessages(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.getMessages).handler(
			async ({
				input,
				context,
			}: {
				input: { id: string; limit?: number; before?: string }
				context: unknown
			}) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				if (scenario === "empty") return { items: [], hasMore: false, nextCursor: null }
				applyCommonScenario(scenario, "Messages")
				const qlegal = readQlegal(context, req)
				return runOrpcHandler(() =>
					this.service.getMessages(
						userId,
						input.id,
						{
							limit: input.limit,
							before: input.before,
						},
						qlegal?.platformId
					)
				)
			}
		)
	}

	@Implement(v1.message.send)
	async send(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.send).handler(
			async ({
				input,
				context,
			}: {
				input: Parameters<MessagesService["sendMessage"]>[1]
				context: unknown
			}) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Message")
				const qlegal = readQlegal(context, req)
				return runOrpcHandler(() => this.service.sendMessage(userId, input, qlegal?.platformId))
			}
		)
	}

	@Implement(v1.message.getFilterTerms)
	async getFilterTerms(@Session() session: UserSession) {
		return implement(v1.message.getFilterTerms).handler(async () => {
			const userId = session.user?.id
			if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.getFilterTerms()
		})
	}

	@Implement(v1.message.openConversation)
	async openConversation(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.openConversation).handler(
			async ({ input, context }: { input: { peerUserId: string }; context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Conversation")
				const qlegal = readQlegal(context, req)
				return runOrpcHandler(() =>
					this.service.openConversation(userId, input.peerUserId, qlegal?.platformId)
				)
			}
		)
	}

	@Implement(v1.message.resolvePeerByEmail)
	async resolvePeerByEmail(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.resolvePeerByEmail).handler(
			async ({ input, context }: { input: { email: string }; context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Conversation")
				const qlegal = readQlegal(context, req)
				return this.service.resolvePeerByEmail(userId, input.email, qlegal?.platformId)
			}
		)
	}

	@Implement(v1.message.searchPeers)
	async searchPeers(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.searchPeers).handler(
			async ({ input, context }: { input: { query: string }; context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Conversation")
				const qlegal = readQlegal(context, req)
				return this.service.searchPeers(userId, input.query, qlegal?.platformId)
			}
		)
	}

	@Implement(v1.message.listSupportPeers)
	async listSupportPeers(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.listSupportPeers).handler(
			async ({ context }: { context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				if (scenario === "empty") return []
				applyCommonScenario(scenario, "Conversation")
				const qlegal = readQlegal(context, req)
				return this.service.listSupportPeers(userId, qlegal?.platformId)
			}
		)
	}

	@Implement(v1.message.getPeerProfile)
	async getPeerProfile(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.getPeerProfile).handler(
			async ({ input, context }: { input: { peerUserId: string }; context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Conversation")
				const qlegal = readQlegal(context, req)
				return this.service.getPeerProfile(userId, input.peerUserId, qlegal?.platformId)
			}
		)
	}

	@Implement(v1.message.markRead)
	async markRead(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.message.markRead).handler(
			async ({ input, context }: { input: { id: string }; context: unknown }) => {
				const userId = session.user?.id
				if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "Conversation")
				const qlegal = readQlegal(context, req)
				return runOrpcHandler(() => this.service.markRead(userId, input.id, qlegal?.platformId))
			}
		)
	}
}
