import { ForbiddenException, NotFoundException } from "@nestjs/common"

import { MessagesController } from "./messages.controller"

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		message: {
			listConversations: {},
			getMessages: {},
			send: {},
			getFilterTerms: {},
			openConversation: {},
			resolvePeerByEmail: {},
			searchPeers: {},
			listSupportPeers: {},
			getPeerProfile: {},
			markRead: {},
		},
	},
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message)
		}
	},
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	Session: () => () => undefined,
}))

jest.mock("./messages.service", () => ({
	MessagesService: class MessagesService {},
}))

jest.mock("../mock-data/mock-scenario.util", () => ({
	applyCommonScenario: jest.fn(),
	getMockScenario: jest.fn(),
}))

describe("MessagesController", () => {
	it("forwards a validated ticket id to the send service", async () => {
		const service = { sendMessage: jest.fn().mockResolvedValue({ id: "message-1" }) }
		const controller = new MessagesController(service as never)
		const input = {
			conversationId: "conversation-1",
			content: "Support reply",
			type: "text" as const,
			ticketId: 41,
		}

		const handler = (await controller.send(
			{} as never,
			{ user: { id: "super-admin-1" } } as never
		)) as unknown as (args: { input: typeof input }) => Promise<unknown>
		await handler({ input })

		expect(service.sendMessage).toHaveBeenCalledWith("super-admin-1", input, undefined)
	})

	// Nest exceptions are not ORPCErrors, so oRPC answered every one of them with a 500.
	it("answers a missing peer with NOT_FOUND, not a server error", async () => {
		const service = {
			openConversation: jest.fn().mockRejectedValue(new NotFoundException("Peer user not found")),
		}
		const controller = new MessagesController(service as never)

		const handler = (await controller.openConversation(
			{} as never,
			{ user: { id: "client-1" } } as never
		)) as unknown as (args: { input: { peerUserId: string } }) => Promise<unknown>

		await expect(handler({ input: { peerUserId: "missing" } })).rejects.toMatchObject({
			code: "NOT_FOUND",
			message: "Peer user not found",
		})
	})

	it.each([
		["getMessages", "getMessages", { id: "conversation-1" }],
		["send", "sendMessage", { conversationId: "conversation-1", content: "hi", type: "text" }],
		["markRead", "markRead", { id: "conversation-1" }],
	] as const)("%s answers a non-participant with FORBIDDEN", async (route, method, input) => {
		const service = {
			[method]: jest
				.fn()
				.mockRejectedValue(
					new ForbiddenException("You are not a participant in this conversation")
				),
		}
		const controller = new MessagesController(service as never)

		const handler = (await controller[route](
			{} as never,
			{ user: { id: "client-1" } } as never
		)) as unknown as (args: { input: unknown }) => Promise<unknown>

		await expect(handler({ input })).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	// oRPC hands @Implement handlers a context without `qlegal`; the middleware's copy is on the request.
	it("scopes a call to the platform the session middleware resolved", async () => {
		const service = { openConversation: jest.fn().mockResolvedValue({ id: "conv-1" }) }
		const controller = new MessagesController(service as never)
		const req = { qlegalSessionContext: { platformId: "notarioph" } }

		const handler = (await controller.openConversation(
			req as never,
			{ user: { id: "client-1" } } as never
		)) as unknown as (args: { input: { peerUserId: string }; context: unknown }) => Promise<unknown>
		await handler({ input: { peerUserId: "enp-1" }, context: {} })

		expect(service.openConversation).toHaveBeenCalledWith("client-1", "enp-1", "notarioph")
	})
})
