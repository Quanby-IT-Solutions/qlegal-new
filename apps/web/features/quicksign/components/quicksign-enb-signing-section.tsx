"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	type ListIenAttestationsResponse,
	type MeetingEnbSigningStatus,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useListAppointmentIenAttestationsQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useMeetingEnbSigningStatusQuery,
	useSignMeetingEnbEntryMutation,
	useStartMeetingEnbSigningMutation,
} from "@/features/appointments/api/meeting.hooks"
import { EnbSigningModal } from "@/features/appointments/components/meeting/dialogs/enb-signing-modal"
import { NotarialAttestationDialog } from "@/features/appointments/components/meeting/dialogs/notarial-attestation-dialog"

import type { NotarizationType } from "../lib/fixtures"

interface QuicksignEnbSigningSectionProps {
	appointmentId: string
	documentFileId: string
	documentTitle: string
	notarizationType: NotarizationType
	signerEmail: string
	documentSigningComplete: boolean
}

export function QuicksignEnbSigningSection({
	appointmentId,
	documentFileId,
	documentTitle,
	notarizationType,
	signerEmail,
	documentSigningComplete,
}: QuicksignEnbSigningSectionProps) {
	const [copied, setCopied] = React.useState(false)
	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	const [enpAttestationOpen, setEnpAttestationOpen] = React.useState(false)
	const [enpAttestationAcknowledged, setEnpAttestationAcknowledged] = React.useState(false)
	const [isSubmittingEnpAttestation, setIsSubmittingEnpAttestation] = React.useState(false)

	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId, {
		enabled: documentSigningComplete,
	})
	const startEnbSigning = useStartMeetingEnbSigningMutation(appointmentId)
	const signEnbEntry = useSignMeetingEnbEntryMutation(appointmentId)
	const recordEnpAttestation = useRecordAppointmentIenAttestationMutation()
	const attestationsQ = useListAppointmentIenAttestationsQuery(appointmentId, documentFileId, {
		enabled: documentSigningComplete,
	})

	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbSigningStatus = enbSigningData?.status ?? "not_started"
	const enbSigningComplete = enbSigningStatus === "completed"
	const myEnbPending = enbSigningData?.myPending ?? []
	const enbSignedCount = enbSigningData?.signedCount ?? 0
	const enbTotalRequests = enbSigningData?.totalRequests ?? 0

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

	const principalEnbUrl = React.useMemo(() => {
		if (typeof window === "undefined") return ""
		return `${window.location.origin}/appointments/${appointmentId}/enb-sign`
	}, [appointmentId])

	React.useEffect(() => {
		if (!documentSigningComplete) return undefined
		const off = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			if (event.status === "active" && myEnbPending.length > 0) {
				setEnbModalOpen(true)
			}
		})
		return () => off()
	}, [appointmentId, documentSigningComplete, enbSigningQ, myEnbPending.length])

	if (!documentSigningComplete) return null

	async function runStartEnbSigning() {
		const wasAlreadyActive = enbSigningStatus === "active"
		const result = await startEnbSigning.mutateAsync()
		if (result.status === "completed") {
			toast.success("ENB signing complete.")
		} else if (wasAlreadyActive) {
			toast.info("Signing prompts emailed again to participants who have not signed yet.")
		} else {
			toast.success(
				`Notarization complete. We emailed ${signerEmail || "the principal"} a link to sign the notarial book.`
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

	function handleCopyPrincipalLink() {
		if (!principalEnbUrl) return
		navigator.clipboard.writeText(principalEnbUrl).then(() => {
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		})
	}

	return (
		<>
			<div className="flex items-start gap-3 rounded-lg border p-3" role="status">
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
					<div className="space-y-1">
						<p className="text-sm font-medium">Notarial book (ENB)</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{enbSigningComplete ? (
								<>
									The principal has signed the electronic notarial book entry. This act is recorded
									in your registry.
								</>
							) : enbSigningStatus === "active" ? (
								<>
									Waiting for{" "}
									<strong className="text-foreground">{signerEmail || "the principal"}</strong> to
									sign the notarial book ({enbSignedCount}/{enbTotalRequests} signed). An email with
									a direct signing link was sent — share the link below if they are on another
									device.
								</>
							) : (
								<>
									After the document is fully signed, use{" "}
									<strong className="text-foreground">Complete notarization</strong> to open ENB
									signing for the principal.
								</>
							)}
						</p>
					</div>

					{!enbSigningComplete ? (
						<Button
							className="w-full"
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

					{enbSigningStatus === "active" && !enbSigningComplete && principalEnbUrl ? (
						<div className="space-y-1.5">
							<Label className="text-xs">Principal ENB signing link</Label>
							<div className="flex gap-2">
								<Input readOnly value={principalEnbUrl} className="text-xs" />
								<Button size="sm" variant="outline" onClick={handleCopyPrincipalLink}>
									{copied ? "Copied!" : "Copy"}
								</Button>
							</div>
						</div>
					) : null}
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
