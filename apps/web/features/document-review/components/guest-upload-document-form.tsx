"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { File01Icon, NoteIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	syncParticipantsToClientMode,
	type ConsultationDurationMinutes,
	type HybridParticipant,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { shouldNudgeRenRecordingPreference } from "@/features/appointments/components/ren-recording-preference-checkbox"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { ConsultationDisclaimer } from "@/features/consultation/components/consultation-disclaimer"
import { LegalExpertiseFieldsPicker } from "@/features/consultation/components/legal-expertise-fields-picker"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import type {
	WizardAppointmentPurpose,
	WizardClientAppearanceMode,
	WizardSessionMode,
} from "../lib/constants"
import { isFutureSlot } from "../lib/consultation-schedule"
import {
	canSubmitDocumentUpload,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import { prepareHybridParticipantsForSubmit } from "../lib/hybrid-participants-submit"
import {
	LANDING_PENDING_UPLOAD_RESUME_PATH,
	saveLandingPendingUploadDraft,
} from "../lib/landing-pending-upload-draft"
import {
	ConsultationDurationPicker,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
} from "./consultation-duration-picker"
import { ConsultationSchedulePicker } from "./consultation-schedule-picker"
import {
	DocumentsUploadStep,
	type LocalPendingDocument,
	type UploadedDocument,
} from "./documents-upload-step"
import { UploadModeSection } from "./upload-mode-section"

interface GuestUploadDocumentFormProps {
	onCancel?: () => void
	onSubmitted?: () => void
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

export function GuestUploadDocumentForm({ onCancel, onSubmitted }: GuestUploadDocumentFormProps) {
	const router = useRouter()
	const [appointmentPurpose, setAppointmentPurpose] =
		React.useState<WizardAppointmentPurpose>("notarization")
	const [sessionMode, setSessionMode] = React.useState<WizardSessionMode | null>(null)
	const [clientAppearanceMode, setClientAppearanceMode] =
		React.useState<WizardClientAppearanceMode>("in_person")
	const [hybridParticipants, setHybridParticipants] = React.useState<HybridParticipant[]>([])
	const [clientRecordingRequested, setClientRecordingRequested] = React.useState(false)
	const [highlightRecording, setHighlightRecording] = React.useState(false)
	const recordingNudgeShownRef = React.useRef(false)
	const recordingCheckboxRef = React.useRef<HTMLDivElement>(null)
	const [note, setNote] = React.useState("")
	const [localDocs, setLocalDocs] = React.useState<LocalPendingDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [isSaving, setIsSaving] = React.useState(false)
	const [consultationDurationMinutes, setConsultationDurationMinutes] =
		React.useState<ConsultationDurationMinutes>(DEFAULT_CONSULTATION_DURATION_MINUTES)
	/** Consultation only — the fields of law the concern falls under (`LEGAL_EXPERTISE_FIELDS`). */
	const [legalSpecializations, setLegalSpecializations] = React.useState<string[]>([])
	/** Required before a guest consultation can be sent; see `ConsultationDisclaimer`. */
	const [disclaimerAccepted, setDisclaimerAccepted] = React.useState(false)
	const [consultationScheduledAtIso, setConsultationScheduledAtIso] = React.useState<string | null>(
		null
	)

	const uploadedDocsForTitle: UploadedDocument[] = localDocs.map(doc => ({
		fileObjectId: doc.localId,
		displayName: doc.displayName,
		sizeBytes: doc.sizeBytes,
		mimeType: doc.mimeType,
	}))
	const title = resolveUploadRequestTitle(uploadedDocsForTitle, { appointmentPurpose })
	const isConsultation = appointmentPurpose === "consultation"
	const isValid =
		sessionMode !== null &&
		canSubmitDocumentUpload({
			appointmentPurpose,
			documents: uploadedDocsForTitle,
			note,
			disclaimerAccepted,
		}) &&
		Boolean(title) &&
		(!isConsultation || isFutureSlot(consultationScheduledAtIso))

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!isValid || !sessionMode || docsUploading || isSaving) return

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

		let participantsToSave: HybridParticipant[] = []
		if (sessionMode === "hybrid") {
			const prepared = prepareHybridParticipantsForSubmit(hybridParticipants)
			if (!prepared.ok) {
				toast.error(prepared.message)
				return
			}
			participantsToSave = prepared.participants
		}

		setIsSaving(true)
		try {
			await saveLandingPendingUploadDraft({
				appointmentPurpose,
				sessionMode,
				clientAppearanceMode: sessionMode === "hybrid" ? clientAppearanceMode : undefined,
				hybridParticipants: sessionMode === "hybrid" ? participantsToSave : undefined,
				clientRecordingRequested:
					sessionMode === "remote" || sessionMode === "hybrid" ? clientRecordingRequested : false,
				durationMinutes:
					appointmentPurpose === "consultation" ? consultationDurationMinutes : undefined,
				legalSpecializations:
					appointmentPurpose === "consultation" ? legalSpecializations : undefined,
				disclaimerAccepted: appointmentPurpose === "consultation" ? disclaimerAccepted : undefined,
				scheduledAtIso:
					appointmentPurpose === "consultation"
						? (consultationScheduledAtIso ?? undefined)
						: undefined,
				note: note.trim() || undefined,
				files: localDocs.map(doc => ({
					id: doc.localId,
					file: doc.file,
					displayName: doc.displayName,
					sizeBytes: doc.sizeBytes,
					mimeType: doc.mimeType,
				})),
			})
			savePostLoginRedirect(LANDING_PENDING_UPLOAD_RESUME_PATH)
			onSubmitted?.()
			router.push("/register")
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Could not save your upload. Try again."
			toast.error(message)
		} finally {
			setIsSaving(false)
		}
	}

	return (
		<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
				<UploadModeSection
					appointmentPurpose={appointmentPurpose}
					sessionMode={sessionMode}
					onAppointmentPurposeChange={purpose => {
						setAppointmentPurpose(purpose)
						setSessionMode(purpose === "consultation" ? "remote" : null)
						setClientRecordingRequested(false)
						setHighlightRecording(false)
						recordingNudgeShownRef.current = false
					}}
					onSessionModeChange={mode => {
						if (appointmentPurpose === "consultation" && mode !== "remote") return
						setSessionMode(mode)
						if (mode !== "hybrid") {
							setClientAppearanceMode("in_person")
							setHybridParticipants(prev => syncParticipantsToClientMode(prev, "in_person"))
						}
						if (mode !== "remote" && mode !== "hybrid") setClientRecordingRequested(false)
						setHighlightRecording(false)
						recordingNudgeShownRef.current = false
					}}
					clientAppearanceMode={clientAppearanceMode}
					onClientAppearanceModeChange={mode => {
						setClientAppearanceMode(mode)
						setHybridParticipants(prev => syncParticipantsToClientMode(prev, mode))
					}}
					hybridParticipants={hybridParticipants}
					onHybridParticipantsChange={setHybridParticipants}
					hybridParticipantsDisabled={isSaving}
					clientRecordingRequested={clientRecordingRequested}
					onClientRecordingRequestedChange={checked => {
						setClientRecordingRequested(checked)
						if (checked) setHighlightRecording(false)
					}}
					recordingHighlighted={highlightRecording}
					recordingCheckboxRef={recordingCheckboxRef}
				/>

				{isConsultation ? (
					<ConsultationDurationPicker
						value={consultationDurationMinutes}
						onChange={setConsultationDurationMinutes}
					/>
				) : null}

				{isConsultation ? (
					<ConsultationSchedulePicker
						value={consultationScheduledAtIso}
						onChange={setConsultationScheduledAtIso}
						durationMinutes={consultationDurationMinutes}
					/>
				) : null}

				{/* Same disclaimer a signed-in client sees, under the time for the same reason. */}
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
						<Label htmlFor="guest-upload-note">Description (optional)</Label>
						<Textarea
							id="guest-upload-note"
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
								? "Optional for consultations. Your files stay on this device until you create an account."
								: "Your files stay on this device until you create an account. After sign-up, verify your identity and we will submit them for notary review."
						}
					/>
					<DocumentsUploadStep
						guestMode
						uploaded={[]}
						onChange={() => {}}
						localUploaded={localDocs}
						onLocalChange={setLocalDocs}
						onUploadingChange={setDocsUploading}
						skipTotalUploadLimit={isConsultation}
					/>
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
				<Button type="submit" disabled={!isValid || isSaving || docsUploading} className="min-w-28">
					{isSaving ? "Saving…" : docsUploading ? "Preparing…" : "Continue to sign up"}
				</Button>
			</div>
		</form>
	)
}
