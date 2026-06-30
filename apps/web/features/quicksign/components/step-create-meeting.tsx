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
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { IenAttestationPrompt } from "@/features/appointments/components/ien-attestation-prompt"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import { useApplyPresignedQuicksignSealMutation, useQuicksignProjectQuery } from "@/features/quicksign/api/quicksign.hooks"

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
	const [presignedViewerUrl, setPresignedViewerUrl] = React.useState<string | null>(null)
	const applyPresignedSeal = useApplyPresignedQuicksignSealMutation()

	// In-person QuickSign is an IEN act: the ENP must record their notarial certification
	// before signing links are sent. This applies to any in-person session, not only the
	// ones bootstrapped from a document-review approval.
	const requiresEnpAttestation = sessionMode === "in_person"

	const ienAttestationsQ = useListQuicksignIenAttestationsQuery(quicksignProjectId, {
		enabled: requiresEnpAttestation && Boolean(quicksignProjectId) && !meetingCreated,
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

	const projectQuery = useQuicksignProjectQuery(quicksignProjectId, {
		enabled:
			Boolean(quicksignProjectId) &&
			(meetingCreated || (signingMode === "pre_signed" && !meetingCreated)),
	})
	const project = projectQuery.data as QuicksignProject | undefined
	const dcProjectReady = Boolean(project?.doconchainProjectUuid?.trim())
	const presignedSealReady = dcProjectReady || Boolean(presignedViewerUrl)

	async function handleApplyPresignedSeal() {
		if (!quicksignProjectId) return
		setAttestError(null)
		try {
			const result = await applyPresignedSeal.mutateAsync(quicksignProjectId)
			setPresignedViewerUrl(result.viewerUrl)
			toast.success("DocOnChain project created. Open DocOnChain to finalize the seal and certificate.")
		} catch (e) {
			setAttestError(getOrpcMutationErrorMessage(e))
		}
	}

	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		meetingCreated ? (appointmentId ?? undefined) : undefined,
		meetingCreated ? (documentFileId ?? undefined) : undefined,
		{ pollWhileSigning: true }
	)
	const appointmentQ = useAppointmentQuery(
		meetingCreated ? (appointmentId ?? undefined) : undefined
	)
	const meetingSigners = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined

	const allSignersSigned =
		meetingSigners?.completed === true ||
		(meetingSigners !== undefined &&
			meetingSigners.totalCount > 0 &&
			meetingSigners.signedCount === meetingSigners.totalCount)
	const isPreSigned = signingMode === "pre_signed"
	const signingComplete = isPreSigned
		? allSignersSigned || project?.signingComplete === true || signingCompleteInitial
		: allSignersSigned || (project?.signingComplete ?? signingCompleteInitial)
	const registrySynced = project?.registrySynced ?? registrySyncedInitial
	const isIenSession =
		ienFromReview || sessionMode === "in_person" || appointmentQ.data?.sessionMode === "in_person"

	const enpSignerRow = meetingSigners?.signers.find(s => s.role === "notary")
	const principalSignerRow = meetingSigners?.signers.find(s => s.role === "principal")
	const projectSignatories = project?.signatories
	const enpFromProject = React.useMemo(() => {
		const notaryEmail = enpSignerRow?.email?.trim().toLowerCase()
		if (!notaryEmail || !projectSignatories?.length) return null
		return (
			projectSignatories.find(s => s.email.trim().toLowerCase() === notaryEmail) ??
			projectSignatories[projectSignatories.length - 1]
		)
	}, [enpSignerRow?.email, projectSignatories])
	const enpHasSigned =
		enpSignerRow?.status === "signed" ||
		(enpFromProject?.signedAt !== undefined && enpFromProject.signedAt !== null)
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
		isPreSigned || principalSignerRow?.status === "signed" || (principalStatus?.hasSigned ?? false)
	const principalLabel = principalStatus?.name || signerEmail || "Principal"
	const witnessSignerRows = meetingSigners?.signers.filter(s => s.role === "witness") ?? []
	const priorSignersCompleteForEnp =
		witnessSignerRows.length === 0
			? principalHasSigned
			: (meetingSigners?.signers
					.filter(s => s.role !== "notary")
					.every(s => s.status === "signed") ?? false)

	const enpTurnReady =
		isIenSession && !isPreSigned && !signingComplete && priorSignersCompleteForEnp && !enpHasSigned

	const prevPrincipalSignedRef = React.useRef(principalHasSigned)
	React.useEffect(() => {
		if (principalHasSigned && !prevPrincipalSignedRef.current && !isPreSigned) {
			toast.success(`${principalLabel} has signed — your notary signature is now available.`)
		}
		prevPrincipalSignedRef.current = principalHasSigned
	}, [isPreSigned, principalHasSigned, principalLabel])

	function buildIenSignUrl(role: "principal" | "witness" | "enp"): string {
		if (!appointmentId || !documentFileId || typeof window === "undefined") return ""
		const params = new URLSearchParams({ documentFileId, role })
		return `${window.location.origin}/appointments/${appointmentId}/ien-sign?${params.toString()}`
	}

	const effectivePrincipalSignUrl =
		isIenSession && appointmentId && documentFileId ? buildIenSignUrl("principal") : signDocumentUrl
	const effectiveEnpSignUrl =
		isIenSession && appointmentId && documentFileId ? buildIenSignUrl("enp") : enpSignDocumentUrl

	function buildWitnessSignUrl(): string {
		return buildIenSignUrl("witness")
	}

	function handleCopy(value: string, kind: "client" | "sign") {
		navigator.clipboard.writeText(value).then(() => {
			setCopied(kind)
			setTimeout(() => setCopied(null), 2000)
		})
	}

	if (meetingCreated) {
		return (
			<Card className="mx-auto max-w-lg">
				<CardHeader className="text-center">
					<div className="text-primary mx-auto mb-2 text-4xl">✓</div>
					<CardTitle>{isPreSigned ? "Session ready" : "Meeting Created"}</CardTitle>
					{reviewQueue ? <ReviewQueueBadge reviewQueue={reviewQueue} /> : null}
					<CardDescription>
						{isPreSigned ? (
							<>
								Project <strong>{projectRef}</strong> is ready. The principal&apos;s signature is
								already on the document — complete notarial book signing below.
							</>
						) : isIenSession ? (
							<>
								Project <strong>{projectRef}</strong> is ready. An invite was sent to{" "}
								<strong>{signerEmail || "the signer"}</strong> — they can also sign using the QR
								code or link below.
							</>
						) : (
							<>
								Project <strong>{projectRef}</strong> is ready. An invite was sent to{" "}
								<strong>{signerEmail || "the signer"}</strong>.
							</>
						)}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					{!isPreSigned ? (
						<div
							className={cn(
								"flex items-start gap-3 rounded-lg border p-3 transition-colors duration-500",
								principalHasSigned && "border-primary/40 bg-primary/5"
							)}
							role="status"
							aria-live="polite"
						>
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
							<div className="min-w-0 flex-1 space-y-3">
								<div className="space-y-1">
									<p className="text-sm font-medium">Principal signing</p>
									<p className="text-muted-foreground text-xs leading-relaxed">
										{principalHasSigned ? (
											<>
												<strong className="text-foreground">{principalLabel}</strong> has signed.
												{formatSignedAt(principalStatus?.signedAt ?? null)
													? ` (${formatSignedAt(principalStatus?.signedAt ?? null)})`
													: null}{" "}
												You can open your notary signing link below.
											</>
										) : isIenSession ? (
											<>
												Have <strong className="text-foreground">{principalLabel}</strong> sign
												using the QR code or link below. A signing email was also sent to them —
												your notary link unlocks after they finish.
											</>
										) : (
											<>
												Waiting for <strong className="text-foreground">{principalLabel}</strong> to
												sign first. The invite email includes their signing link — your notary link
												unlocks after they complete signing.
											</>
										)}
									</p>
									{projectQuery.isFetching ? (
										<p className="text-muted-foreground text-[11px]">Checking status…</p>
									) : null}
								</div>
								{!principalHasSigned && effectivePrincipalSignUrl && isIenSession ? (
									<EnbPrincipalHandoffPanel
										signUrl={effectivePrincipalSignUrl}
										principalLabel={principalLabel}
										qrLabel={`QR code for ${principalLabel} to sign the document`}
									/>
								) : null}
							</div>
						</div>
					) : null}

					{isIenSession && witnessSignerRows.length > 0
						? witnessSignerRows.map((witness, index) => {
								const witnessSigned = witness.status === "signed"
								return (
									<div
										key={witness.userId}
										className="flex items-start gap-3 rounded-lg border p-3"
										role="status"
									>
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
										<div className="min-w-0 flex-1 space-y-3">
											<div className="space-y-1">
												<p className="text-sm font-medium">
													Witness {witnessSignerRows.length > 1 ? index + 1 : ""} signing
												</p>
												<p className="text-muted-foreground text-xs leading-relaxed">
													{witnessSigned ? (
														<>
															<strong className="text-foreground">{witness.displayName}</strong> has
															signed.
															{formatSignedAt(witness.signedAt)
																? ` (${formatSignedAt(witness.signedAt)})`
																: null}
														</>
													) : principalHasSigned ? (
														<>
															Have{" "}
															<strong className="text-foreground">{witness.displayName}</strong>{" "}
															sign using the QR code or link below. A signing email was also sent to
															them.
														</>
													) : (
														<>
															<strong className="text-foreground">{witness.displayName}</strong> can
															sign after the principal finishes.
														</>
													)}
												</p>
											</div>
											{principalHasSigned && !witnessSigned ? (
												<EnbPrincipalHandoffPanel
													signUrl={buildWitnessSignUrl()}
													principalLabel={witness.displayName || "the witness"}
													qrLabel={`QR code for ${witness.displayName || "the witness"} to sign the document`}
												/>
											) : null}
										</div>
									</div>
								)
							})
						: null}

					{reviewQueue && reviewQueue.totalDocuments > 1 ? (
						<>
							<ReviewQueueSignedDocuments reviewRequestId={reviewQueue.reviewRequestId} />
							{!isPreSigned && !signingComplete && principalHasSigned ? (
								<div className="flex items-start gap-3 rounded-lg border p-3" role="status">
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
									<div className="min-w-0 space-y-1">
										<p className="text-sm font-medium">Notary signing</p>
										<p className="text-muted-foreground text-xs leading-relaxed">
											{enpHasSigned
												? "Your notary signature is recorded. Waiting for DocOnChain to seal the document…"
												: "Complete your notary signature using the button below."}
										</p>
									</div>
								</div>
							) : null}
						</>
					) : signingComplete && appointmentId && documentFileId ? (
						<div
							className="flex items-start gap-3 rounded-lg border border-green-500/30 bg-green-500/5 p-3"
							role="status"
						>
							<HugeiconsIcon
								icon={CheckmarkCircle02Icon}
								strokeWidth={2}
								className="mt-0.5 size-5 shrink-0 text-green-600 dark:text-green-500"
								aria-hidden
							/>
							<div className="min-w-0 flex-1 space-y-2">
								<div className="space-y-1">
									<p className="text-sm font-medium text-green-700 dark:text-green-400">
										Document fully signed
									</p>
									<p className="text-muted-foreground text-xs leading-relaxed">
										All required document signatures are complete.
										{isIenSession
											? " Use Complete notarization below so the principal can sign the notarial book."
											: registrySynced
												? " This act has been added to your notarial registry."
												: " Registry entry will appear once DocOnChain finalizes the project."}
									</p>
								</div>
								<QuicksignNotarizedPdfActions
									quicksignProjectId={quicksignProjectId}
									appointmentId={appointmentId}
									documentFileId={documentFileId}
									documentTitle={documentTitle}
									registrySynced={registrySynced}
									canAccessNotarized={signingComplete}
									isPreSigned={isPreSigned}
								/>
							</div>
						</div>
					) : principalHasSigned && !isPreSigned ? (
						<div className="flex items-start gap-3 rounded-lg border p-3" role="status">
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
							<div className="min-w-0 space-y-1">
								<p className="text-sm font-medium">Notary signing</p>
								<p className="text-muted-foreground text-xs leading-relaxed">
									{enpHasSigned
										? "Your notary signature is recorded. Waiting for DocOnChain to seal the document…"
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

					{effectiveEnpSignUrl && !signingComplete && !isPreSigned ? (
						<AnimatePresence mode="wait">
							<motion.div
								key={enpTurnReady ? "enp-ready" : "enp-waiting"}
								initial={{ opacity: 0, y: 8, scale: 0.98 }}
								animate={{ opacity: 1, y: 0, scale: 1 }}
								exit={{ opacity: 0, y: -4 }}
								transition={{ duration: 0.35, ease: "easeOut" }}
								className={cn(
									"rounded-lg p-0.5",
									enpTurnReady &&
										"from-primary/40 via-accent/30 to-primary/40 shadow-primary/20 bg-linear-to-r shadow-lg"
								)}
							>
								<Button
									className={cn(
										"w-full transition-all duration-300",
										enpTurnReady && "h-11 text-base font-semibold shadow-md"
									)}
									variant={enpTurnReady ? "default" : "secondary"}
									disabled={enpHasSigned || !priorSignersCompleteForEnp}
									title={
										enpHasSigned
											? "You have already signed as notary"
											: priorSignersCompleteForEnp
												? "Verify liveness and location, then open your notary signing session in DocOnChain"
												: witnessSignerRows.length > 0
													? "Available after the principal and all witnesses finish signing"
													: "Available after the principal finishes signing"
									}
									onClick={() => window.open(effectiveEnpSignUrl, "_blank", "noopener,noreferrer")}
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
					signingComplete &&
					appointmentId &&
					documentFileId &&
					(!reviewQueue || !reviewQueue.hasMore || reviewQueue.totalDocuments <= 1) ? (
						<QuicksignEnbSigningSection
							appointmentId={appointmentId}
							documentFileId={documentFileId}
							documentTitle={documentTitle}
							notarizationType={notarizationType}
							signerEmail={signerEmail}
							documentSigningComplete={signingComplete}
						/>
					) : signingComplete && reviewQueue?.hasMore ? (
						<p className="text-muted-foreground rounded-md border border-dashed p-3 text-xs leading-relaxed">
							Continue to the next document in this review before completing notarization and
							signing the notarial book (ENB).
						</p>
					) : null}

					{signingComplete && reviewQueue?.hasMore && onContinueReviewQueue ? (
						<Button className="w-full" onClick={onContinueReviewQueue} disabled={isAdvancingReview}>
							{isAdvancingReview
								? "Loading next document…"
								: `Continue to document ${reviewQueue.currentIndex + 1} of ${reviewQueue.totalDocuments}`}
						</Button>
					) : null}

					{!isIenSession ? (
						<div className="flex flex-col gap-2 sm:flex-row">
							<Button
								variant="outline"
								className="flex-1"
								onClick={() => {
									window.location.href = enpJoinLink || ("/appointments" as Route)
								}}
							>
								Join session (ENP)
							</Button>
							<Button
								className="flex-1"
								onClick={() => {
									window.location.href = "/appointments" as Route
								}}
							>
								Open appointments
							</Button>
						</div>
					) : null}

					<Button variant="ghost" className="w-full" onClick={onStartAnother}>
						{reviewQueue ? "Exit review queue" : "Start another QuickSign"}
					</Button>

					<Badge variant="secondary" className="w-fit text-xs">
						{isIenSession
							? "In-person e-sign (IEN)"
							: meeting.date && meeting.time
								? `Scheduled: ${meeting.date} at ${meeting.time}`
								: "Available now — hybrid session"}
					</Badge>
				</CardContent>
			</Card>
		)
	}

	return (
		<Card className="mx-auto max-w-lg">
			<CardHeader>
				<CardTitle>
					{isPreSigned ? "Create session" : ienFromReview ? "Send for signing" : "Create Meeting"}
				</CardTitle>
				{reviewQueue ? <ReviewQueueBadge reviewQueue={reviewQueue} /> : null}
				<CardDescription>
					{isPreSigned ? (
						<>
							The principal already signed this document before upload. Create the in-person session
							for project <strong>{projectRef}</strong>, then complete notarial book signing.
						</>
					) : ienFromReview ? (
						`Send signing links for project ${projectRef}. The principal (${signerEmail || "—"}) signs in person — no video meeting.`
					) : (
						`Schedule a hybrid session for project ${projectRef}. The signer (${signerEmail || "—"}) will receive an email with links to join and sign.`
					)}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="grid grid-cols-2 gap-3">
					<div className="space-y-1.5">
						<Label htmlFor="qs-meeting-date">Date (optional)</Label>
						<Input
							id="qs-meeting-date"
							type="date"
							value={meeting.date}
							onChange={e => onUpdate({ date: e.target.value })}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="qs-meeting-time">Time (optional)</Label>
						<Input
							id="qs-meeting-time"
							type="time"
							value={meeting.time}
							onChange={e => onUpdate({ time: e.target.value })}
						/>
					</div>
				</div>

				{!ienFromReview ? (
					<div className="space-y-1.5">
						<Label htmlFor="qs-session-mode">Session Mode</Label>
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
				) : (
					<p className="text-muted-foreground text-xs leading-relaxed">
						This review is in-person (IEN). Signing links are sent without a video meeting.
					</p>
				)}

				<div className="space-y-1.5">
					<Label htmlFor="qs-notarization-type">Notarization Type</Label>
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

				<div className="space-y-1.5">
					<Label htmlFor="qs-meeting-notes">Notes (optional)</Label>
					<Textarea
						id="qs-meeting-notes"
						placeholder="Any special instructions for the signer…"
						value={meeting.notes}
						onChange={e => onUpdate({ notes: e.target.value })}
						rows={3}
					/>
				</div>

				<p className="text-muted-foreground text-xs leading-relaxed">
					{isPreSigned
						? "Apply the notarial seal and certificate in DocOnChain, then create the in-person session for notarial book signing. No live plotting or document signing is required."
						: ienFromReview
							? "Signing links are sent in order: the principal first, then each witness, then you (ENP). The principal must already have a client account with the email from document review."
							: "The principal signs first, then witnesses (if any), then you complete notary signing. Each party receives their signing link by email when it is their turn."}
				</p>

				{isPreSigned && ienFromReview ? (
					<div className="bg-muted/40 space-y-1 rounded-lg border p-3 text-sm">
						<p className="font-medium">{documentTitle || "Pre-signed document"}</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							This file was uploaded during document review. It is already signed by the principal —
							you do not need to upload it again.
						</p>
					</div>
				) : null}

				{isPreSigned && !presignedSealReady ? (
					<Button
						type="button"
						className="w-full"
						disabled={applyPresignedSeal.isPending || !quicksignProjectId}
						onClick={() => void handleApplyPresignedSeal()}
					>
						{applyPresignedSeal.isPending && <Spinner className="mr-2" />}
						Apply document seal and certificate
					</Button>
				) : null}

				{isPreSigned && presignedSealReady ? (
					<div className="space-y-2 rounded-lg border border-green-500/30 bg-green-500/5 p-3">
						<p className="text-sm font-medium text-green-700 dark:text-green-400">
							Notarial seal project ready
						</p>
						<p className="text-muted-foreground text-xs leading-relaxed">
							Open DocOnChain to finalize the electronic notarial seal and certificate of
							completion. No plotting or live principal signing is required in QLegal — the
							document was already signed during document review.
						</p>
						{presignedViewerUrl ? (
							<Button
								type="button"
								variant="outline"
								className="w-full"
								onClick={() =>
									window.open(presignedViewerUrl, "_blank", "noopener,noreferrer")
								}
							>
								Open DocOnChain
							</Button>
						) : null}
					</div>
				) : null}

				{requiresEnpAttestation && !enpAlreadyAttested ? (
					<IenAttestationPrompt
						role="enp"
						attestationText={enpAttestationText}
						documentTitle={documentTitle}
						acknowledged={enpAcknowledged}
						onAcknowledgedChange={setEnpAcknowledged}
						disabled={isLoading || recordEnpAttestation.isPending}
					/>
				) : null}

				{attestError ? (
					<p className="text-destructive text-sm" role="alert">
						{attestError}
					</p>
				) : null}

				{error ? (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				) : null}

				<div className="flex items-center justify-between gap-2">
					<Button variant="outline" onClick={onBack} disabled={isLoading}>
						Back
					</Button>
					<Button
						onClick={() => void handleSendForSigning()}
						disabled={
							isLoading ||
							recordEnpAttestation.isPending ||
							applyPresignedSeal.isPending ||
							!signerEmail ||
							!enpAttestationReady ||
							(isPreSigned && !presignedSealReady)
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
			</CardContent>
		</Card>
	)
}
