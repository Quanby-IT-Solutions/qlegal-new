import { describe, expect, it } from "vitest"

import {
	CONTRACT_COPILOT_DISCLAIMER,
	CreateContractCopilotInputSchema,
	ReviewContractCopilotResultSchema,
	SuggestContractCopilotInputSchema,
	SuggestContractCopilotResultSchema,
} from "./contract-copilot.schema"

const validAlternatives = [
	{ text: "Option one", explanation: "Balances both parties.", recommended: true },
	{ text: "Option two", explanation: "Reduces ambiguity.", recommended: false },
	{ text: "Option three", explanation: "Uses shorter wording.", recommended: false },
] as const

describe("contract copilot input schemas", () => {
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
