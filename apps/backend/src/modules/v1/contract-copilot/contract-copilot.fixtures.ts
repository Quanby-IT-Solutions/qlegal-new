import {
	CONTRACT_COPILOT_DISCLAIMER,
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

import {
	attachmentHasLegalContent,
	chatOutOfScopeResult,
	isContractCopilotChatInScope,
} from "./chat-domain-guardrails"

export function chatFixture(input: ChatContractCopilotInput): ChatContractCopilotResult {
	if (!isContractCopilotChatInScope(input)) return chatOutOfScopeResult()

	const message = input.message.trim()
	const text = message.toLowerCase()
	const historyText = (input.history ?? [])
		.map(item => item.content)
		.join("\n")
		.toLowerCase()
	const contextText = `${historyText}\n${text}`
	const isGreeting = /^(hi|hello|hey|good\s+(morning|afternoon|evening))[\s!.?]*$/i.test(message)
	const mentionsDocument =
		/\b(contract|agreement|document|deed|affidavit|nda|lease|mortgage|power of attorney|spa)\b/.test(
			contextText
		)
	const asksToCreate = /\b(create|draft|generate|prepare|write|make)\b/.test(text)
	const asksToReview = /\b(review|analy[sz]e|check|risk|risky|issue|red flag)\b/.test(text)
	const asksToSuggest = /\b(rewrite|reword|rephrase|improve|alternative|clause)\b/.test(text)
	const asksAboutAttachedFile =
		/\b(file|cv|resume|attachment|attached|content|inside|specific|summari[sz]e|details?)\b/.test(
			text
		)
	const asksAboutLegalRelevance =
		/\b(legal|law|contract|compliance|notar|affidavit|risk|liability|clause)\b/.test(text) &&
		/\b(file|cv|resume|experience|qualification|attachment|content)\b/.test(text)
	const hasAffidavitOfLossContext =
		historyText.includes("affidavit of loss") || historyText.includes("affidavit for loss")
	const mentionsLostId =
		/\b(loss|lost)\s+(id|identification|identity card)\b/.test(text) ||
		/\bfor\s+(loss|lost)\s+(id|identification|identity card)\b/.test(text)
	const isShortFollowUp = message.length <= 80 && !asksToCreate && !asksToReview && !asksToSuggest

	let reply =
		"I can help with contract drafting, clause rewrites, and risk review. For a generated contract, use /create with the contract details; for risk review, use /review or upload the contract text."

	if (isGreeting) {
		reply =
			"Hello. I can help draft contracts, suggest clause rewrites, or review contract text for risks. Use /create, /suggest, or /review when you want one of those document workflows."
	} else if ((input.attachments?.length ?? 0) > 0 && asksAboutLegalRelevance) {
		reply = summarizeAttachmentLegalRelevanceFixture(input.attachments![0]!)
	} else if ((input.attachments?.length ?? 0) > 0 && asksAboutAttachedFile) {
		reply = summarizeAttachmentFixture(input.attachments![0]!)
	} else if (hasAffidavitOfLossContext && mentionsLostId && isShortFollowUp) {
		reply =
			"Understood. For a lost ID, use /create affidavit of loss for a lost ID, then add the ID type, when and where it was lost, your full name, address, and any replacement-request details."
	} else if (asksToCreate && mentionsDocument) {
		reply =
			"Yes. To generate a contract draft, type /create followed by the contract details. Include the contract type, parties, jurisdiction, purpose, payment or consideration, term, and any key clauses you already know."
	} else if (asksToReview && (mentionsDocument || message.length > 300)) {
		reply =
			"Yes. To review a contract for risks, type /review followed by the contract text, or upload a PDF, DOCX, or TXT file with the upload button."
	} else if (asksToSuggest) {
		reply =
			"Yes. To improve a clause, type /suggest followed by the exact clause text you want rewritten."
	}

	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		reply,
	}
}

function summarizeAttachmentLegalRelevanceFixture(
	attachment: NonNullable<ChatContractCopilotInput["attachments"]>[number]
): string {
	const lines = attachment.text
		.split(/\n+|(?<=[.!?])\s+/)
		.map(line => line.trim().replace(/\s+/g, " "))
		.filter(line => line.length >= 3)
	const legalLines = lines.filter(line => attachmentHasLegalContent(line))

	if (legalLines.length === 0) {
		return `I can access ${attachment.fileName}. I do not see explicit legal, contract, compliance, notarization, affidavit, or legal-risk content in the extracted text.`
	}

	return [
		`I can access ${attachment.fileName}. Legal-relevant extracted content includes:`,
		...legalLines.slice(0, 8).map((line, index) => `${index + 1}. ${line}`),
	].join("\n")
}

function summarizeAttachmentFixture(
	attachment: NonNullable<ChatContractCopilotInput["attachments"]>[number]
): string {
	const highlights = attachment.text
		.split(/\n+|(?<=[.!?])\s+/)
		.map(line => line.trim().replace(/\s+/g, " "))
		.filter(line => line.length >= 3)
		.slice(0, 8)

	if (highlights.length === 0) {
		return `I can access ${attachment.fileName}, but it does not contain enough extracted text to summarize. If it is a scanned PDF, upload a selectable-text version.`
	}

	return [
		`I can access ${attachment.fileName}. Specific extracted content includes:`,
		...highlights.map((line, index) => `${index + 1}. ${line}`),
	].join("\n")
}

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

export function reviseContractFixture(
	input: ReviseContractCopilotInput
): ReviseContractCopilotResult {
	const draft = applyRevisionFixture(input)
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		draft,
		missingInfo: [],
		clauses: extractFixtureClauseHeadings(draft),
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

export function reviseContractFallback(
	input: ReviseContractCopilotInput
): ReviseContractCopilotResult {
	const draft = applyRevisionFixture(input)
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		draft,
		missingInfo: ["Verify that the selected revision is placed correctly before use"],
		clauses: extractFixtureClauseHeadings(draft),
	}
}

export const chatFallback: ChatContractCopilotResult = {
	disclaimer: CONTRACT_COPILOT_DISCLAIMER,
	reply:
		"I could not answer safely right now. Please try again, or use /create, /suggest, or /review for a specific Contract Copilot workflow.",
}

function applyRevisionFixture(input: ReviseContractCopilotInput): string {
	const source = input.originalClauseText.trim()
	const alternative = input.selectedAlternativeText.trim()
	const exactIndex = source ? input.currentDraftText.indexOf(source) : -1
	if (exactIndex !== -1) {
		return `${input.currentDraftText.slice(0, exactIndex)}${alternative}${input.currentDraftText.slice(exactIndex + source.length)}`
	}

	return [input.currentDraftText.trim(), "", "REVISED CLAUSE", alternative].join("\n")
}

function extractFixtureClauseHeadings(text: string): string[] {
	const clauses: string[] = []
	for (const line of text.split("\n")) {
		const trimmed = line.trim()
		const match = /^(\d+|[IVX]+)\.\s+(.+)/.exec(trimmed)
		if (match?.[2] && match[2].length < 80) {
			clauses.push(match[2].replace(/[:;]$/, "").trim())
		}
	}
	return clauses.length > 0 ? clauses.slice(0, 20) : ["Revised Clause"]
}
