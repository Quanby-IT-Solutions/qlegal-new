import { roleLabel } from "@repo/contracts"
import type { dmConversations, users } from "@repo/db/schema"

import { isTeamPlatformRole } from "./staff-projection"

type PlatformRole = (typeof users.$inferSelect)["platformRole"]
type ConversationRow = Pick<
	typeof dmConversations.$inferSelect,
	"kind" | "lowUserId" | "highUserId" | "customerUserId" | "mergedIntoConversationId"
>

/**
 * T-008 §6.1: who may read, send, type in or open files of a conversation.
 * - direct: the two participants only (unchanged).
 * - team: the customer, or any *current* super_admin / Operations Admin (checked per request,
 *   so a demoted staff member loses access at once). A legacy thread merged into a team thread
 *   is read through its canonical thread, never directly by other staff.
 */
export function canAccessConversation(
	viewer: { userId: string; platformRole: PlatformRole | null | undefined },
	conv: ConversationRow
): boolean {
	const isParticipant = conv.lowUserId === viewer.userId || conv.highUserId === viewer.userId
	if (conv.kind !== "team") return isParticipant
	if (conv.customerUserId === viewer.userId) return true
	if (conv.mergedIntoConversationId) return false
	return isTeamPlatformRole(viewer.platformRole)
}

/** The staff side of a team thread is everyone who isn't the customer. */
export function isTeamSideViewer(viewerUserId: string, conv: ConversationRow): boolean {
	return conv.kind === "team" && conv.customerUserId !== viewerUserId
}

/**
 * The peer a viewer talks to. In a team thread staff always face the customer and the customer
 * faces the team (represented by the thread's original staff participant, which every non-staff
 * projection aliases to "QLegal Tech Team").
 */
export function conversationPeerFor(viewerUserId: string, conv: ConversationRow): string {
	if (conv.kind === "team" && conv.customerUserId && conv.customerUserId !== viewerUserId) {
		return conv.customerUserId
	}
	return conv.lowUserId === viewerUserId ? conv.highUserId : conv.lowUserId
}

/** Snapshot stored with every staff message in a team thread (shown to staff only). */
export function staffSenderSnapshot(sender: {
	email: string | null | undefined
	name: string | null | undefined
	platformRole: PlatformRole | null | undefined
}): {
	senderEmailSnapshot: string | null
	senderNameSnapshot: string | null
	senderRoleSnapshot: string | null
} {
	if (!isTeamPlatformRole(sender.platformRole)) {
		return { senderEmailSnapshot: null, senderNameSnapshot: null, senderRoleSnapshot: null }
	}
	return {
		senderEmailSnapshot: sender.email?.trim() || null,
		senderNameSnapshot: sender.name?.trim() || null,
		senderRoleSnapshot: sender.platformRole ?? null,
	}
}

const MIME_EXTENSION: Record<string, string> = {
	"application/pdf": "pdf",
	"image/jpeg": "jpg",
	"image/jpg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/gif": "gif",
	"image/heic": "heic",
	"text/plain": "txt",
	"text/csv": "csv",
	"application/msword": "doc",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
	"application/vnd.ms-excel": "xls",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
	"application/zip": "zip",
}

/** Extension rule (Rev 1 R5): original name's if `^[a-z0-9]{1,8}$`, else from MIME, else none. */
export function attachmentExtension(
	originalName: string | null | undefined,
	mime: string | null | undefined
): string | null {
	const name = (originalName ?? "").trim()
	const dot = name.lastIndexOf(".")
	if (dot > 0 && dot < name.length - 1) {
		const ext = name.slice(dot + 1).toLowerCase()
		if (/^[a-z0-9]{1,8}$/.test(ext)) return ext
	}
	const fromMime = mime ? MIME_EXTENSION[mime.toLowerCase().split(";")[0]!.trim()] : undefined
	return fromMime ?? null
}

/** `yyyy-MM-dd` of an instant in Asia/Manila (UTC+8, no DST). */
export function manilaYmd(at: Date): string {
	return new Date(at.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/**
 * Rev 1 R5: the name a customer sees for a team-side attachment in a team thread:
 * `QLegal-document-{yyyy-MM-dd}[-n].{ext}`. `sameDayOrdinal` is 1 for the first team attachment
 * of that Manila day in the thread (no suffix), 2 for the next, and so on in (createdAt, id) order.
 */
export function customerAttachmentFileName(args: {
	createdAt: Date
	sameDayOrdinal: number
	originalName: string | null | undefined
	mime: string | null | undefined
}): string {
	const suffix = args.sameDayOrdinal > 1 ? `-${args.sameDayOrdinal}` : ""
	const ext = attachmentExtension(args.originalName, args.mime)
	return `QLegal-document-${manilaYmd(args.createdAt)}${suffix}${ext ? `.${ext}` : ""}`
}

/** A caption that is just a file name (the shipped UI sends the name as `content`). */
export function isFilenameOnlyCaption(content: string | null | undefined): boolean {
	const text = (content ?? "").trim()
	return (
		text.length > 0 &&
		text.length <= 255 &&
		!/[\r\n]/.test(text) &&
		/\.[A-Za-z0-9]{1,8}$/.test(text)
	)
}

type TeamMessageRow = {
	content: string
	customerFileName: string | null
	senderNameSnapshot: string | null
	senderEmailSnapshot: string | null
	senderRoleSnapshot: string | null
}

/**
 * T-008 §3.6 per-viewer fields of a team-side message.
 * - Staff: `staffSender` (snapshot, role shown by its label) and `customerFileName`.
 * - Customer: neither field; a filename-only caption becomes the client-facing name.
 */
export function projectTeamMessageFields(
	row: TeamMessageRow,
	viewerIsStaff: boolean
): {
	content?: string
	staffSender?: { name: string; email: string | null; roleLabel: string } | null
	customerFileName?: string | null
} {
	if (viewerIsStaff) {
		return {
			staffSender: row.senderRoleSnapshot
				? {
						name: row.senderNameSnapshot ?? "Staff",
						email: row.senderEmailSnapshot,
						roleLabel: roleLabel(row.senderRoleSnapshot),
					}
				: null,
			customerFileName: row.customerFileName,
		}
	}
	if (row.customerFileName && isFilenameOnlyCaption(row.content)) {
		return { content: row.customerFileName }
	}
	return {}
}

/**
 * T-008 review M1: the text a viewer sees for a stored message body. Used for the body,
 * the conversation preview and reply quotes, so a customer never sees a staff file name.
 */
export function contentForViewer(
	row: { content: string; customerFileName?: string | null },
	viewerIsStaff: boolean
): string {
	if (!viewerIsStaff && row.customerFileName && isFilenameOnlyCaption(row.content)) {
		return row.customerFileName
	}
	return row.content
}

/** Conversation-list preview: the viewer's text, cut to 100 characters. */
export function previewForViewer(
	row: { content: string; customerFileName?: string | null },
	viewerIsStaff: boolean
): string {
	const text = contentForViewer(row, viewerIsStaff)
	return text.length > 100 ? `${text.slice(0, 100)}…` : text
}

/** A reply quote in the viewer's text; the internal `customerFileName` never leaves the server. */
export function projectReplyTo<T extends { content: string; customerFileName?: string | null }>(
	reply: T | null | undefined,
	viewerIsStaff: boolean
): Omit<T, "customerFileName"> | null {
	if (!reply) return null
	const { customerFileName, ...rest } = reply
	return {
		...rest,
		content: contentForViewer({ content: reply.content, customerFileName }, viewerIsStaff),
	}
}
