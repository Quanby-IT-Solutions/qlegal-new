import type { ChatContractCopilotHistoryMessage } from "@repo/contracts"

const MAX_HISTORY_MESSAGES = 8
const MAX_HISTORY_CONTENT_CHARS = 1000

export type ChatHistorySourceMessage =
	| { role: "user"; text: string }
	| { role: "assistant"; kind: "chat"; reply: string }
	| { role: "assistant"; kind: "help" }
	| { role: "assistant"; kind: "fallback"; text: string }
	| { role: "assistant"; kind: "create" | "suggest" | "review" }

export function buildChatHistory(
	messages: ChatHistorySourceMessage[],
	helpText: string
): ChatContractCopilotHistoryMessage[] {
	return messages
		.flatMap(message => {
			const content = historyContent(message, helpText)
			if (!content) return []
			return [{ role: message.role, content }]
		})
		.slice(-MAX_HISTORY_MESSAGES)
}

function historyContent(message: ChatHistorySourceMessage, helpText: string): string | null {
	if (message.role === "user") return compact(message.text)
	if (message.kind === "chat") return compact(message.reply)
	if (message.kind === "help") return compact(helpText)
	if (message.kind === "fallback") return compact(message.text)
	return null
}

function compact(value: string): string | null {
	const trimmed = value.trim().replace(/\s+/g, " ")
	if (!trimmed) return null
	return trimmed.slice(0, MAX_HISTORY_CONTENT_CHARS)
}
