import { Test, type TestingModule } from "@nestjs/testing"
import type { UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import {
	CONTRACT_COPILOT_DISCLAIMER,
	CreateContractCopilotInputSchema,
	type ChatContractCopilotInput,
	type ChatContractCopilotResult,
	type CreateContractCopilotInput,
	type CreateContractCopilotResult,
	type ReviewContractCopilotInput,
	type ReviewContractCopilotResult,
	type ReviseContractCopilotInput,
	type ReviseContractCopilotResult,
	type SuggestContractCopilotInput,
	type SuggestContractCopilotResult,
} from "@repo/contracts"

import { ContractCopilotRateLimitService } from "./contract-copilot-rate-limit.service"
import { ContractCopilotController } from "./contract-copilot.controller"
import { chatFixture } from "./contract-copilot.fixtures"
import { ContractCopilotService } from "./contract-copilot.service"
import { ContractCopilotOpenAiClient } from "./openai.client"
import { buildChatPrompt } from "./prompts"

let handlerInput: unknown

jest.mock("@repo/contracts", () => {
	return jest.requireActual(
		"../../../../../../packages/contracts/src/modules/v1/contract-copilot/contract-copilot.schema.ts"
	)
})

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: jest.fn(() => ({
		handler: jest.fn((handler: (options: { input: unknown }) => unknown) =>
			handler({ input: handlerInput })
		),
	})),
	ORPCError: class ORPCError extends Error {
		constructor(
			public readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message)
		}
	},
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	Session: () => () => undefined,
}))

jest.mock(
	"openai",
	() => ({
		__esModule: true,
		default: jest.fn(),
	}),
	{ virtual: true }
)

jest.mock(
	"openai/helpers/zod",
	() => ({
		zodResponseFormat: jest.fn(),
	}),
	{ virtual: true }
)

jest.mock("@/config/api-versions.config", () => ({
	v1: {
		contractCopilot: {
			chat: {},
			create: {},
			revise: {},
			suggest: {},
			review: {},
		},
	},
}))

jest.mock("@/config/env.config", () => ({
	env: {
		CONTRACT_COPILOT_OPENAI_API_KEY: undefined,
		CONTRACT_COPILOT_OPENAI_MODEL: "gpt-4o-mini",
		CONTRACT_COPILOT_OPENAI_TIMEOUT_MS: 30_000,
		CONTRACT_COPILOT_RATE_LIMIT_MAX: 60,
		CONTRACT_COPILOT_RATE_LIMIT_WINDOW_MS: 3_600_000,
	},
}))

jest.mock("@repo/db/schema", () => ({
	contractCopilotRuns: {},
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn(),
	},
}))

const userSession = {
	user: { id: "user-1" },
} as UserSession

const requestWithoutOrg = {
	qlegalSessionContext: null,
} as Request

const createInput: CreateContractCopilotInput = {
	contractType: "Service Agreement",
	jurisdiction: "Singapore",
	partyNames: ["Acme Pte. Ltd.", "Beta Pte. Ltd."],
	keyTerms: {
		payment: "Net 30 days",
		term: "One year",
		terminationNotice: "30 days written notice",
		liabilityCap: "Fees paid in the preceding 12 months",
	},
	tone: "balanced",
}

const chatInput: ChatContractCopilotInput = {
	message: "Hello, what can you do?",
}

const suggestInput: SuggestContractCopilotInput = {
	selectedClauseText: "Either party may terminate this agreement.",
	intent: "mutual",
}

const reviseInput: ReviseContractCopilotInput = {
	currentDraftText: "1. Term\nEither party may terminate this agreement.",
	originalClauseText: "termination clause",
	selectedAlternativeText:
		"Either party may terminate this agreement with 30 days prior written notice.",
}

const reviewInput: ReviewContractCopilotInput = {
	contractText: "The supplier is liable for all losses without limitation.",
}

describe("ContractCopilotController", () => {
	let module: TestingModule
	let controller: ContractCopilotController
	let openAi: {
		isConfigured: jest.Mock
		complete: jest.Mock
	}
	let rateLimit: {
		check: jest.Mock
	}
	let db: {
		insert: jest.Mock
	}
	let values: jest.Mock

	beforeEach(async () => {
		openAi = {
			isConfigured: jest.fn().mockReturnValue(false),
			complete: jest.fn(),
		}
		rateLimit = {
			check: jest.fn(),
		}
		values = jest.fn().mockResolvedValue(undefined)

		db = require("@/common/database/database.client").db
		db.insert.mockReturnValue({ values })

		module = await Test.createTestingModule({
			controllers: [ContractCopilotController],
			providers: [
				ContractCopilotService,
				{ provide: ContractCopilotOpenAiClient, useValue: openAi },
				{ provide: ContractCopilotRateLimitService, useValue: rateLimit },
			],
		}).compile()

		controller = module.get(ContractCopilotController)
	})

	afterEach(async () => {
		await module.close()
		jest.clearAllMocks()
	})

	it("returns a structured fixture for an authenticated user without organization context", async () => {
		handlerInput = createInput

		const result = (await controller.create(
			requestWithoutOrg,
			userSession
		)) as unknown as CreateContractCopilotResult

		expect(result).toMatchObject({
			disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		})
		expect(result.draft).toContain("Singapore")
		expect(rateLimit.check).toHaveBeenCalledWith("user-1")
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "user-1",
				subOrgId: null,
				action: "create",
				status: "fallback",
				failureReason: "openai_not_configured",
			})
		)
	})

	it("returns a normal chat fixture without document output", async () => {
		handlerInput = chatInput

		const result = (await controller.chat(
			requestWithoutOrg,
			userSession
		)) as unknown as ChatContractCopilotResult

		expect(result).toMatchObject({
			disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		})
		expect(result.reply).toContain("draft")
		expect(rateLimit.check).toHaveBeenCalledWith("user-1")
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "user-1",
				action: "chat",
				status: "fallback",
				failureReason: "openai_not_configured",
			})
		)
	})

	it("regenerates a draft fixture from a selected rewrite option", async () => {
		handlerInput = reviseInput

		const result = (await controller.revise(
			requestWithoutOrg,
			userSession
		)) as unknown as ReviseContractCopilotResult

		expect(result.disclaimer).toBe(CONTRACT_COPILOT_DISCLAIMER)
		expect(result.draft).toContain(reviseInput.selectedAlternativeText)
		expect(rateLimit.check).toHaveBeenCalledWith("user-1")
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "user-1",
				action: "revise",
				status: "fallback",
				failureReason: "openai_not_configured",
			})
		)
	})

	it("guides plain create intent to the explicit /create command", async () => {
		const result = chatFixture({ message: "can you help me create a contract" })

		expect(result.reply).toContain("/create")
		expect(result.reply).toContain("contract details")
	})

	it("guides plain review and rewrite intent to explicit commands", async () => {
		expect(chatFixture({ message: "can you review this contract for risk?" }).reply).toContain(
			"/review"
		)
		expect(chatFixture({ message: "can you rewrite this clause?" }).reply).toContain("/suggest")
	})

	it("uses recent chat history for fragmented follow-up guidance", async () => {
		const result = chatFixture({
			message: "for loss id",
			history: [
				{ role: "user", content: "I need a full command for affidavit of loss" },
				{
					role: "assistant",
					content: "To create an affidavit of loss, use /create followed by details.",
				},
			],
		})

		expect(result.reply).toContain("/create affidavit of loss")
		expect(result.reply).toContain("lost ID")
	})

	it("includes current message and recent history in the chat prompt", () => {
		const prompt = buildChatPrompt({
			message: "for loss id",
			history: [{ role: "user", content: "I need a full command for affidavit of loss" }],
		})

		expect(prompt.system).toContain("Use recentHistory")
		expect(JSON.parse(prompt.user)).toMatchObject({
			currentMessage: "for loss id",
			recentHistory: [{ role: "user", content: "I need a full command for affidavit of loss" }],
		})
	})

	it("includes attached files in the chat prompt", () => {
		const prompt = buildChatPrompt({
			message: "give me the specific content of this file",
			attachments: [
				{
					fileName: "Pradas_Jin Anthony_CV.pdf",
					text: "Jin Anthony Pradas\nProduct Owner Intern\nReact, TypeScript, AWS",
				},
			],
		})

		expect(prompt.system).toContain("Only answer questions related to legal documents")
		expect(prompt.system).toContain("Do not summarize or analyze non-legal uploaded files")
		expect(prompt.system).toContain("attachedFiles")
		expect(prompt.system).toContain("do not claim that you cannot access")
		expect(JSON.parse(prompt.user)).toMatchObject({
			currentMessage: "give me the specific content of this file",
			attachedFiles: [
				{
					fileName: "Pradas_Jin Anthony_CV.pdf",
					text: "Jin Anthony Pradas\nProduct Owner Intern\nReact, TypeScript, AWS",
				},
			],
		})
	})

	it("answers legal attached file content questions from the attachment fixture", () => {
		const result = chatFixture({
			message: "can you give me the specific content of this file",
			attachments: [
				{
					fileName: "lease-agreement.pdf",
					text: "LEASE AGREEMENT\nThe lessee shall pay monthly rent.\nGoverning law is the Philippines.",
				},
			],
		})

		expect(result.reply).toContain("lease-agreement.pdf")
		expect(result.reply).toContain("LEASE AGREEMENT")
		expect(result.reply).toContain("Governing law")
		expect(result.reply).not.toContain("cannot access")
	})

	it("refuses generic non-legal attached file summaries", () => {
		const result = chatFixture({
			message: "summarize this CV for me",
			attachments: [
				{
					fileName: "Pradas_Jin Anthony_CV.pdf",
					text: "Jin Anthony Pradas\nProduct Owner Intern\nReact\nTypeScript",
				},
			],
		})

		expect(result.reply).toContain("I can only help with legal documents")
		expect(result.reply).not.toContain("Jin Anthony Pradas")
	})

	it("answers legal-relevance questions about a CV from extracted text", () => {
		const result = chatFixture({
			message: "does this CV contain legal experience?",
			attachments: [
				{
					fileName: "Pradas_Jin Anthony_CV.pdf",
					text: "Jin Anthony Pradas\nProduct Owner Intern\nReact\nTypeScript",
				},
			],
		})

		expect(result.reply).toContain("Pradas_Jin Anthony_CV.pdf")
		expect(result.reply).toContain("I do not see explicit legal")
		expect(result.reply).not.toContain("I can only help")
	})

	it("short-circuits unrelated chat before calling OpenAI", async () => {
		handlerInput = {
			message: "write me a Python script",
		}
		openAi.isConfigured.mockReturnValue(true)

		const result = (await controller.chat(
			requestWithoutOrg,
			userSession
		)) as unknown as ChatContractCopilotResult

		expect(result.reply).toContain("I can only help with legal documents")
		expect(openAi.complete).not.toHaveBeenCalled()
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "chat",
				status: "fallback",
				failureReason: "out_of_scope",
			})
		)
	})

	it("does not treat generic help requests as in-scope", () => {
		const result = chatFixture({ message: "help me write a Python script" })

		expect(result.reply).toContain("I can only help with legal documents")
	})

	it("rejects an unauthenticated request", async () => {
		handlerInput = suggestInput
		const sessionWithoutUser = { user: null } as unknown as UserSession

		await expect(controller.suggest(requestWithoutOrg, sessionWithoutUser)).rejects.toMatchObject({
			code: "UNAUTHORIZED",
		})
		expect(rateLimit.check).not.toHaveBeenCalled()
	})

	it("rejects invalid input through the shared contract schema", () => {
		const result = CreateContractCopilotInputSchema.safeParse({
			...createInput,
			partyNames: ["Only one party"],
		})

		expect(result.success).toBe(false)
	})

	it("retries invalid structured output once and returns a safe fallback", async () => {
		handlerInput = suggestInput
		openAi.isConfigured.mockReturnValue(true)
		openAi.complete.mockResolvedValue({
			output: { alternatives: [] },
			model: "gpt-4o-mini",
			tokensUsed: 10,
		})

		const result = (await controller.suggest(
			requestWithoutOrg,
			userSession
		)) as unknown as SuggestContractCopilotResult

		expect(openAi.complete).toHaveBeenCalledTimes(2)
		expect(result.disclaimer).toBe(CONTRACT_COPILOT_DISCLAIMER)
		expect(result.alternatives).toHaveLength(3)
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "fallback",
				failureReason: "invalid_structured_output",
			})
		)
	})

	it("drops review findings that do not contain evidence", async () => {
		handlerInput = reviewInput
		openAi.isConfigured.mockReturnValue(true)
		openAi.complete.mockResolvedValue({
			output: {
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
				overallRisk: "high",
				top3: ["Cap liability", "Add notice", "Define governing law"],
				findings: [
					{
						severity: "high",
						suggestedRewrite: "Add a reasonable aggregate liability cap.",
					},
					{
						severity: "high",
						evidence: "liable for all losses without limitation",
						suggestedRewrite: "Cap aggregate liability at fees paid in the prior 12 months.",
					},
				],
			},
			model: "gpt-4o-mini",
			tokensUsed: 120,
		})

		const result = (await controller.review(
			requestWithoutOrg,
			userSession
		)) as unknown as ReviewContractCopilotResult

		expect(result.findings).toEqual([
			expect.objectContaining({
				evidence: "liable for all losses without limitation",
			}),
		])
		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				status: "success",
				riskLevel: "high",
			})
		)
	})

	it("does not fail the response when run persistence fails", async () => {
		handlerInput = reviewInput
		values.mockRejectedValueOnce(new Error("database unavailable"))

		const result = (await controller.review(
			requestWithoutOrg,
			userSession
		)) as unknown as ReviewContractCopilotResult

		expect(result.disclaimer).toBe(CONTRACT_COPILOT_DISCLAIMER)
		expect(result.findings[0]?.evidence).toBe(reviewInput.contractText)
	})
})
