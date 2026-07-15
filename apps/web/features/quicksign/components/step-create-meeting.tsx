"use client"

import * as React from "react"
import type { Route } from "next"
import { CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"

import {
	notarialAttestationTextFor,
	type DocumentReviewQuicksignQueue,
	type ListIenAttestationsResponse,
	type ListMeetingDocumentSignersResult,
	type QuicksignProject,
	type SigningMode,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useListQuicksignIenAttestationsQuery,
	useRecordQuicksignIenAttestationMutation,
} from "@/features/appointments/api/ien-attestation.hooks"
import {
	useListMeetingDocumentSignersQuery,
	useMeetingSigningUpdatedSync,
} from "@/features/appointments/api/meeting.hooks"
import { useIenEnpSignCompletion } from "@/features/appointments/api/use-ien-enp-sign-completion"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { SignConfirmDialog } from "@/features/appointments/components/meeting/dialogs/sign-confirm-dialog"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import { useQuicksignProjectQuery } from "@/features/quicksign/api/quicksign.hooks"

import {
	NOTARIZATION_TYPE_OPTIONS,
	SESSION_MODE_OPTIONS,
	type MeetingPayload,
	type NotarizationType,
	type QuickSignSessionMode,
} from "../lib/fixtures"
import { QuicksignEnbSigningSection } from "./quicksign-enb-signing-section"
import { QuicksignNotarizedPdfActions } from "./quicksign-notarized-pdf-actions"
import { ReviewQueueSignedDocuments } from "./review-queue-signed-documents"

interface PrincipalSignerStatus {
	email: string
	name: string
	hasSigned: boolean
	signedAt: string | null
}

interface StepCreateMeetingProps {
	meeting: MeetingPayload
	isLoading: boolean
	error: string | null
	meetingCreated: boolean
	clientJoinLink: string
	enpJoinLink: string
	signDocumentUrl: string
	enpSignDocumentUrl: string
	principalSignerStatus: PrincipalSignerStatus | null
	quicksignProjectId: string | null
	appointmentId: string | null
	documentFileId: string | null
	documentTitle: string
	signingComplete: boolean
	registrySynced: boolean
	signerEmail: string
	projectRef: string
	onUpdate: (m: Partial<MeetingPayload>) => void
	onSubmit: () => void
	onStartAnother: () => void
	onBack: () => void
	ienFromReview?: boolean
	reviewQueue?: DocumentReviewQuicksignQueue | null
	onContinueReviewQueue?: () => void
	isAdvancingReview?: boolean
	notarizationType?: NotarizationType
	onNotarizationTypeChange?: (notarizationType: NotarizationType) => void
	signingMode?: SigningMode
	sessionMode?: QuickSignSessionMode
	onSessionModeChange?: (sessionMode: QuickSignSessionMode) => void
}

function ReviewQueueBadge({ reviewQueue }: { reviewQueue: DocumentReviewQuicksignQueue }) {
	if (reviewQueue.totalDocuments <= 1) return null
	return (
		<Badge variant="outline" className="mt-2 text-xs font-normal">
			Document {reviewQueue.currentIndex} of {reviewQueue.totalDocuments}
		</Badge>
	)
}

function formatSignedAt(iso: string | null): string | null {
	if (!iso) return null
	try {
		return new Date(iso).toLocaleString(undefined, {
			dateStyle: "medium",
			timeStyle: "short",
		})
	} catch {
		return null
	}
}

export function StepCreateMeeting({
	meeting,
	isLoading,
	error,
	meetingCreated,
	clientJoinLink,
	enpJoinLink,
	signDocumentUrl,
	enpSignDocumentUrl,
	principalSignerStatus,
	quicksignProjectId,
	appointmentId,
	documentFileId,
	documentTitle,
	signingComplete: signingCompleteInitial,
	registrySynced: registrySyncedInitial,
	signerEmail,
	projectRef,
	onUpdate,
	onSubmit,
	onStartAnother,
	onBack,
	ienFromReview = false,
	reviewQueue = null,
	onContinueReviewQueue,
	isAdvancingReview = false,
	notarizationType = "acknowledgment",
	onNotarizationTypeChange,
	signingMode = "live",
	sessionMode = "in_person",
	onSessionModeChange,
}: StepCreateMeetingProps) {
	const [copied, setCopied] = React.useState<"client" | "sign" | null>(null)
	const [enpAcknowledged, setEnpAcknowledged] = React.useState(false)
	const [attestError, setAttestError] = React.useState<string | null>(null)

	// In-person QuickSign is an IEN act: the ENP must record their notarial certification
	// before signing links are sent. This applies to any in-person session, not only the
	// ones bootstrapped from a document-review approval.
	const requiresEnpAttestation = sessionMode === "in_person"

	const projectQuery = useQuicksignProjectQuery(quicksignProjectId, {
		enabled: Boolean(quicksignProjectId),
	})
	const project = projectQuery.data as QuicksignProject | undefined
	const effectiveMeetingCreated = meetingCreated || Boolean(project?.appointmentId)
	const effectiveAppointmentId = appointmentId ?? project?.appointmentId ?? null
	const effectiveDocumentFileId = documentFileId ?? project?.documentFileId ?? null

	const ienAttestationsQ = useListQuicksignIenAttestationsQuery(quicksignProjectId, {
		enabled: requiresEnpAttestation && Boolean(quicksignProjectId) && !effectiveMeetingCreated,
	})
	const recordEnpAttestation = useRecordQuicksignIenAttestationMutation()
	const enpAlreadyAttested = React.useMemo(() => {
		const rows =
			(ienAttestationsQ.data as ListIenAttestationsResponse | undefined)?.attestations ?? []
		return rows.some(a => a.role === "enp")
	}, [ienAttestationsQ.data])
	const enpAttestationReady = !requiresEnpAttestation || enpAlreadyAttested || enpAcknowledged

	const enpAttestationText = React.useMemo(
		() =>
			notarialAttestationTextFor({
				notarizationType,
				sessionMode: "in_person",
				role: "enp",
				signingMode,
			}) ?? "",
		[notarizationType, signingMode]
	)

	async function handleSendForSigning() {
		if (!enpAttestationReady) return
		setAttestError(null)
		if (requiresEnpAttestation && quicksignProjectId && !enpAlreadyAttested) {
			try {
				await recordEnpAttestation.mutateAsync({
					id: quicksignProjectId,
					role: "enp",
					acknowledged: true,
					notarizationType,
				})
			} catch (e) {
				setAttestError(getOrpcMutationErrorMessage(e))
				return
			}
		}
		onSubmit()
	}

	const isPreSigned = signingMode === "pre_signed"
	const presignedPlotComplete = Boolean(project?.plotCompletedAt)
	const presignedServesOriginalPdf = isPreSigned && !presignedPlotComplete

	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		effectiveMeetingCreated ? (effectiveAppointmentId ?? undefined) : undefined,
		effectiveMeetingCreated ? (effectiveDocumentFileId ?? undefined) : undefined,
		{ pollWhileSigning: true }
	)
	const enpSignCompletion = useIenEnpSignCompletion(effectiveAppointmentId, effectiveDocumentFileId)

	useMeetingSigningUpdatedSync(
		effectiveMeetingCreated ? (effectiveAppointmentId ?? undefined) : undefined,
		effectiveMeetingCreated ? (effectiveDocumentFileId ?? undefined) : undefined,
		{
			enabled: effectiveMeetingCreated,
			onUpdated: () => {
				if (quicksignProjectId) void projectQuery.refetch()
			},
		}
	)
	const appointmentQ = useAppointmentQuery(
		effectiveMeetingCreated ? (effectiveAppointmentId ?? undefined) : undefined
	)
	const meetingSigners = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined

	const allSignersSigned =
		meetingSigners?.completed === true ||
		(meetingSigners !== undefined &&
			meetingSigners.totalCount > 0 &&
			meetingSigners.signedCount === meetingSigners.totalCount)
	const registrySynced = project?.registrySynced ?? registrySyncedInitial
	const isIenSession =
		ienFromReview || sessionMode === "in_person" || appointmentQ.data?.sessionMode === "in_person"

	const enpSignerRow = meetingSigners?.signers.find(s => s.role === "notary")
	const principalSignerRow = meetingSigners?.signers.find(s => s.role === "principal")
	const sessionStartedAtMs = React.useMemo(() => {
		const apt = (appointmentQ.data ?? {}) as Record<string, unknown>
		const raw =
			typeof apt.confirmedAt === "string"
				? apt.confirmedAt
				: typeof apt.createdAt === "string"
					? apt.createdAt
					: null
		if (!raw) return null
		const ms = new Date(raw).getTime()
		return Number.isNaN(ms) ? null : ms
	}, [appointmentQ.data])
	const enpSignedAtMs = enpSignerRow?.signedAt ? new Date(enpSignerRow.signedAt).getTime() : null
	const enpSignedDuringSession =
		sessionStartedAtMs !== null &&
		enpSignedAtMs !== null &&
		!Number.isNaN(enpSignedAtMs) &&
		enpSignedAtMs >= sessionStartedAtMs
	const projectSignatories = project?.signatories
	const enpFromProject = React.useMemo(() => {
		const notaryEmail = enpSignerRow?.email?.trim().toLowerCase()
		if (!notaryEmail || !projectSignatories?.length) return null
		return (
			projectSignatories.find(s => s.email.trim().toLowerCase() === notaryEmail) ??
			projectSignatories.find(s => s.role === "notary") ??
			null
		)
	}, [enpSignerRow?.email, projectSignatories])
	const enpHasSigned = enpSignCompletion.localEnpSigned
		? true
		: isPreSigned
			? enpSignerRow?.status === "signed" && enpSignedDuringSession
			: enpSignerRow?.status === "signed" ||
				(enpFromProject?.signedAt !== undefined && enpFromProject.signedAt !== null)
	const signingComplete = isPreSigned
		? enpHasSigned
		: allSignersSigned || (project?.signingComplete ?? signingCompleteInitial)
	const canAccessNotarizedDocument = isPreSigned ? enpHasSigned : signingComplete
	const principalFromPoll = React.useMemo(() => {
		const signatories = project?.signatories
		if (!signatories?.length) return null
		const primary =
			signatories.find(s => s.role === "principal") ??
			signatories.find(s => s.email.trim().toLowerCase() === signerEmail.trim().toLowerCase()) ??
			signatories[0]
		if (!primary) return null
		return {
			email: primary.email,
			name: primary.name,
			hasSigned: primary.signedAt !== null,
			signedAt: primary.signedAt,
		} satisfies PrincipalSignerStatus
	}, [project?.signatories, signerEmail])

	const principalStatus =
		principalSignerRow !== undefined
			? {
					email: principalSignerRow.email,
					name: principalSignerRow.displayName,
					hasSigned: principalSignerRow.status === "signed",
					signedAt: principalSignerRow.signedAt,
				}
			: (principalFromPoll ?? principalSignerStatus)

	const principalHasSigned =
		isPreSigned ||
		principalSignerRow?.status === "signed" ||
		(principalStatus?.hasSigned ?? false) ||
		(meetingSigners?.signers.some(s => s.role === "principal" && s.status === "signed") ?? false)
	const enbSectionVisible = principalHasSigned || signingComplete
	const principalLabel = principalStatus?.name || signerEmail || "Principal"
	const witnessSignerRows = meetingSigners?.signers.filter(s => s.role === "witness") ?? []
	const priorSignersCompleteForEnp =
		witnessSignerRows.length === 0
			? principalHasSigned
			: (meetingSigners?.signers
					.filter(s => s.role !== "notary")
					.every(s => s.status === "signed") ?? false)

	const enpTurnReady =
		isIenSession && !signingComplete && !enpHasSigned && (isPreSigned || priorSignersCompleteForEnp)

	const prevPrincipalSignedRef = React.useRef(principalHasSigned)
	React.useEffect(() => {
		if (!effectiveMeetingCreated || !isPreSigned || enpHasSigned) return

		const refetchSigners = () => {
			void meetingSignersQ.refetch()
		}
		const onVisibility = () => {
			if (document.visibilityState === "visible") refetchSigners()
		}
		window.addEventListener("focus", refetchSigners)
		document.addEventListener("visibilitychange", onVisibility)
		return () => {
			window.removeEventListener("focus", refetchSigners)
			document.removeEventListener("visibilitychange", onVisibility)
		}
	}, [effectiveMeetingCreated, enpHasSigned, isPreSigned, meetingSignersQ])

	React.useEffect(() => {
		if (principalHasSigned && !prevPrincipalSignedRef.current && !isPreSigned) {
			if (witnessSignerRows.length > 0) {
				toast.success(
					`${principalLabel} has signed — share the witness QR / link (email + Messages also sent).`
				)
			} else {
				toast.success(`${principalLabel} has signed — your notary signature is now available.`)
			}
		}
		prevPrincipalSignedRef.current = principalHasSigned
	}, [isPreSigned, principalHasSigned, principalLabel, witnessSignerRows.length])

	function buildIenSignUrl(role: "principal" | "witness" | "enp"): string {
		if (!effectiveAppointmentId || !effectiveDocumentFileId || typeof window === "undefined")
			return ""
		const params = new URLSearchParams({ documentFileId: effectiveDocumentFileId, role })
		return `${window.location.origin}/appointments/${effectiveAppointmentId}/ien-sign?${params.toString()}`
	}

	const effectivePrincipalSignUrl =
		isIenSession && effectiveAppointmentId && effectiveDocumentFileId
			? buildIenSignUrl("principal")
			: signDocumentUrl
	const effectiveEnpSignUrl =
		isIenSession && effectiveAppointmentId && effectiveDocumentFileId
			? buildIenSignUrl("enp")
			: enpSignDocumentUrl

	function buildWitnessSignUrl(): string {
		return buildIenSignUrl("witness")
	}

	function handleCopy(value: string, kind: "client" | "sign") {
		navigator.clipboard.writeText(value).then(() => {
			setCopied(kind)
			setTimeout(() => setCopied(null), 2000)
		})
	}

	if (effectiveMeetingCreated) {
		const showPrincipalHandoff =
			!isPreSigned && !principalHasSigned && effectivePrincipalSignUrl && isIenSession

		return (
			<Card className="mx-auto flex max-h-[min(90vh,780px)] max-w-xl flex-col">
				<CardHeader className="shrink-0 border-b pb-4 text-center">
					<div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5">
						<HugeiconsIcon
							icon={CheckmarkCircle02Icon}
							strokeWidth={2}
							className="text-primary size-7"
							aria-hidden
						/>
						<CardTitle className="text-lg">
							{isPreSigned ? "Session ready" : "Meeting Created"}
						</CardTitle>
						{isIenSession ? (
							<Badge variant="secondary" className="text-xs font-normal">
								In-person e-sign (IEN)
							</Badge>
						) : null}
					</div>
					{reviewQueue ? <ReviewQueueBadge reviewQueue={reviewQueue} /> : null}
					<CardDescription className="text-sm leading-snug">
						{isPreSigned ? (
							<>
								Project <strong>{projectRef}</strong> — principal already signed. Sign as notary to
								apply the seal and certificate.
							</>
						) : isIenSession ? (
							<>
								Invite sent to <strong>{signerEmail || "the signer"}</strong>
								{showPrincipalHandoff ? " — use QR or link below." : "."}
							</>
						) : (
							<>
								Project <strong>{projectRef}</strong> ready. Invite sent to{" "}
								<strong>{signerEmail || "the signer"}</strong>.
							</>
						)}
					</CardDescription>
				</CardHeader>
				<CardContent
					className={cn(
						"min-h-0 space-y-3 overflow-y-auto pb-2",
						isPreSigned && !canAccessNotarizedDocument ? "shrink-0" : "flex-1"
					)}
				>
					{!isPreSigned ? (
						<div
							className={cn(
								"rounded-lg border p-3 transition-colors duration-500",
								principalHasSigned && "border-primary/40 bg-primary/5"
							)}
							role="status"
							aria-live="polite"
						>
							<div className="flex items-start gap-2.5">
								{principalHasSigned ? (
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										strokeWidth={2}
										className="text-primary mt-0.5 size-5 shrink-0"
										aria-hidden
									/>
								) : (
									<HugeiconsIcon
										icon={Loading03Icon}
										strokeWidth={2}
										className="text-muted-foreground mt-0.5 size-5 shrink-0"
										aria-hidden
									/>
								)}
								<div className="min-w-0 flex-1 space-y-2.5">
									<div>
										<p className="text-sm font-medium">Principal signing</p>
										{!showPrincipalHandoff ? (
											<p className="text-muted-foreground text-xs leading-relaxed">
												{principalHasSigned ? (
													<>
														<strong className="text-foreground">{principalLabel}</strong> signed
														{formatSignedAt(principalStatus?.signedAt ?? null)
															? ` (${formatSignedAt(principalStatus?.signedAt ?? null)})`
															: null}
														. Your notary link is below.
													</>
												) : isIenSession ? (
													<>
														Waiting for{" "}
														<strong className="text-foreground">{principalLabel}</strong>. Notary
														link unlocks after they finish.
													</>
												) : (
													<>
														Waiting for{" "}
														<strong className="text-foreground">{principalLabel}</strong> to sign
														via email invite.
													</>
												)}
											</p>
										) : null}
										{projectQuery.isLoading ? (
											<p className="text-muted-foreground text-xs">Checking status…</p>
										) : null}
									</div>
									{showPrincipalHandoff ? (
										<EnbPrincipalHandoffPanel
											signUrl={effectivePrincipalSignUrl}
											principalLabel={principalLabel}
											qrLabel={`QR code for ${principalLabel} to sign the document`}
											compact
										/>
									) : null}
								</div>
							</div>
						</div>
					) : null}

					{isPreSigned && !canAccessNotarizedDocument ? (
						<div className="space-y-3">
							<div
								className="border-primary/30 bg-primary/5 flex items-start gap-2.5 rounded-lg border p-3"
								role="status"
							>
								<HugeiconsIcon
									icon={CheckmarkCircle02Icon}
									strokeWidth={2}
									className="text-primary mt-0.5 size-5 shrink-0"
									aria-hidden
								/>
								<div className="min-w-0 space-y-0.5">
									<p className="text-sm font-medium">Principal signed on upload</p>
									<p className="text-muted-foreground text-xs leading-relaxed">
										<strong className="text-foreground">{principalLabel}</strong> already signed the
										uploaded document before this session.
									</p>
								</div>
							</div>
							<div className="flex items-start gap-2.5 rounded-lg border p-3" role="status">
								<HugeiconsIcon
									icon={enpHasSigned ? CheckmarkCircle02Icon : Loading03Icon}
									strokeWidth={2}
									className={
										enpHasSigned
											? "text-primary mt-0.5 size-5 shrink-0"
											: "text-muted-foreground mt-0.5 size-5 shrink-0"
									}
									aria-hidden
								/>
								<div className="min-w-0 space-y-0.5">
									<p className="text-sm font-medium">Notary signing</p>
									<p className="text-muted-foreground text-xs leading-relaxed">
										{enpHasSigned
											? "Notary signature recorded — waiting to seal the document…"
											: "Use the button below to sign as notary and apply the seal and certificate."}
									</p>
								</div>
							</div>
						</div>
					) : null}

					{isIenSession && witnessSignerRows.length > 0
						? witnessSignerRows.map((witness, index) => {
								const witnessSigned = witness.status === "signed"
								const showWitnessHandoff = principalHasSigned && !witnessSigned
								return (
									<div key={witness.userId} className="rounded-lg border p-3" role="status">
										<div className="flex items-start gap-2.5">
											<HugeiconsIcon
												icon={witnessSigned ? CheckmarkCircle02Icon : Loading03Icon}
												strokeWidth={2}
												className={
													witnessSigned
														? "text-primary mt-0.5 size-5 shrink-0"
														: "text-muted-foreground mt-0.5 size-5 shrink-0"
												}
												aria-hidden
											/>
											<div className="min-w-0 flex-1 space-y-2.5">
												<div>
													<p className="text-sm font-medium">
														Witness {witnessSignerRows.length > 1 ? index + 1 : ""} signing
													</p>
													{!showWitnessHandoff ? (
														<p className="text-muted-foreground text-xs leading-relaxed">
															{witnessSigned ? (
																<>
																	<strong className="text-foreground">{witness.displayName}</strong>{" "}
																	signed
																	{formatSignedAt(witness.signedAt)
																		? ` (${formatSignedAt(witness.signedAt)})`
																		: null}
																	.
																</>
															) : (
																<>
																	<strong className="text-foreground">{witness.displayName}</strong>{" "}
																	can sign after the principal finishes.
																</>
															)}
														</p>
													) : null}
												</div>
												{showWitnessHandoff ? (
													<EnbPrincipalHandoffPanel
														signUrl={buildWitnessSignUrl()}
														principalLabel={witness.displayName || "the witness"}
														qrLabel={`QR code for ${witness.displayName || "the witness"} to sign the document`}
														compact
													/>
												) : null}
											</div>
										</div>
									</div>
								)
							})
						: null}

					{reviewQueue && reviewQueue.totalDocuments > 1 ? (
						<>
							<ReviewQueueSignedDocuments reviewRequestId={reviewQueue.reviewRequestId} />
							{!signingComplete && (principalHasSigned || isPreSigned) ? (
								<div className="flex items-start gap-2 rounded-lg border p-2.5" role="status">
									<HugeiconsIcon
										icon={enpHasSigned ? CheckmarkCircle02Icon : Loading03Icon}
										strokeWidth={2}
										className={
											enpHasSigned
												? "text-primary mt-0.5 size-4 shrink-0"
												: "text-muted-foreground mt-0.5 size-4 shrink-0"
										}
										aria-hidden
									/>
									<div className="min-w-0 space-y-0.5">
										<p className="text-xs font-medium">Notary signing</p>
										<p className="text-muted-foreground text-[11px] leading-snug">
											{enpHasSigned
												? "Notary signature recorded — waiting to seal…"
												: "Complete your notary signature using the button below."}
										</p>
									</div>
								</div>
							) : null}
						</>
					) : canAccessNotarizedDocument && effectiveAppointmentId && effectiveDocumentFileId ? (
						<div
							className="flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/5 p-2.5"
							role="status"
						>
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={2}
								className="mt-0.5 size-4 shrink-0 text-green-600 dark:text-green-500"
								aria-hidden
							/>
							<div className="min-w-0 flex-1 space-y-1.5">
								<div>
									<p className="text-xs font-medium text-green-700 dark:text-green-400">
										Document fully signed
									</p>
									<p className="text-muted-foreground text-[11px] leading-snug">
										All signatures complete.
										{isIenSession
											? " Complete notarization below for notarial book signing."
											: registrySynced
												? " Added to your notarial registry."
												: " Registry entry pending finalization."}
									</p>
								</div>
								<QuicksignNotarizedPdfActions
									quicksignProjectId={quicksignProjectId}
									appointmentId={effectiveAppointmentId}
									documentFileId={effectiveDocumentFileId}
									documentTitle={documentTitle}
									registrySynced={registrySynced}
									registryActId={project?.registryActId ?? null}
									canAccessNotarized={canAccessNotarizedDocument}
									isPreSigned={presignedServesOriginalPdf}
								/>
							</div>
						</div>
					) : principalHasSigned && !isPreSigned ? (
						<div className="flex items-start gap-2 rounded-lg border p-2.5" role="status">
							<HugeiconsIcon
								icon={enpHasSigned ? CheckmarkCircle02Icon : Loading03Icon}
								strokeWidth={2}
								className={
									enpHasSigned
										? "text-primary mt-0.5 size-4 shrink-0"
										: "text-muted-foreground mt-0.5 size-4 shrink-0"
								}
								aria-hidden
							/>
							<div className="min-w-0 space-y-0.5">
								<p className="text-xs font-medium">Notary signing</p>
								<p className="text-muted-foreground text-[11px] leading-snug">
									{enpHasSigned
										? "Notary signature recorded — waiting to seal…"
										: "Complete your notary signature using the button below."}
								</p>
							</div>
						</div>
					) : null}

					{!isIenSession ? (
						<div className="space-y-1.5">
							<Label className="text-xs">Signer join link (hybrid session lobby)</Label>
							<div className="flex gap-2">
								<Input readOnly value={clientJoinLink} className="text-xs" />
								<Button
									size="sm"
									variant="outline"
									onClick={() => handleCopy(clientJoinLink, "client")}
								>
									{copied === "client" ? "Copied!" : "Copy"}
								</Button>
							</div>
						</div>
					) : null}

					{effectivePrincipalSignUrl && !signingComplete && !isPreSigned && !isIenSession ? (
						<div className="space-y-1.5">
							<Label className="text-xs">Principal signing link</Label>
							<div className="flex gap-2">
								<Input readOnly value={effectivePrincipalSignUrl} className="text-xs" />
								<Button
									size="sm"
									variant="outline"
									onClick={() => handleCopy(effectivePrincipalSignUrl, "sign")}
								>
									{copied === "sign" ? "Copied!" : "Copy"}
								</Button>
							</div>
						</div>
					) : null}

					{isIenSession &&
					enbSectionVisible &&
					effectiveAppointmentId &&
					effectiveDocumentFileId &&
					(!reviewQueue || !reviewQueue.hasMore || reviewQueue.totalDocuments <= 1) ? (
						<QuicksignEnbSigningSection
							appointmentId={effectiveAppointmentId}
							documentFileId={effectiveDocumentFileId}
							documentTitle={documentTitle}
							notarizationType={notarizationType}
							signerEmail={signerEmail}
							documentSigningComplete={enbSectionVisible}
						/>
					) : null}

					{signingComplete && reviewQueue?.hasMore && reviewQueue.totalDocuments <= 1 ? (
						<p className="text-muted-foreground rounded-md border border-dashed p-2 text-[11px] leading-snug">
							Continue to the next document before completing notarization and notarial book (ENB)
							signing.
						</p>
					) : signingComplete && reviewQueue && reviewQueue.totalDocuments > 1 ? (
						<p className="text-muted-foreground rounded-md border border-dashed p-2 text-[11px] leading-snug">
							Other documents from this review may still need signatures. Use Appointments →
							QuickSign to resume any in-progress document.
						</p>
					) : null}

					{signingComplete &&
					reviewQueue?.hasMore &&
					reviewQueue.totalDocuments <= 1 &&
					onContinueReviewQueue ? (
						<Button
							className="w-full"
							size="sm"
							onClick={onContinueReviewQueue}
							disabled={isAdvancingReview}
						>
							{isAdvancingReview
								? "Loading next document…"
								: `Continue to document ${reviewQueue.currentIndex + 1} of ${reviewQueue.totalDocuments}`}
						</Button>
					) : null}

					{!isIenSession ? (
						<div className="flex flex-col gap-2 sm:flex-row">
							<Button
								variant="outline"
								size="sm"
								className="flex-1"
								onClick={() => {
									window.location.href = enpJoinLink || ("/appointments" as Route)
								}}
							>
								Join session (ENP)
							</Button>
							<Button
								size="sm"
								className="flex-1"
								onClick={() => {
									window.location.href = "/appointments" as Route
								}}
							>
								Open appointments
							</Button>
						</div>
					) : null}
				</CardContent>
				<CardFooter className="shrink-0 flex-col gap-2.5 border-t pt-4">
					{effectiveEnpSignUrl && !canAccessNotarizedDocument ? (
						<AnimatePresence mode="wait">
							<motion.div
								key={enpTurnReady ? "enp-ready" : "enp-waiting"}
								initial={{ opacity: 0, y: 6 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -4 }}
								transition={{ duration: 0.3, ease: "easeOut" }}
								className={cn(
									"w-full rounded-lg p-0.5",
									enpTurnReady &&
										"from-primary/40 via-accent/30 to-primary/40 shadow-primary/20 bg-linear-to-r shadow-lg"
								)}
							>
								<Button
									className={cn(
										"h-10 w-full transition-all duration-300",
										enpTurnReady && "text-base font-semibold"
									)}
									variant={enpTurnReady ? "default" : "secondary"}
									disabled={enpHasSigned || (!isPreSigned && !priorSignersCompleteForEnp)}
									title={
										enpHasSigned
											? "You have already signed as notary"
											: isPreSigned || priorSignersCompleteForEnp
												? "Verify liveness and location, then open your notary signing session"
												: witnessSignerRows.length > 0
													? "Available after the principal and all witnesses finish signing"
													: "Available after the principal finishes signing"
									}
									onClick={() => {
										if (!effectiveEnpSignUrl) return
										enpSignCompletion.openEnpSigningTab(effectiveEnpSignUrl)
									}}
								>
									{enpTurnReady ? (
										<span className="flex items-center justify-center gap-2">
											<motion.span
												className="bg-primary-foreground size-2 rounded-full"
												animate={{ scale: [1, 1.35, 1], opacity: [1, 0.65, 1] }}
												transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
												aria-hidden
											/>
											Your turn — sign as notary (ENP)
										</span>
									) : ienFromReview || isIenSession ? (
										"Sign as notary (ENP)"
									) : (
										"Sign document now (ENP)"
									)}
								</Button>
							</motion.div>
						</AnimatePresence>
					) : null}

					<Button variant="ghost" className="w-full" onClick={onStartAnother}>
						{reviewQueue ? "Exit review queue" : "Start another QuickSign"}
					</Button>

					{!isIenSession && meeting.date && meeting.time ? (
						<Badge variant="secondary" className="w-fit self-center text-[10px] font-normal">
							Scheduled: {meeting.date} at {meeting.time}
						</Badge>
					) : !isIenSession ? (
						<Badge variant="secondary" className="w-fit self-center text-[10px] font-normal">
							Available now — hybrid session
						</Badge>
					) : null}
				</CardFooter>
				<SignConfirmDialog
					open={enpSignCompletion.signConfirmOpen}
					onOpenChange={enpSignCompletion.setSignConfirmOpen}
					documentName={documentTitle}
					isConfirming={enpSignCompletion.isConfirmingSign}
					onConfirm={() => void enpSignCompletion.handleConfirmSignDone()}
				/>
			</Card>
		)
	}

	return (
		<Card
			className={cn(
				"mx-auto flex max-h-[min(85vh,720px)] flex-col",
				ienFromReview && !isPreSigned ? "max-w-3xl" : "max-w-lg"
			)}
			size="sm"
		>
			<CardHeader className="shrink-0 border-b pb-3">
				<CardTitle>
					{isPreSigned ? "Create session" : ienFromReview ? "Send for signing" : "Create Meeting"}
				</CardTitle>
				{reviewQueue ? <ReviewQueueBadge reviewQueue={reviewQueue} /> : null}
				<CardDescription className="text-xs leading-snug">
					{isPreSigned ? (
						<>
							Principal already signed — create the in-person session for{" "}
							<strong>{projectRef}</strong>, then complete notarial book signing.
						</>
					) : ienFromReview ? (
						`Send signing links for ${projectRef}. Principal (${signerEmail || "—"}) signs in person — no video meeting.`
					) : (
						`Schedule a hybrid session for ${projectRef}. Signer (${signerEmail || "—"}) receives email links to join and sign.`
					)}
				</CardDescription>
			</CardHeader>
			<CardContent className="min-h-0 flex-1 overflow-y-auto pb-1">
				<div
					className={cn(
						ienFromReview && !isPreSigned
							? "grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start"
							: "space-y-3"
					)}
				>
					<div className="space-y-3">
						<div className="grid grid-cols-2 gap-3">
							<div className="space-y-1">
								<Label htmlFor="qs-meeting-date" className="text-xs">
									Date (optional)
								</Label>
								<Input
									id="qs-meeting-date"
									type="date"
									value={meeting.date}
									onChange={e => onUpdate({ date: e.target.value })}
								/>
							</div>
							<div className="space-y-1">
								<Label htmlFor="qs-meeting-time" className="text-xs">
									Time (optional)
								</Label>
								<Input
									id="qs-meeting-time"
									type="time"
									value={meeting.time}
									onChange={e => onUpdate({ time: e.target.value })}
								/>
							</div>
						</div>

						{!ienFromReview ? (
							<div className="space-y-1">
								<Label htmlFor="qs-session-mode" className="text-xs">
									Session Mode
								</Label>
								<Select
									value={sessionMode}
									onValueChange={value => onSessionModeChange?.(value as QuickSignSessionMode)}
								>
									<SelectTrigger id="qs-session-mode" className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{SESSION_MODE_OPTIONS.map(option => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						) : null}

						<div className="space-y-1">
							<Label htmlFor="qs-notarization-type" className="text-xs">
								Notarization Type
							</Label>
							<Select
								value={notarizationType}
								onValueChange={value => onNotarizationTypeChange?.(value as NotarizationType)}
							>
								<SelectTrigger id="qs-notarization-type" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{NOTARIZATION_TYPE_OPTIONS.map(option => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						<div className="space-y-1">
							<Label htmlFor="qs-meeting-notes" className="text-xs">
								Notes (optional)
							</Label>
							<Textarea
								id="qs-meeting-notes"
								placeholder="Any special instructions for the signer…"
								value={meeting.notes}
								onChange={e => onUpdate({ notes: e.target.value })}
								rows={ienFromReview && !isPreSigned ? 3 : 2}
								className="min-h-0 resize-none"
							/>
						</div>

						{!isPreSigned ? (
							<p className="text-muted-foreground text-[11px] leading-snug">
								{ienFromReview
									? "Signing order: principal → witnesses → ENP. Principal must have a client account with the review email."
									: "Principal signs first, then witnesses (if any), then notary. Each party receives their link when it is their turn."}
							</p>
						) : (
							<p className="text-muted-foreground text-[11px] leading-snug">
								Principal signed during review. After you create the session, only you (ENP) sign to
								apply the notarial seal and certificate.
							</p>
						)}
					</div>

					{requiresEnpAttestation && !enpAlreadyAttested ? (
						<IenAttestationPrompt
							role="enp"
							attestationText={enpAttestationText}
							documentTitle={documentTitle}
							acknowledged={enpAcknowledged}
							onAcknowledgedChange={setEnpAcknowledged}
							disabled={isLoading || recordEnpAttestation.isPending}
							compact={!(ienFromReview && !isPreSigned)}
							hideDocumentTitle={isPreSigned && ienFromReview}
						/>
					) : null}
				</div>
			</CardContent>
			<CardFooter className="shrink-0 flex-col gap-2 border-t pt-3">
				{attestError || error ? (
					<div className="w-full space-y-1">
						{attestError ? (
							<p className="text-destructive text-xs" role="alert">
								{attestError}
							</p>
						) : null}
						{error ? (
							<p className="text-destructive text-xs" role="alert">
								{error}
							</p>
						) : null}
					</div>
				) : null}
				<div className="flex w-full items-center justify-between gap-2">
					<Button variant="outline" size="sm" onClick={onBack} disabled={isLoading}>
						Back
					</Button>
					<Button
						size="sm"
						onClick={() => void handleSendForSigning()}
						disabled={
							isLoading ||
							recordEnpAttestation.isPending ||
							!signerEmail ||
							!enpAttestationReady ||
							(isPreSigned && !presignedPlotComplete)
						}
					>
						{(isLoading || recordEnpAttestation.isPending) && <Spinner className="mr-2" />}
						{isPreSigned
							? "Create session"
							: ienFromReview
								? "Send signing links"
								: "Create Meeting"}
					</Button>
				</div>
			</CardFooter>
		</Card>
	)
}
