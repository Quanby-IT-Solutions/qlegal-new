"use client"

import * as React from "react"
import { toast } from "sonner"

import { bytesForUploadLimitMb, type DocumentReviewRequest } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
} from "@/features/appointments/lib/convert-file-to-pdf"
import {
	uploadDocumentReviewFile,
	uploadDocumentReviewFileForClient,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { useUploadDocumentReviewFileVersionMutation } from "../api/document-review.hooks"

/** Reminder shown after an upload or replace so the ENP/client checks the file before signing. */
export const DOCUMENT_REVIEW_REPLACE_ADVISORY =
	"Please review the uploaded document to ensure it is correct. If changes are needed, click Replace to upload a new version."

interface ReplaceReviewFileVersionButtonProps {
	request: Pick<DocumentReviewRequest, "id" | "enpId" | "clientId" | "uploadLimitMb">
	documentKey: string
	displayName: string | null
	viewer: "client" | "assigned-enp"
	disabled?: boolean
	disabledReason?: string
	className?: string
	onReplaced?: () => void
}

/**
 * Per-document Replace: uploads a new version of the same instrument (no duplicate document row).
 * Same server path as the header Upload control; scoped to one document for the row action.
 */
export function ReplaceReviewFileVersionButton({
	request,
	documentKey,
	displayName,
	viewer,
	disabled,
	disabledReason,
	className,
	onReplaced,
}: ReplaceReviewFileVersionButtonProps) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [uploading, setUploading] = React.useState(false)
	const mutation = useUploadDocumentReviewFileVersionMutation()
	const busy = uploading || mutation.isPending
	const blocked = disabled || Boolean(disabledReason)

	async function handleFile(file: File | undefined) {
		if (!file) return
		setUploading(true)
		try {
			const pdf = await ensureMeetingDocumentPdf(file, bytesForUploadLimitMb(request.uploadLimitMb))
			const { fileObjectId } =
				viewer === "assigned-enp"
					? await uploadDocumentReviewFileForClient({ file: pdf, clientUserId: request.clientId })
					: request.enpId
						? await uploadDocumentReviewFile({ file: pdf, notaryId: request.enpId })
						: await uploadOpenDocumentFile({ file: pdf })
			await mutation.mutateAsync({ id: request.id, documentKey, fileObjectId })
			toast.success(`Replaced ${displayName ?? "document"} with ${pdf.name}`)
			onReplaced?.()
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not replace document")
		} finally {
			setUploading(false)
			if (inputRef.current) inputRef.current.value = ""
		}
	}

	return (
		<>
			<input
				ref={inputRef}
				type="file"
				accept={MEETING_DOCUMENT_ACCEPT}
				className="sr-only"
				tabIndex={-1}
				onChange={e => void handleFile(e.target.files?.[0])}
			/>
			<Button
				type="button"
				size="sm"
				variant="outline"
				className={cn("h-7 shrink-0 px-2.5 text-xs", className)}
				onClick={e => {
					e.stopPropagation()
					inputRef.current?.click()
				}}
				disabled={blocked || busy}
				title={disabledReason}
				aria-label={`Replace ${displayName ?? "document"}`}
			>
				{busy ? "Replacing…" : "Replace"}
			</Button>
		</>
	)
}
