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
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { useReplaceDocumentReviewFileMutation } from "../api/document-review.hooks"

/** Clients may swap files until the ENP sends a quote. */
export function clientCanReplaceReviewFiles(
	request: Pick<DocumentReviewRequest, "status">,
	isEnp: boolean
): boolean {
	return !isEnp && (request.status === "open" || request.status === "pending")
}

interface ReplaceReviewFileButtonProps {
	request: Pick<DocumentReviewRequest, "id" | "enpId" | "uploadLimitMb">
	fileObjectId: string
	displayName: string | null
	disabled?: boolean
	className?: string
}

export function ReplaceReviewFileButton({
	request,
	fileObjectId,
	displayName,
	disabled,
	className,
}: ReplaceReviewFileButtonProps) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [uploading, setUploading] = React.useState(false)
	const replaceMutation = useReplaceDocumentReviewFileMutation()
	const busy = uploading || replaceMutation.isPending

	async function handleFile(file: File | undefined) {
		if (!file) return
		setUploading(true)
		try {
			const pdf = await ensureMeetingDocumentPdf(file, bytesForUploadLimitMb(request.uploadLimitMb))
			const { fileObjectId: nextFileObjectId } = request.enpId
				? await uploadDocumentReviewFile({ file: pdf, notaryId: request.enpId })
				: await uploadOpenDocumentFile({ file: pdf })
			await replaceMutation.mutateAsync({
				id: request.id,
				previousFileObjectId: fileObjectId,
				fileObjectId: nextFileObjectId,
				displayName: pdf.name,
			})
			toast.success(`Replaced ${displayName ?? "document"} with ${pdf.name}`)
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
				className={cn("h-7 px-2.5 text-xs", className)}
				onClick={() => inputRef.current?.click()}
				disabled={disabled || busy}
				aria-label={`Replace ${displayName ?? "document"}`}
			>
				{busy ? "Replacing…" : "Replace"}
			</Button>
		</>
	)
}
