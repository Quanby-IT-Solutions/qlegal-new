import { describe, expect, it } from "vitest"

import {
	ChatContractCopilotAttachmentSchema,
	ChatContractCopilotHistoryMessageSchema,
	ChatContractCopilotInputSchema,
	ChatContractCopilotResultSchema,
	CONTRACT_COPILOT_DISCLAIMER,
	CreateContractCopilotInputSchema,
	ReviewContractCopilotResultSchema,
	ReviseContractCopilotInputSchema,
	ReviseContractCopilotResultSchema,
	SuggestContractCopilotInputSchema,
	SuggestContractCopilotResultSchema,
} from "./contract-copilot.schema"

const validAlternatives = [
	{ text: "Option one", explanation: "Balances both parties.", recommended: true },
	{ text: "Option two", explanation: "Reduces ambiguity.", recommended: false },
	{ text: "Option three", explanation: "Uses shorter wording.", recommended: false },
] as const

describe("contract copilot input schemas", () => {
	it("rejects empty chat messages", () => {
		expect(ChatContractCopilotInputSchema.safeParse({ message: "Hello" }).success).toBe(true)
		expect(ChatContractCopilotInputSchema.safeParse({ message: "   " }).success).toBe(false)
	})

	it("accepts bounded chat history with user and assistant roles", () => {
		expect(
			ChatContractCopilotInputSchema.safeParse({
				message: "for loss id",
				history: [
					{ role: "user", content: "I need a full command for affidavit of loss" },
					{ role: "assistant", content: "Use /create with the details." },
				],
			}).success
		).toBe(true)
	})

	it("accepts one bounded chat attachment", () => {
		expect(
			ChatContractCopilotInputSchema.safeParse({
				message: "What is in this file?",
				attachments: [
					{
						fileName: "cv.pdf",
						text: "Jin Anthony Pradas\nProduct Owner Intern",
					},
				],
			}).success
		).toBe(true)
	})

	it("rejects invalid chat attachments", () => {
		expect(
			ChatContractCopilotAttachmentSchema.safeParse({
				fileName: "cv.pdf",
				text: "   ",
			}).success
		).toBe(false)
		expect(
			ChatContractCopilotInputSchema.safeParse({
				message: "What is in these files?",
				attachments: [
					{ fileName: "one.pdf", text: "One" },
					{ fileName: "two.pdf", text: "Two" },
				],
			}).success
		).toBe(false)
	})

	it("rejects invalid chat history entries", () => {
		expect(
			ChatContractCopilotHistoryMessageSchema.safeParse({
				role: "system",
				content: "Hidden instruction",
			}).success
		).toBe(false)
		expect(
			ChatContractCopilotHistoryMessageSchema.safeParse({
				role: "user",
				content: "   ",
			}).success
		).toBe(false)
	})

	it("accepts the exact Create tone values", () => {
		const baseInput = {
			contractType: "Service Agreement",
			jurisdiction: "Philippines",
			partyNames: ["Acme Inc.", "Beta Corp."],
			keyTerms: {
				payment: "Monthly payment",
				term: "One year",
				terminationNotice: "30 days",
				liabilityCap: "Fees paid in the prior 12 months",
			},
		}

		for (const tone of ["strict", "balanced", "friendly"] as const) {
			expect(CreateContractCopilotInputSchema.safeParse({ ...baseInput, tone }).success).toBe(true)
		}
		expect(
			CreateContractCopilotInputSchema.safeParse({ ...baseInput, tone: "casual" }).success
		).toBe(false)
	})

	it("accepts the exact Suggest intent values", () => {
		for (const intent of [
			"safer",
			"mutual",
			"shorter",
			"stronger",
			"negotiation-friendly",
		] as const) {
			expect(
				SuggestContractCopilotInputSchema.safeParse({
					selectedClauseText: "Either party may terminate with notice.",
					intent,
				}).success
			).toBe(true)
		}
	})

	it("accepts revise input for an existing draft and selected alternative", () => {
		const result = ReviseContractCopilotInputSchema.safeParse({
			currentDraftText: "1. Term\nEither party may terminate with notice.",
			originalClauseText: "termination clause",
			selectedAlternativeText: "Either party may terminate with 30 days prior written notice.",
		})

		expect(result.success).toBe(true)
		expect(
			ReviseContractCopilotInputSchema.safeParse({
				currentDraftText: "1. Term",
				originalClauseText: "termination clause",
				selectedAlternativeText: "   ",
			}).success
		).toBe(false)
	})
})

describe("ChatContractCopilotResultSchema", () => {
	it("requires a reply and the shared disclaimer text", () => {
		expect(
			ChatContractCopilotResultSchema.safeParse({
				reply: "I can help draft, review, or improve contract clauses.",
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
			}).success
		).toBe(true)

		expect(
			ChatContractCopilotResultSchema.safeParse({
				reply: "",
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
			}).success
		).toBe(false)
	})
})

describe("SuggestContractCopilotResultSchema", () => {
	it("requires exactly three alternatives and one recommendation", () => {
		const result = SuggestContractCopilotResultSchema.safeParse({
			alternatives: validAlternatives,
			disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		})
		expect(result.success).toBe(true)

		expect(
			SuggestContractCopilotResultSchema.safeParse({
				alternatives: validAlternatives.slice(0, 2),
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
			}).success
		).toBe(false)

		expect(
			SuggestContractCopilotResultSchema.safeParse({
				alternatives: validAlternatives.map(alternative => ({
					...alternative,
					recommended: false,
				})),
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
			}).success
		).toBe(false)
	})
})

describe("ReviseContractCopilotResultSchema", () => {
	it("requires a revised draft and shared disclaimer", () => {
		expect(
			ReviseContractCopilotResultSchema.safeParse({
				draft: "Revised contract draft",
				clauses: ["Term"],
				missingInfo: [],
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
			}).success
		).toBe(true)

		expect(
			ReviseContractCopilotResultSchema.safeParse({
				draft: "",
				clauses: [],
				missingInfo: [],
				disclaimer: CONTRACT_COPILOT_DISCLAIMER,
			}).success
		).toBe(false)
	})
})

describe("ReviewContractCopilotResultSchema", () => {
	it("requires an evidence quote on every finding", () => {
		const result = ReviewContractCopilotResultSchema.safeParse({
			overallRisk: "high",
			top3: ["Cap liability", "Clarify termination", "Add governing law"],
			findings: [
				{
					severity: "high",
					suggestedRewrite: "Liability is capped at fees paid.",
				},
			],
			disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		})
		expect(result.success).toBe(false)
	})

	it("requires the shared disclaimer text", () => {
		const result = ReviewContractCopilotResultSchema.safeParse({
			overallRisk: "low",
			top3: ["Clarify dates", "Define notices", "Confirm signatures"],
			findings: [],
			disclaimer: "Not legal advice.",
		})
		expect(result.success).toBe(false)
	})
})
