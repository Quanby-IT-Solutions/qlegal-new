"use client"

import * as React from "react"
import { Cancel01Icon, File01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import type { MessageReplyTo } from "@repo/contracts"
import { useDmFileBlob } from "@/features/messages/lib/dm-file-blob"
import {
	DM_REPLY_DELETED_COPY,
	dmReplyPreviewText,
	isDmReplyOriginalGone,
	type ReplyPreviewSource,
} from "@/features/messages/lib/dm-reply-preview"
import { systemSenderDisplayName } from "@/features/messages/lib/quanby-legal-messages"
import { parseSecretaryDocumentShare } from "@/features/messages/lib/secretary-document-share"
import {
	dmLabelLooksLikeDocument,
	fileObjectIdFromDmFileUrl,
	isDmPreviewableImageMime,
} from "@/features/messages/lib/upload-dm-attachment"

type QuoteSource = ReplyPreviewSource | MessageReplyTo
type QuoteVariant = "sent" | "received" | "composer"

/**
 * T-013 §5.2 colours. The strip sits inside the bubble, so sent strips use primary-foreground
 * on primary (the shipped `text-foreground/90` on primary failed contrast).
 */
const STRIP_VARIANT = {
	sent: {
		strip: "bg-primary-foreground/14",
		rail: "bg-primary-foreground/70",
		name: "text-primary-foreground",
		snippet: "text-primary-foreground",
		focus: "focus-visible:outline-primary-foreground",
	},
	received: {
		strip: "bg-muted/80",
		rail: "bg-primary",
		name: "text-foreground",
		snippet: "text-muted-foreground",
		focus: "focus-visible:outline-ring",
	},
	composer: {
		strip: "bg-muted/60",
		rail: "bg-primary",
		name: "text-foreground",
		snippet: "text-muted-foreground",
		focus: "focus-visible:outline-ring",
	},
} as const

/** Display name for the quoted sender: clients see staff as "QLegal Tech Team" (§5.5). */
export function dmReplySenderName(replyTo: QuoteSource): string {
	return systemSenderDisplayName(replyTo.senderName || "Unknown")
}

/** The quoted message's own file, when it has one that isn't a shared document card. */
function quotedFileObjectId(replyTo: QuoteSource): string | null {
	if (!replyTo.fileUrl) return null
	if (parseSecretaryDocumentShare(replyTo.content?.trim() ?? "")) return null
	return fileObjectIdFromDmFileUrl(replyTo.fileUrl)
}

/** 36px image thumb, or a file icon when the quoted file is a PDF/DOCX/anything else (§5.2). */
function QuoteFileMark({
	fileObjectId,
	label,
	variant,
}: {
	fileObjectId: string
	label: string
	variant: QuoteVariant
}) {
	const file = useDmFileBlob(fileObjectId, { enabled: !dmLabelLooksLikeDocument(label) })
	if (file.status === "ready" && file.url && isDmPreviewableImageMime(file.blob.type)) {
		return (
			// eslint-disable-next-line @next/next/no-img-element -- authenticated blob preview
			<img src={file.url} alt="" className="size-9 flex-none rounded-md object-cover" />
		)
	}
	if (file.status === "loading") {
		return (
			<span
				aria-hidden
				className={cn(
					"size-9 flex-none animate-pulse rounded-md",
					variant === "sent" ? "bg-primary-foreground/14" : "bg-muted"
				)}
			/>
		)
	}
	return null
}

function QuoteBody({ replyTo, variant }: { replyTo: QuoteSource; variant: QuoteVariant }) {
	const tones = STRIP_VARIANT[variant]
	const preview = dmReplyPreviewText(replyTo)
	const fileObjectId = quotedFileObjectId(replyTo)
	const file = useDmFileBlob(fileObjectId, {
		enabled: Boolean(fileObjectId) && !dmLabelLooksLikeDocument(preview),
		withObjectUrl: false,
	})
	// A file whose bytes aren't an image (or a .pdf/.docx name) shows the file row.
	const showFileRow =
		Boolean(fileObjectId) &&
		(dmLabelLooksLikeDocument(preview) ||
			(file.status === "ready" && !isDmPreviewableImageMime(file.blob.type)) ||
			file.status === "error")

	return (
		<>
			<span aria-hidden className={cn("w-[3px] flex-none self-stretch rounded-full", tones.rail)} />
			<span className="flex min-w-0 flex-1 flex-col text-left">
				<span className={cn("truncate text-[11px] leading-tight font-semibold", tones.name)}>
					{dmReplySenderName(replyTo)}
				</span>
				{showFileRow ? (
					<span className={cn("flex min-w-0 items-center gap-1 text-xs", tones.snippet)}>
						<HugeiconsIcon icon={File01Icon} className="size-3.5 flex-none" aria-hidden />
						<span className="truncate">{preview}</span>
					</span>
				) : (
					<span className={cn("line-clamp-2 text-xs leading-snug wrap-break-word", tones.snippet)}>
						{preview}
					</span>
				)}
			</span>
			{fileObjectId && !showFileRow ? (
				<QuoteFileMark fileObjectId={fileObjectId} label={preview} variant={variant} />
			) : null}
		</>
	)
}

const STRIP_LAYOUT =
	"flex w-full max-w-full items-stretch gap-2 overflow-hidden rounded-[10px] px-2 py-1.5"

/**
 * T-013 §5: the quote strip. It lives inside the bubble as its first child; a click (or Enter)
 * jumps to the original. A missing or deleted original is a plain, non-interactive line.
 */
export function DmReplyQuote({
	replyTo,
	variant = "received",
	className,
	onJump,
}: {
	replyTo: QuoteSource | null | undefined
	variant?: QuoteVariant
	className?: string
	onJump?: (messageId: string) => void
}) {
	const tones = STRIP_VARIANT[variant]
	if (!replyTo || isDmReplyOriginalGone(replyTo)) {
		return (
			<div
				data-slot="dm-reply-quote"
				className={cn(STRIP_LAYOUT, "items-center", tones.strip, className)}
			>
				<span
					aria-hidden
					className={cn("w-[3px] flex-none self-stretch rounded-full", tones.rail)}
				/>
				<p className={cn("min-w-0 flex-1 truncate text-xs italic", tones.snippet)}>
					{DM_REPLY_DELETED_COPY}
				</p>
			</div>
		)
	}

	if (!onJump) {
		return (
			<div data-slot="dm-reply-quote" className={cn(STRIP_LAYOUT, tones.strip, className)}>
				<QuoteBody replyTo={replyTo} variant={variant} />
			</div>
		)
	}

	return (
		<button
			type="button"
			data-slot="dm-reply-quote"
			onClick={() => onJump(replyTo.id)}
			aria-label={`Go to replied message from ${dmReplySenderName(replyTo)}: ${dmReplyPreviewText(replyTo)}`}
			className={cn(
				STRIP_LAYOUT,
				"cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-2",
				tones.strip,
				tones.focus,
				className
			)}
		>
			<QuoteBody replyTo={replyTo} variant={variant} />
		</button>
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
	// §5.4: Escape cancels the reply while the bar is up.
	React.useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return
			// An open dialog (e.g. the image lightbox) owns Escape.
			if (document.querySelector('[data-slot="dialog-content"]')) return
			onCancel()
		}
		document.addEventListener("keydown", onKeyDown)
		return () => document.removeEventListener("keydown", onKeyDown)
	}, [onCancel])

	const gone = isDmReplyOriginalGone(replyTo)

	return (
		<div className="bg-background mb-2 flex items-start gap-2 rounded-xl border px-3 py-2">
			<div className="min-w-0 flex-1">
				<p className="text-muted-foreground truncate text-[0.6875rem] font-medium">
					{gone ? "Replying to a message" : `Replying to ${dmReplySenderName(replyTo)}`}
				</p>
				<DmReplyQuote replyTo={replyTo} variant="composer" className="mt-1" />
			</div>
			<button
				type="button"
				onClick={onCancel}
				className="text-muted-foreground hover:text-foreground hover:bg-accent focus-visible:outline-ring flex size-7 shrink-0 items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
				aria-label="Cancel reply"
			>
				<HugeiconsIcon icon={Cancel01Icon} className="size-4" aria-hidden />
			</button>
		</div>
	)
}
