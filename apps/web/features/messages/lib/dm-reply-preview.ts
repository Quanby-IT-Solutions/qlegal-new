import type { Message, MessageReplyTo } from "@repo/contracts"

import { parseSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"

export type ReplyPreviewSource = Pick<
	Message,
	"id" | "senderId" | "senderName" | "type" | "content" | "fileUrl" | "isDeletedForEveryone"
> & {
	unavailable?: boolean
}

/** Compact one-line preview used in composer bars and Messenger-style quotes. */
export function dmReplyPreviewText(source: ReplyPreviewSource | MessageReplyTo | null | undefined): string {
	if (!source) return "Original message unavailable"
	if ("unavailable" in source && source.unavailable) return "Original message unavailable"
	if (source.isDeletedForEveryone) return "Original message was deleted"

	const content = source.content?.trim() ?? ""
	const documentShare = parseSecretaryDocumentShare(content)
	if (documentShare) return documentShare.displayName || "Shared document"
	if (source.fileUrl) {
		if (content && content !== "Shared a file") return content
		return "Attachment"
	}
	if (!content) return "Empty message"
	return content
}

export function messageToReplyPreview(message: Message): ReplyPreviewSource {
	return {
		id: message.id,
		senderId: message.senderId,
		senderName: message.senderName,
		type: message.type,
		content: message.content,
		fileUrl: message.fileUrl,
		isDeletedForEveryone: message.isDeletedForEveryone,
		unavailable: false,
	}
}
