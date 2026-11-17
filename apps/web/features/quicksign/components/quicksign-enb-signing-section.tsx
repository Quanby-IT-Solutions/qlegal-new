"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	requiresNotarialAttestation,
	type AttestationPrincipalCapacity,
	type ListIenAttestationsResponse,
	type MeetingEnbSignatureRequest,
	type MeetingEnbSigningStatus,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	asAttestationTemplateList,
	asAttestationTemplateReadiness,
	useIenAttestationTemplateReadinessQuery,
	useIenAttestationTemplatesQuery,
	useListAppointmentIenAttestationsQuery,
	useRecordAppointmentIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useMeetingEnbSignatureRequestsQuery,
	useMeetingEnbSigningStatusQuery,
	useSignMeetingEnbEntryMutation,
	useStartMeetingEnbSigningMutation,
} from "@/features/appointments/api/meeting.hooks"
import { AttestationTemplateReadinessCard } from "@/features/appointments/components/attestation-templates/attestation-template-readiness-card"
import { EnbSigningModal } from "@/features/appointments/components/meeting/dialogs/enb-signing-modal"
import { NotarialAttestationDialog } from "@/features/appointments/components/meeting/dialogs/notarial-attestation-dialog"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import { findAttestationTemplate } from "@/features/appointments/lib/attestation-template-readiness"
import { buildEnbSignPageUrl } from "@/features/appointments/lib/enb-sign-page-url"
import {
	clientEnbSignedConfirmation,
	ENB_SIGN_ERROR_TOAST,
} from "@/features/appointments/lib/enb-signing-ux"
import { PRESIGNED_ENB_SIGN_BUTTON_LABEL } from "@/features/appointments/lib/labels"

import type { NotarizationType } from "../lib/fixtures"

interface QuicksignEnbSigningSectionProps {
	appointmentId: string
	documentFileId: string
	documentTitle: string
	notarizationType: NotarizationType
	signerEmail: string
	documentSigningComplete: boolean
	/** When true, hide per-signer QR panels and show only the single action button + status. */
	singleButton?: boolean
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

	return [...bySigner.entries()].map(([userId, rows]) => {
		const first = rows[0]!
		const signed = rows.every(r => r.status === "signed")
		const role = first.signerRole
		const label = first.signerName?.trim() || (role === "witness" ? "Witness" : "Principal")
		return {
			key: userId,
			label,
			role,
			signed,
			canHandoff: !signed,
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
	singleButton = false,
}: QuicksignEnbSigningSectionProps) {
	const [enbModalOpen, setEnbModalOpen] = React.useState(false)
	const [signingEnbRequestId, setSigningEnbRequestId] = React.useState<string | null>(null)
	const [enpAttestationOpen, setEnpAttestationOpen] = React.useState(false)
	const [enpAttestationAcknowledged, setEnpAttestationAcknowledged] = React.useState(false)
	const [isSubmittingEnpAttestation, setIsSubmittingEnpAttestation] = React.useState(false)
	const [principalCapacity, setPrincipalCapacity] =
		React.useState<AttestationPrincipalCapacity>("individual")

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
	const templatesQ = useIenAttestationTemplatesQuery({ enabled: documentSigningComplete })
	const templates = asAttestationTemplateList(templatesQ.data).templates

	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined
	const enbRequests = (enbRequestsQ.data as MeetingEnbSignatureRequest[] | undefined) ?? []
	const enbSigningStatus = enbSigningData?.status ?? "not_started"
	const enbSigningComplete = enbSigningStatus === "completed"
	const myEnbPending = enbSigningData?.myPending ?? []
	const ienLiveUsesDoconchainPrincipalSignature =
		enbSigningData?.ienLiveUsesDoconchainPrincipalSignature === true
	const assignedPrincipalCount = enbSigningData?.assignedPrincipalCount ?? 0
	const signerCount = assignedPrincipalCount > 1 ? ("multiple" as const) : ("individual" as const)
	const enbSignedPrincipalCount = enbSigningData?.enbSignedPrincipalCount ?? 0
	const documentSignedPrincipalCount = enbSigningData?.documentSignedPrincipalCount ?? 0
	const canStartEnbSigning = enbSigningData?.canStartEnbSigning ?? false
	const enbProgressTotal = Math.max(assignedPrincipalCount, 1)
	const enbSignUrl = React.useMemo(() => buildEnbSignPageUrl(appointmentId), [appointmentId])
	const participants = React.useMemo(() => groupEnbParticipants(enbRequests), [enbRequests])
	const hasWitnesses = participants.some(p => p.role === "witness")
	/** Hide principal ENB QR/link when IEN/REN live records DocOnChain signatures instead. */
	const showPrincipalEnbHandoff = !ienLiveUsesDoconchainPrincipalSignature
	const handoffParticipants = React.useMemo(
		() =>
			participants.filter(p => {
				if (!p.canHandoff) return false
				if (p.role === "principal" && !showPrincipalEnbHandoff) return false
				return true
			}),
		[participants, showPrincipalEnbHandoff]
	)
	const enbModalPending = ienLiveUsesDoconchainPrincipalSignature ? [] : myEnbPending
	const attestationRequired = requiresNotarialAttestation({
		kind: "quicksign",
		sessionMode: "in_person",
	})
	const attestations = attestationsQ.data as ListIenAttestationsResponse | undefined
	const templateReadinessKeys = React.useMemo(() => {
		const roles = hasWitnesses
			? (["enp", "principal", "witness"] as const)
			: (["enp", "principal"] as const)
		return roles.map(role => ({
			notarizationType,
			sessionMode: "in_person" as const,
			signingMode: attestations?.signingMode ?? ("live" as const),
			role,
			signerCount,
			principalCapacity,
		}))
	}, [attestations?.signingMode, hasWitnesses, notarizationType, principalCapacity, signerCount])
	const templateReadinessQ = useIenAttestationTemplateReadinessQuery(
		{ selected: templateReadinessKeys },
		{ enabled: documentSigningComplete }
	)
	const templateReadiness = asAttestationTemplateReadiness(templateReadinessQ.data)
	const enpTemplateMissing = templateReadiness?.ready === false
	const completeNotarizationDisabled =
		startEnbSigning.isPending ||
		(enbSigningStatus === "not_started" && !canStartEnbSigning) ||
		(enbSigningStatus === "not_started" && enpTemplateMissing)
	const enpAlreadyAttested = React.useMemo(() => {
		const rows = attestations?.attestations ?? []
		return rows.some(a => a.role === "enp")
	}, [attestations])
	const recordedEnpText = React.useMemo(() => {
		const rows = attestations?.attestations ?? []
		return rows.find(a => a.role === "enp")?.acknowledgmentText
	}, [attestations])

	const enpAttestationText = React.useMemo(() => {
		if (recordedEnpText?.trim()) return recordedEnpText
		const fromTemplate = findAttestationTemplate(templates, {
			notarizationType,
			role: "enp",
			sessionMode: "in_person",
			signingMode: attestations?.signingMode ?? "live",
			signerCount,
			principalCapacity,
		})?.content
		if (fromTemplate?.trim()) return fromTemplate
		const text = notarialAttestationTextFor({
			notarizationType,
			sessionMode: "in_person",
			role: "enp",
			signingMode: attestations?.signingMode ?? "live",
			signerCount,
			principalCapacity,
		})
		return text ?? "Please confirm the notarial certification before completing notarization."
	}, [
		assignedPrincipalCount,
		attestations?.signingMode,
		notarizationType,
		principalCapacity,
		recordedEnpText,
		signerCount,
		templates,
	])

	React.useEffect(() => {
		if (!documentSigningComplete) return undefined
		const off = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void enbSigningQ.refetch()
			void enbRequestsQ.refetch()
		})
		return () => off()
	}, [appointmentId, documentSigningComplete, enbRequestsQ, enbSigningQ])

	if (!documentSigningComplete) return null

	// IEN/REN live DocOnChain: pre-sign attestation + ENP seal auto-records the ENB. No separate book UI.
	// Pre-signed keeps the pad UI below (flag is false).
	if (ienLiveUsesDoconchainPrincipalSignature) return null

	async function runStartEnbSigning() {
		const wasAlreadyActive = enbSigningStatus === "active"
		const result = await startEnbSigning.mutateAsync()
		void enbRequestsQ.refetch()
		const usesDoconchainSignature = result.ienLiveUsesDoconchainPrincipalSignature === true
		if (result.status === "completed") {
			toast.success("ENB signing complete.")
		} else if (wasAlreadyActive) {
			toast.info(
				usesDoconchainSignature
					? "Notarial book is ready. Party Blockchain signatures are recorded automatically when you seal as ENP."
					: "Signing prompts emailed again to participants who finished their documents."
			)
		} else if (usesDoconchainSignature) {
			toast.success(
				"Notarization opened. Seal as ENP to finish — principal and witness Blockchain signatures are recorded on the notarial book automatically."
			)
		} else {
			toast.success(
				hasWitnesses
					? "Notarization started. Principals and witnesses who finished their documents can confirm the notarial book now."
					: `Notarization started. ${signerEmail || "The principal"} can scan the QR code below or use the email we sent.`
			)
		}
	}

	async function onCompleteNotarization() {
		if (enpTemplateMissing) return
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
					"Could not start ENB signing. At least one principal must finish signing the document first."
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
				signerCount,
				principalCapacity,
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
		signatureImageData: string | undefined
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
				toast.success(
					clientEnbSignedConfirmation({
						notarizationType,
						remainingPendingCount: 0,
						documentTitle,
					})
				)
			} else {
				toast.success(
					clientEnbSignedConfirmation({
						notarizationType,
						remainingPendingCount: result.status.pendingCount,
						documentTitle,
					})
				)
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, ENB_SIGN_ERROR_TOAST))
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
								) : enbSigningStatus === "active" && ienLiveUsesDoconchainPrincipalSignature ? (
									<>
										{enbSignedPrincipalCount}/{enbProgressTotal} principals on the book.
										{participants.length > 0 && participants.every(p => p.signed)
											? " Completing the notarial book…"
											: " The pre-sign acknowledgment is already recorded. Blockchain signatures are written to the notarial book automatically when you seal as ENP."}
									</>
								) : enbSigningStatus === "active" ? (
									<>
										ENB signing in progress ({enbSignedPrincipalCount}/{enbProgressTotal} principals
										signed).
										{hasWitnesses
											? " Anyone who finished their document can confirm the notarial book now."
											: " Principals can sign the electronic notarial book as they finish the document."}
									</>
								) : (
									<>
										After the first principal finishes the document, use{" "}
										<strong className="text-foreground">Complete notarization</strong> to open ENB
										signing.
									</>
								)}
							</p>
						</div>

						{enbSigningComplete ? (
							<p className="text-muted-foreground text-xs leading-relaxed">
								Notarial book is complete.
								{!participants.every(p => p.signed)
									? null
									: " If a document still needs your seal, use Sign as notary (ENP) on that card above."}
							</p>
						) : null}

						{/* Start ENB — only before signing is open */}
						{!enbSigningComplete && enbSigningStatus === "not_started" ? (
							<div className="space-y-2">
								<div>
									<p className="text-sm font-medium">Principal capacity</p>
									<p className="text-muted-foreground text-xs">
										Choose whether the principal signs personally or as a representative.
									</p>
								</div>
								<RadioGroup
									value={principalCapacity}
									onValueChange={value =>
										setPrincipalCapacity(value as AttestationPrincipalCapacity)
									}
									className="grid gap-2 sm:grid-cols-2"
								>
									<Label className="border-border bg-card flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-xs">
										<RadioGroupItem value="individual" />
										Individual capacity
									</Label>
									<Label className="border-border bg-card flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-xs">
										<RadioGroupItem value="representative" />
										Representative capacity
									</Label>
								</RadioGroup>
								{enpTemplateMissing ? (
									<AttestationTemplateReadinessCard
										compact
										readiness={templateReadiness}
										initialNotarizationType={notarizationType}
										initialRole="enp"
										initialSessionMode="in_person"
										initialSigningMode="live"
										initialSignerCount={signerCount}
										initialPrincipalCapacity={principalCapacity}
									/>
								) : null}
								<Button
									className="h-10 w-full"
									disabled={completeNotarizationDisabled}
									onClick={() => void onCompleteNotarization()}
									title={
										enpTemplateMissing
											? "Set attestation template before completing notarization"
											: canStartEnbSigning
												? undefined
												: "Waiting for at least one principal to finish signing the document"
									}
								>
									{startEnbSigning.isPending ? "Starting…" : "Complete notarization"}
								</Button>
							</div>
						) : null}

						{/* DocOnChain IEN: auto-record ENB when ENP seals — no party checkbox handoff */}
						{enbSigningStatus === "active" &&
						!enbSigningComplete &&
						ienLiveUsesDoconchainPrincipalSignature ? (
							<div className="space-y-2">
								{participants.map(p => (
									<p key={p.key} className="text-muted-foreground text-xs">
										<span className="text-foreground font-medium">
											{p.role === "witness" ? "Witness" : "Principal"}: {p.label}
										</span>
										{p.signed
											? " — recorded on notarial book"
											: " — waiting for ENP seal to record Blockchain signature on the book"}
									</p>
								))}
								<p className="text-muted-foreground text-xs leading-relaxed">
									Seal as ENP on the document above to finish. No separate notarial-book checkbox is
									sent to parties.
								</p>
							</div>
						) : null}

						{/* Non–DocOnChain ENB (REN / pad / QR) */}
						{enbSigningStatus === "active" &&
						!enbSigningComplete &&
						!ienLiveUsesDoconchainPrincipalSignature ? (
							<div className="space-y-2">
								{myEnbPending.length > 0 ? (
									<Button className="h-10 w-full" onClick={() => setEnbModalOpen(true)}>
										{PRESIGNED_ENB_SIGN_BUTTON_LABEL}
										{myEnbPending.length > 1 ? ` (${myEnbPending.length})` : ""}
									</Button>
								) : null}
								{!singleButton
									? participants.map(participant => {
											const showHandoff = participant.canHandoff && enbSignUrl
											return (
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
															{participant.role === "witness"
																? "Waiting for principals to sign the notarial book first."
																: "Waiting for this principal to finish signing the document."}
														</p>
													) : null}
													{showHandoff ? (
														<EnbPrincipalHandoffPanel
															signUrl={enbSignUrl}
															principalLabel={participant.label}
															qrLabel={`QR code for ${participant.label} to sign the notarial book`}
															compact
														/>
													) : null}
												</div>
											)
										})
									: null}
								{singleButton ? (
									<div className="space-y-2">
										{handoffParticipants.map(p => (
											<div key={p.key} className="bg-muted/20 space-y-2.5 rounded-lg border p-3">
												<p className="text-sm font-medium">
													{p.role === "witness" ? "Witness" : "Principal"}: {p.label}
												</p>
												{enbSignUrl ? (
													<EnbPrincipalHandoffPanel
														signUrl={enbSignUrl}
														principalLabel={p.label}
														qrLabel={`QR code for ${p.label} to sign the notarial book`}
														compact
													/>
												) : null}
											</div>
										))}
										{handoffParticipants.length === 0 && myEnbPending.length === 0 ? (
											<p className="text-muted-foreground text-xs leading-relaxed">
												Waiting for the next signer to finish the document before ENB signing can
												continue.
											</p>
										) : null}
									</div>
								) : null}
							</div>
						) : null}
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
				notarizationType={notarizationType}
				attestationText={enpAttestationText}
				documentName={documentTitle}
				acknowledged={enpAttestationAcknowledged}
				onAcknowledgedChange={setEnpAttestationAcknowledged}
				isSubmitting={isSubmittingEnpAttestation}
				confirmLabel="Complete notarization"
				description="After at least one principal has signed the document, confirm the legal statement below to open notarial book signing. Party Blockchain signatures are recorded on the book automatically when you seal as ENP."
				onConfirm={() => void onConfirmEnpAttestation()}
			/>

			{ienLiveUsesDoconchainPrincipalSignature ? null : (
				<EnbSigningModal
					open={enbModalOpen && enbModalPending.length > 0}
					onOpenChange={setEnbModalOpen}
					pending={enbModalPending}
					signingRequestId={signingEnbRequestId}
					attestationRequired={attestationRequired}
					notarizationType={notarizationType}
					sessionMode="in_person"
					useDoconchainPrincipalSignature={false}
					onSign={onSignEnbEntry}
				/>
			)}
		</>
	)
}
