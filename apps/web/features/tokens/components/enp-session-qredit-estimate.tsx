"use client"

import * as React from "react"
import Link from "next/link"

import {
	buildUploadLimitQreditBreakdown,
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	consultationQreditsPerBlock,
	DOCUMENT_UPLOAD_LIMIT_MAX_MB,
	estimateSessionTokenCharge,
	type SessionSignerRole,
	type SessionTokenChargePreview,
} from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { cn } from "@/core/lib/utils"
import { profilePath } from "@/features/profile/lib/profile-routes"
import {
	useDocumentReviewTokenEstimateQuery,
	useSessionTokenChargePreviewQuery,
} from "@/features/tokens/api/session-token-estimate.hooks"
import { useTokenBalanceQuery } from "@/features/tokens/api/tokens.hooks"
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
	durationMinutes: number = CONSULTATION_DEFAULT_DURATION_MINUTES,
	isInPhilippines?: boolean | null,
	timeMultiplier?: number | null
): string {
	const mins =
		Number.isFinite(durationMinutes) && durationMinutes > 0
			? Math.floor(durationMinutes)
			: CONSULTATION_DEFAULT_DURATION_MINUTES
	const perBlock = consultationQreditsPerBlock(isInPhilippines)
	const mult =
		typeof timeMultiplier === "number" &&
		Number.isFinite(timeMultiplier) &&
		timeMultiplier > 0 &&
		timeMultiplier !== 1
			? timeMultiplier
			: null
	const rate = `${perBlock} Qredit${perBlock === 1 ? "" : "s"} / 30 min`
	const promo =
		mult !== null && mult !== undefined ? ` × ${Math.round(mult * 100)}% OFW promo` : ""
	const base = `Estimated from a ${mins} min session (${rate}${promo}).`
	return isEstimate ? base : `${base} Locked when you sent the quote.`
}

export type DocumentReviewQreditLiveDraft = {
	expectedSessionSignerCount: number
	sessionSignerRoles?: SessionSignerRole[]
	documentCount: number
	sessionMode: "remote" | "in_person" | "hybrid"
	appointmentPurpose?: "notarization" | "consultation"
	durationMinutes?: number | null
	isInPhilippines?: boolean | null
	/** Consultation time Qredit multiplier (e.g. 0.5 staff OFW promo). */
	timeMultiplier?: number | null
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
		isInPhilippines: liveDraft.isInPhilippines,
		timeMultiplier: liveDraft.timeMultiplier,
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
		isInPhilippines: liveDraft.isInPhilippines ?? null,
		timeMultiplier: liveDraft.timeMultiplier ?? null,
		isEstimate: true,
	}
}

export function useDocumentReviewQreditPreview(
	reviewRequestId: string | null | undefined,
	liveDraft?: DocumentReviewQreditLiveDraft | null,
	opts?: { enabled?: boolean }
) {
	const estimateQ = useDocumentReviewTokenEstimateQuery(reviewRequestId, opts)
	// No review exists yet (ENP uploading for a client): estimate from the draft and the wallet.
	const draftOnly = !reviewRequestId && Boolean(liveDraft)
	const balanceQ = useTokenBalanceQuery(draftOnly && opts?.enabled !== false)

	const preview = React.useMemo((): SessionTokenChargePreview | undefined => {
		if (draftOnly) {
			if (!liveDraft || !balanceQ.data) return undefined
			const balance = balanceQ.data
			return mergeLiveDraftPreview(
				{
					expectedSessionSignerCount: liveDraft.expectedSessionSignerCount,
					livenessTokens: 0,
					documentTokens: 0,
					livekitTokens: 0,
					kycTokens: 0,
					totalTokens: 0,
					participantCount: 0,
					documentCount: 0,
					alreadyCharged: false,
					isEstimate: true,
					breakdown: [],
					availableTokens: balance.availableTokens,
					tokenDebt: balance.tokenDebt,
					bonusTokens: balance.bonusTokens,
					pendingApprovalTokens: balance.pendingApprovalTokens,
					billerooAvailableVouchers: balance.billerooAvailableVouchers,
					postpaidActive: balance.postpaid?.active,
					postpaidSuspended: balance.postpaid?.suspended,
				},
				liveDraft
			)
		}
		if (!estimateQ.data) return undefined
		if (!liveDraft || !estimateQ.data.isEstimate) return estimateQ.data
		return mergeLiveDraftPreview(estimateQ.data, liveDraft)
	}, [draftOnly, balanceQ.data, estimateQ.data, liveDraft])

	return {
		...estimateQ,
		...(draftOnly ? { isLoading: balanceQ.isLoading, isError: balanceQ.isError } : {}),
		preview,
		shortfall: sessionQreditShortfall(preview),
		insufficientQredits: hasInsufficientSessionQredits(preview),
	}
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
		durationMinutes?: number | null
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
	const durationMinutes = opts?.durationMinutes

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
			durationMinutes,
			isInPhilippines: previewQ.data.isInPhilippines,
			timeMultiplier: previewQ.data.timeMultiplier,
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
		durationMinutes,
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
	kvRows = false,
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
	/**
	 * Compact lobby: the breakdown reads as 24px key-value rows (13px, value in bold) on its
	 * own card. Same lines, totals and notes.
	 */
	kvRows?: boolean
}) {
	const previewQ = useAppointmentQreditPreview(appointmentId, {
		enabled,
		expectedSessionSignerCount,
		clientRecordingRequested,
		enpRecordingRequested,
		sessionMode,
		appointmentPurpose,
		durationMinutes,
	})
	const preview = previewQ.preview
	const count = expectedSessionSignerCount ?? preview?.expectedSessionSignerCount ?? 2
	const isEstimate = preview?.isEstimate ?? false
	const isConsultation = appointmentPurpose === "consultation"
	const resolvedDuration = durationMinutes ?? CONSULTATION_DEFAULT_DURATION_MINUTES
	const consultationOverseas =
		preview?.isInPhilippines === false ||
		preview?.breakdown.some(row => row.label.includes("× 5 Qredit"))
	const signerCountLabel = isConsultation
		? consultationQreditCountLabel(
				isEstimate,
				resolvedDuration,
				consultationOverseas ? false : preview?.isInPhilippines ?? null,
				preview?.timeMultiplier
			)
		: sessionSignerCountLabel(count, isEstimate)

	const qreditsShort =
		preview &&
		!preview.alreadyCharged &&
		!preview.postpaidActive &&
		preview.availableTokens < preview.totalTokens
	const pendingApproval = preview?.pendingApprovalTokens ?? 0
	const balanceQ = useTokenBalanceQuery(Boolean(preview?.postpaidActive))
	const postpaidRemaining = balanceQ.data?.postpaid?.remainingTokens
	const postpaidLimitShort =
		preview &&
		!preview.alreadyCharged &&
		preview.postpaidActive &&
		postpaidRemaining !== undefined &&
		preview.availableTokens + postpaidRemaining < preview.totalTokens

	return (
		<>
			<SessionQreditEstimateCard
				className={cn(
					className,
					kvRows &&
						"[&_li]:min-h-6 [&_li]:items-center [&_li]:text-[13px] [&_li>span:last-child]:font-bold"
				)}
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
								{pendingApproval === 1 ? "is" : "are"} still pending approval and can&apos;t be used
								yet.
							</p>
						) : null}
						{preview.postpaidSuspended ? (
							<p>
								Postpaid billing is paused until your overdue statement is paid. Paying it lets you
								spend past your balance again.
							</p>
						) : null}
						<Link
							href={profilePath("enp", { focus: "tokens" })}
							className="font-medium underline underline-offset-2"
						>
							Increase Qredits
						</Link>
					</AlertDescription>
				</Alert>
			) : postpaidLimitShort ? (
				<Alert variant="destructive" className={className}>
					<AlertTitle>Postpaid limit reached</AlertTitle>
					<AlertDescription className="space-y-1 text-left text-xs leading-relaxed">
						<p>
							This session needs {formatQreditsLabel(preview.totalTokens)}, which would pass your
							postpaid limit. Request a reload so Quanby can raise it.
						</p>
						<Link
							href={profilePath("enp", { focus: "tokens" })}
							className="font-medium underline underline-offset-2"
						>
							Request a reload
						</Link>
					</AlertDescription>
				</Alert>
			) : null}
		</>
	)
}
