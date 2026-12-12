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
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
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

/** RON-150: shown instead of file controls on a Certified True Copy. */
export const CTC_SOURCE_COPY_LOCKED_NOTE =
	"This copy is taken from the ENB record and can't be changed."

/**
 * Client or assigned ENP may add versions once the quote is paid (the server enforces it).
 * Never on a Certified True Copy (RON-150).
 */
export function canUploadReviewFileVersion(
	request: Pick<DocumentReviewRequest, "status"> & { ctc?: DocumentReviewRequest["ctc"] },
	viewer: "client" | "assigned-enp" | "other"
): boolean {
	return viewer !== "other" && !request.ctc && request.status === "approved"
}

interface UploadReviewFileVersionButtonProps {
	request: Pick<DocumentReviewRequest, "id" | "enpId" | "clientId" | "uploadLimitMb"> &
		Partial<Pick<DocumentReviewRequest, "files">>
	/** One entry per document; with several, the uploader picks which one gets the new version. */
	documents: { documentKey: string; displayName: string | null }[]
	viewer: "client" | "assigned-enp"
	/** Why uploading is not open yet; replaces the tooltip and disables the button. */
	disabledReason?: string
	className?: string
}

export function UploadReviewFileVersionButton({
	request,
	documents,
	viewer,
	disabledReason,
	className,
}: UploadReviewFileVersionButtonProps) {
	const targetRef = React.useRef<{ documentKey: string; displayName: string | null } | null>(null)
	const inputRef = React.useRef<HTMLInputElement>(null)
	const [uploading, setUploading] = React.useState(false)
	const mutation = useUploadDocumentReviewFileVersionMutation()
	const busy = uploading || mutation.isPending

	const inFlightRef = React.useRef(false)
	const [pending, setPending] = React.useState<{
		file: File
		target: { documentKey: string; displayName: string | null }
	} | null>(null)
	const fileFor = (documentKey: string) =>
		(request.files ?? []).find(
			f => (f.documentKey ?? f.fileObjectId) === documentKey || f.fileObjectId === documentKey
		)
	const pendingFile = pending ? fileFor(pending.target.documentKey) : undefined
	const pendingSigners = React.useMemo(() => replacementSigners(pendingFile), [pendingFile])

	function resetInput() {
		if (inputRef.current) inputRef.current.value = ""
	}

	// QUA-266: pick the file, confirm every signer's status, then upload.
	function handleFile(file: File | undefined) {
		const target = targetRef.current
		if (!file || !target) return
		if (replacementSigners(fileFor(target.documentKey)).length === 0) {
			void submit(file, target, [])
			return
		}
		setPending({ file, target })
	}

	async function submit(
		file: File,
		target: { documentKey: string; displayName: string | null },
		signerStatuses: ReplacementSignerStatus[]
	) {
		if (inFlightRef.current) return
		inFlightRef.current = true
		setUploading(true)
		try {
			const pdf = await ensureMeetingDocumentPdf(file, bytesForUploadLimitMb(request.uploadLimitMb))
			// Files stay owned by the client; the ENP uploads on the client's behalf.
			const { fileObjectId } =
				viewer === "assigned-enp"
					? await uploadDocumentReviewFileForClient({ file: pdf, clientUserId: request.clientId })
					: request.enpId
						? await uploadDocumentReviewFile({ file: pdf, notaryId: request.enpId })
						: await uploadOpenDocumentFile({ file: pdf })
			await mutation.mutateAsync({
				id: request.id,
				documentKey: target.documentKey,
				fileObjectId,
				displayName: pdf.name,
				signerStatuses,
			})
			toast.success(
				`Uploaded a new version of ${target.displayName ?? "the document"}. Please review it before proceeding.`
			)
			dismissReplacementFailureBanner(request.id)
			if (await pdfFileHasPriorSignature(pdf)) toast.info(PRESIGNED_PDF_NOTICE)
			setPending(null)
		} catch (e) {
			toast.error(
				replacementChangesSessionSignersToastMessage(e, viewer, "Could not upload the new version"),
				{
					id: isReplacementChangesSessionSignersError(e)
						? REPLACEMENT_CHANGES_SESSION_SIGNERS_TOAST_ID
						: `replace-review-file:${request.id}`,
				}
			)
			showReplacementFailureBanner(e, viewer, "Could not upload the new version", request.id)
		} finally {
			inFlightRef.current = false
			setUploading(false)
			resetInput()
		}
	}

	function pick(doc: { documentKey: string; displayName: string | null }) {
		targetRef.current = doc
		inputRef.current?.click()
	}

	const uploadButtonProps = {
		type: "button" as const,
		size: "sm" as const,
		variant: "default" as const,
		className: cn("h-8 px-3 text-xs", className),
		disabled: busy || Boolean(disabledReason),
	}
	const tooltipText = disabledReason ?? "Adds a new version. Only the latest version is signed."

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
			<Tooltip>
				<TooltipTrigger render={<span className="inline-flex shrink-0" tabIndex={0} />}>
					{documents.length <= 1 ? (
						<Button
							{...uploadButtonProps}
							onClick={() => documents[0] && pick(documents[0])}
							aria-label="Upload a new version"
						>
							{busy ? "Uploading…" : "Upload"}
						</Button>
					) : (
						<DropdownMenu>
							<DropdownMenuTrigger render={<Button {...uploadButtonProps} />}>
								{busy ? "Uploading…" : "Upload"}
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								{documents.map(doc => (
									<DropdownMenuItem key={doc.documentKey} onClick={() => pick(doc)}>
										New version of {doc.displayName ?? "document"}
									</DropdownMenuItem>
								))}
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</TooltipTrigger>
				<TooltipContent className="max-w-xs">{tooltipText}</TooltipContent>
			</Tooltip>
			<ReplaceSignerStatusDialog
				open={pending !== null}
				fileName={pending?.file.name ?? "The new file"}
				signers={pendingSigners}
				viewer={viewer}
				unsignedOnly={replacementRequiresUnsigned(pendingFile)}
				postPayment
				busy={busy}
				onCancel={() => {
					setPending(null)
					resetInput()
				}}
				onConfirm={statuses => {
					if (pending) void submit(pending.file, pending.target, statuses)
				}}
			/>
		</>
	)
}
