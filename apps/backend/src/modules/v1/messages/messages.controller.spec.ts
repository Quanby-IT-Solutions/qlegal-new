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
			setConversationArchive: {},
			deleteConversation: {},
			deleteMessage: {},
		},
	},
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {},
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

		expect(service.sendMessage).toHaveBeenCalledWith("super-admin-1", input)
	})
})
