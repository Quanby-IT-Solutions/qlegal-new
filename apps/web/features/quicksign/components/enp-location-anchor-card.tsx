"use client"

import * as React from "react"
import {
	CheckmarkCircle02FreeIcons,
	Loading01FreeIcons,
	MapPinFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	AttestationSignerCount,
	ListIenAttestationsResponse,
	NotarialAttestationActType,
	PresenceAnchorStatusResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useListAppointmentIenAttestationsQuery,
	usePreviewAppointmentIenAttestationQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useCaptureEnpAnchorMutation,
	useEnpAnchorStatusQuery,
} from "@/features/appointments/api/session-presence.hooks"
import { DailyLivenessSessionGate } from "@/features/appointments/components/daily-liveness-session-gate"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IEN_ATTESTATION_TEXTS } from "@/features/appointments/lib/ien-attestation-texts"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	LobbyLocationBlocker,
	type VerifiedLobbyLocation,
} from "@/features/sessions/components/lobby-location-blocker"

import { enpCertificationRequired } from "../lib/ien-enp-signing-steps"
import { useViewportCappedSheetStyle } from "../lib/use-viewport-capped-sheet-style"

const ATTESTATION_PLACEHOLDER_PATTERN = /\{\{[A-Z0-9_]+\}\}/

interface EnpLocationAnchorCardProps {
	appointmentId: string | undefined
	documentFileId?: string | undefined
	/** IEN workspace cards require certification before the signing location can be ready. */
	requireEnpAttestation?: boolean
	notarizationType?: string | null
	signerCount?: AttestationSignerCount
	returnPath: string
	enabled: boolean
	open: boolean
	onOpenChange: (open: boolean) => void
	continueToEnpSeal: boolean
	onContinueToEnpSeal: () => void
	onReady: (ready: boolean) => void
	className?: string
}

export function EnpLocationAnchorCard({
	appointmentId,
	documentFileId,
	requireEnpAttestation = false,
	notarizationType,
	signerCount = "individual",
	returnPath: _returnPath,
	enabled,
	open,
	onOpenChange,
	continueToEnpSeal,
	onContinueToEnpSeal,
	onReady,
	className,
}: EnpLocationAnchorCardProps) {
	const [livenessVerified, setLivenessVerified] = React.useState(false)
	const [locationVerified, setLocationVerified] = React.useState(false)
	const [verifiedLocation, setVerifiedLocation] = React.useState<VerifiedLobbyLocation | null>(null)
	const [captureError, setCaptureError] = React.useState<string | null>(null)
	const [capturing, setCapturing] = React.useState(false)
	const [acknowledged, setAcknowledged] = React.useState(false)
	const [certifiedLocally, setCertifiedLocally] = React.useState(false)
	const [certificationError, setCertificationError] = React.useState<string | null>(null)
	const [editableAttestationText, setEditableAttestationText] = React.useState(
		IEN_ATTESTATION_TEXTS.enp
	)
	/** Prevents auto-capture from re-firing when mutation/query objects change identity. */
	const autoCaptureStartedRef = React.useRef(false)
	const isMobile = useIsMobile()
	const mobileSheetStyle = useViewportCappedSheetStyle(open && isMobile)
	const profileQ = useAuthProfileMeQuery()
	const dailyLivenessRequired = profileQ.data?.dailyLivenessRequired === true

	const anchorStatus = useEnpAnchorStatusQuery(appointmentId, {
		enabled: enabled && Boolean(appointmentId),
	})
	const captureAnchor = useCaptureEnpAnchorMutation()
	const anchorData = anchorStatus.data as PresenceAnchorStatusResult | undefined
	const attestationDocumentReady = Boolean(appointmentId && documentFileId)
	const attestationsQ = useListAppointmentIenAttestationsQuery(
		appointmentId ?? null,
		documentFileId ?? null,
		{ enabled: enabled && requireEnpAttestation && attestationDocumentReady }
	)
	const attestations = attestationsQ.data as ListIenAttestationsResponse | undefined
	const sessionAttested = certifiedLocally || attestations?.viewerEnpSessionAttested === true
	const certificationRequired = enpCertificationRequired({
		ienDocument: requireEnpAttestation,
		attestationRequired: attestations?.attestationRequired,
		sessionAttested,
	})
	const certificationLoading =
		requireEnpAttestation && (!attestationDocumentReady || attestationsQ.isPending)
	const previewQ = usePreviewAppointmentIenAttestationQuery(
		appointmentId ?? null,
		documentFileId ?? null,
		"enp",
		{
			enabled:
				enabled &&
				requireEnpAttestation &&
				attestationDocumentReady &&
				attestations?.attestationRequired !== false,
			signingMode: attestations?.signingMode,
			signerCount,
		}
	)
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const attestationText =
		(previewQ.data as { content?: string } | undefined)?.content?.trim() ||
		IEN_ATTESTATION_TEXTS.enp
	const certificationSatisfied =
		!requireEnpAttestation ||
		(attestationDocumentReady && !certificationLoading && !certificationRequired)

	const locationReady = Boolean(anchorData?.anchorCaptured && anchorData.anchorFresh)
	const ready = locationReady && certificationSatisfied

	React.useEffect(() => {
		onReady(enabled && ready)
	}, [enabled, onReady, ready])

	const capture = React.useCallback(
		(forceRetry = false) => {
			if (!appointmentId || !enabled) return
			if (capturing) return
			if (forceRetry) {
				autoCaptureStartedRef.current = false
			}
			setCaptureError(null)
			setCapturing(true)

			if (!certificationSatisfied) {
				setCaptureError("Confirm the notarial certification before recording the signing location.")
				setCapturing(false)
				return
			}

			if (!verifiedLocation) {
				setCaptureError("Confirm anchor location before recording the signing location.")
				setCapturing(false)
				return
			}

			void (async () => {
				try {
					const captureMutate = captureAnchor.mutateAsync as unknown as (vars: {
						appointmentId: string
						latitude: number
						longitude: number
						accuracyMeters?: number
					}) => Promise<PresenceAnchorStatusResult & { captured?: boolean }>
					await captureMutate({
						appointmentId,
						latitude: verifiedLocation.latitude,
						longitude: verifiedLocation.longitude,
						accuracyMeters: verifiedLocation.accuracyMeters,
					})
					await anchorStatus.refetch()
				} catch (error) {
					const message = getOrpcMutationErrorMessage(
						error,
						"Could not set signing location. Please retry."
					)
					setCaptureError(
						message.includes("Verify your location")
							? `${message} Complete “Confirm anchor location” above first (location verification must succeed before we can save the anchor).`
							: message
					)
				} finally {
					setCapturing(false)
				}
			})()
		},
		[
			anchorStatus,
			appointmentId,
			captureAnchor,
			capturing,
			certificationSatisfied,
			enabled,
			verifiedLocation,
		]
	)

	React.useEffect(() => {
		if (
			!enabled ||
			!appointmentId ||
			!certificationSatisfied ||
			!locationVerified ||
			!verifiedLocation ||
			locationReady
		)
			return
		if (autoCaptureStartedRef.current) return
		autoCaptureStartedRef.current = true
		capture()
		// Only auto-capture once when location verification flips true — not on every mutation/query update.
	}, [
		appointmentId,
		capture,
		certificationSatisfied,
		enabled,
		locationReady,
		locationVerified,
		verifiedLocation,
	])

	React.useEffect(() => {
		setEditableAttestationText(attestationText)
	}, [attestationText])

	/** Mobile: set when the primary starts the certification → location chain. */
	const mobileChainStartedRef = React.useRef(false)
	React.useEffect(() => {
		if (!open) mobileChainStartedRef.current = false
	}, [open])
	React.useEffect(() => {
		if (!isMobile || !open || !ready || !mobileChainStartedRef.current) return
		// The chain finished: close, or carry on to the ENP seal, without a second tap.
		mobileChainStartedRef.current = false
		if (continueToEnpSeal) onContinueToEnpSeal()
		else onOpenChange(false)
	}, [continueToEnpSeal, isMobile, onContinueToEnpSeal, onOpenChange, open, ready])

	async function recordCertification() {
		if (
			!requireEnpAttestation ||
			!appointmentId ||
			!documentFileId ||
			!acknowledged ||
			!certificationRequired
		)
			return
		setCertificationError(null)
		try {
			await recordAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role: "enp",
				acknowledged: true,
				acknowledgmentText: editableAttestationText.trim() || undefined,
				signerCount,
			})
			setCertifiedLocally(true)
			await attestationsQ.refetch()
		} catch (error) {
			setCertificationError(
				getOrpcMutationErrorMessage(error, "Could not record your notarial certification.")
			)
		}
	}

	if (!enabled || !appointmentId) return null

	const locationChecks = locationReady ? (
		<div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
			<HugeiconsIcon icon={CheckmarkCircle02FreeIcons} className="size-4" />
			Signing location set
		</div>
	) : certificationSatisfied ? (
		<div className={cn("grid grid-cols-1 gap-3", dailyLivenessRequired && "sm:grid-cols-2")}>
			<DailyLivenessSessionGate
				onVerifiedChange={setLivenessVerified}
				compact
				title="Today's liveness"
				description="Once per day (Asia/Manila). Start it here on your first session; later sessions reuse the pass."
				className="bg-background h-full"
			/>
			<LobbyLocationBlocker
				appointmentId={appointmentId}
				role="enp"
				livenessVerified={livenessVerified}
				requiresPriorLiveness={dailyLivenessRequired}
				onVerifiedChange={setLocationVerified}
				compact
				title="Confirm anchor location"
				compactDescription={
					dailyLivenessRequired
						? "After today's liveness, we check VPN/proxy and GPS before saving this ENP anchor."
						: "We check VPN/proxy and GPS before saving this ENP anchor."
				}
				description={
					dailyLivenessRequired
						? "After today's liveness is complete, we check for VPN or proxy, then verify GPS before saving this ENP anchor."
						: "We check for VPN or proxy, then verify GPS before saving this ENP anchor."
				}
				awaitingLivenessMessage={
					dailyLivenessRequired
						? "Complete today's liveness above first. Location access will be requested after that."
						: "Allow location access so we can save this ENP anchor."
				}
				permissionPromptMessage="Allow location access so we can save this ENP anchor."
				geolocationTimeoutMs={60_000}
				onVerifiedLocationChange={setVerifiedLocation}
				className="bg-background h-full"
			/>
		</div>
	) : null

	if (isMobile) {
		// Mobile: one primary chains the certification, then the location check (which runs on its own
		// once the certification is saved). A failed save becomes "Try again" for the location only.
		const hasPlaceholders = ATTESTATION_PLACEHOLDER_PATTERN.test(attestationText)
		const primary: {
			label: string
			disabled: boolean
			loading: boolean
			hint: string | null
			onClick: () => void
		} = certificationLoading
			? {
					label: "Confirm location",
					disabled: true,
					loading: true,
					hint: null,
					onClick: () => {},
				}
			: certificationRequired
				? {
						label: "Confirm location",
						disabled: !acknowledged || previewQ.isPending || recordAttestation.isPending,
						loading: recordAttestation.isPending,
						hint: acknowledged
							? "Records your certification, then verifies your location."
							: "Tick the acknowledgment to continue.",
						onClick: () => {
							mobileChainStartedRef.current = true
							void recordCertification()
						},
					}
				: !locationReady
					? captureError
						? {
								label: "Try again",
								disabled: capturing,
								loading: capturing,
								hint: requireEnpAttestation
									? "Certification is already saved. Only the location check runs again."
									: null,
								onClick: () => {
									mobileChainStartedRef.current = true
									capture(true)
								},
							}
						: {
								label: capturing ? "Recording location…" : "Checking location…",
								disabled: true,
								loading: capturing,
								hint: capturing ? null : "Finish the location check above.",
								onClick: () => {},
							}
					: {
							label: continueToEnpSeal ? "Continue to ENP seal" : "Done",
							disabled: false,
							loading: false,
							hint: null,
							onClick: () => {
								if (continueToEnpSeal) onContinueToEnpSeal()
								else onOpenChange(false)
							},
						}

		return (
			<Sheet open={open} onOpenChange={onOpenChange} disablePointerDismissal={false}>
				<SheetContent
					side="bottom"
					className="max-h-[90dvh] gap-0 overflow-hidden rounded-t-2xl p-0 sm:max-w-none"
					style={mobileSheetStyle}
					data-testid="enp-location-sheet"
				>
					<SheetHeader className="shrink-0 border-b px-4 pt-4 pb-3">
						<div className="flex items-start gap-3 pr-10">
							<div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
								<HugeiconsIcon icon={MapPinFreeIcons} className="size-5" />
							</div>
							<div className="min-w-0 space-y-1">
								<SheetTitle className="text-lg font-semibold">Confirm signing location</SheetTitle>
								<SheetDescription className="text-xs leading-snug">
									Your signing location will be recorded for this session. Turn off any VPN and make
									sure your IP and GPS location are available.
								</SheetDescription>
							</div>
						</div>
					</SheetHeader>
					<div
						data-testid="enp-location-sheet-body"
						className="min-h-0 flex-1 touch-pan-y space-y-3 overflow-y-auto overscroll-contain px-4 py-3"
					>
						{certificationRequired ? (
							certificationLoading || previewQ.isPending ? (
								<div className="text-muted-foreground flex items-center gap-2 text-sm">
									<HugeiconsIcon icon={Loading01FreeIcons} className="size-4 animate-spin" />
									Loading notarial certification…
								</div>
							) : (
								<IenAttestationPrompt
									role="enp"
									notarizationType={
										(notarizationType ?? "acknowledgment") as NotarialAttestationActType
									}
									attestationText={attestationText}
									editable={hasPlaceholders}
									editableText={editableAttestationText}
									onEditableTextChange={setEditableAttestationText}
									acknowledged={acknowledged}
									onAcknowledgedChange={setAcknowledged}
									disabled={recordAttestation.isPending}
									compact
									expandText
								/>
							)
						) : requireEnpAttestation && attestationDocumentReady && sessionAttested ? (
							<div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
								<HugeiconsIcon icon={CheckmarkCircle02FreeIcons} className="size-4" />
								Notarial certification confirmed for this session
							</div>
						) : null}
						{certificationError ? (
							<p className="text-destructive text-sm" role="alert">
								{certificationError}
							</p>
						) : null}
						{locationChecks}
						{captureError ? (
							<p className="text-destructive text-sm" role="alert">
								{captureError}
							</p>
						) : null}
					</div>
					<SheetFooter className="shrink-0 gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
						<div className="flex gap-2">
							<Button
								type="button"
								variant="outline"
								className="h-12 flex-1 rounded-xl text-base"
								onClick={() => onOpenChange(false)}
							>
								Cancel
							</Button>
							<Button
								type="button"
								className="h-12 flex-[1.4] rounded-xl text-base font-semibold"
								disabled={primary.disabled}
								aria-busy={primary.loading || undefined}
								onClick={primary.onClick}
							>
								{primary.loading ? (
									<HugeiconsIcon icon={Loading01FreeIcons} className="mr-2 size-4 animate-spin" />
								) : null}
								{primary.label}
							</Button>
						</div>
						{primary.hint ? (
							<p className="text-muted-foreground text-right text-xs leading-snug">
								{primary.hint}
							</p>
						) : null}
					</SheetFooter>
				</SheetContent>
			</Sheet>
		)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className={cn(
					"max-h-[92vh] max-w-[min(100vw-1.5rem,58rem)] overflow-y-auto sm:max-w-[min(100vw-2rem,58rem)]",
					className
				)}
			>
				<DialogHeader className="space-y-1 text-left">
					<div className="flex items-start gap-3">
						<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
							<HugeiconsIcon icon={MapPinFreeIcons} className="size-5" />
						</div>
						<div className="min-w-0 space-y-1">
							<DialogTitle>Confirm signing location</DialogTitle>
							<DialogDescription>
								Your signing location will be recorded for this session. Turn off any VPN and make
								sure your IP and GPS location are available.
							</DialogDescription>
						</div>
					</div>
				</DialogHeader>
				<div className="space-y-3">
					{certificationRequired ? (
						<div className="space-y-2">
							{certificationLoading || previewQ.isPending ? (
								<div className="text-muted-foreground flex items-center gap-2 text-sm">
									<HugeiconsIcon icon={Loading01FreeIcons} className="size-4 animate-spin" />
									Loading notarial certification…
								</div>
							) : (
								<IenAttestationPrompt
									role="enp"
									notarizationType={
										(notarizationType ?? "acknowledgment") as NotarialAttestationActType
									}
									attestationText={attestationText}
									editable
									editableText={editableAttestationText}
									onEditableTextChange={setEditableAttestationText}
									acknowledged={acknowledged}
									onAcknowledgedChange={setAcknowledged}
									disabled={recordAttestation.isPending}
									compact
									expandText
								/>
							)}
							{certificationError ? (
								<p className="text-destructive text-sm" role="alert">
									{certificationError}
								</p>
							) : null}
							<Button
								type="button"
								size="sm"
								disabled={
									!acknowledged ||
									certificationLoading ||
									previewQ.isPending ||
									recordAttestation.isPending
								}
								onClick={() => void recordCertification()}
							>
								{recordAttestation.isPending ? (
									<HugeiconsIcon icon={Loading01FreeIcons} className="mr-2 size-4 animate-spin" />
								) : null}
								Confirm notarial certification
							</Button>
						</div>
					) : requireEnpAttestation && attestationDocumentReady && sessionAttested ? (
						<div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
							<HugeiconsIcon icon={CheckmarkCircle02FreeIcons} className="size-4" />
							Notarial certification confirmed for this session
						</div>
					) : null}

					{locationChecks}

					{capturing ? (
						<div className="text-muted-foreground flex items-center gap-2 text-sm">
							<HugeiconsIcon icon={Loading01FreeIcons} className="size-4 animate-spin" />
							Recording signing location...
						</div>
					) : null}

					{captureError ? (
						<div className="space-y-2">
							<p className="text-destructive text-sm" role="alert">
								{captureError}
							</p>
							<Button type="button" variant="outline" size="sm" onClick={() => capture(true)}>
								Retry signing location
							</Button>
						</div>
					) : null}
				</div>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button
						type="button"
						disabled={!ready || capturing || recordAttestation.isPending}
						onClick={() => {
							if (continueToEnpSeal) onContinueToEnpSeal()
							else onOpenChange(false)
						}}
					>
						{continueToEnpSeal ? "Continue to ENP seal" : "Done"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
