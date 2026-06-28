import { z } from "zod"

export const CONTRACT_COPILOT_DISCLAIMER = "AI assist only, not legal advice." as const

export const ContractCopilotToneSchema = z.enum(["strict", "balanced", "friendly"])
export const ContractCopilotIntentSchema = z.enum([
	"safer",
	"mutual",
	"shorter",
	"stronger",
	"negotiation-friendly",
])
export const ContractCopilotRiskSchema = z.enum(["high", "medium", "low"])

export const ContractCopilotDisclaimerResultSchema = z.object({
	disclaimer: z.literal(CONTRACT_COPILOT_DISCLAIMER),
})

export const CreateContractCopilotInputSchema = z.object({
	contractType: z.string().trim().min(1, "Contract type is required"),
	jurisdiction: z.string().trim().min(1, "Jurisdiction is required"),
	partyNames: z
		.array(z.string().trim().min(1, "Party name is required"))
		.min(2, "At least two party names are required"),
	keyTerms: z.object({
		payment: z.string().trim().min(1, "Payment terms are required"),
		term: z.string().trim().min(1, "Contract term is required"),
		terminationNotice: z.string().trim().min(1, "Termination notice is required"),
		liabilityCap: z.string().trim().min(1, "Liability cap is required"),
	}),
	tone: ContractCopilotToneSchema,
})

export const CreateContractCopilotResultSchema = ContractCopilotDisclaimerResultSchema.extend({
	draft: z.string().trim().min(1),
	missingInfo: z.array(z.string().trim().min(1)),
	clauses: z.array(z.string().trim().min(1)),
})

export const SuggestContractCopilotInputSchema = z.object({
	selectedClauseText: z.string().trim().min(1, "Selected clause text is required"),
	intent: ContractCopilotIntentSchema,
})

export const ContractCopilotAlternativeSchema = z.object({
	text: z.string().trim().min(1),
	explanation: z.string().trim().min(1),
	recommended: z.boolean(),
})

export const SuggestContractCopilotResultSchema = ContractCopilotDisclaimerResultSchema.extend({
	alternatives: z
		.array(ContractCopilotAlternativeSchema)
		.length(3, "Exactly three alternatives are required")
		.superRefine((alternatives, context) => {
			if (alternatives.filter(alternative => alternative.recommended).length !== 1) {
				context.addIssue({
					code: "custom",
					message: "Exactly one alternative must be recommended",
				})
			}
		}),
})

export const ReviewContractCopilotInputSchema = z.object({
	contractText: z.string().trim().min(1, "Contract text is required"),
})

export const ContractCopilotFindingSchema = z.object({
	severity: ContractCopilotRiskSchema,
	evidence: z.string().trim().min(1, "Evidence is required"),
	suggestedRewrite: z.string().trim().min(1),
})

export const ReviewContractCopilotResultSchema = ContractCopilotDisclaimerResultSchema.extend({
	overallRisk: ContractCopilotRiskSchema,
	top3: z.array(z.string().trim().min(1)).length(3, "Exactly three priority fixes are required"),
	findings: z.array(ContractCopilotFindingSchema),
})

export type ContractCopilotTone = z.infer<typeof ContractCopilotToneSchema>
export type ContractCopilotIntent = z.infer<typeof ContractCopilotIntentSchema>
export type ContractCopilotRisk = z.infer<typeof ContractCopilotRiskSchema>
export type CreateContractCopilotInput = z.infer<typeof CreateContractCopilotInputSchema>
export type CreateContractCopilotResult = z.infer<typeof CreateContractCopilotResultSchema>
export type SuggestContractCopilotInput = z.infer<typeof SuggestContractCopilotInputSchema>
export type ContractCopilotAlternative = z.infer<typeof ContractCopilotAlternativeSchema>
export type SuggestContractCopilotResult = z.infer<typeof SuggestContractCopilotResultSchema>
export type ReviewContractCopilotInput = z.infer<typeof ReviewContractCopilotInputSchema>
export type ContractCopilotFinding = z.infer<typeof ContractCopilotFindingSchema>
export type ReviewContractCopilotResult = z.infer<typeof ReviewContractCopilotResultSchema>
