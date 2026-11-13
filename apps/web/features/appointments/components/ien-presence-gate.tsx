"use client"

import * as React from "react"

import type {
	IenAttestationRole,
	NotarialAttestationActType,
	PresenceStatusResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useCapturePresenceMutation,
	usePresenceStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { DailyLivenessSessionGate } from "@/features/appointments/components/daily-liveness-session-gate"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import {
	BackgroundLocationCapture,
	type BackgroundCapturedLocation,
} from "@/features/sessions/components/background-location-capture"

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
	/**
	 * `manual`: once acknowledgment, liveness and location all pass, show a Done button instead of
	 * opening automatically (pre-signed attestation — nothing is signed on this page).
	 */
	completion?: "auto" | "manual"
	/** What opens once the checks pass — only changes the copy. */
	target?: "document" | "notarial_book"
}

export function IenPresenceGate({
	appointmentId,
	role,
	returnPath: _returnPath,
	onGateOpen,
	attestation = null,
	onBeforeGateOpen,
	onBack,
	completion = "auto",
	target = "document",
}: IenPresenceGateProps) {
	const manual = completion === "manual"
	const forNotarialBook = target === "notarial_book"
	const openingCopy = forNotarialBook
		? "Verification complete — opening the notarial book…"
		: "Verification complete — opening document to sign…"
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [preparingOpen, setPreparingOpen] = React.useState(false)

	const capturePresence = useCapturePresenceMutation()
	const gateFiredRef = React.useRef(false)

	const acknowledgmentOk = !attestation || attestation.alreadyRecorded || attestation.acknowledged

	const presenceStatusQ = usePresenceStatusQuery(appointmentId, {
		enabled: acknowledgmentOk && livenessVerified,
	})
	const presence = presenceStatusQ.data as PresenceStatusResult | undefined

	const finishGateOpen = React.useCallback(async () => {
		if (gateFiredRef.current || preparingOpen) return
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
	}, [onBeforeGateOpen, onGateOpen, preparingOpen])

	/**
	 * Saves the background location as this user's presence capture. Best effort: a failure is
	 * ignored because presence capture is a record, not a requirement. The gate opens on liveness.
	 */
	const recordPresenceCapture = React.useCallback(
		(location: BackgroundCapturedLocation) => {
			void (async () => {
				try {
					await capturePresence.mutateAsync({
						appointmentId,
						latitude: location.latitude,
						longitude: location.longitude,
						accuracyMeters: location.accuracyMeters,
					})
					await presenceStatusQ.refetch()
				} catch {
					// Never surfaced: location never blocks signing.
				}
			})()
		},
		[appointmentId, capturePresence, presenceStatusQ]
	)

	React.useEffect(() => {
		if (manual) return
		if (!presence?.gateOpen || !acknowledgmentOk) return
		void finishGateOpen()
	}, [manual, presence?.gateOpen, acknowledgmentOk, finishGateOpen])

	const readyToComplete = Boolean(presence?.gateOpen && acknowledgmentOk)

	const showAttestation = Boolean(attestation)

	const roleHint = manual
		? "Check the attestation and confirm today's liveness, then click Done."
		: forNotarialBook
			? "Confirm today's liveness. Then check the attestation and sign the notarial book."
			: role === "enp"
				? showAttestation
					? "Acknowledge the notarial certification, then confirm today's liveness before signing as notary (ENP)."
					: "Confirm today's liveness before signing as notary (ENP)."
				: showAttestation
					? "Acknowledge the statement, then confirm today's liveness before opening the document."
					: "Confirm today's liveness before opening the document."

	return (
		<div className="mx-auto w-full max-w-2xl px-3 py-5 sm:px-4">
			<div className="space-y-3">
				<header className="space-y-1">
					<h1 className="text-foreground text-lg font-semibold tracking-tight">
						{manual
							? "Attest & verify before notarization"
							: forNotarialBook
								? "Verify before signing the notarial book"
								: showAttestation
									? "Acknowledge & verify before signing"
									: "Verify before signing"}
					</h1>
					<p className="text-muted-foreground text-sm leading-snug">
						{roleHint}
						{showAttestation && !acknowledgmentOk
							? " Check the acknowledgment first — identity unlocks after that."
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
						"grid grid-cols-1 gap-3",
						!acknowledgmentOk && "pointer-events-none opacity-50"
					)}
				>
					<DailyLivenessSessionGate
						onVerifiedChange={setLivenessVerified}
						compact
						className="h-full"
					/>
					{/* Location is collected silently, after liveness, and never gates signing. */}
					<BackgroundLocationCapture
						appointmentId={appointmentId}
						enabled={acknowledgmentOk && livenessVerified}
						onLocation={recordPresenceCapture}
						timeoutMs={60_000}
					/>
				</div>

				{preparingOpen && !manual ? (
					<div className="text-muted-foreground flex items-center gap-2 text-sm">
						<Spinner className="size-4" />
						{openingCopy}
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

				{!manual && presence?.gateOpen && acknowledgmentOk && !preparingOpen ? (
					<div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
						<Spinner className="size-4" />
						{openingCopy}
					</div>
				) : null}

				{captureError ? (
					<p className="text-destructive text-sm" role="alert">
						{captureError}
					</p>
				) : null}

				{onBack ? (
					<div className="pt-1">
						<Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
							Back to meeting
						</Button>
					</div>
				) : null}
			</div>
		</div>
	)
}
