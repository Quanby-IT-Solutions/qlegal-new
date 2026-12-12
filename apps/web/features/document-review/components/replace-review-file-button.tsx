"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	bytesForUploadLimitMb,
	PRESIGNED_PDF_NOTICE,
	type DocumentReviewRequest,
	type ReplacementSignerStatus,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import {
	ensureMeetingDocumentPdf,
	MEETING_DOCUMENT_ACCEPT,
} from "@/features/appointments/lib/convert-file-to-pdf"
import { pdfFileHasPriorSignature } from "@/features/appointments/lib/presigned-pdf"
import {
	uploadDocumentReviewFile,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { useReplaceDocumentReviewFileMutation } from "../api/document-review.hooks"
import {
	dismissReplacementFailureBanner,
	isReplacementChangesSessionSignersError,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID,
	replacementChangesSessionSignersToastMessage,
	showReplacementFailureBanner,
} from "../lib/replacement-changes-session-signers"
import {
	replacementRequiresUnsigned,
	replacementSigners,
	ReplaceSignerStatusDialog,
} from "./replace-signer-status-dialog"

/** Clients may swap files until the ENP sends a quote. Never on a Certified True Copy (RON-150). */
export function clientCanReplaceReviewFiles(
	request: Pick<DocumentReviewRequest, "status"> & { ctc?: DocumentReviewRequest["ctc"] },
	isEnp: boolean
): boolean {
	return !isEnp && !request.ctc && (request.status === "open" || request.status === "pending")
}

interface ReplaceReviewFileButtonProps {
	request: Pick<DocumentReviewRequest, "id" | "enpId" | "uploadLimitMb"> &
		Partial<Pick<DocumentReviewRequest, "files">>
	fileObjectId: string
	displayName: string | null
	disabled?: boolean
	className?: string
	/** Shown before the label (the mobile documents sheet). */
	icon?: React.ReactNode
}

export function ReplaceReviewFileButton({
	request,
	fileObjectId,
	displayName,
	disabled,
	className,
	icon,
}: ReplaceReviewFileButtonProps) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [uploading, setUploading] = React.useState(false)
	const replaceMutation = useReplaceDocumentReviewFileMutation()
	const busy = uploading || replaceMutation.isPending

	const inFlightRef = React.useRef(false)
	const [pendingFile, setPendingFile] = React.useState<File | null>(null)
	const targetFile = (request.files ?? []).find(f => f.fileObjectId === fileObjectId)
	const signers = React.useMemo(() => replacementSigners(targetFile), [targetFile])

	function resetInput() {
		if (inputRef.current) inputRef.current.value = ""
	}

	// QUA-266: pick the file, confirm every signer's status, then upload.
	function handleFile(file: File | undefined) {
		if (!file) return
		if (signers.length === 0) {
			void submit(file, [])
			return
		}
		setPendingFile(file)
	}

	async function submit(file: File, signerStatuses: ReplacementSignerStatus[]) {
		if (inFlightRef.current) return
		inFlightRef.current = true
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
				signerStatuses,
			})
			toast.success(`Replaced ${displayName ?? "document"} with ${pdf.name}`)
			dismissReplacementFailureBanner(request.id)
			if (await pdfFileHasPriorSignature(pdf)) toast.info(PRESIGNED_PDF_NOTICE)
			setPendingFile(null)
		} catch (e) {
			toast.error(
				replacementChangesSessionSignersToastMessage(e, "client", "Could not replace document"),
				{
					id: isReplacementChangesSessionSignersError(e)
						? REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID
						: `replace-review-file:${request.id}`,
				}
			)
			showReplacementFailureBanner(e, "client", "Could not replace document", request.id)
		} finally {
			inFlightRef.current = false
			setUploading(false)
			resetInput()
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
				{icon}
				{busy ? "Replacing…" : "Replace"}
			</Button>
			<ReplaceSignerStatusDialog
				open={pendingFile !== null}
				fileName={pendingFile?.name ?? "The new file"}
				signers={signers}
				viewer="client"
				unsignedOnly={replacementRequiresUnsigned(targetFile)}
				busy={busy}
				onCancel={() => {
					setPendingFile(null)
					resetInput()
				}}
				onConfirm={statuses => {
					if (pendingFile) void submit(pendingFile, statuses)
				}}
			/>
		</>
	)
}
