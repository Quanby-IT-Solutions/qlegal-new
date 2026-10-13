"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { File01Icon, NoteIcon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"
import { toast } from "sonner"

import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	isConsultationDurationMinutes,
	type ConsultationDurationMinutes,
	type DocumentUploadLimitMb,
	type NotaryDirectoryEntry,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import { shouldNudgeRenRecordingPreference } from "@/features/appointments/components/ren-recording-preference-checkbox"
import { ConsultationDisclaimer } from "@/features/consultation/components/consultation-disclaimer"
import { LegalExpertiseFieldsPicker } from "@/features/consultation/components/legal-expertise-fields-picker"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import { BOOK_NOTARIZATION_TOUR, tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import type {
	WizardAppointmentPurpose,
	WizardClientAppearanceMode,
	WizardSessionMode,
} from "../lib/constants"
import { formatConsultationSchedule, isFutureSlot } from "../lib/consultation-schedule"
import { resolveCreatedDocumentReviewRedirectHref } from "../lib/document-review-detail-route"
import { canSubmitDocumentUploadWithOfflineSchedule } from "../lib/firm-offline-schedule-gate"
import {
	canSubmitDocumentUpload,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import {
	ConsultationDurationPicker,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
} from "./consultation-duration-picker"
import { ConsultationSchedulePicker } from "./consultation-schedule-picker"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"
import { FirmEnpScheduleSlots } from "./firm-enp-schedule-slots"
import { NotaryPickerStep } from "./notary-picker-step"
import { UploadModeSection } from "./upload-mode-section"

function mutationErrorMessage(error: unknown): string {
	if (!error || typeof error !== "object") return "Could not submit your upload. Try again."
	const maybeMessage = (error as { message?: unknown }).message
	if (typeof maybeMessage === "string" && maybeMessage.trim()) return maybeMessage
	const shape = error as { data?: { message?: unknown } }
	if (typeof shape.data?.message === "string" && shape.data.message.trim())
		return shape.data.message
	return "Could not submit your upload. Try again."
}

interface PrincipalUploadDocumentFormProps {
	onCancel?: () => void
	onSubmitted?: () => void
	/** When set (e.g. from an independent ENP invite QR), uploads go only to this notary. */
	lockedEnp?: { id: string; displayName: string } | null
	/** Prefill from Find a Notary open-slot selection (ISO datetime). */
	initialScheduledAtIso?: string | null
	/** Find a Notary booking — lock to consultation + remote (REN). */
	lockConsultationRen?: boolean
	/** The service the tab already settled; session mode stays the user's choice. */
	lockedPurpose?: "notarization" | "consultation"
	/** Find an ENP booking: lock to notarization + remote (REN). */
	lockNotarizationRen?: boolean
	/** Prefill consultation length (minutes) from Find a Notary. */
	initialDurationMinutes?: number | null
}

function SectionHeading({
	icon,
	title,
	description,
}: {
	icon: typeof File01Icon
	title: string
	description?: string
}) {
	return (
		<div className="flex items-start gap-3">
			<div className="border-primary/20 bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border">
				<HugeiconsIcon icon={icon} strokeWidth={1.75} className="size-4" />
			</div>
			<div className="min-w-0">
				<h3 className="text-sm font-semibold tracking-tight">{title}</h3>
				{description ? (
					<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{description}</p>
				) : null}
			</div>
		</div>
	)
}

export function PrincipalUploadDocumentForm({
	onCancel,
	onSubmitted,
	lockedEnp = null,
	initialScheduledAtIso = null,
	lockConsultationRen = false,
	lockedPurpose,
	lockNotarizationRen = false,
	initialDurationMinutes = null,
}: PrincipalUploadDocumentFormProps = {}) {
	const router = useRouter()
	const { currentTour, isNextStepVisible, closeNextStep } = useNextStep()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const isFirmClient = Boolean(profile?.firmBranding)
	const [notary, setNotary] = React.useState<NotaryDirectoryEntry | null>(null)
	/** Consultation only — the fields of law the concern falls under (`LEGAL_EXPERTISE_FIELDS`). */
	const [legalSpecializations, setLegalSpecializations] = React.useState<string[]>([])
	/** Required before a consultation request can be sent; see `ConsultationDisclaimer`. */
	const [disclaimerAccepted, setDisclaimerAccepted] = React.useState(false)
	const [scheduledSlotIso, setScheduledSlotIso] = React.useState<string | null>(() =>
		initialScheduledAtIso?.trim() ? initialScheduledAtIso.trim() : null
	)
	const [consultationDurationMinutes, setConsultationDurationMinutes] =
		React.useState<ConsultationDurationMinutes>(() =>
			typeof initialDurationMinutes === "number" &&
			isConsultationDurationMinutes(initialDurationMinutes)
				? initialDurationMinutes
				: DEFAULT_CONSULTATION_DURATION_MINUTES
		)

	const targetEnpId = lockedEnp?.id ?? notary?.id ?? null
	const requiresNotaryPick = isFirmClient && !lockedEnp
	const selectedEnpOffline = Boolean(requiresNotaryPick && notary && !notary.isOnline)
	const requiresOfflineSchedule = selectedEnpOffline

	React.useEffect(() => {
		const next = initialScheduledAtIso?.trim() || null
		setScheduledSlotIso(next)
	}, [initialScheduledAtIso, lockedEnp?.id])

	React.useEffect(() => {
		if (
			typeof initialDurationMinutes === "number" &&
			isConsultationDurationMinutes(initialDurationMinutes)
		) {
			setConsultationDurationMinutes(initialDurationMinutes)
		}
	}, [initialDurationMinutes])

	React.useEffect(() => {
		if (lockedEnp) return
		setScheduledSlotIso(null)
	}, [notary?.id, notary?.isOnline, lockedEnp])

	/** Keep selected notary presence in sync with directory polls. */
	const directoryQ = useNotaryDirectoryQuery({})
	React.useEffect(() => {
		if (!notary?.id || !directoryQ.data) return
		const fresh = directoryQ.data.find(n => n.id === notary.id)
		if (!fresh) return
		if (fresh.isOnline === notary.isOnline) return
		setNotary(fresh)
	}, [directoryQ.data, notary])

	// Tour walks upload-form anchors that don't exist behind the KYC gate — dismiss
	// it so the identity-verification dialog is the only overlay.
	React.useEffect(() => {
		if (kycVerified || !profile) return
		if (currentTour !== BOOK_NOTARIZATION_TOUR || !isNextStepVisible) return

		markTourCompleted(BOOK_NOTARIZATION_TOUR)
		closeNextStep()
	}, [closeNextStep, currentTour, isNextStepVisible, kycVerified, profile])

	const [appointmentPurpose, setAppointmentPurpose] = React.useState<WizardAppointmentPurpose>(
		lockConsultationRen ? "consultation" : (lockedPurpose ?? "notarization")
	)
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode | null>(
		lockConsultationRen || lockNotarizationRen ? "remote" : null
	)
	const [clientAppearanceMode, setClientAppearanceMode] =
		React.useState<WizardClientAppearanceMode>("in_person")
	const [clientRecordingRequested, setClientRecordingRequested] = React.useState(false)
	const [highlightRecording, setHighlightRecording] = React.useState(false)
	const recordingNudgeShownRef = React.useRef(false)
	const recordingCheckboxRef = React.useRef<HTMLDivElement>(null)
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [uploadLimitMb, setUploadLimitMb] = React.useState<DocumentUploadLimitMb>(
		DOCUMENT_UPLOAD_LIMIT_BASE_MB
	)

	React.useEffect(() => {
		if (!lockConsultationRen && !lockNotarizationRen) return
		setAppointmentPurpose(lockConsultationRen ? "consultation" : "notarization")
		setSessionMode("remote")
	}, [lockConsultationRen, lockNotarizationRen])

	/** Consultation is REN-only — keep session mode in sync when purpose changes. */
	React.useEffect(() => {
		if (appointmentPurpose !== "consultation") return
		if (sessionMode !== "remote") setSessionMode("remote")
	}, [appointmentPurpose, sessionMode])

	React.useEffect(() => {
		if (sessionMode !== "hybrid") setClientAppearanceMode("in_person")
	}, [sessionMode])

	const createMutation = useCreateDocumentReviewRequestMutation()

	const title = resolveUploadRequestTitle(uploadedDocs, { appointmentPurpose })
	const isConsultation = appointmentPurpose === "consultation"
	const baseValid =
		sessionMode !== null &&
		canSubmitDocumentUpload({
			appointmentPurpose,
			documents: uploadedDocs,
			note,
			disclaimerAccepted,
		}) &&
		Boolean(title) &&
		(!(isConsultation || lockNotarizationRen) || isFutureSlot(scheduledSlotIso)) &&
		(!requiresNotaryPick || Boolean(notary)) &&
		(!lockedEnp || Boolean(lockedEnp.id))
	const isValid = canSubmitDocumentUploadWithOfflineSchedule({
		baseValid,
		requiresOfflineSchedule,
		scheduledSlotIso,
	})

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (
			!kycVerified ||
			!isValid ||
			!sessionMode ||
			!title ||
			createMutation.isPending ||
			docsUploading ||
			(requiresNotaryPick && !notary) ||
			(lockedEnp && !lockedEnp.id) ||
			(requiresOfflineSchedule && !scheduledSlotIso)
		)
			return

		if ((isConsultation || lockNotarizationRen) && !isFutureSlot(scheduledSlotIso)) {
			toast.error("Choose a date and time in the future for your appointment.")
			return
		}

		if (isConsultation && !disclaimerAccepted) {
			toast.error("Read and accept the Online Consultation Disclaimer to continue.")
			return
		}

		if (
			shouldNudgeRenRecordingPreference({
				sessionMode,
				recordingRequested: clientRecordingRequested,
				appointmentPurpose,
			}) &&
			!recordingNudgeShownRef.current
		) {
			recordingNudgeShownRef.current = true
			setHighlightRecording(true)
			recordingCheckboxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
			toast.message("Confirm whether you want this meeting recorded.")
			return
		}

		try {
			const created = await createMutation.mutateAsync({
				title,
				note: note.trim() || undefined,
				sessionMode,
				signingMode: "live",
				appointmentPurpose,
				...(sessionMode === "hybrid" ? { clientAppearanceMode } : {}),
				clientRecordingRequested:
					sessionMode === "remote" || sessionMode === "hybrid" ? clientRecordingRequested : false,
				documentTypeIds: [],
				enpId: targetEnpId ?? undefined,
				documents: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					displayName: doc.displayName,
				})),
				proposedSlots: scheduledSlotIso ? [scheduledSlotIso] : [],
				...(appointmentPurpose === "consultation"
					? {
							durationMinutes: consultationDurationMinutes,
							legalSpecializations,
							disclaimerAccepted,
						}
					: {}),
				...(appointmentPurpose === "consultation" ? {} : { uploadLimitMb }),
			})
			// Close immediately after create resolves — do not wait on navigation compile.
			onSubmitted?.()
			toast.success(
				lockedEnp
					? `Document sent to ${lockedEnp.displayName}.`
					: isFirmClient
						? requiresOfflineSchedule
							? "Document sent. Your firm’s notary will review it for the scheduled time."
							: "Document sent to your firm’s notary."
						: appointmentPurpose === "consultation"
							? `${
									uploadedDocs.length > 0 ? "Document uploaded." : "Consultation request submitted."
								} Requested time: ${
									scheduledSlotIso
										? formatConsultationSchedule(scheduledSlotIso, consultationDurationMinutes)
										: "—"
								}. A certified lawyer will confirm it with their quote.`
							: `Document uploaded. A certified notary will review it and contact you through ${brand.shortName}.`
			)
			void router.push(resolveCreatedDocumentReviewRedirectHref(created))
		} catch (error) {
			toast.error(mutationErrorMessage(error))
		}
	}

	if (profileQ.isLoading) {
		return <p className="text-muted-foreground px-5 py-5 text-sm sm:px-6">Loading your profile…</p>
	}

	if (profile && !kycVerified) {
		return (
			<div className="px-5 py-5 sm:px-6">
				<ProfileKycRequiredCard profile={profile} context="booking" />
			</div>
		)
	}

	return (
		<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
				{lockedEnp ? (
					<section className="space-y-3">
						<SectionHeading
							icon={UserMultiple02Icon}
							title="Your notary"
							description="This upload goes directly to your selected notary."
						/>
						<div className="border-primary/25 bg-primary/5 rounded-xl border px-4 py-3">
							<p className="text-sm font-semibold tracking-tight">{lockedEnp.displayName}</p>
							<p className="text-muted-foreground mt-0.5 text-xs">
								No approval needed — they receive your upload automatically.
							</p>
						</div>
					</section>
				) : isFirmClient ? (
					<section className="space-y-3">
						<SectionHeading
							icon={UserMultiple02Icon}
							title="Your firm’s notaries"
							description="Choose a notary from your law firm. Marketplace notaries cannot receive this upload."
						/>
						<NotaryPickerStep selectedId={notary?.id ?? null} onSelect={setNotary} pollPresence />
						{requiresOfflineSchedule && notary && !isConsultation ? (
							<FirmEnpScheduleSlots
								enpId={notary.id}
								selectedSlotIso={scheduledSlotIso}
								onSelectSlot={setScheduledSlotIso}
							/>
						) : null}
					</section>
				) : null}
				<UploadModeSection
					appointmentPurpose={appointmentPurpose}
					sessionMode={sessionMode}
					lockedToConsultationRen={lockConsultationRen}
					lockedPurpose={lockedPurpose}
					lockedToNotarizationRen={lockNotarizationRen}
					onAppointmentPurposeChange={purpose => {
						if (lockConsultationRen || lockNotarizationRen || lockedPurpose) return
						if (
							appointmentPurpose === "consultation" &&
							purpose !== "consultation" &&
							!requiresOfflineSchedule &&
							!initialScheduledAtIso?.trim()
						) {
							setScheduledSlotIso(null)
						}
						setAppointmentPurpose(purpose)
						setSessionMode(purpose === "consultation" ? "remote" : null)
						setClientRecordingRequested(false)
						setHighlightRecording(false)
						recordingNudgeShownRef.current = false
					}}
					onSessionModeChange={mode => {
						if (lockConsultationRen || lockNotarizationRen) return
						if (appointmentPurpose === "consultation" && mode !== "remote") return
						setSessionMode(mode)
						if (mode !== "remote" && mode !== "hybrid") setClientRecordingRequested(false)
						setHighlightRecording(false)
						recordingNudgeShownRef.current = false
					}}
					clientAppearanceMode={clientAppearanceMode}
					onClientAppearanceModeChange={setClientAppearanceMode}
					clientRecordingRequested={clientRecordingRequested}
					onClientRecordingRequestedChange={checked => {
						setClientRecordingRequested(checked)
						if (checked) setHighlightRecording(false)
					}}
					recordingHighlighted={highlightRecording}
					recordingCheckboxRef={recordingCheckboxRef}
				/>

				{lockNotarizationRen && scheduledSlotIso ? (
					<section className="border-primary/25 bg-primary/5 space-y-1 rounded-xl border px-4 py-3">
						<p className="text-sm font-semibold">Requested notarization schedule</p>
						<p className="text-muted-foreground text-sm">
							{formatConsultationSchedule(scheduledSlotIso, initialDurationMinutes)}
						</p>
						<p className="text-muted-foreground text-xs">
							Your ENP will confirm this time after reviewing your document.
						</p>
					</section>
				) : null}

				{isConsultation ? (
					<ConsultationDurationPicker
						value={consultationDurationMinutes}
						onChange={setConsultationDurationMinutes}
					/>
				) : null}

				{isConsultation && (!requiresNotaryPick || notary) ? (
					<ConsultationSchedulePicker
						value={scheduledSlotIso}
						onChange={setScheduledSlotIso}
						durationMinutes={consultationDurationMinutes}
						enpId={targetEnpId}
					/>
				) : null}

				{/* Under the time, where the client is deciding to book, not after they have. */}
				{isConsultation ? (
					<ConsultationDisclaimer
						accepted={disclaimerAccepted}
						onAcceptedChange={setDisclaimerAccepted}
					/>
				) : null}

				<section className="space-y-3">
					<SectionHeading
						icon={NoteIcon}
						title="Description"
						description={
							isConsultation
								? "Anything the lawyer should know when they contact you."
								: "Anything the notary or lawyer should know when they review your upload."
						}
					/>
					<div id={tourAnchors.notesOptional} className="space-y-1.5">
						<Label htmlFor="upload-note">Description (optional)</Label>
						<Textarea
							id="upload-note"
							placeholder={
								isConsultation
									? "What would you like to discuss with the lawyer…"
									: "Anything the notary should know when they contact you…"
							}
							value={note}
							onChange={e => setNote(e.target.value)}
							rows={3}
							className="min-h-20 resize-y"
						/>
					</div>
				</section>

				{/* After the description: which fields of law the concern falls under. */}
				{isConsultation ? (
					<LegalExpertiseFieldsPicker
						value={legalSpecializations}
						onChange={setLegalSpecializations}
					/>
				) : null}

				<section id={tourAnchors.documentUpload} className="space-y-3">
					<SectionHeading
						icon={File01Icon}
						title={
							isConsultation ? "Attach documents (optional for Consultation)" : "Attach documents"
						}
						description={
							isConsultation
								? "You can request a consultation without files. Attach PDFs if they help the lawyer prepare."
								: undefined
						}
					/>
					{requiresNotaryPick && !notary ? (
						<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
							Select one of your firm’s notaries above before attaching files.
						</p>
					) : (
						<DocumentsUploadStep
							notaryId={targetEnpId}
							uploaded={uploadedDocs}
							onChange={setUploadedDocs}
							onUploadingChange={setDocsUploading}
							skipTotalUploadLimit={isConsultation}
							uploadLimitMb={uploadLimitMb}
							allowUploadLimitChoice={!isConsultation}
							onUploadLimitChange={setUploadLimitMb}
						/>
					)}
				</section>
			</div>
			<div
				id={tourAnchors.submitUpload}
				className="border-border/70 bg-popover flex shrink-0 justify-end gap-2 border-t px-5 py-4 sm:px-6"
			>
				{onCancel ? (
					<Button type="button" variant="outline" onClick={onCancel}>
						Cancel
					</Button>
				) : null}
				<Button
					type="submit"
					disabled={!kycVerified || !isValid || createMutation.isPending || docsUploading}
					className="min-w-28"
				>
					{createMutation.isPending ? "Submitting…" : docsUploading ? "Uploading…" : "Submit"}
				</Button>
			</div>
		</form>
	)
}
