"use client"

import * as React from "react"

import type {
	AttestationSignerCount,
	ListIenAttestationsResponse,
	NotarialAttestationActType,
	PresenceStatusResult,
	SigningScope,
} from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useListAppointmentIenAttestationsQuery,
	usePreviewAppointmentIenAttestationQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import { usePresenceStatusQuery } from "@/features/appointments/api/session-presence.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IenPresenceGate } from "@/features/appointments/components/ien-presence-gate"
import { IEN_ATTESTATION_TEXTS } from "@/features/appointments/lib/ien-attestation-texts"
import {
	QsignCeremonyDialog,
	type CeremonyBeforeSign,
	type QsignCeremonySigner,
} from "@/features/qsign-signing/components/qsign-signer-ceremony"
import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "@/features/qsign-signing/lib/assent"

import {
	enpCertificationGuide,
	enpCertificationRequired,
	enpPresenceSatisfied,
	type EnpCertificationGuide,
} from "../lib/ien-enp-signing-steps"

/** The step guide; the certification line only while it is still owed this session. */
export function ienEnpSigningSteps(certification: EnpCertificationGuide): string[] {
	return [
		"Confirm your presence",
		certification === "owed"
			? "Tap your field: accept the terms and confirm the certification (once per session)"
			: certification === "confirmed"
				? "Tap your field: accept the signing terms (certification already confirmed this session)"
				: "Tap your field: accept the signing terms",
		"Sign your field (one signature fills your other fields)",
		"Complete signature to seal",
	]
}

/**
 * IEN: the ENP's sign & seal ceremony in a full-size modal (the same ceremony the parties use).
 *
 * 1. Presence: today's liveness + location (the parties' IenPresenceGate) before anything else.
 * 2. The first field the ENP taps pins one card to that field (a bottom sheet on phones) with the
 *    signing terms and the notarial certification together; Confirm & sign records both.
 * 3. The certification is once per IEN session: the server reports `viewerEnpSessionAttested`
 *    and accepts that certification for the session's other documents, so it is not asked again
 *    on another document, after closing the modal, or after a reload.
 */
export function IenEnpSigningDialog({
	open,
	onOpenChange,
	scope,
	signer,
	fieldOwnerId,
	otherSignersPending,
	documentTitle,
	notarizationType,
	attestationSignerCount = "individual",
	attestationDocument,
	onPoll,
	onCompleted,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	scope: SigningScope
	signer: QsignCeremonySigner
	fieldOwnerId: string
	otherSignersPending: boolean
	documentTitle: string
	notarizationType?: string | null
	/** The document's principals: the certification's "individual" or "multiple" text. */
	attestationSignerCount?: AttestationSignerCount
	/**
	 * The IEN appointment document behind a QuickSign-scope ceremony (pre-signed documents are
	 * sealed on their QuickSign copy). The certification is owed there just as on the meeting
	 * copy; the server refuses the seal without it.
	 */
	attestationDocument?: { appointmentId: string; documentFileObjectId: string } | null
	onPoll?: () => void
	onCompleted?: () => void
}) {
	const meeting = scope.kind === "meeting" ? scope : null
	const certificationDocument = meeting ?? attestationDocument ?? null
	const appointmentId = certificationDocument?.appointmentId ?? null
	const documentFileId = certificationDocument?.documentFileObjectId ?? null
	const attestationsQ = useListAppointmentIenAttestationsQuery(appointmentId, documentFileId, {
		enabled: open && Boolean(certificationDocument),
	})
	const attestationsListed = attestationsQ.data as ListIenAttestationsResponse | undefined
	const previewQ = usePreviewAppointmentIenAttestationQuery(appointmentId, documentFileId, "enp", {
		enabled:
			open && Boolean(certificationDocument) && attestationsListed?.attestationRequired !== false,
		signerCount: attestationSignerCount,
	})
	const presenceQ = usePresenceStatusQuery(appointmentId ?? undefined, {
		enabled: open && Boolean(meeting),
	})
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	// Set right after recording, before the list refetch lands.
	const [certifiedLocally, setCertifiedLocally] = React.useState(false)
	const [presencePassed, setPresencePassed] = React.useState(false)
	const [confirmExit, setConfirmExit] = React.useState(false)
	const completedRef = React.useRef(false)

	React.useEffect(() => {
		if (open) completedRef.current = false
	}, [open])

	const attestations = attestationsListed
	const sessionAttested =
		certifiedLocally ||
		attestations?.viewerEnpSessionAttested === true ||
		Boolean(attestations?.attestations.some(a => a.role === "enp" && a.userId === signer.id))
	const certificationRequired = enpCertificationRequired({
		ienDocument: Boolean(certificationDocument),
		attestationRequired: attestations?.attestationRequired,
		sessionAttested,
	})
	const certificationLoading = Boolean(certificationDocument) && attestationsQ.isPending
	const certificationGuide = enpCertificationGuide({
		ienDocument: Boolean(certificationDocument),
		attestationRequired: attestations?.attestationRequired,
		sessionAttested,
		loading: certificationLoading,
	})
	const attestationText =
		(previewQ.data as { content?: string } | undefined)?.content?.trim() ||
		IEN_ATTESTATION_TEXTS.enp

	const presence = presenceQ.data as PresenceStatusResult | undefined
	const presenceOk = !meeting || presencePassed || enpPresenceSatisfied(presence)
	// Poll while the gate is up so a capture finished on the gate flips it.
	const { refetch: refetchPresence } = presenceQ
	React.useEffect(() => {
		if (!open || presenceOk || !meeting) return
		const timer = window.setInterval(() => void refetchPresence(), 4000)
		return () => window.clearInterval(timer)
	}, [meeting, open, presenceOk, refetchPresence])

	const presenceBody = !meeting ? null : presenceQ.isPending ? (
		<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
			<Spinner />
			Checking your presence…
		</div>
	) : !presenceOk ? (
		<IenPresenceGate
			appointmentId={meeting.appointmentId}
			role="enp"
			returnPath="/ien-session"
			onGateOpen={() => {
				setPresencePassed(true)
				void refetchPresence()
			}}
			onBack={() => onOpenChange(false)}
		/>
	) : null

	const beforeSign: CeremonyBeforeSign = {
		required: certificationRequired,
		includeAssent: true,
		title: "Signing terms and notarial certification",
		render: ({ fieldLabel, needsAssent, acceptAssent, onConfirmed, onCancel }) => (
			<EnpCertificationCard
				key={fieldLabel}
				fieldLabel={fieldLabel}
				needsAssent={needsAssent}
				needsCertification={certificationRequired}
				notarizationType={notarizationType}
				attestationText={attestationText}
				loading={certificationLoading || (certificationRequired && previewQ.isPending)}
				pending={recordAttestation.isPending}
				onCancel={onCancel}
				onConfirm={async text => {
					if (needsAssent) await acceptAssent()
					if (certificationRequired && certificationDocument) {
						await recordAttestation.mutateAsync({
							id: certificationDocument.appointmentId,
							documentFileId: certificationDocument.documentFileObjectId,
							role: "enp",
							acknowledged: true,
							acknowledgmentText: text.trim() || undefined,
							signerCount: attestationSignerCount,
						})
						setCertifiedLocally(true)
						void attestationsQ.refetch()
					}
					onConfirmed()
				}}
			/>
		),
	}

	return (
		<>
			<QsignCeremonyDialog
				open={open}
				onOpenChange={next => {
					if (next || completedRef.current || !presenceOk) {
						onOpenChange(next)
						return
					}
					// Leaving mid-ceremony: confirm first (signed fields stay saved).
					setConfirmExit(true)
				}}
				title="Sign & seal as notary (ENP)"
				description={documentTitle}
				headerExtra={
					<EnpSigningStepGuide presenceDone={presenceOk} certification={certificationGuide} />
				}
				body={presenceBody}
				scope={scope}
				signer={signer}
				fieldOwnerId={fieldOwnerId}
				otherSignersPending={otherSignersPending}
				onPoll={onPoll}
				onCompleted={() => {
					completedRef.current = true
					onCompleted?.()
				}}
				beforeSign={beforeSign}
			/>
			<AlertDialog open={confirmExit} onOpenChange={setConfirmExit}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Leave notary signing?</AlertDialogTitle>
						<AlertDialogDescription>
							The document is not sealed yet. Fields you already signed stay saved; come back with
							Sign as notary (ENP) to finish.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep signing</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								setConfirmExit(false)
								onOpenChange(false)
							}}
						>
							Leave
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}

function EnpSigningStepGuide({
	presenceDone,
	certification,
}: {
	presenceDone: boolean
	certification: EnpCertificationGuide
}) {
	return (
		<ol
			aria-label="How to sign as ENP"
			className="text-muted-foreground mt-1 hidden flex-wrap gap-x-4 gap-y-1 text-xs sm:flex"
		>
			{ienEnpSigningSteps(certification).map((step, index) => (
				<li
					key={step}
					aria-current={(presenceDone ? index === 1 : index === 0) ? "step" : undefined}
					className="flex items-center gap-1.5"
				>
					<span className="bg-primary/10 text-primary flex size-5 items-center justify-center rounded-full text-[0.6875rem] font-semibold">
						{index === 0 && presenceDone ? "✓" : index + 1}
					</span>
					{step}
				</li>
			))}
		</ol>
	)
}

/**
 * One card at the tapped field: the signing terms (first time) and the notarial certification
 * (once per session), then Confirm & sign. The statement keeps its editable blanks.
 */
export function EnpCertificationCard({
	fieldLabel,
	needsAssent = false,
	needsCertification = true,
	notarizationType,
	attestationText,
	loading,
	pending,
	onCancel,
	onConfirm,
}: {
	fieldLabel: string
	needsAssent?: boolean
	needsCertification?: boolean
	notarizationType?: string | null
	attestationText: string
	loading: boolean
	pending: boolean
	onCancel: () => void
	onConfirm: (text: string) => Promise<void>
}) {
	const [assented, setAssented] = React.useState(false)
	const [acknowledged, setAcknowledged] = React.useState(false)
	const [draft, setDraft] = React.useState(attestationText)
	const [error, setError] = React.useState<string | null>(null)
	const [submitting, setSubmitting] = React.useState(false)
	React.useEffect(() => {
		setDraft(attestationText)
	}, [attestationText])

	const busy = pending || submitting
	const ready =
		(!needsAssent || assented) && (!needsCertification || acknowledged) && !loading && !busy

	return (
		<div className="space-y-2.5">
			<div className="space-y-0.5">
				<p className="text-sm font-semibold">
					{needsCertification ? "Before you sign as notary" : "Accept the signing terms"}
				</p>
				<p className="text-muted-foreground text-xs">
					Field: <span className="text-foreground font-medium">{fieldLabel}</span>
					{needsCertification
						? ". You confirm the notarial certification once for this session."
						: null}
				</p>
			</div>
			{needsAssent ? (
				<label className="flex items-start gap-2 rounded-lg border p-2.5 text-xs leading-snug">
					<input
						type="checkbox"
						className="mt-0.5 size-4 shrink-0"
						checked={assented}
						disabled={busy}
						onChange={event => setAssented(event.target.checked)}
					/>
					<span>
						{QSIGN_ASSENT_WORDING}
						<span className="text-muted-foreground block pt-0.5">
							Assent version {QSIGN_ASSENT_VERSION_ID}
						</span>
					</span>
				</label>
			) : null}
			{needsCertification ? (
				loading ? (
					<div className="text-muted-foreground flex items-center gap-2 py-3 text-xs">
						<Spinner />
						Loading the certification…
					</div>
				) : (
					<IenAttestationPrompt
						role="enp"
						notarizationType={(notarizationType ?? "acknowledgment") as NotarialAttestationActType}
						attestationText={attestationText}
						editable
						editableText={draft}
						onEditableTextChange={setDraft}
						acknowledged={acknowledged}
						onAcknowledgedChange={setAcknowledged}
						disabled={busy}
						compact
						hideHeading
					/>
				)
			) : null}
			{error ? (
				<p className="text-destructive text-xs" role="alert">
					{error}
				</p>
			) : null}
			<div className="flex gap-2">
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="flex-1"
					disabled={busy}
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button
					type="button"
					size="sm"
					className="flex-[1.6]"
					disabled={!ready}
					onClick={() => {
						setError(null)
						setSubmitting(true)
						void onConfirm(draft)
							.catch(e => {
								setError(getOrpcMutationErrorMessage(e, "Could not record your confirmation."))
							})
							.finally(() => setSubmitting(false))
					}}
				>
					{busy ? <Spinner className="mr-2" /> : null}
					Confirm &amp; sign
				</Button>
			</div>
		</div>
	)
}
