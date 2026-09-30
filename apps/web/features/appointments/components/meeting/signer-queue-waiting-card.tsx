"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type {
	SessionSignerQueueEntry,
	SessionSignerQueueSnapshot,
	SessionSignerQueueStatus,
} from "@/features/sessions/api/session-signer-queue.hooks"

function statusLabel(status: SessionSignerQueueStatus): string {
	switch (status) {
		case "waiting":
			return "Waiting"
		case "next":
			return "You're next"
		case "connecting":
			return "Connecting"
		case "in_notarization":
			return "In session"
		case "completed":
			return "Completed"
		case "skipped":
			return "Skipped"
		case "no_show":
			return "No show"
		default:
			return status
	}
}

function waitingCopy(entry: SessionSignerQueueEntry | undefined, position: number | null): string {
	if (!entry) {
		return "You are not on the signer queue for this session yet. Wait for the notary to assign you, then stay on this page."
	}
	if (entry.status === "next") {
		return "You are next. Please prepare your document, camera, microphone, and identification. Remain on this page."
	}
	if (entry.status === "connecting" || entry.status === "in_notarization") {
		return "It is your turn. Connecting you to the Electronic Notary Public…"
	}
	if (entry.status === "completed") {
		return "Your turn is complete. Follow any post-session instructions from the platform."
	}
	if (entry.status === "skipped" || entry.status === "no_show") {
		return `Your queue status is ${statusLabel(entry.status)}. Contact the notary if you still need to sign.`
	}
	return `An online notarization is currently in progress. Your queue position is #${position ?? entry.queueNumber}.`
}

export function SignerQueueWaitingCard({
	snapshot,
	currentUserId,
	connecting,
	onRefresh,
	className,
}: {
	snapshot: SessionSignerQueueSnapshot | undefined
	currentUserId: string | undefined
	connecting?: boolean
	onRefresh?: () => void
	className?: string
}) {
	const myEntry = snapshot?.entries.find(e => e.signerUserId === currentUserId)
	const waitingAhead =
		snapshot && myEntry && (myEntry.status === "waiting" || myEntry.status === "next")
			? snapshot.entries.filter(
					e =>
						(e.status === "waiting" ||
							e.status === "next" ||
							e.status === "connecting" ||
							e.status === "in_notarization") &&
						e.queueNumber < myEntry.queueNumber
				).length
			: null
	const position =
		myEntry && (myEntry.status === "waiting" || myEntry.status === "next")
			? waitingAhead !== null
				? waitingAhead + 1
				: myEntry.queueNumber
			: null

	return (
		<div
			className={cn(
				"bg-background/60 space-y-3 rounded-lg border p-4 text-sm leading-relaxed",
				className
			)}
		>
			<div className="flex flex-wrap items-center gap-2">
				<p className="text-foreground font-medium">Signer queue</p>
				{myEntry ? (
					<Badge variant="secondary" className="text-xs">
						{statusLabel(myEntry.status)}
						{position ? ` · #${position}` : ""}
					</Badge>
				) : null}
			</div>
			<p className="text-muted-foreground">{waitingCopy(myEntry, position)}</p>
			{myEntry && myEntry.pendingDocumentFileObjectIds.length > 0 ? (
				<p className="text-muted-foreground text-xs">
					Documents assigned to you: {myEntry.pendingDocumentFileObjectIds.length}
				</p>
			) : null}
			{onRefresh ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={connecting}
					onClick={onRefresh}
				>
					{connecting ? "Refreshing…" : "Refresh status"}
				</Button>
			) : null}
		</div>
	)
}
