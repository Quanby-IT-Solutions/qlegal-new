"use client"

import * as React from "react"
import { toast } from "sonner"

import type { DocumentReviewRequest } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import { useRemoveDocumentReviewFileMutation } from "../api/document-review.hooks"
import { clientCanReplaceReviewFiles } from "./replace-review-file-button"

/** Sent as the audit reason when the client removes a document (the API requires one). */
export const CLIENT_REMOVE_REVIEW_FILE_REASON = "Client removed this document before the quote."

export const LAST_REVIEW_FILE_REMOVE_HINT =
	"A request needs at least one document. Replace this one, or cancel the request instead."

function activeFileCount(request: Partial<Pick<DocumentReviewRequest, "files">>): number {
	return (request.files ?? []).filter(file => !file.removedReason?.trim() && !file.removedAt).length
}

/** Same window as Replace: before the notary sends a quote, never on a Certified True Copy. */
export function clientCanRemoveReviewFiles(
	request: Pick<DocumentReviewRequest, "status"> & { ctc?: DocumentReviewRequest["ctc"] },
	isEnp: boolean
): boolean {
	return clientCanReplaceReviewFiles(request, isEnp)
}

interface RemoveReviewFileButtonProps {
	request: Pick<DocumentReviewRequest, "id"> & Partial<Pick<DocumentReviewRequest, "files">>
	fileObjectId: string
	displayName: string | null
	disabled?: boolean
	className?: string
	/** Shown before the label (the mobile documents sheet). */
	icon?: React.ReactNode
}

export function RemoveReviewFileButton({
	request,
	fileObjectId,
	displayName,
	disabled,
	className,
	icon,
}: RemoveReviewFileButtonProps) {
	const [open, setOpen] = React.useState(false)
	const removeMutation = useRemoveDocumentReviewFileMutation()
	const label = displayName ?? "document"
	const isLast = activeFileCount(request) < 2

	async function confirm() {
		try {
			await removeMutation.mutateAsync({
				id: request.id,
				fileObjectId,
				reason: CLIENT_REMOVE_REVIEW_FILE_REASON,
			})
			toast.success(`Removed ${label}`)
			setOpen(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e) || "Could not remove document", {
				id: `remove-review-file:${request.id}`,
			})
		}
	}

	return (
		<>
			<Button
				type="button"
				size="sm"
				variant="outline"
				className={cn("h-7 px-2.5 text-xs", className)}
				onClick={e => {
					e.stopPropagation()
					setOpen(true)
				}}
				disabled={disabled || isLast || removeMutation.isPending}
				title={isLast ? LAST_REVIEW_FILE_REMOVE_HINT : undefined}
				aria-label={`Remove ${label}`}
			>
				{icon}
				Remove
			</Button>
			<AlertDialog
				open={open}
				onOpenChange={next => {
					if (!next && removeMutation.isPending) return
					setOpen(next)
				}}
			>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogTitle>Remove this document?</AlertDialogTitle>
						<AlertDialogDescription>
							{label} will be taken off this request and will not be notarized. You can upload
							another document at any time before the notary sends a quote.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={removeMutation.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={removeMutation.isPending}
							onClick={event => {
								event.preventDefault()
								void confirm()
							}}
						>
							{removeMutation.isPending ? "Removing…" : "Remove document"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
