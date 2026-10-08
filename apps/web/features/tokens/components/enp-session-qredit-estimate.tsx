"use client"

import * as React from "react"
import Link from "next/link"

import {
	buildUploadLimitQreditBreakdown,
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	estimateSessionTokenCharge,
	sessionUsesVideoMeeting,
	type SessionSignerRole,
	type SessionTokenChargePreview,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { profilePath } from "@/features/profile/lib/profile-routes"
import {
	useDocumentReviewTokenEstimateQuery,
	useSessionTokenChargePreviewQuery,
} from "@/features/tokens/api/session-token-estimate.hooks"
import { SessionQreditEstimateCard } from "@/features/tokens/components/session-qredit-estimate-card"
import {
	formatQreditsLabel,
	hasInsufficientSessionQredits,
	sessionQreditShortfall,
} from "@/features/tokens/lib/token-display"

function sessionSignerCountLabel(count: number, isEstimate: boolean): string {
	const base = `${count} signer${count === 1 ? "" : "s"} for this session (including you and the principal).`
	return isEstimate ? base : `${base} Locked when you sent the quote.`
}

export function consultationQreditCountLabel(
	isEstimate: boolean,
	durationMinutes: number = CONSULTATION_DEFAULT_DURATION_MINUTES
): string {
	const mins =
		Number.isFinite(durationMinutes) && durationMinutes > 0
			? Math.floor(durationMinutes)
			: CONSULTATION_DEFAULT_DURATION_MINUTES
	const base = `Estimated from a ${mins} min session (1 Qredit / 30 min).`
	return isEstimate ? base : `${base} Locked when you sent the quote.`
}

export type DocumentReviewQreditLiveDraft = {
	expectedSessionSignerCount: number
	sessionSignerRoles?: SessionSignerRole[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	durationMinutes?: number | null
	/** Client recording opt-in from upload (+1 Qredit on video/REN). */
	clientRecordingRequested?: boolean
	/** ENP recording opt-in from quote checkbox (+1 Qredit on video/REN). */
	enpRecordingRequested?: boolean
	/** Client upload cap (+1 Qredit for 50 MB). */
	uploadLimitMb?: number | null
}

const UPLOAD_LIMIT_UPGRADE_LABEL = buildUploadLimitQreditBreakdown(DOCUMENT_UPLOAD_LIMIT_MAX_MB)[0]
	?.label

/** Server previews resolve the linked review's upload cap; keep it when recomputing locally. */
function previewHasUploadLimitUpgrade(preview: SessionTokenChargePreview): boolean {
	return preview.breakdown.some(row => row.label === UPLOAD_LIMIT_UPGRADE_LABEL)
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
		appointmentPurpose: liveDraft.appointmentPurpose,
		durationMinutes: liveDraft.durationMinutes,
		clientRecordingRequested: Boolean(liveDraft.clientRecordingRequested),
		enpRecordingRequested: Boolean(liveDraft.enpRecordingRequested),
		uploadLimitMb: liveDraft.uploadLimitMb,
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
	appointmentPurpose = "notarization",
	sessionMode = "remote",
}: {
	reviewRequestId: string
	expectedSessionSignerCount: number
	signerCountLabel?: string
	/** Recompute breakdown client-side while composing a quote (before send). */
	liveDraft?: DocumentReviewQreditLiveDraft | null
	enabled?: boolean
	className?: string
	appointmentPurpose?: "notarization" | "consultation"
	sessionMode?: "remote" | "in_person" | "hybrid"
}) {
	const estimateQ = useDocumentReviewTokenEstimateQuery(reviewRequestId, { enabled })

	const preview = React.useMemo((): SessionTokenChargePreview | undefined => {
		if (!estimateQ.data) return undefined
		if (!liveDraft || !estimateQ.data.isEstimate) return estimateQ.data
		return mergeLiveDraftPreview(estimateQ.data, liveDraft)
	}, [estimateQ.data, liveDraft])

	const isConsultation = appointmentPurpose === "consultation"
	if (isConsultation && !sessionUsesVideoMeeting(sessionMode)) {
		return null
	}

	const count =
		liveDraft?.expectedSessionSignerCount ??
		preview?.expectedSessionSignerCount ??
		expectedSessionSignerCount
	const isEstimate = preview?.isEstimate ?? true
	const durationMinutes = liveDraft?.durationMinutes ?? CONSULTATION_DEFAULT_DURATION_MINUTES
	const resolvedSignerCountLabel =
		signerCountLabel ??
		(isConsultation
			? consultationQreditCountLabel(isEstimate, durationMinutes)
			: sessionSignerCountLabel(count, isEstimate))

	return (
		<SessionQreditEstimateCard
			className={className}
			preview={preview}
			isLoading={estimateQ.isLoading}
			isError={estimateQ.isError}
			signerCountLabel={resolvedSignerCountLabel}
			isConsultation={isConsultation}
		/>
	)
}

export function useAppointmentQreditPreview(
	appointmentId: string | null | undefined,
	opts?: {
		enabled?: boolean
		expectedSessionSignerCount?: number
		clientRecordingRequested?: boolean
		enpRecordingRequested?: boolean
		sessionMode?: "remote" | "in_person" | "hybrid"
		appointmentPurpose?: "notarization" | "consultation"
	}
) {
	const previewQ = useSessionTokenChargePreviewQuery(appointmentId, {
		enabled: opts?.enabled,
	})

	const clientRecordingRequested = opts?.clientRecordingRequested
	const enpRecordingRequested = opts?.enpRecordingRequested
	const sessionMode = opts?.sessionMode
	const appointmentPurpose = opts?.appointmentPurpose
	const expectedSessionSignerCount = opts?.expectedSessionSignerCount

	const preview = React.useMemo((): SessionTokenChargePreview | undefined => {
		if (!previewQ.data) return undefined
		if (clientRecordingRequested === undefined && enpRecordingRequested === undefined) {
			return previewQ.data
		}
		if (!sessionMode) return previewQ.data
		return mergeLiveDraftPreview(previewQ.data, {
			expectedSessionSignerCount:
				previewQ.data.expectedSessionSignerCount ?? expectedSessionSignerCount ?? 2,
			documentCount: previewQ.data.documentCount,
			sessionMode,
			appointmentPurpose,
			clientRecordingRequested: Boolean(clientRecordingRequested),
			enpRecordingRequested: Boolean(enpRecordingRequested),
			uploadLimitMb: previewHasUploadLimitUpgrade(previewQ.data)
				? DOCUMENT_UPLOAD_LIMIT_MAX_MB
				: null,
		})
	}, [
		previewQ.data,
		clientRecordingRequested,
		enpRecordingRequested,
		sessionMode,
		appointmentPurpose,
		expectedSessionSignerCount,
	])

	return {
		...previewQ,
		preview,
		shortfall: sessionQreditShortfall(preview),
		insufficientQredits: hasInsufficientSessionQredits(preview),
	}
}

export function AppointmentQreditEstimate({
	appointmentId,
	expectedSessionSignerCount,
	enabled = true,
	className,
	clientRecordingRequested,
	enpRecordingRequested,
	sessionMode,
	appointmentPurpose = "notarization",
	durationMinutes,
}: {
	appointmentId: string
	expectedSessionSignerCount?: number
	enabled?: boolean
	className?: string
	/**
	 * When set with sessionMode (e.g. while composing a booking quote), recomputes
	 * recording opt-in Qredit lines from live flags instead of persisted ones.
	 */
	clientRecordingRequested?: boolean
	enpRecordingRequested?: boolean
	sessionMode?: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	durationMinutes?: number | null
}) {
	const previewQ = useAppointmentQreditPreview(appointmentId, {
		enabled,
		expectedSessionSignerCount,
		clientRecordingRequested,
		enpRecordingRequested,
		sessionMode,
		appointmentPurpose,
	})
	const preview = previewQ.preview
	const count = expectedSessionSignerCount ?? preview?.expectedSessionSignerCount ?? 2
	const isEstimate = preview?.isEstimate ?? false
	const isConsultation = appointmentPurpose === "consultation"
	const resolvedDuration = durationMinutes ?? CONSULTATION_DEFAULT_DURATION_MINUTES
	const signerCountLabel = isConsultation
		? consultationQreditCountLabel(isEstimate, resolvedDuration)
		: sessionSignerCountLabel(count, isEstimate)

	const qreditsShort =
		preview &&
		!preview.alreadyCharged &&
		!preview.postpaidActive &&
		preview.availableTokens < preview.totalTokens
	const pendingApproval = preview?.pendingApprovalTokens ?? 0

	return (
		<>
			<SessionQreditEstimateCard
				className={className}
				preview={preview}
				isLoading={previewQ.isLoading}
				isError={previewQ.isError}
				signerCountLabel={signerCountLabel}
				isConsultation={isConsultation}
			/>
			{qreditsShort ? (
				<Alert variant="destructive" className={className}>
					<AlertTitle>Not enough Qredits</AlertTitle>
					<AlertDescription className="space-y-1 text-left text-xs leading-relaxed">
						<p>
							This session needs {formatQreditsLabel(preview.totalTokens)} but you have{" "}
							{formatQreditsLabel(preview.availableTokens)} available. You won&apos;t be able to end
							the session until you have enough.
						</p>
						{pendingApproval > 0 ? (
							<p>
								{formatQreditsLabel(pendingApproval)} from your purchases{" "}
								{pendingApproval === 1 ? "is" : "are"} still pending approval and can&apos;t
								be used yet.
							</p>
						) : null}
						{preview.postpaidSuspended ? (
							<p>
								Postpaid billing is paused until your overdue statement is paid. Paying it lets
								you spend past your balance again.
							</p>
						) : null}
						<Link
							href={profilePath("enp", { focus: "tokens" })}
							className="font-medium underline underline-offset-2"
						>
							Buy Qredits
						</Link>
					</AlertDescription>
				</Alert>
			) : null}
		</>
	)
}
