"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { File01Icon, NoteIcon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"
import { toast } from "sonner"

import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	isConsultationDurationMinutes,
	syncParticipantsToClientMode,
	type ConsultationDurationMinutes,
	type DocumentSigningDetails,
	type DocumentUploadLimitMb,
	type HybridParticipant,
	type NotaryDirectoryEntry,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import { EnpSessionPolicyNotice } from "@/features/appointments/components/quote-client-notice"
import { ConsultationDisclaimer } from "@/features/consultation/components/consultation-disclaimer"
import { LegalExpertiseFieldsPicker } from "@/features/consultation/components/legal-expertise-fields-picker"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import {
	BOOK_NOTARIZATION_TOUR,
	tourAnchors,
	UPLOAD_FORM_TOUR_STEP_INDEX,
} from "@/features/guided-tours/lib/tour-ids"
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
import {
	createDefaultSigningDetails,
	effectiveDocumentNotarizationMode,
	normalizeSigningDetails,
	validateSigningDetails,
	type UploadPartyStructure,
} from "../lib/document-signing-details"
import { canSubmitDocumentUploadWithOfflineSchedule } from "../lib/firm-offline-schedule-gate"
import {
	canSubmitDocumentUpload,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import { prepareHybridParticipantsForSubmit } from "../lib/hybrid-participants-submit"
import {
	createInitialNotarizationDocumentDetails,
	createInitialNotarizationRequestDetails,
	resolvePersistedNotarizationDocumentType,
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	type NotarizationDocumentDetails,
	type NotarizationRequestDetails,
} from "../lib/notarization-request-details"
import { ClientUploadPhoneGate, hasProfileMobile } from "./client-upload-phone-gate"
import {
	ConsultationDurationPicker,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
} from "./consultation-duration-picker"
import { ConsultationSchedulePicker } from "./consultation-schedule-picker"
import { DocumentPartyStructureStep } from "./document-party-structure-step"
import { DocumentSigningDetailsStep } from "./document-signing-details-step"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"
import { FirmEnpScheduleSlots } from "./firm-enp-schedule-slots"
import { NotarizationRequestDetailsStep } from "./notarization-request-details-step"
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
	lockedEnp?: {
		id: string
		displayName: string
		inviteToken?: string
		source?: "invite" | "directory"
		/** Saved policy when the caller already has it. Otherwise the directory row is used. */
		paymentCancellationPolicy?: string | null
	} | null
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
	const kycPathname = usePathname()
	const kycSearchParams = useSearchParams()
	const { currentTour, currentStep, isNextStepVisible, closeNextStep } = useNextStep()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const [phoneReady, setPhoneReady] = React.useState(false)
	const hasPhone = phoneReady || hasProfileMobile(profile?.phone)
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
	const lockedDirectoryEnp = lockedEnp?.id
		? directoryQ.data?.find(entry => entry.id === lockedEnp.id)
		: undefined
	const enpDisplayName = notary
		? `${notary.firstName} ${notary.lastName}`.trim()
		: lockedEnp?.displayName
	const enpPolicy =
		lockedEnp?.paymentCancellationPolicy?.trim() ||
		lockedDirectoryEnp?.paymentCancellationPolicy?.trim() ||
		notary?.paymentCancellationPolicy?.trim() ||
		null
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
	const [hybridParticipants, setHybridParticipants] = React.useState<HybridParticipant[]>([])
	const [note, setNote] = React.useState("")
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const [docsUploading, setDocsUploading] = React.useState(false)
	const [uploadLimitMb, setUploadLimitMb] = React.useState<DocumentUploadLimitMb>(
		DOCUMENT_UPLOAD_LIMIT_BASE_MB
	)
	/** Notarization: upload → document details. Consultation stays on one request step. */
	const [partyStructure, setPartyStructure] = React.useState<UploadPartyStructure | null>(null)
	const [wizardStep, setWizardStep] = React.useState<"request" | "details">("request")
	const [detailsAttempted, setDetailsAttempted] = React.useState(false)
	const [signingByFile, setSigningByFile] = React.useState<Record<string, DocumentSigningDetails>>(
		{}
	)
	const [notarizationRequest, setNotarizationRequest] = React.useState<NotarizationRequestDetails>(
		createInitialNotarizationRequestDetails
	)
	const [notarizationByFile, setNotarizationByFile] = React.useState<
		Record<string, NotarizationDocumentDetails>
	>({})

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
		if (sessionMode === "hybrid") return
		setClientAppearanceMode("in_person")
		setHybridParticipants(prev => syncParticipantsToClientMode(prev, "in_person"))
	}, [sessionMode])

	function changeClientAppearanceMode(next: WizardClientAppearanceMode) {
		setClientAppearanceMode(next)
		setHybridParticipants(prev => syncParticipantsToClientMode(prev, next))
	}

	/** Hybrid participants ready to send, or null after a toast when one is invalid. */
	function hybridParticipantsForSubmit(): HybridParticipant[] | null {
		if (sessionMode !== "hybrid") return []
		const prepared = prepareHybridParticipantsForSubmit(
			hybridParticipants,
			profile?.email ? [profile.email] : []
		)
		if (!prepared.ok) {
			toast.error(prepared.message)
			return null
		}
		return prepared.participants
	}

	React.useEffect(() => {
		const principalName = profile?.name.trim() ?? ""
		const uploadedIds = new Set(uploadedDocs.map(doc => doc.fileObjectId))
		setSigningByFile(current => {
			let changed = Object.keys(current).some(fileObjectId => !uploadedIds.has(fileObjectId))
			const next: Record<string, DocumentSigningDetails> = {}
			for (const doc of uploadedDocs) {
				const existing = current[doc.fileObjectId]
				if (!existing) {
					next[doc.fileObjectId] = createDefaultSigningDetails(
						principalName,
						partyStructure ?? "individual"
					)
					changed = true
					continue
				}
				let parties = existing.parties
				const currentPrincipalName = parties[0]?.name ?? ""
				if (principalName && currentPrincipalName !== principalName) {
					parties = parties.map((party, index) =>
						index === 0 ? { ...party, name: principalName } : party
					)
					changed = true
				}
				const principalCapacity =
					effectiveDocumentNotarizationMode(existing, sessionMode) === "remote"
						? "individual"
						: existing.principalCapacity
				if (principalCapacity !== existing.principalCapacity) changed = true
				next[doc.fileObjectId] =
					parties === existing.parties && principalCapacity === existing.principalCapacity
						? existing
						: { ...existing, parties, principalCapacity }
			}
			return changed ? next : current
		})
	}, [partyStructure, profile?.name, sessionMode, uploadedDocs])

	function signingDetailsFor(fileObjectId: string): DocumentSigningDetails {
		return (
			signingByFile[fileObjectId] ??
			createDefaultSigningDetails(profile?.name ?? "", partyStructure ?? "individual")
		)
	}

	/** Several documents: each one carries its own party setting and notarization mode. */
	const perDocumentSettings = uploadedDocs.length > 1 && appointmentPurpose !== "consultation"

	/** Signing details as they are validated and sent, with the document's own mode filled in. */
	function submittedSigningDetailsFor(fileObjectId: string): DocumentSigningDetails {
		const details = signingDetailsFor(fileObjectId)
		if (!perDocumentSettings) return details
		const notarizationMode = effectiveDocumentNotarizationMode(details, sessionMode)
		return normalizeSigningDetails(notarizationMode ? { ...details, notarizationMode } : details)
	}

	function choosePartyStructure(next: UploadPartyStructure) {
		if (next === partyStructure) return
		setPartyStructure(next)
		// Drop party entries made for the other choice so later steps start clean.
		setSigningByFile({})
		setDetailsAttempted(false)
	}

	function notarizationDetailsFor(fileObjectId: string): NotarizationDocumentDetails {
		return notarizationByFile[fileObjectId] ?? createInitialNotarizationDocumentDetails()
	}

	// Book Notarization tour: after the upload step, open document details so the
	// party-structure and mode anchors exist.
	const tourPastUploadStep =
		currentTour === BOOK_NOTARIZATION_TOUR &&
		isNextStepVisible &&
		currentStep > UPLOAD_FORM_TOUR_STEP_INDEX
	React.useEffect(() => {
		if (!tourPastUploadStep || wizardStep !== "request") return
		if (!partyStructure) {
			setPartyStructure("individual")
			setSigningByFile({})
		}
		setWizardStep("details")
	}, [partyStructure, tourPastUploadStep, wizardStep])

	// Removing a file on Step 1 drops its Step 2 details; the other documents keep theirs.
	React.useEffect(() => {
		const ids = new Set(uploadedDocs.map(doc => doc.fileObjectId))
		const prune = <T,>(current: Record<string, T>) => {
			const stale = Object.keys(current).filter(id => !ids.has(id))
			if (stale.length === 0) return current
			const next = { ...current }
			for (const id of stale) delete next[id]
			return next
		}
		setSigningByFile(prune)
		setNotarizationByFile(prune)
	}, [uploadedDocs])

	const createMutation = useCreateDocumentReviewRequestMutation()

	function canAdvanceFromUploadStep(): boolean {
		if (!hasPhone || uploadedDocs.length < 1 || docsUploading) return false
		if (requiresNotaryPick && !notary) return false
		if (requiresOfflineSchedule && !isFutureSlot(scheduledSlotIso)) return false
		return true
	}

	function advanceFromRequestStep() {
		if (!canAdvanceFromUploadStep()) return
		setDetailsAttempted(false)
		setWizardStep("details")
	}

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
	const wizardSteps = isConsultation
		? [{ key: "request" as const, label: "Request details" }]
		: [
				{ key: "request" as const, label: "Upload document" },
				{ key: "details" as const, label: "Document details" },
			]
	const activeWizardIndex = wizardSteps.findIndex(step => step.key === wizardStep)

	function collectDocumentDetailErrors(): string[] {
		const errors: string[] = []
		for (const doc of uploadedDocs) {
			const label = doc.displayName?.trim() || "Document"
			const signing = validateSigningDetails(submittedSigningDetailsFor(doc.fileObjectId), {
				clientEmail: profile?.email,
				requireWitnessEmail: sessionMode !== "hybrid",
			})
			if (!signing.valid) {
				errors.push(...signing.errors.map(error => `${label}: ${error}`))
			}
			const notarization = validateNotarizationDocumentDetails(
				notarizationDetailsFor(doc.fileObjectId)
			)
			if (!notarization.valid) {
				errors.push(...notarization.errors.map(error => `${label}: ${error}`))
			}
		}
		const appointment = validateNotarizationAppointment(notarizationRequest.scheduledNotarizationAt)
		if (!appointment.valid) errors.push(...appointment.errors)
		return errors
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (
			!kycVerified ||
			!hasPhone ||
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
		if (!isConsultation && wizardStep !== "details") return
		if (!isConsultation) {
			if ((!perDocumentSettings && !partyStructure) || !sessionMode) {
				setDetailsAttempted(true)
				return
			}
			if (hybridParticipantsForSubmit() === null) return
			const detailErrors = collectDocumentDetailErrors()
			if (detailErrors.length > 0) {
				setDetailsAttempted(true)
				return
			}
		}

		if ((isConsultation || lockNotarizationRen) && !isFutureSlot(scheduledSlotIso)) {
			toast.error("Choose a date and time in the future for your appointment.")
			return
		}

		if (isConsultation && !disclaimerAccepted) {
			toast.error("Read and accept the Online Consultation Disclaimer to continue.")
			return
		}

		const participantsToSend = hybridParticipantsForSubmit()
		if (participantsToSend === null) return

		try {
			const preferredNotarizationAtIso = isConsultation
				? undefined
				: new Date(notarizationRequest.scheduledNotarizationAt).toISOString()
			const created = await createMutation.mutateAsync({
				title,
				note: note.trim() || undefined,
				sessionMode,
				signingMode: "live",
				scheduledNotarizationAt: preferredNotarizationAtIso,
				appointmentPurpose,
				...(sessionMode === "hybrid" ? { clientAppearanceMode } : {}),
				hybridParticipants: participantsToSend,
				documentTypeIds: [],
				enpId: targetEnpId ?? undefined,
				enpClientInviteToken: lockedEnp?.inviteToken,
				...(lockedEnp?.source === "directory" || (!lockedEnp && Boolean(notary?.id))
					? { enpSelectedByClient: true }
					: {}),
				documents: uploadedDocs.map(doc => {
					const details = notarizationDetailsFor(doc.fileObjectId)
					if (isConsultation) {
						return { fileObjectId: doc.fileObjectId, displayName: doc.displayName }
					}
					const persisted = resolvePersistedNotarizationDocumentType(details)
					return {
						fileObjectId: doc.fileObjectId,
						displayName: doc.displayName,
						...(persisted
							? {
									documentType: persisted.documentType,
									phDocumentType: persisted.phDocumentType,
									...(persisted.documentTypeOther
										? { documentTypeOther: persisted.documentTypeOther }
										: {}),
								}
							: {}),
						purposeOfNotarization: details.purposeOfNotarization.trim(),
						signingDetails: submittedSigningDetailsFor(doc.fileObjectId),
					}
				}),
				proposedSlots: scheduledSlotIso
					? [scheduledSlotIso]
					: preferredNotarizationAtIso
						? [preferredNotarizationAtIso]
						: [],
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
		// Re-add upload=1 (stripped after auto-open) so finishing KYC returns the client
		// straight into this upload — with the invite-locked notary still applied.
		const kycReturnParams = new URLSearchParams(kycSearchParams.toString())
		kycReturnParams.set("upload", "1")
		return (
			<div className="px-5 py-5 sm:px-6">
				<ProfileKycRequiredCard
					profile={profile}
					context="booking"
					returnTo={`${kycPathname}?${kycReturnParams.toString()}`}
				/>
			</div>
		)
	}

	return (
		<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
				<nav aria-label="Upload request progress">
					{wizardSteps.length > 1 ? (
						<p className="text-muted-foreground mb-2 text-xs">
							{activeWizardIndex + 1} of {wizardSteps.length}
						</p>
					) : null}
					<ol className="flex items-center">
						{wizardSteps.map((step, index) => (
							<React.Fragment key={step.key}>
								<li
									aria-current={index === activeWizardIndex ? "step" : undefined}
									className={cn(
										"flex min-w-0 items-center gap-2 text-xs font-medium",
										index === activeWizardIndex
											? "text-foreground"
											: index < activeWizardIndex
												? "text-primary"
												: "text-muted-foreground"
									)}
								>
									<span
										className={cn(
											"flex size-7 shrink-0 items-center justify-center rounded-full border text-xs",
											index === activeWizardIndex
												? "border-primary bg-primary text-primary-foreground"
												: index < activeWizardIndex
													? "border-primary bg-primary/10"
													: "border-border bg-muted/40"
										)}
									>
										{index + 1}
									</span>
									<span className="truncate">{step.label}</span>
								</li>
								{index < wizardSteps.length - 1 ? (
									<span
										aria-hidden="true"
										className={cn(
											"mx-2 h-px min-w-5 flex-1",
											index < activeWizardIndex ? "bg-primary/50" : "bg-border"
										)}
									/>
								) : null}
							</React.Fragment>
						))}
					</ol>
				</nav>
				{wizardStep === "request" ? (
					<>
						{/* Step 1 holds only the files (plus the firm notary they go to). */}
						<section id={tourAnchors.documentUpload} className="space-y-3">
							<SectionHeading
								icon={File01Icon}
								title={
									isConsultation
										? "Attach documents (optional for Consultation)"
										: "Attach documents"
								}
								description={
									isConsultation
										? "You can request a consultation without files. Attach PDFs if they help the lawyer prepare."
										: undefined
								}
							/>
							<ClientUploadPhoneGate phone={profile?.phone} onSaved={() => setPhoneReady(true)}>
								{requiresNotaryPick && !notary ? (
									<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
										Select one of your firm’s notaries below before attaching files.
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
										showJuratUploadNotice
									/>
								)}
							</ClientUploadPhoneGate>
						</section>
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
								<NotaryPickerStep
									selectedId={notary?.id ?? null}
									onSelect={setNotary}
									pollPresence
								/>
							</section>
						) : null}
						{isConsultation ? (
							<>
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
										setWizardStep("request")
									}}
									onSessionModeChange={mode => {
										if (lockConsultationRen || lockNotarizationRen) return
										if (appointmentPurpose === "consultation" && mode !== "remote") return
										setSessionMode(mode)
									}}
									clientAppearanceMode={clientAppearanceMode}
									onClientAppearanceModeChange={changeClientAppearanceMode}
									hybridParticipants={hybridParticipants}
									onHybridParticipantsChange={setHybridParticipants}
									hybridParticipantsDisabled={createMutation.isPending}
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

								{isConsultation ? (
									<ConsultationDisclaimer
										accepted={disclaimerAccepted}
										onAcceptedChange={setDisclaimerAccepted}
									/>
								) : null}

								{isConsultation ? (
									<section className="space-y-3">
										<SectionHeading
											icon={NoteIcon}
											title="Description"
											description="Anything the lawyer should know when they contact you."
										/>
										<div id={tourAnchors.notesOptional} className="space-y-1.5">
											<Label htmlFor="upload-note">Description (optional)</Label>
											<Textarea
												id="upload-note"
												placeholder="What would you like to discuss with the lawyer…"
												value={note}
												onChange={e => setNote(e.target.value)}
												rows={3}
												className="min-h-20 resize-y"
											/>
										</div>
									</section>
								) : null}

								{isConsultation ? (
									<LegalExpertiseFieldsPicker
										value={legalSpecializations}
										onChange={setLegalSpecializations}
									/>
								) : null}
								{isConsultation ? (
									<EnpSessionPolicyNotice enpName={enpDisplayName} enpPolicy={enpPolicy} />
								) : null}
							</>
						) : null}
					</>
				) : (
					<div className="space-y-8">
						{requiresOfflineSchedule && notary && !isConsultation ? (
							<FirmEnpScheduleSlots
								enpId={notary.id}
								selectedSlotIso={scheduledSlotIso}
								onSelectSlot={setScheduledSlotIso}
							/>
						) : null}

						{isConsultation ? (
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
									setWizardStep("request")
								}}
								onSessionModeChange={mode => {
									if (lockConsultationRen || lockNotarizationRen) return
									if (appointmentPurpose === "consultation" && mode !== "remote") return
									setSessionMode(mode)
								}}
								clientAppearanceMode={clientAppearanceMode}
								onClientAppearanceModeChange={changeClientAppearanceMode}
								hybridParticipants={hybridParticipants}
								onHybridParticipantsChange={setHybridParticipants}
								hybridParticipantsDisabled={createMutation.isPending}
							/>
						) : null}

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
						{detailsAttempted ? (
							<ul className="text-destructive list-disc space-y-1 pl-5 text-sm" role="alert">
								{[
									...(!partyStructure
										? ["Choose whether this is a single party or multiple parties."]
										: []),
									...(!sessionMode ? ["Choose a mode of notarization."] : []),
									...collectDocumentDetailErrors(),
								].map(error => (
									<li key={error}>{error}</li>
								))}
							</ul>
						) : null}
						{!perDocumentSettings ? (
							<DocumentPartyStructureStep
								value={partyStructure}
								onChange={choosePartyStructure}
								disabled={createMutation.isPending}
							/>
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
							}}
							onSessionModeChange={mode => {
								if (lockConsultationRen || lockNotarizationRen) return
								if (appointmentPurpose === "consultation" && mode !== "remote") return
								setSessionMode(mode)
							}}
							clientAppearanceMode={clientAppearanceMode}
							onClientAppearanceModeChange={changeClientAppearanceMode}
							hybridParticipants={hybridParticipants}
							onHybridParticipantsChange={setHybridParticipants}
							hybridParticipantsDisabled={createMutation.isPending}
						/>
						{partyStructure || perDocumentSettings ? (
							<section className="space-y-3">
								<h3 className="text-sm font-semibold">Signing details</h3>
								<div className="space-y-4">
									{uploadedDocs.map((doc, index) => (
										<DocumentSigningDetailsStep
											key={doc.fileObjectId}
											documentName={doc.displayName}
											idPrefix={`upload-doc-${index}-`}
											value={signingDetailsFor(doc.fileObjectId)}
											onChange={next =>
												setSigningByFile(current => ({ ...current, [doc.fileObjectId]: next }))
											}
											principalName={profile?.name}
											clientEmail={profile?.email}
											sessionMode={sessionMode ?? undefined}
											disabled={createMutation.isPending}
											lockedPartyStructure={
												perDocumentSettings ? undefined : (partyStructure ?? undefined)
											}
											showNotarizationMode={perDocumentSettings}
										/>
									))}
								</div>
							</section>
						) : null}
						<section className="space-y-3">
							<h3 className="text-sm font-semibold">Notarization details</h3>
							<NotarizationRequestDetailsStep
								documents={uploadedDocs}
								detailsByFile={notarizationByFile}
								onDocumentChange={(fileObjectId, value) =>
									setNotarizationByFile(current => ({ ...current, [fileObjectId]: value }))
								}
								scheduledNotarizationAt={notarizationRequest.scheduledNotarizationAt}
								onScheduleChange={scheduledNotarizationAt =>
									setNotarizationRequest(current => ({ ...current, scheduledNotarizationAt }))
								}
								notarizationType="acknowledgment"
								disabled={createMutation.isPending}
								showErrors={detailsAttempted}
							/>
						</section>
						<EnpSessionPolicyNotice enpName={enpDisplayName} enpPolicy={enpPolicy} />
					</div>
				)}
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
				{wizardStep === "details" ? (
					<Button
						type="button"
						variant="outline"
						onClick={() => {
							setDetailsAttempted(false)
							setWizardStep("request")
						}}
						disabled={createMutation.isPending}
					>
						Back
					</Button>
				) : null}
				<Button
					type={
						wizardStep === "details" || (wizardStep === "request" && isConsultation)
							? "submit"
							: "button"
					}
					onClick={event => {
						if (wizardStep === "request" && !isConsultation) {
							event.preventDefault()
							advanceFromRequestStep()
							return
						}
						// Continue and Submit are the same button. The second click of a
						// double-click arrives after step 2 opens and must not send the request.
						if (event.detail > 1) event.preventDefault()
					}}
					disabled={
						!kycVerified ||
						!hasPhone ||
						(wizardStep === "request" &&
							(isConsultation ? !isValid : !canAdvanceFromUploadStep())) ||
						(wizardStep === "details" &&
							(!isValid || (!perDocumentSettings && !partyStructure))) ||
						createMutation.isPending ||
						docsUploading
					}
					className="min-w-28"
				>
					{createMutation.isPending
						? "Submitting…"
						: docsUploading
							? "Uploading…"
							: wizardStep === "request" && !isConsultation
								? "Continue to document details"
								: "Submit request"}
				</Button>
			</div>
		</form>
	)
}
