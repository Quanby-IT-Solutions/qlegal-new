"use client"

import { Reply } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import type { MessageReplyTo } from "@repo/contracts"
import {
	dmReplyPreviewText,
	type ReplyPreviewSource,
} from "@/features/messages/lib/dm-reply-preview"
import { systemSenderDisplayName } from "@/features/messages/lib/quanby-legal-messages"

type QuoteSource = ReplyPreviewSource | MessageReplyTo

export function DmReplyQuote({
	replyTo,
	variant = "received",
	className,
}: {
	replyTo: QuoteSource | null | undefined
	variant?: "sent" | "received" | "composer"
	className?: string
}) {
	if (!replyTo) return null
	const unavailable = "unavailable" in replyTo ? Boolean(replyTo.unavailable) : false
	const senderName = unavailable
		? "Original message"
		: systemSenderDisplayName(replyTo.senderName || "Unknown")
	const preview = dmReplyPreviewText(replyTo)

	return (
		<div
			className={cn(
				"border-l-primary/80 relative max-w-full overflow-hidden rounded-lg border-l-[3px] px-2.5 py-1.5",
				// Rendered above the bubble on the page background, so use page tokens (readable light/dark).
				variant === "sent" && "bg-primary/10 text-foreground/90 dark:bg-primary/20",
				variant === "received" && "bg-muted/80 text-foreground/90",
				variant === "composer" && "bg-muted/60 text-foreground",
				className
			)}
		>
			<p className="truncate text-[0.6875rem] font-semibold leading-tight">{senderName}</p>
			<p
				className={cn(
					"line-clamp-2 wrap-break-word text-[0.75rem] leading-snug",
					(unavailable || replyTo.isDeletedForEveryone) && "italic opacity-80"
				)}
			>
				{preview}
			</p>
		</div>
	)
}

/** Deleted placeholder inside a Chat.BubbleMessage — sent sits on primary, received on page bubble. */
export function dmDeletedBubbleTextClass(variant: "sent" | "received") {
	return cn(
		"text-xs italic",
		variant === "sent" ? "text-primary-foreground/85" : "text-muted-foreground"
	)
}

/** Reply action: always visible on touch/no-hover devices; hover-revealed only where hover exists. */
export const DM_REPLY_ACTION_CLASS =
	"text-muted-foreground hover:text-foreground hover:bg-accent bg-background border-border absolute -right-2 -top-2 z-10 flex size-7 items-center justify-center rounded-full border opacity-100 shadow-sm transition-opacity focus-visible:opacity-100 group-focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"

export function DmReplyComposerBar({
	replyTo,
	onCancel,
}: {
	replyTo: QuoteSource
	onCancel: () => void
}) {
	return (
		<div className="mb-2 flex items-start gap-2 rounded-xl border px-3 py-2">
			<HugeiconsIcon icon={Reply} className="text-primary mt-0.5 size-3.5 shrink-0" />
			<div className="min-w-0 flex-1">
				<p className="text-muted-foreground text-[0.6875rem] font-medium">Replying to</p>
				<DmReplyQuote replyTo={replyTo} variant="composer" className="mt-1 border-0 bg-transparent p-0" />
			</div>
			<button
				type="button"
				onClick={onCancel}
				className="text-muted-foreground hover:text-foreground hover:bg-accent flex size-6 shrink-0 items-center justify-center rounded-full text-base leading-none"
				aria-label="Cancel reply"
			>
				<span aria-hidden="true">×</span>
			</button>
		</div>
	)
}
