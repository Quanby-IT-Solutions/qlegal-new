"use client"

import * as React from "react"

import type {
	IenAttestationRole,
	NotarialAttestationActType,
	PresenceStatusResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useCapturePresenceMutation,
	usePresenceStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { DailyLivenessSessionGate } from "@/features/appointments/components/daily-liveness-session-gate"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	LobbyLocationBlocker,
	type VerifiedLobbyLocation,
} from "@/features/sessions/components/lobby-location-blocker"

interface IenPresenceGateAttestation {
	role: IenAttestationRole
	notarizationType: NotarialAttestationActType
	attestationText: string
	acknowledged: boolean
	onAcknowledgedChange: (checked: boolean) => void
	/** True when the server already has this user's attestation for the role. */
	alreadyRecorded: boolean
	editable?: boolean
	editableText?: string
	onEditableTextChange?: (value: string) => void
	disabled?: boolean
}

interface IenPresenceGateProps {
	appointmentId: string
	role: IenAttestationRole
	/** Return path kept for callers. Daily liveness starts on this gate. */
	returnPath: string
	onGateOpen: () => void
	/**
	 * When set, notarial acknowledgment appears on the same page as liveness + location
	 * (IEN document sign for principal / witness / ENP).
	 */
	attestation?: IenPresenceGateAttestation | null
	/** Persist attestation (and any other prep) before opening DocOnChain. */
	onBeforeGateOpen?: () => Promise<boolean>
	onBack?: () => void
	/** Text of the onBack button. */
	backLabel?: string
	/**
	 * `manual`: once acknowledgment, liveness and location all pass, show a Done button instead of
	 * opening automatically (pre-signed attestation — nothing is signed on this page).
	 */
	completion?: "auto" | "manual"
	/** What opens once the checks pass — only changes the copy. */
	target?: "document" | "notarial_book"
}

function presenceBlockedCopy(
	presence: PresenceStatusResult | undefined,
	role: IenAttestationRole
): string | null {
	if (!presence?.blockedReason) return null
	if (presence.blockedReason === "too_far") {
		const distance = presence.distanceMeters
			? `${presence.distanceMeters}m`
			: `more than ${presence.radiusMeters}m`
		return `You are ${distance} from the ENP signing location. Move within ${presence.radiusMeters}m and retry.`
	}
	if (presence.blockedReason === "counterpart_absent" && role !== "enp") {
		return "The ENP has not set the signing location yet."
	}
	if (presence.blockedReason === "counterpart_stale" && role !== "enp") {
		return "The ENP signing location has expired. Ask the ENP to capture it again."
	}
	if (presence.blockedReason === "self_stale") {
		return "Your location check expired. Retry presence capture."
	}
	return null
}

export function IenPresenceGate({
	appointmentId,
	role,
	returnPath: _returnPath,
	onGateOpen,
	attestation = null,
	onBeforeGateOpen,
	onBack,
	backLabel = "Back to meeting",
	completion = "auto",
	target = "document",
}: IenPresenceGateProps) {
	const manual = completion === "manual"
	const isMobile = useIsMobile()
	const forNotarialBook = target === "notarial_book"
	const profileQ = useAuthProfileMeQuery()
	const dailyLivenessRequired = profileQ.data?.dailyLivenessRequired === true
	const openingCopy = forNotarialBook
		? "Verification complete — opening the notarial book…"
		: "Verification complete — opening document to sign…"
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const [lobbyLocationVerified, setLobbyLocationVerified] = React.useState(false)
	const [verifiedLocation, setVerifiedLocation] = React.useState<VerifiedLobbyLocation | null>(null)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturingPresence, setCapturingPresence] = React.useState(false)
	const [presenceCaptureRecorded, setPresenceCaptureRecorded] = React.useState(false)
	const [preparingOpen, setPreparingOpen] = React.useState(false)

	const capturePresence = useCapturePresenceMutation()
	const captureAttemptedRef = React.useRef(false)
	const gateFiredRef = React.useRef(false)

	const acknowledgmentOk = !attestation || attestation.alreadyRecorded || attestation.acknowledged

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: acknowledgmentOk && livenessVerified,
	})
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined
	const presenceChecksComplete = Boolean(
		presence?.gateOpen &&
		livenessVerified &&
		lobbyLocationVerified &&
		verifiedLocation &&
		presenceCaptureRecorded
	)

	const finishGateOpen = React.useCallback(async () => {
		if (
			gateFiredRef.current ||
			preparingOpen ||
			!acknowledgmentOk ||
			!presenceChecksComplete
		)
			return
		gateFiredRef.current = true
		setPreparingOpen(true)
		try {
			if (onBeforeGateOpen) {
				const ok = await onBeforeGateOpen()
				if (!ok) {
					gateFiredRef.current = false
					setPreparingOpen(false)
					return
				}
			}
			onGateOpen()
		} catch (error) {
			gateFiredRef.current = false
			setPreparingOpen(false)
			setCaptureError(
				getOrpcMutationErrorMessage(error, "Could not open the document. Please try again.")
			)
		}
	}, [
		acknowledgmentOk,
		onBeforeGateOpen,
		onGateOpen,
		preparingOpen,
		presenceChecksComplete,
	])

	const recordPresenceCapture = React.useCallback(
		(forceRetry = false) => {
			if (!verifiedLocation) return
			if (captureAttemptedRef.current && !forceRetry) return
			captureAttemptedRef.current = true
			setPresenceCaptureRecorded(false)
			setCaptureError(null)
			setCapturingPresence(true)

			void (async () => {
				try {
					await capturePresence.mutateAsync({
						appointmentId,
						latitude: verifiedLocation.latitude,
						longitude: verifiedLocation.longitude,
						accuracyMeters: verifiedLocation.accuracyMeters,
					})
					const statusResult = await presenceStatusQ.refetch()
					if (statusResult.isError) throw statusResult.error
					setPresenceCaptureRecorded(true)
				} catch (error) {
					setCaptureError(
						getOrpcMutationErrorMessage(
							error,
							"Could not record your presence. Check location and today's liveness, then retry."
						)
					)
					captureAttemptedRef.current = false
				} finally {
					setCapturingPresence(false)
				}
			})()
		},
		[appointmentId, capturePresence, presenceStatusQ, verifiedLocation]
	)

	React.useEffect(() => {
		if (manual) return
		if (!presenceChecksComplete || !acknowledgmentOk) return
		void finishGateOpen()
	}, [manual, presenceChecksComplete, acknowledgmentOk, finishGateOpen])

	const { refetch: refetchPresenceStatus } = presenceStatusQ
	const waitingOnEnpLocation =
		manual &&
		!presence?.gateOpen &&
		(presence?.blockedReason === "counterpart_absent" ||
			presence?.blockedReason === "counterpart_stale")
	React.useEffect(() => {
		if (!waitingOnEnpLocation) return
		const timer = window.setInterval(() => void refetchPresenceStatus(), 5000)
		return () => window.clearInterval(timer)
	}, [refetchPresenceStatus, waitingOnEnpLocation])

	const readyToComplete = Boolean(presenceChecksComplete && acknowledgmentOk)

	React.useEffect(() => {
		if (!lobbyLocationVerified) return
		if (!verifiedLocation) return
		recordPresenceCapture()
	}, [lobbyLocationVerified, recordPresenceCapture, verifiedLocation])

	const showAttestation = Boolean(attestation)
	const blockedCopy = presenceBlockedCopy(presence, role)

	const roleHint = dailyLivenessRequired
		? manual
			? "Check the attestation, confirm today's liveness and your location near the ENP, then click Done."
			: forNotarialBook
				? "Confirm today's liveness and your location near the ENP. Then check the attestation and sign the notarial book."
				: role === "enp"
					? showAttestation
						? "Acknowledge the notarial certification, then confirm today's liveness and location before signing as notary (ENP)."
						: "Confirm today's liveness and location before signing as notary (ENP)."
					: showAttestation
						? "Acknowledge the statement, then confirm today's liveness and location before opening the document."
						: "Confirm today's liveness and location before opening the document."
		: manual
			? "Check the attestation, confirm your location near the ENP, then click Done."
			: forNotarialBook
				? "Confirm your location near the ENP. Then check the attestation and sign the notarial book."
				: role === "enp"
					? showAttestation
						? "Acknowledge the notarial certification, then confirm your location before signing as notary (ENP)."
						: "Confirm your location before signing as notary (ENP)."
					: showAttestation
						? "Acknowledge the statement, then confirm your location before opening the document."
						: "Confirm your location before opening the document."

	const pageTitle = manual
		? "Attest & verify before notarization"
		: forNotarialBook
			? "Verify before signing the notarial book"
			: showAttestation
				? "Acknowledge & verify before signing"
				: "Verify before signing"

	// Phones: one flat page. No subtitle or helper copy, the statement scrolls on its own,
	// the checkbox is a bare row and the location checks are two status rows under a rule.
	// The gate still opens by itself once everything passes (manual mode keeps Done).
	if (isMobile) {
		return (
			<div className="w-full px-4 pt-5 pb-6" data-testid="ien-presence-gate-mobile">
				<div className="flex flex-col gap-4">
					<h1 className="text-foreground text-[22px] leading-tight font-bold tracking-tight">
						{pageTitle}
					</h1>
					{showAttestation && attestation ? (
						<>
							<IenAttestationPrompt
								role={attestation.role}
								notarizationType={attestation.notarizationType}
								attestationText={attestation.attestationText}
								editable={attestation.editable}
								editableText={attestation.editableText}
								onEditableTextChange={attestation.onEditableTextChange}
								acknowledged={attestation.acknowledged}
								onAcknowledgedChange={attestation.onAcknowledgedChange}
								disabled={attestation.disabled || preparingOpen}
								layout="flat"
							/>
							<div aria-hidden className="bg-border -mx-4 h-px shrink-0" />
						</>
					) : null}
					{/* Renders nothing (and reports verified) when daily liveness is off. */}
					<DailyLivenessSessionGate
						onVerifiedChange={setLivenessVerified}
						compact
						className={cn(!acknowledgmentOk && "pointer-events-none opacity-50")}
					/>
					<LobbyLocationBlocker
						appointmentId={appointmentId}
						role={role === "enp" ? "enp" : "client"}
						livenessVerified={livenessVerified}
						pipelineEnabled={acknowledgmentOk && livenessVerified}
						requiresPriorLiveness={dailyLivenessRequired}
						onVerifiedChange={setLobbyLocationVerified}
						onVerifiedLocationChange={setVerifiedLocation}
						geolocationTimeoutMs={60_000}
						variant="steps"
						className={cn(!acknowledgmentOk && "pointer-events-none")}
					/>
					{capturingPresence || (preparingOpen && !manual) ? (
						<div className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
							<Spinner className="size-4" />
							{preparingOpen ? openingCopy : "Recording your verified presence…"}
						</div>
					) : !manual && presenceChecksComplete && acknowledgmentOk ? (
						<div
							className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"
							role="status"
						>
							<Spinner className="size-4" />
							{openingCopy}
						</div>
					) : null}
					{captureError ? (
						<div className="space-y-2">
							<p className="text-destructive text-sm" role="alert">
								{captureError}
							</p>
							<button
								type="button"
								className="text-primary text-sm underline"
								onClick={() => recordPresenceCapture(true)}
							>
								Retry presence capture
							</button>
						</div>
					) : null}
					{blockedCopy ? (
						<p className="text-muted-foreground text-sm" role="status">
							{blockedCopy}
						</p>
					) : null}
					{manual ? (
						<Button
							type="button"
							className="h-12 w-full rounded-xl text-base font-semibold"
							disabled={!readyToComplete || preparingOpen || attestation?.disabled}
							onClick={() => void finishGateOpen()}
						>
							{preparingOpen && <Spinner className="mr-2" />}
							Done
						</Button>
					) : null}
					{onBack ? (
						<div>
							<Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
								{backLabel}
							</Button>
						</div>
					) : null}
				</div>
			</div>
		)
	}

	return (
		<div className="mx-auto w-full max-w-2xl px-3 py-5 sm:px-4">
			<div className="space-y-3">
				<header className="space-y-1">
					<h1 className="text-foreground text-lg font-semibold tracking-tight">{pageTitle}</h1>
					<p className="text-muted-foreground text-sm leading-snug">
						{roleHint}
						{showAttestation && !acknowledgmentOk
							? " Check the acknowledgment first — identity and location unlock after that."
							: null}
					</p>
				</header>

				{showAttestation && attestation ? (
					<IenAttestationPrompt
						role={attestation.role}
						notarizationType={attestation.notarizationType}
						attestationText={attestation.attestationText}
						editable={attestation.editable}
						editableText={attestation.editableText}
						onEditableTextChange={attestation.onEditableTextChange}
						acknowledged={attestation.acknowledged}
						onAcknowledgedChange={attestation.onAcknowledgedChange}
						disabled={attestation.disabled || preparingOpen}
						layout="stack"
					/>
				) : null}

				<div
					className={cn(
						"grid grid-cols-1 gap-3 sm:items-stretch",
						dailyLivenessRequired && "sm:grid-cols-2",
						!acknowledgmentOk && "pointer-events-none opacity-50"
					)}
				>
					<DailyLivenessSessionGate
						onVerifiedChange={setLivenessVerified}
						compact
						className="h-full"
					/>
					<LobbyLocationBlocker
						appointmentId={appointmentId}
						role={role === "enp" ? "enp" : "client"}
						livenessVerified={livenessVerified}
						pipelineEnabled={acknowledgmentOk && livenessVerified}
						requiresPriorLiveness={dailyLivenessRequired}
						awaitingLivenessMessage={
							dailyLivenessRequired
								? "Complete today's liveness above first. Location access will be requested after that."
								: "Allow location access to continue."
						}
						onVerifiedChange={setLobbyLocationVerified}
						onVerifiedLocationChange={setVerifiedLocation}
						geolocationTimeoutMs={60_000}
						compact
						className="h-full"
					/>
				</div>

				{capturingPresence || (preparingOpen && !manual) ? (
					<div className="text-muted-foreground flex items-center gap-2 text-sm">
						<Spinner className="size-4" />
						{preparingOpen ? openingCopy : "Recording your verified presence…"}
					</div>
				) : null}

				{manual ? (
					<div className="space-y-2">
						{readyToComplete ? (
							<p className="text-sm text-emerald-700 dark:text-emerald-400">
								All checks passed. Click Done to record your attestation.
							</p>
						) : null}
						<Button
							type="button"
							className="w-full"
							disabled={!readyToComplete || preparingOpen || attestation?.disabled}
							onClick={() => void finishGateOpen()}
						>
							{preparingOpen && <Spinner className="mr-2" />}
							Done
						</Button>
					</div>
				) : null}

				{!manual && presenceChecksComplete && acknowledgmentOk && !preparingOpen ? (
					<div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
						<Spinner className="size-4" />
						{openingCopy}
					</div>
				) : null}

				{captureError ? (
					<div className="space-y-2">
						<p className="text-destructive text-sm" role="alert">
							{captureError}
						</p>
						<button
							type="button"
							className="text-primary text-sm underline"
							onClick={() => recordPresenceCapture(true)}
						>
							Retry presence capture
						</button>
					</div>
				) : null}

				{blockedCopy ? (
					<p className="text-muted-foreground text-sm" role="status">
						{blockedCopy}
					</p>
				) : null}

				{onBack ? (
					<div className="pt-1">
						<Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
							{backLabel}
						</Button>
					</div>
				) : null}
			</div>
		</div>
	)
}
