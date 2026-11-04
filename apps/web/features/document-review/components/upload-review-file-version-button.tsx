"use client"

import * as React from "react"
import { toast } from "sonner"

import { bytesForUploadLimitMb, type DocumentReviewRequest } from "@repo/contracts"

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
import {
	uploadDocumentReviewFile,
	uploadDocumentReviewFileForClient,
	uploadOpenDocumentFile,
} from "@/features/appointments/lib/upload-appointment-file"

import { useUploadDocumentReviewFileVersionMutation } from "../api/document-review.hooks"

/** Client or assigned ENP may add versions once the quote is paid (the server enforces it). */
export function canUploadReviewFileVersion(
	request: Pick<DocumentReviewRequest, "status">,
	viewer: "client" | "assigned-enp" | "other"
): boolean {
	return viewer !== "other" && request.status === "approved"
}

interface UploadReviewFileVersionButtonProps {
	request: Pick<DocumentReviewRequest, "id" | "enpId" | "clientId" | "uploadLimitMb">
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

	async function handleFile(file: File | undefined) {
		const target = targetRef.current
		if (!file || !target) return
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
			await mutation.mutateAsync({ id: request.id, documentKey: target.documentKey, fileObjectId })
			toast.success(
				`Uploaded a new version of ${target.displayName ?? "the document"}. Please review it before proceeding.`
			)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not upload the new version")
		} finally {
			setUploading(false)
			if (inputRef.current) inputRef.current.value = ""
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
		</>
	)
}
