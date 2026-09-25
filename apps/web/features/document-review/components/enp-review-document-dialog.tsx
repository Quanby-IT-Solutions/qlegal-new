"use client"

import { DocumentPreviewWithKycDialog } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"

import { useDocumentReviewClientKycIdQuery } from "../api/document-review.hooks"

export type EnpReviewDocumentTarget = {
	fileObjectId: string
	displayName: string | null
}

type EnpReviewDocumentDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	reviewRequestId: string
	clientName: string
	target: EnpReviewDocumentTarget | null
	/** When false, skip the KYC panel query (e.g. principal viewing their own upload). */
	showClientKyc?: boolean
}

export function EnpReviewDocumentDialog({
	open,
	onOpenChange,
	reviewRequestId,
	clientName,
	target,
	showClientKyc = true,
}: EnpReviewDocumentDialogProps) {
	const fileObjectId = target?.fileObjectId ?? null
	const displayName = target?.displayName?.trim() || "Document"

	const kycQ = useDocumentReviewClientKycIdQuery(reviewRequestId, {
		enabled: open && showClientKyc && Boolean(reviewRequestId),
	})

	const kyc = kycQ.data
	const kycClientName = kyc?.clientName?.trim() || clientName

	return (
		<DocumentPreviewWithKycDialog
			open={open}
			onOpenChange={onOpenChange}
			fileObjectId={fileObjectId}
			displayName={displayName}
			description={`Review the uploaded document${showClientKyc ? " alongside the client’s government ID" : ""}.`}
			kyc={
				showClientKyc
					? {
							name: kycClientName,
							governmentIdType: kyc?.governmentIdType?.trim() || null,
							front: kyc?.front ? { url: kyc.front.url, contentType: kyc.front.contentType } : null,
							back: kyc?.back ? { url: kyc.back.url, contentType: kyc.back.contentType } : null,
							loading: kycQ.isLoading,
							error: kycQ.isError,
							emptyMessage: "No KYC ID image is on file for this client yet.",
							errorMessage: "Could not load the client’s KYC ID for this review.",
						}
					: null
			}
		/>
	)
}
