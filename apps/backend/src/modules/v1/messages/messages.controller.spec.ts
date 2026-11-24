import { BadRequestException, ForbiddenException } from "@nestjs/common"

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
		},
	},
}))

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: () => ({ handler: (handler: unknown) => handler }),
	ORPCError: class ORPCError extends Error {
		readonly status: number
		constructor(
			readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message ?? code)
			this.status =
				(
					{ BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404 } as Record<
						string,
						number
					>
				)[code] ?? 500
		}
	},
}))

jest.mock("@sentry/nestjs", () => ({ captureException: jest.fn() }))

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

		// The session context goes along, for a shared-document attachment's access check.
		const qlegalSessionContext = { userId: "super-admin-1", subOrgIds: ["sub-1"] }
		const handler = (await controller.send(
			{ qlegalSessionContext } as never,
			{ user: { id: "super-admin-1" } } as never
		)) as unknown as (args: { input: typeof input }) => Promise<unknown>
		await handler({ input })

		expect(service.sendMessage).toHaveBeenCalledWith("super-admin-1", input, qlegalSessionContext)
	})

	describe("QChat access denials map to client errors instead of 500", () => {
		type Handler = (args: { input: unknown }) => Promise<unknown>
		const session = { user: { id: "outsider-1" } } as never
		const notParticipant = () =>
			new ForbiddenException("You are not a participant in this conversation")
		const notSuperAdmin = () =>
			new ForbiddenException("Only Superadmin can manage QChat conversations and messages")

		async function expectForbidden(promise: Promise<unknown>, message: string) {
			const error = (await promise.catch((e: unknown) => e)) as {
				code?: string
				status?: number
				message?: string
			}
			expect(error.code).toBe("FORBIDDEN")
			expect(error.status).toBe(403)
			expect(error.message).toBe(message)
			expect(error.message).not.toMatch(/stack|sql|select|\bat /i)
		}

		it("outsider reading a main-thread conversation gets 403", async () => {
			const service = { getMessages: jest.fn().mockRejectedValue(notParticipant()) }
			const controller = new MessagesController(service as never)
			const handler = (await controller.getMessages({} as never, session)) as unknown as Handler
			await expectForbidden(
				handler({ input: { id: "conv-main" } }),
				"You are not a participant in this conversation"
			)
		})

		it("outsider reading a Superadmin (support) conversation gets 403", async () => {
			const service = { getMessages: jest.fn().mockRejectedValue(notParticipant()) }
			const controller = new MessagesController(service as never)
			const handler = (await controller.getMessages({} as never, session)) as unknown as Handler
			await expectForbidden(
				handler({ input: { id: "conv-superadmin" } }),
				"You are not a participant in this conversation"
			)
		})

		it("outsider sending into a conversation gets 403", async () => {
			const service = { sendMessage: jest.fn().mockRejectedValue(notParticipant()) }
			const controller = new MessagesController(service as never)
			const handler = (await controller.send({} as never, session)) as unknown as Handler
			await expectForbidden(
				handler({ input: { conversationId: "conv-main", content: "hi", type: "text" } }),
				"You are not a participant in this conversation"
			)
		})

		it("ENP archiving a conversation gets 403", async () => {
			const service = { setConversationArchive: jest.fn().mockRejectedValue(notSuperAdmin()) }
			const controller = new MessagesController(service as never)
			const handler = (await controller.setConversationArchive(session)) as unknown as Handler
			await expectForbidden(
				handler({ input: { id: "conv-main", archived: true } }),
				"Only Superadmin can manage QChat conversations and messages"
			)
		})

		it("cross-thread reply stays 400", async () => {
			const service = {
				sendMessage: jest
					.fn()
					.mockRejectedValue(new BadRequestException("Reply target is not in this conversation")),
			}
			const controller = new MessagesController(service as never)
			const handler = (await controller.send({} as never, session)) as unknown as Handler
			const error = (await handler({ input: {} }).catch((e: unknown) => e)) as { code: string }
			expect(error.code).toBe("BAD_REQUEST")
		})

		it("Superadmin archive/restore still succeeds", async () => {
			const service = {
				setConversationArchive: jest
					.fn()
					.mockImplementation((_u: string, _id: string, archived: boolean) =>
						Promise.resolve({ ok: true, archived })
					),
			}
			const controller = new MessagesController(service as never)
			const handler = (await controller.setConversationArchive({
				user: { id: "super-admin-1" },
			} as never)) as unknown as Handler
			await expect(handler({ input: { id: "c", archived: true } })).resolves.toEqual({
				ok: true,
				archived: true,
			})
			await expect(handler({ input: { id: "c", archived: false } })).resolves.toEqual({
				ok: true,
				archived: false,
			})
		})
	})
})
