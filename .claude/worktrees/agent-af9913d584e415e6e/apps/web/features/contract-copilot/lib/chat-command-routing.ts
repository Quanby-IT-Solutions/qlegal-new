export type ChatCommand = "chat" | "create" | "suggest" | "review" | "help"

export interface PendingChatAttachment {
	fileName: string
	text: string
}

export interface ResolvedChatSubmission {
	command: ChatCommand | "unknown"
	arg: string
	displayText: string
	attachments: PendingChatAttachment[]
	usedAttachment: boolean
	consumedPendingAttachment: boolean
}

const MAX_CHAT_ATTACHMENT_TEXT_CHARS = 20_000

export function parseCommand(raw: string): { command: ChatCommand | "unknown"; arg: string } {
	const trimmed = raw.trim()
	if (!trimmed.startsWith("/")) return { command: "chat", arg: trimmed }

	const space = trimmed.indexOf(" ")
	const command = (space === -1 ? trimmed.slice(1) : trimmed.slice(1, space)).toLowerCase()
	const arg = space === -1 ? "" : trimmed.slice(space + 1).trim()

	if (
		command === "chat" ||
		command === "create" ||
		command === "suggest" ||
		command === "review" ||
		command === "help"
	) {
		return { command, arg }
	}

	return { command: "unknown", arg }
}

export function resolveChatSubmission(
	raw: string,
	pendingAttachment: PendingChatAttachment | null,
	sessionAttachment: PendingChatAttachment | null = pendingAttachment
): ResolvedChatSubmission {
	const parsed = parseCommand(raw)
	const attachment = pendingAttachment ?? sessionAttachment
	if (!attachment) {
		return {
			command: parsed.command,
			arg: parsed.arg,
			displayText: raw.trim(),
			attachments: [],
			usedAttachment: false,
			consumedPendingAttachment: false,
		}
	}

	const fileLabel = pendingAttachment
		? `Attached file: ${attachment.fileName}`
		: `Using context from: ${attachment.fileName}`
	const attachmentContext = `\n\n[Active file context: ${attachment.fileName}]\n${attachment.text.trim()}`

	if (parsed.command === "review" || parsed.command === "suggest") {
		const usesFallbackAttachment = parsed.arg.length === 0
		return {
			command: parsed.command,
			arg: usesFallbackAttachment ? attachment.text : parsed.arg,
			displayText: usesFallbackAttachment ? `/${parsed.command} ${fileLabel}` : raw.trim(),
			attachments: [],
			usedAttachment: usesFallbackAttachment,
			consumedPendingAttachment: Boolean(pendingAttachment),
		}
	}

	if (parsed.command === "chat") {
		return {
			command: parsed.command,
			arg: parsed.arg,
			displayText: parsed.arg ? `${parsed.arg}\n\n${fileLabel}` : fileLabel,
			attachments: [toChatAttachment(attachment)],
			usedAttachment: true,
			consumedPendingAttachment: Boolean(pendingAttachment),
		}
	}

	if (parsed.command === "create") {
		return {
			command: parsed.command,
			arg: `${parsed.arg}${attachmentContext}`.trim(),
			displayText: parsed.arg ? `${parsed.arg}\n\n${fileLabel}` : fileLabel,
			attachments: [],
			usedAttachment: true,
			consumedPendingAttachment: Boolean(pendingAttachment),
		}
	}

	return {
		command: parsed.command,
		arg: parsed.arg,
		displayText: raw.trim(),
		attachments: [],
		usedAttachment: false,
		consumedPendingAttachment: false,
	}
}

function toChatAttachment(attachment: PendingChatAttachment): PendingChatAttachment {
	return {
		fileName: attachment.fileName,
		text: attachment.text.trim().slice(0, MAX_CHAT_ATTACHMENT_TEXT_CHARS),
	}
}
