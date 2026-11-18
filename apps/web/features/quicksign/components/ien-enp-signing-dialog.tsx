"use client"

import * as React from "react"

import type {
	ListIenAttestationsResponse,
	NotarialAttestationActType,
	SigningScope,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useListAppointmentIenAttestationsQuery,
	usePreviewAppointmentIenAttestationQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { IEN_ATTESTATION_TEXTS } from "@/features/appointments/lib/ien-attestation-texts"
import {
	QsignCeremonyDialog,
	type CeremonyBeforeSign,
	type QsignCeremonySigner,
} from "@/features/qsign-signing/components/qsign-signer-ceremony"

import { enpCertificationRequired } from "../lib/ien-enp-signing-steps"

export const IEN_ENP_SIGNING_STEPS = [
	"Accept the signing terms",
	"Tap your field and confirm the notarial certification there",
	"Sign each field (Sign next field moves you along)",
	"Complete signature to seal",
] as const

/**
 * IEN: the ENP's sign & seal ceremony in a full-size modal (the same ceremony the
 * parties use), with the notarial certification asked for at the field the ENP taps.
 *
 * The server refuses ENP ink on a meeting document until an `enp` attestation row exists
 * (ien-attestation.service assertUserAttestationBeforeMeetingSign), so the card records it
 * before the signature dialog opens. The ENP confirms once per opening, matching /ien-sign.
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
	onPoll?: () => void
	onCompleted?: () => void
}) {
	const meeting = scope.kind === "meeting" ? scope : null
	const appointmentId = meeting?.appointmentId ?? null
	const documentFileId = meeting?.documentFileObjectId ?? null
	const attestationsQ = useListAppointmentIenAttestationsQuery(appointmentId, documentFileId, {
		enabled: open && Boolean(meeting),
	})
	const previewQ = usePreviewAppointmentIenAttestationQuery(appointmentId, documentFileId, "enp", {
		enabled: open && Boolean(meeting),
	})
	const recordAttestation = useRecordAppointmentIenAttestationMutation()
	const [confirmedThisOpen, setConfirmedThisOpen] = React.useState(false)

	React.useEffect(() => {
		if (!open) setConfirmedThisOpen(false)
	}, [open])

	const attestations = attestationsQ.data as ListIenAttestationsResponse | undefined
	const required = enpCertificationRequired({
		meetingScope: Boolean(meeting),
		attestationRequired: attestations?.attestationRequired,
		confirmedThisOpen,
	})
	const attestationText =
		(previewQ.data as { content?: string } | undefined)?.content?.trim() ||
		IEN_ATTESTATION_TEXTS.enp

	const beforeSign: CeremonyBeforeSign | undefined = meeting
		? {
				required,
				title: "Notarial certification",
				render: ({ fieldLabel, onConfirmed, onCancel }) => (
					<EnpCertificationCard
						key={fieldLabel}
						fieldLabel={fieldLabel}
						notarizationType={notarizationType}
						attestationText={attestationText}
						loading={previewQ.isPending}
						pending={recordAttestation.isPending}
						onCancel={onCancel}
						onConfirm={async text => {
							await recordAttestation.mutateAsync({
								id: meeting.appointmentId,
								documentFileId: meeting.documentFileObjectId,
								role: "enp",
								acknowledged: true,
								acknowledgmentText: text.trim() || undefined,
							})
							setConfirmedThisOpen(true)
							void attestationsQ.refetch()
							onConfirmed()
						}}
					/>
				),
			}
		: undefined

	return (
		<QsignCeremonyDialog
			open={open}
			onOpenChange={onOpenChange}
			title="Sign & seal as notary (ENP)"
			description={documentTitle}
			headerExtra={<EnpSigningStepGuide />}
			scope={scope}
			signer={signer}
			fieldOwnerId={fieldOwnerId}
			otherSignersPending={otherSignersPending}
			onPoll={onPoll}
			onCompleted={onCompleted}
			beforeSign={beforeSign}
		/>
	)
}

function EnpSigningStepGuide() {
	return (
		<ol
			aria-label="How to sign as ENP"
			className="text-muted-foreground mt-1 hidden flex-wrap gap-x-4 gap-y-1 text-xs sm:flex"
		>
			{IEN_ENP_SIGNING_STEPS.map((step, index) => (
				<li key={step} className="flex items-center gap-1.5">
					<span className="bg-primary/10 text-primary flex size-5 items-center justify-center rounded-full text-[0.6875rem] font-semibold">
						{index + 1}
					</span>
					{step}
				</li>
			))}
		</ol>
	)
}

export function EnpCertificationCard({
	fieldLabel,
	notarizationType,
	attestationText,
	loading,
	pending,
	onCancel,
	onConfirm,
}: {
	fieldLabel: string
	notarizationType?: string | null
	attestationText: string
	loading: boolean
	pending: boolean
	onCancel: () => void
	onConfirm: (text: string) => Promise<void>
}) {
	const [acknowledged, setAcknowledged] = React.useState(false)
	const [draft, setDraft] = React.useState(attestationText)
	const [error, setError] = React.useState<string | null>(null)
	React.useEffect(() => {
		setDraft(attestationText)
	}, [attestationText])

	return (
		<div className="space-y-2.5">
			<div className="space-y-0.5">
				<p className="text-sm font-semibold">Confirm the notarial certification</p>
				<p className="text-muted-foreground text-xs">
					Before you sign <span className="text-foreground font-medium">{fieldLabel}</span>, read
					and confirm the certification for this document.
				</p>
			</div>
			{loading ? (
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
					disabled={pending}
					compact
					hideHeading
				/>
			)}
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
					disabled={pending}
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button
					type="button"
					size="sm"
					className="flex-[1.6]"
					disabled={!acknowledged || pending || loading}
					onClick={() => {
						setError(null)
						void onConfirm(draft).catch(e => {
							setError(
								getOrpcMutationErrorMessage(e, "Could not record the notarial certification.")
							)
						})
					}}
				>
					{pending ? <Spinner className="mr-2" /> : null}
					Confirm &amp; sign
				</Button>
			</div>
		</div>
	)
}
