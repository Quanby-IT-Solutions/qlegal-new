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
	uploadDocumentReviewFileForClient,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { useUploadDocumentReviewFileVersionMutation } from "../api/document-review.hooks"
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

/** Reminder shown after an upload or replace so the ENP/client checks the file before signing. */
export const DOCUMENT_REVIEW_REPLACE_ADVISORY =
	"Please review the uploaded document to ensure it is correct. If changes are needed, click Replace to upload a new version."

interface ReplaceReviewFileVersionButtonProps {
	request: Pick<DocumentReviewRequest, "id" | "enpId" | "clientId" | "uploadLimitMb"> &
		Partial<Pick<DocumentReviewRequest, "files">>
	documentKey: string
	displayName: string | null
	viewer: "client" | "assigned-enp"
	disabled?: boolean
	disabledReason?: string
	className?: string
	/** Shown before the label (e.g. the mobile documents sheet). */
	icon?: React.ReactNode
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
	icon,
	onReplaced,
}: ReplaceReviewFileVersionButtonProps) {
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [uploading, setUploading] = React.useState(false)
	const mutation = useUploadDocumentReviewFileVersionMutation()
	const busy = uploading || mutation.isPending
	const blocked = disabled || Boolean(disabledReason)

	const inFlightRef = React.useRef(false)
	const [pendingFile, setPendingFile] = React.useState<File | null>(null)
	const targetFile = (request.files ?? []).find(
		f => (f.documentKey ?? f.fileObjectId) === documentKey || f.fileObjectId === documentKey
	)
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
			const { fileObjectId } =
				viewer === "assigned-enp"
					? await uploadDocumentReviewFileForClient({ file: pdf, clientUserId: request.clientId })
					: request.enpId
						? await uploadDocumentReviewFile({ file: pdf, notaryId: request.enpId })
						: await uploadOpenDocumentFile({ file: pdf })
			await mutation.mutateAsync({
				id: request.id,
				documentKey,
				fileObjectId,
				displayName: pdf.name,
				signerStatuses,
			})
			toast.success(`Replaced ${displayName ?? "document"} with ${pdf.name}`)
			dismissReplacementFailureBanner(request.id)
			if (await pdfFileHasPriorSignature(pdf)) toast.info(PRESIGNED_PDF_NOTICE)
			setPendingFile(null)
			onReplaced?.()
		} catch (e) {
			toast.error(
				replacementChangesSessionSignersToastMessage(e, viewer, "Could not replace document"),
				{
					id: isReplacementChangesSessionSignersError(e)
						? REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID
						: `replace-review-file:${request.id}`,
				}
			)
			showReplacementFailureBanner(e, viewer, "Could not replace document", request.id)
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
				className={cn("h-7 shrink-0 px-2.5 text-xs", className)}
				onClick={e => {
					e.stopPropagation()
					inputRef.current?.click()
				}}
				disabled={blocked || busy}
				title={disabledReason}
				aria-label={`Replace ${displayName ?? "document"}`}
			>
				{busy ? null : icon}
				{busy ? "Replacing…" : "Replace"}
			</Button>
			<ReplaceSignerStatusDialog
				open={pendingFile !== null}
				fileName={pendingFile?.name ?? "The new file"}
				signers={signers}
				viewer={viewer}
				unsignedOnly={replacementRequiresUnsigned(targetFile)}
				postPayment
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
