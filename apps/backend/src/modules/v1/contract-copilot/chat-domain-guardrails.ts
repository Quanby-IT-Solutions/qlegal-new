import {
	CONTRACT_COPILOT_DISCLAIMER,
	type ChatContractCopilotInput,
	type ChatContractCopilotResult,
} from "@repo/contracts"

export const CONTRACT_COPILOT_LEGAL_SCOPE_REFUSAL =
	"I can only help with legal documents, contracts, clauses, affidavits, notarization, compliance, and legal risk review. Please ask about a legal document or use /create, /suggest, or /review."

const LEGAL_DOMAIN_PATTERN =
	/\b(legal|law|lawyer|attorney|counsel|contract|agreement|clause|affidavit|notary|notarial|notarization|notarized|compliance|liability|jurisdiction|governing law|risk|red flag|dispute|court|litigation|deed|lease|nda|power of attorney|spa|waiver|demand letter|terms and conditions|privacy policy|data privacy|signature|witness|sworn|oath|registry|notarial book)\b/i

const GREETING_PATTERN =
	/^(hi|hello|hey|good\s+(morning|afternoon|evening))([\s,!.?]+(what can you do|how can you help))?[\s!.?]*$/i

const CAPABILITY_PATTERN = /^(help|what can you do|how can you help|show capabilities)[\s!.?]*$/i

const ATTACHMENT_CONTENT_REQUEST_PATTERN =
	/\b(file|cv|resume|attachment|attached|content|inside|specific|summari[sz]e|summary|details?)\b/i

export function isContractCopilotChatInScope(input: ChatContractCopilotInput): boolean {
	const message = input.message.trim()
	if (GREETING_PATTERN.test(message) || CAPABILITY_PATTERN.test(message)) return true

	const historyText = (input.history ?? []).map(item => item.content).join("\n")
	const attachmentText = (input.attachments ?? [])
		.map(attachment => `${attachment.fileName}\n${attachment.text}`)
		.join("\n")
	const messageAndHistory = `${message}\n${historyText}`

	const messageIsLegal = LEGAL_DOMAIN_PATTERN.test(messageAndHistory)
	const attachmentIsLegal = LEGAL_DOMAIN_PATTERN.test(attachmentText)
	const asksAboutAttachment = ATTACHMENT_CONTENT_REQUEST_PATTERN.test(message)

	if (asksAboutAttachment && !messageIsLegal && !attachmentIsLegal) return false
	return messageIsLegal || attachmentIsLegal
}

export function chatOutOfScopeResult(): ChatContractCopilotResult {
	return {
		disclaimer: CONTRACT_COPILOT_DISCLAIMER,
		reply: CONTRACT_COPILOT_LEGAL_SCOPE_REFUSAL,
	}
}

export function attachmentHasLegalContent(text: string): boolean {
	return LEGAL_DOMAIN_PATTERN.test(text)
}
