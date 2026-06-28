import {
	CONTRACT_COPILOT_DISCLAIMER,
	type CreateContractCopilotInput,
	type CreateContractCopilotResult,
	type ReviewContractCopilotInput,
	type ReviewContractCopilotResult,
	type SuggestContractCopilotInput,
	type SuggestContractCopilotResult,
} from "@repo/contracts"

export function createContractFixture(
	input: CreateContractCopilotInput
): CreateContractCopilotResult {
	const [partyA, partyB] = input.partyNames
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		draft: [
			input.contractType.toUpperCase(),
			"",
			`This ${input.contractType} is made between ${partyA} and ${partyB} under the laws of ${input.jurisdiction}.`,
			"",
			"1. Scope",
			"The parties will document the services, deliverables, and acceptance criteria in a signed statement of work.",
			"",
			"2. Payment",
			input.keyTerms.payment,
			"",
			"3. Term",
			input.keyTerms.term,
			"",
			"4. Termination",
			`Either party may terminate this agreement subject to ${input.keyTerms.terminationNotice}.`,
			"",
			"5. Limitation of Liability",
			`The parties agree that liability is limited as follows: ${input.keyTerms.liabilityCap}.`,
			"",
			"6. Governing Law",
			`This agreement is governed by the laws of ${input.jurisdiction}.`,
		].join("\n"),
		missingInfo: ["Effective date", "Detailed scope and deliverables", "Authorized signatories"],
		clauses: [
			"Scope",
			"Payment",
			"Term",
			"Termination",
			"Limitation of Liability",
			"Governing Law",
		],
	}
}

export function suggestRewritesFixture(
	input: SuggestContractCopilotInput
): SuggestContractCopilotResult {
	const clause = input.selectedClauseText
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		alternatives: [
			{
				text: `${clause} The parties will confirm any waiver or amendment in a signed writing.`,
				explanation: `Recommended ${input.intent} version with a clear written-change safeguard.`,
				recommended: true,
			},
			{
				text: `${clause} This obligation applies equally to both parties.`,
				explanation: "A mutual version that makes the obligation reciprocal.",
				recommended: false,
			},
			{
				text: clause,
				explanation: "A concise version that preserves the original wording.",
				recommended: false,
			},
		],
	}
}

export function reviewContractFixture(
	input: ReviewContractCopilotInput
): ReviewContractCopilotResult {
	const evidence = input.contractText.slice(0, 240).trim()
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		overallRisk: "medium",
		top3: [
			"Confirm that obligations and deliverables are specific and measurable.",
			"Check that termination rights and notice periods are balanced.",
			"Confirm that liability, governing law, and dispute terms are complete.",
		],
		findings: [
			{
				severity: "medium",
				evidence,
				suggestedRewrite:
					"Revise this provision to state each party's obligation, deadline, and remedy in specific terms.",
			},
		],
	}
}

export const createContractFallback: CreateContractCopilotResult = {
	disclaimer: CONTRACT_COPILOT_DISCLAIMER,
	draft: "A contract draft could not be generated safely. Please try again.",
	missingInfo: ["Retry the request", "Verify the supplied terms before relying on any draft"],
	clauses: [],
}

export function suggestRewritesFallback(
	input: SuggestContractCopilotInput
): SuggestContractCopilotResult {
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		alternatives: [
			{
				text: input.selectedClauseText,
				explanation: "The rewrite service was unavailable; the original clause is preserved.",
				recommended: true,
			},
			{
				text: input.selectedClauseText,
				explanation: "Try again to generate a second alternative.",
				recommended: false,
			},
			{
				text: input.selectedClauseText,
				explanation: "Have qualified counsel review this clause before use.",
				recommended: false,
			},
		],
	}
}

export const reviewContractFallback: ReviewContractCopilotResult = {
	disclaimer: CONTRACT_COPILOT_DISCLAIMER,
	overallRisk: "low",
	top3: [
		"The review could not be completed safely.",
		"Try again before relying on this result.",
		"Have qualified counsel review the contract.",
	],
	findings: [],
}
