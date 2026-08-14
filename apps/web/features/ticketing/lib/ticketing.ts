export const TICKETING_PROJECT = {
	code: "QLEGAL",
	title: "QLegal",
	description: "Manage the full support queue for this project.",
} as const

export type TicketingStatus = "pending" | "ongoing" | "done"
export type TicketingPriority = "low" | "normal" | "high"

export interface TicketingProject {
	id: string
	code: string
	title: string
}

export interface TicketingActor {
	id: string
	name: string
	email?: string | null
}

export interface TicketingTicket {
	id: string
	ticketNumber: number
	title: string
	description: string
	status: TicketingStatus
	priority: TicketingPriority
	category: string
	department: string | null
	location: string | null
	dueDate: string | null
	requesterId: string
	assigneeId: string | null
	requesterName?: string | null
	assigneeName?: string | null
	createdAt: string
	updatedAt: string
}

export interface TicketingHistoryEntry {
	id: string
	fromStatus: TicketingStatus | null
	toStatus: TicketingStatus
	changedBy?: string | null
	changedByName?: string | null
	createdAt: string
}

export interface TicketingComment {
	id: string
	ticketId?: string
	parentCommentId: string | null
	authorId?: string
	authorName: string
	authorEmail?: string | null
	body: string
	canManage?: boolean
	createdAt: string
}

export interface TicketingAttachment {
	id: string
	filename: string
	mimeType: string
	size: number
	createdAt: string
}

export interface TicketingListResult {
	project: TicketingProject
	tickets: TicketingTicket[]
}

export interface TicketingDetailResult {
	ticket: TicketingTicket
	project: TicketingProject
	requester?: TicketingActor | null
	assignee?: TicketingActor | null
	history?: TicketingHistoryEntry[]
}

export const TICKETING_STATUS_OPTIONS = [
	{ value: "pending", label: "Pending" },
	{ value: "ongoing", label: "Ongoing" },
	{ value: "done", label: "Done" },
] as const satisfies readonly { value: TicketingStatus; label: string }[]

export const TICKETING_PRIORITY_OPTIONS = [
	{ value: "low", label: "Low" },
	{ value: "normal", label: "Normal" },
	{ value: "high", label: "High" },
] as const satisfies readonly { value: TicketingPriority; label: string }[]

export const ticketingStatusStyles: Record<TicketingStatus, string> = {
	pending:
		"border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
	ongoing:
		"border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300",
	done: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
}

export const ticketingPriorityStyles: Record<TicketingPriority, string> = {
	low: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300",
	normal:
		"border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-300",
	high: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300",
}

export function ticketingLabel(value: string) {
	return value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " ")
}

export function formatTicketingDate(
	value: string | null | undefined,
	options?: Intl.DateTimeFormatOptions
) {
	if (!value) return "—"
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return "—"
	return new Intl.DateTimeFormat(
		"en-US",
		options ?? { month: "short", day: "numeric", year: "numeric" }
	).format(date)
}

export function formatTicketingFileSize(bytes: number) {
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.ceil(bytes / 1024))} KB`
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function ticketAttachmentHref(ticketId: string, attachmentId: string) {
	return `/api/v1/ticketing/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(attachmentId)}`
}

export function commentAttachmentHref(ticketId: string, commentId: string, attachmentId: string) {
	return `/api/v1/ticketing/tickets/${encodeURIComponent(ticketId)}/comments/${encodeURIComponent(commentId)}/attachments/${encodeURIComponent(attachmentId)}`
}

export function ticketingErrorMessage(error: unknown, fallback: string) {
	if (error instanceof Error && error.message.trim()) return error.message
	return fallback
}
