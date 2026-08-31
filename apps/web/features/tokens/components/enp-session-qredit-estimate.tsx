"use client"

import * as React from "react"

import {
	estimateSessionTokenCharge,
	type SessionSignerRole,
	type SessionTokenChargePreview,
} from "@repo/contracts"

import { SessionQreditEstimateCard } from "@/features/tokens/components/session-qredit-estimate-card"
import {
	useDocumentReviewTokenEstimateQuery,
	useSessionTokenChargePreviewQuery,
} from "@/features/tokens/api/session-token-estimate.hooks"
import {
	hasInsufficientSessionQredits,
	sessionQreditShortfall,
} from "@/features/tokens/lib/token-display"

function sessionSignerCountLabel(count: number, isEstimate: boolean): string {
	const base = `${count} signer${count === 1 ? "" : "s"} for this session (including you and the principal).`
	return isEstimate ? base : `${base} Locked when you sent the quote.`
}

export type DocumentReviewQreditLiveDraft = {
	expectedSessionSignerCount: number
	sessionSignerRoles?: SessionSignerRole[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
}

function mergeLiveDraftPreview(
	base: SessionTokenChargePreview,
	liveDraft: DocumentReviewQreditLiveDraft
): SessionTokenChargePreview {
	const computed = estimateSessionTokenCharge({
		expectedSessionSignerCount: liveDraft.expectedSessionSignerCount,
		sessionSignerRoles: liveDraft.sessionSignerRoles,
		documentCount: liveDraft.documentCount,
		sessionMode: liveDraft.sessionMode,
		enpUserId: "preview",
	})

	return {
		...base,
		expectedSessionSignerCount: computed.expectedSessionSignerCount,
		livenessTokens: computed.livenessTokens,
		documentTokens: computed.documentTokens,
		livekitTokens: computed.livekitTokens,
		kycTokens: computed.kycTokens,
		totalTokens: computed.totalTokens,
		participantCount: computed.participantCount,
		documentCount: computed.documentCount,
		breakdown: computed.breakdown,
		meetingTimeNote: computed.meetingTimeNote,
		isEstimate: true,
	}
}

export function useDocumentReviewQreditPreview(
	reviewRequestId: string | null | undefined,
	liveDraft?: DocumentReviewQreditLiveDraft | null,
	opts?: { enabled?: boolean }
) {
	const estimateQ = useDocumentReviewTokenEstimateQuery(reviewRequestId, opts)

	const preview = React.useMemo((): SessionTokenChargePreview | undefined => {
		if (!estimateQ.data) return undefined
		if (!liveDraft || !estimateQ.data.isEstimate) return estimateQ.data
		return mergeLiveDraftPreview(estimateQ.data, liveDraft)
	}, [estimateQ.data, liveDraft])

	return {
		...estimateQ,
		preview,
		shortfall: sessionQreditShortfall(preview),
		insufficientQredits: hasInsufficientSessionQredits(preview),
	}
}

export function DocumentReviewQreditEstimate({
	reviewRequestId,
	expectedSessionSignerCount,
	signerCountLabel,
	liveDraft,
	enabled = true,
	className,
}: {
	reviewRequestId: string
	expectedSessionSignerCount: number
	signerCountLabel?: string
	/** Recompute breakdown client-side while composing a quote (before send). */
	liveDraft?: DocumentReviewQreditLiveDraft | null
	enabled?: boolean
	className?: string
}) {
	const estimateQ = useDocumentReviewTokenEstimateQuery(reviewRequestId, { enabled })

	const preview = React.useMemo((): SessionTokenChargePreview | undefined => {
		if (!estimateQ.data) return undefined
		if (!liveDraft || !estimateQ.data.isEstimate) return estimateQ.data
		return mergeLiveDraftPreview(estimateQ.data, liveDraft)
	}, [estimateQ.data, liveDraft])

	const count =
		liveDraft?.expectedSessionSignerCount ??
		preview?.expectedSessionSignerCount ??
		expectedSessionSignerCount
	const isEstimate = preview?.isEstimate ?? true

	return (
		<SessionQreditEstimateCard
			className={className}
			preview={preview}
			isLoading={estimateQ.isLoading}
			isError={estimateQ.isError}
			signerCountLabel={
				signerCountLabel ?? sessionSignerCountLabel(count, isEstimate)
			}
		/>
	)
}

export function AppointmentQreditEstimate({
	appointmentId,
	expectedSessionSignerCount,
	enabled = true,
	className,
}: {
	appointmentId: string
	expectedSessionSignerCount?: number
	enabled?: boolean
	className?: string
}) {
	const previewQ = useSessionTokenChargePreviewQuery(appointmentId, { enabled })
	const count =
		expectedSessionSignerCount ?? previewQ.data?.expectedSessionSignerCount ?? 2
	const isEstimate = previewQ.data?.isEstimate ?? false

	return (
		<SessionQreditEstimateCard
			className={className}
			preview={previewQ.data}
			isLoading={previewQ.isLoading}
			isError={previewQ.isError}
			signerCountLabel={sessionSignerCountLabel(count, isEstimate)}
		/>
	)
}
