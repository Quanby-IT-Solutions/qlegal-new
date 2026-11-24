"use client"

import { Link04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"
import type { GuestInviteLinkKind } from "@/features/messages/lib/guest-invite-link"

export function GuestInviteLinkCard({
	joinUrl,
	kind,
	variant,
}: {
	joinUrl: string
	kind: GuestInviteLinkKind
	variant: "sent" | "received"
}) {
	const isSent = variant === "sent"
	const title = kind === "signing" ? "Signing invite" : "Meeting invite"

	return (
		<a
			href={joinUrl}
			target="_blank"
			rel="noopener noreferrer"
			onClick={event => event.stopPropagation()}
			className={cn(
				"mt-1 flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2.5 no-underline transition-opacity hover:opacity-90",
				isSent
					? "border-primary-foreground/25 bg-primary-foreground/10"
					: "border-border bg-background/80"
			)}
		>
			<span
				className={cn(
					"flex size-9 shrink-0 items-center justify-center rounded-lg",
					isSent ? "bg-primary-foreground/15" : "bg-primary/10"
				)}
			>
				<HugeiconsIcon icon={Link04Icon} className="size-4" />
			</span>
			<span className="min-w-0 flex-1 text-left">
				<span className="block text-sm font-medium">{title}</span>
				<span className="text-muted-foreground block text-xs">Open invite link</span>
			</span>
		</a>
	)
}
