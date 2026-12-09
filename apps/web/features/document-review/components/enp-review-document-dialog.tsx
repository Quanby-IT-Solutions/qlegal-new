"use client"

import type { SessionSigningMode } from "@repo/contracts"

import { DocumentPreviewWithKycDialog } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"

import { useDocumentReviewClientKycIdQuery } from "../api/document-review.hooks"
import { signingPanelApplies, type SigningPartyStatusInput } from "../lib/signing-party-status"
import { SigningPartyStatusList } from "./signing-party-status-list"

export type EnpReviewDocumentTarget = {
	fileObjectId: string
	displayName: string | null
	/** clientSigningDetails.parties for this file; party 0 is the principal. */
	signingParties?: readonly SigningPartyStatusInput[] | null
	signingMode?: SessionSigningMode | null
	/** This file's own notarization mode, when the upload set one. */
	notarizationMode?: string | null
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

	const kycQ = useDocumentReviewClientKycIdQuery(reviewRequestId, fileObjectId ?? undefined, {
		enabled: open && showClientKyc && Boolean(reviewRequestId) && Boolean(fileObjectId),
	})

	const signingParties = target?.signingParties ?? []
	const signingPanel = signingPanelApplies(signingParties, target?.notarizationMode) ? (
		<SigningPartyStatusList
			parties={signingParties}
			signingMode={target?.signingMode ?? "live"}
			notarizationMode={target?.notarizationMode}
		/>
	) : null

	const kyc = kycQ.data
	const kycClientName = kyc?.clientName?.trim() || clientName

	return (
		<DocumentPreviewWithKycDialog
			open={open}
			onOpenChange={onOpenChange}
			fileObjectId={fileObjectId}
			displayName={displayName}
			description={`Review the uploaded document${showClientKyc ? " alongside the client’s government ID" : ""}.`}
			sidePanelExtra={signingPanel}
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
