import type { Message, MessageReplyTo } from "@repo/contracts"

import { parseSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"

export type ReplyPreviewSource = Pick<
	Message,
	"id" | "senderId" | "senderName" | "type" | "content" | "fileUrl" | "isDeletedForEveryone"
> & {
	unavailable?: boolean
}

export const DM_REPLY_DELETED_COPY = "Original message was deleted"

/** The quoted original can't be shown or jumped to (missing, unavailable or deleted). */
export function isDmReplyOriginalGone(
	source: ReplyPreviewSource | MessageReplyTo | null | undefined
): boolean {
	if (!source) return true
	if ("unavailable" in source && source.unavailable) return true
	return Boolean(source.isDeletedForEveryone)
}

/** Compact one-line preview used in composer bars and Messenger-style quotes. */
export function dmReplyPreviewText(source: ReplyPreviewSource | MessageReplyTo | null | undefined): string {
	// T-013 §5.2: one fallback for a missing, unavailable or deleted original.
	if (!source || isDmReplyOriginalGone(source)) return DM_REPLY_DELETED_COPY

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
