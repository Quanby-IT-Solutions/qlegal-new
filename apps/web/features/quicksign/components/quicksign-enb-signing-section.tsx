"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	type ListIenAttestationsResponse,
	type MeetingEnbSignatureRequest,
	type MeetingEnbSigningStatus,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useListAppointmentIenAttestationsQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useMeetingEnbSignatureRequestsQuery,
	useMeetingEnbSigningStatusQuery,
	useSignMeetingEnbEntryMutation,
	useStartMeetingEnbSigningMutation,
} from "@/features/appointments/api/meeting.hooks"
import { EnbSigningModal } from "@/features/appointments/components/meeting/dialogs/enb-signing-modal"
import { NotarialAttestationDialog } from "@/features/appointments/components/meeting/dialogs/notarial-attestation-dialog"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import { buildEnbSignPageUrl } from "@/features/appointments/lib/enb-sign-page-url"

import type { NotarizationType } from "../lib/fixtures"

interface QuicksignEnbSigningSectionProps {
	appointmentId: string
	documentFileId: string
	documentTitle: string
	notarizationType: NotarizationType
	signerEmail: string
	documentSigningComplete: boolean
}

interface EnbParticipantRow {
	key: string
	label: string
	role: "principal" | "witness"
	signed: boolean
	canHandoff: boolean
}

function groupEnbParticipants(requests: MeetingEnbSignatureRequest[]): EnbParticipantRow[] {
	const bySigner = new Map<string, MeetingEnbSignatureRequest[]>()
	for (const row of requests) {
		const list = bySigner.get(row.signerUserId) ?? []
		list.push(row)
		bySigner.set(row.signerUserId, list)
	}

	const principalComplete = requests
		.filter(r => r.signerRole === "principal")
		.every(r => r.status === "signed")

	return [...bySigner.entries()].map(([userId, rows]) => {
		const first = rows[0]!
		const signed = rows.every(r => r.status === "signed")
		const role = first.signerRole
		const label = first.signerName?.trim() || (role === "witness" ? "Witness" : "Principal")
		const canHandoff =
			!signed && (role === "principal" || (role === "witness" && principalComplete))
		return {
			key: userId,
			label,
			role,
			signed,
			canHandoff,
		}
	})
}

export function QuicksignEnbSigningSection({
	appointmentId,
	documentFileId,
	documentTitle,
	notarizationType,
	signerEmail,
	documentSigningComplete,
}: QuicksignEnbSigningSectionProps) {
	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	const [enpAttestationOpen, setEnpAttestationOpen] = React.useState(false)
	const [enpAttestationAcknowledged, setEnpAttestationAcknowledged] = React.useState(false)
	const [isSubmittingEnpAttestation, setIsSubmittingEnpAttestation] = React.useState(false)

	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		enabled: documentSigningComplete,
	})
	const enbRequestsQ = useMeetingEnbSignatureRequestsQuery(appointmentId, {
		enabled: documentSigningComplete,
	})
	const startEnbSigning = useStartMeetingEnbSigningMutation(appointmentId)
	const signEnbEntry = useSignMeetingEnbEntryMutation(appointmentId)
	const recordEnpAttestation = useRecordAppointmentIenAttestationMutation()
	const attestationsQ = useListAppointmentIenAttestationsQuery(appointmentId, documentFileId, {
		enabled: documentSigningComplete,
	})

	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbRequests = (enbRequestsQ.data as MeetingEnbSignatureRequest[] | undefined) ?? []
	const enbSigningStatus = enbSigningData?.status ?? "not_started"
	const enbSigningComplete = enbSigningStatus === "completed"
	const myEnbPending = enbSigningData?.myPending ?? []
	const enbSignedCount = enbSigningData?.signedCount ?? 0
	const enbTotalRequests = enbSigningData?.totalRequests ?? 0
	const enbSignUrl = React.useMemo(() => buildEnbSignPageUrl(appointmentId), [appointmentId])
	const participants = React.useMemo(() => groupEnbParticipants(enbRequests), [enbRequests])
	const hasWitnesses = participants.some(p => p.role === "witness")

	const attestationRequired = requiresNotarialAttestation({
		kind: "quicksign",
		sessionMode: "in_person",
	})
	const attestations = attestationsQ.data as ListIenAttestationsResponse | undefined
	const enpAlreadyAttested = React.useMemo(() => {
		const rows = attestations?.attestations ?? []
		return rows.some(a => a.role === "enp")
	}, [attestations])

	const enpAttestationText = React.useMemo(() => {
		const text = notarialAttestationTextFor({
			notarizationType,
			sessionMode: "in_person",
			role: "enp",
			signingMode: attestations?.signingMode ?? "live",
		})
		return text ?? "Please confirm the notarial certification before completing notarization."
	}, [attestations?.signingMode, notarizationType])

	React.useEffect(() => {
		if (!documentSigningComplete) return undefined
		const off = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			void enbRequestsQ.refetch()
			if (event.status === "active" && myEnbPending.length > 0) {
				setEnbModalOpen(true)
			}
		})
		return () => off()
	}, [appointmentId, documentSigningComplete, enbRequestsQ, enbSigningQ, myEnbPending.length])

	if (!documentSigningComplete) return null

	async function runStartEnbSigning() {
		const wasAlreadyActive = enbSigningStatus === "active"
		const result = await startEnbSigning.mutateAsync()
		void enbRequestsQ.refetch()
		if (result.status === "completed") {
			toast.success("ENB signing complete.")
		} else if (wasAlreadyActive) {
			toast.info("Signing prompts emailed again to participants whose turn it is.")
		} else {
			toast.success(
				hasWitnesses
					? `Notarization started. ${signerEmail || "The principal"} signs the notarial book first, then witnesses.`
					: `Notarization started. ${signerEmail || "The principal"} can scan the QR code below or use the email we sent.`
			)
		}
	}

	async function onCompleteNotarization() {
		if (attestationRequired && enbSigningStatus === "not_started" && !enpAlreadyAttested) {
			setEnpAttestationAcknowledged(false)
			setEnpAttestationOpen(true)
			return
		}

		try {
			await runStartEnbSigning()
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(
					e,
					"Could not start ENB signing. Ensure the document is fully notarized."
				)
			)
		}
	}

	async function onConfirmEnpAttestation() {
		if (!enpAttestationAcknowledged) return
		setIsSubmittingEnpAttestation(true)
		try {
			await recordEnpAttestation.mutateAsync({
				id: appointmentId,
				documentFileId,
				role: "enp",
				acknowledged: true,
			})
			setEnpAttestationOpen(false)
			setEnpAttestationAcknowledged(false)
			await runStartEnbSigning()
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not record your acknowledgment."))
		} finally {
			setIsSubmittingEnpAttestation(false)
		}
	}

	async function onSignEnbEntry(
		requestId: string,
		acknowledgment: string,
		signatureImageData: string
	) {
		setSigningEnbRequestId(requestId)
		try {
			const result = await signEnbEntry.mutateAsync({
				requestId,
				signatureAcknowledgment: acknowledgment,
				signatureImageData,
			})
			void enbRequestsQ.refetch()
			if (result.status.pendingCount === 0) {
				setEnbModalOpen(false)
				toast.success("All notarial book entries are signed.")
			} else {
				toast.success("Entry signed.")
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not sign the ENB entry."))
		} finally {
			setSigningEnbRequestId(null)
		}
	}

	return (
		<>
			<div className="rounded-lg border p-3" role="status">
				<div className="flex items-start gap-2.5">
					<HugeiconsIcon
						icon={enbSigningComplete ? CheckmarkCircle02Icon : Loading03Icon}
						strokeWidth={2}
						className={
							enbSigningComplete
								? "text-primary mt-0.5 size-5 shrink-0"
								: "text-muted-foreground mt-0.5 size-5 shrink-0"
						}
						aria-hidden
					/>
					<div className="min-w-0 flex-1 space-y-3">
						<div>
							<p className="text-sm font-medium">Notarial book (ENB)</p>
							<p className="text-muted-foreground text-xs leading-relaxed">
								{enbSigningComplete ? (
									<>All required notarial book signatures are recorded for this act.</>
								) : enbSigningStatus === "active" ? (
									<>
										ENB signing in progress ({enbSignedCount}/{enbTotalRequests} signed).
										{hasWitnesses
											? " Principal first, then witnesses."
											: " Principal signs the electronic notarial book entry."}
									</>
								) : (
									<>
										Use <strong className="text-foreground">Complete notarization</strong> to open
										ENB signing for the principal{hasWitnesses ? " and witnesses" : ""}.
									</>
								)}
							</p>
						</div>

						{!enbSigningComplete ? (
							<Button
								className="h-10 w-full"
								disabled={startEnbSigning.isPending}
								onClick={() => void onCompleteNotarization()}
							>
								{startEnbSigning.isPending
									? "Starting…"
									: enbSigningStatus === "active"
										? `ENB signing (${enbSignedCount}/${enbTotalRequests})`
										: "Complete notarization"}
							</Button>
						) : null}

						{enbSigningStatus === "active" && !enbSigningComplete
							? participants.map(participant => (
									<div
										key={participant.key}
										className="bg-muted/20 space-y-2.5 rounded-lg border p-3"
									>
										<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
											<p className="text-sm font-medium">
												{participant.role === "witness" ? "Witness" : "Principal"}:{" "}
												{participant.label}
											</p>
											{participant.signed ? (
												<span className="text-primary text-xs font-medium">Signed</span>
											) : null}
										</div>
										{!participant.signed && !participant.canHandoff ? (
											<p className="text-muted-foreground text-xs leading-relaxed">
												Waiting for the principal to sign the notarial book first.
											</p>
										) : null}
										{participant.canHandoff && enbSignUrl ? (
											<EnbPrincipalHandoffPanel
												signUrl={enbSignUrl}
												principalLabel={participant.label}
												qrLabel={`QR code for ${participant.label} to sign the notarial book`}
												compact
											/>
										) : null}
									</div>
								))
							: null}
					</div>
				</div>
			</div>

			<NotarialAttestationDialog
				open={enpAttestationOpen}
				onOpenChange={open => {
					if (!open && !isSubmittingEnpAttestation) {
						setEnpAttestationOpen(false)
						setEnpAttestationAcknowledged(false)
					}
				}}
				role="enp"
				attestationText={enpAttestationText}
				documentName={documentTitle}
				acknowledged={enpAttestationAcknowledged}
				onAcknowledgedChange={setEnpAttestationAcknowledged}
				isSubmitting={isSubmittingEnpAttestation}
				confirmLabel="Complete notarization"
				description="Before completing notarization and opening ENB signing, read and confirm the legal statement below."
				onConfirm={() => void onConfirmEnpAttestation()}
			/>

			<EnbSigningModal
				open={enbModalOpen && myEnbPending.length > 0}
				onOpenChange={setEnbModalOpen}
				pending={myEnbPending}
				signingRequestId={signingEnbRequestId}
				attestationRequired={attestationRequired}
				notarizationType={notarizationType}
				sessionMode="in_person"
				onSign={onSignEnbEntry}
			/>
		</>
	)
}
