"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { File01Icon, NoteIcon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type { ContractRouterClient } from "@orpc/contract"
import { useNextStep } from "nextstepjs"
import { toast } from "sonner"

import {
	CONSULTATION_SLOT_TAKEN_MESSAGE,
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	isConsultationDurationMinutes,
	isRenSessionDurationMinutes,
	syncParticipantsToClientMode,
	type ConsultationDurationMinutes,
	type DocumentUploadLimitMb,
	type HybridParticipant,
	type NotaryDirectoryEntry,
	type RenSessionDurationMinutes,
	type UserProfile,
	type v1Contract,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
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
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { useMobileKeyboardOpen } from "@/core/hooks/use-mobile-keyboard-open"
import { isGuidedUploadEnabled } from "@/core/lib/guided-upload-flag"
import { isoToManilaDateTimeLocal, manilaDateTimeLocalToIso } from "@/core/lib/manila-date-bounds"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import { useNotaryDirectoryQuery } from "@/features/appointments/api/appointments.hooks"
import { RenRecordingPreferenceCheckbox } from "@/features/appointments/components/ren-recording-preference-checkbox"
import { renRecordingAvailable } from "@/features/appointments/lib/ren-recording-availability"
import { LegalExpertiseFieldsPicker } from "@/features/consultation/components/legal-expertise-fields-picker"
import { notarizationRefusalMessage } from "@/features/consultation/lib/notarization-availability"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { CreatePageGuide } from "@/features/document-review/components/create-page-guide"
import {
	clearEnpClientInviteTarget,
	effectiveLockedEnpForUpload,
	stripLockedEnpSearchParams,
} from "@/features/enp-client-invite/lib/enp-client-invite-target"
import { markTourCompleted } from "@/features/guided-tours/lib/tour-completion"
import {
	BOOK_NOTARIZATION_TOUR,
	tourAnchors,
	UPLOAD_DETAILS_TOUR_STEP_INDEX,
	UPLOAD_FORM_TOUR_STEP_INDEX,
} from "@/features/guided-tours/lib/tour-ids"
import { ProfileKycRequiredCard } from "@/features/kyc/components/profile-kyc-required-card"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { bookAppointmentHref } from "@/features/notary-directory/lib/book-appointment-tabs"
import { useUpdateAuthProfileMutation } from "@/features/onboarding/api/profile-onboarding.hooks"

import { useCreateDocumentReviewRequestMutation } from "../api/document-review.hooks"
import type {
	WizardAppointmentPurpose,
	WizardClientAppearanceMode,
	WizardSessionMode,
} from "../lib/constants"
import {
	formatConsultationSchedule,
	isFutureSlot,
	shouldShowConsultationSchedulePicker,
} from "../lib/consultation-schedule"
import {
	copyDocumentDetailsFrom,
	copySourceOptions,
	restoreDocumentEntry,
} from "../lib/copy-document-details"
import { resolveCreatedDocumentReviewRedirectHref } from "../lib/document-review-detail-route"
import {
	canSubmitDocumentUpload,
	resolveUploadRequestTitle,
} from "../lib/group-uploaded-documents-by-type"
import { deriveGuidedSteps } from "../lib/guided-upload-steps"
import { prepareHybridParticipantsForSubmit } from "../lib/hybrid-participants-submit"
import {
	autofillPlansMatch,
	copyEligibleNotarizationDetails,
	createInitialNotarizationDocumentDetails,
	createInitialNotarizationRequestDetails,
	isUntouchedNotarizationDetails,
	noteNewlyAddedUploadIds,
	planNotarizationDetailsAutofill,
	propagateAutofillDetailsWhileEnabled,
	resolveNotarizationDocumentDetails,
	seedNewlyAddedDocumentDetails,
	validateNotarizationAppointment,
	validateNotarizationDocumentDetails,
	type NotarizationAutofillPlan,
	type NotarizationDocumentDetails,
	type NotarizationDocumentDetailsOptions,
	type NotarizationRequestDetails,
} from "../lib/notarization-request-details"
import { firstInvalidField, revealAndFocusFirstInvalidField } from "../lib/scroll-form-error"
import { seedUploadFromCancelledReview } from "../lib/seed-upload-from-cancelled-review"
import {
	canShowNextQuoteDocument,
	canShowPreviousQuoteDocument,
	clampQuoteDocumentPage,
	pageIndexForDocumentId,
	quoteDocumentPositionLabel,
	shouldPaginateQuoteDocuments,
} from "../lib/send-quote-document-pages"
import {
	copyEligibleUploadDocumentDraft,
	createUploadDocumentDraft,
	describeUploadDocumentDraftErrors,
	documentUploadLabel,
	isUntouchedUploadDocumentDraft,
	legalNamePartsEqual,
	legalNamePartsFromSigner,
	planUploadDraftAutofill,
	propagateUploadDraftAutofillWhileEnabled,
	propagateUploaderLegalName,
	requestSessionModeFromDrafts,
	resolveUploadDocumentDraft,
	seedNewlyAddedUploadDrafts,
	summarizeUploadDocumentDraftErrors,
	syncUploaderIdentity,
	uploadDraftAutofillPlansMatch,
	uploadDraftToSigningDetails,
	uploaderAppearanceFromDrafts,
	uploaderLegalNameChanged,
	validateUploadDocumentDraft,
	withClientUploadDefaults,
	type UploadDocumentDraft,
	type UploadDraftAutofillPlan,
	type UploaderIdentity,
} from "../lib/upload-document-draft"
import { isUploadLocationVerificationRequiredError } from "../lib/upload-location-error"
import { useUploadGuide } from "../lib/use-upload-guide"
import { ClientUploadPhoneGate, hasProfileMobile } from "./client-upload-phone-gate"
import {
	ConsultationDurationPicker,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
} from "./consultation-duration-picker"
import { ConsultationSchedulePicker } from "./consultation-schedule-picker"
import { DocumentsUploadStep, type UploadedDocument } from "./documents-upload-step"
import { NotarizationAppointmentCard, type AppointmentTimingMode } from "./notarization-request-details-step"
import { NotaryPickerStep } from "./notary-picker-step"
import { DEFAULT_REN_SESSION_DURATION_MINUTES } from "./session-duration-picker"
import { UploadedDocumentsOpenList } from "./open-uploaded-document-button"
import { UploadDocumentDetailsCard } from "./upload-document-details-card"
import { UploadGuideBar, UploadGuideOverlay, UploadGuideSpacer } from "./upload-guide-ui"
import { UploadModeSection } from "./upload-mode-section"
import { UploadedDocumentsSheet } from "./uploaded-documents-sheet"

/** Client uploads: the notary sets the document type and notarial act on the quote. */
const CLIENT_DOCUMENT_DETAILS_OPTIONS: NotarizationDocumentDetailsOptions = {
	requireDocumentType: false,
	requirePurpose: false,
}

const rmsHandoffClient = orpcClient as unknown as ContractRouterClient<
	Pick<typeof v1Contract, "partnerConnect">
>

function pruneNotarizationDetails(
	current: Record<string, NotarizationDocumentDetails>,
	ids: readonly string[]
): Record<string, NotarizationDocumentDetails> {
	const idSet = new Set(ids)
	const stale = Object.keys(current).filter(id => !idSet.has(id))
	if (stale.length === 0) return current
	const next = { ...current }
	for (const id of stale) delete next[id]
	return next
}

type AutofillOverwriteRow = {
	fileObjectId: string
	documentName: string
	field: string
	label: string
	fromLabel: string
	toLabel: string
}

type AutofillPreviewState = {
	details: NotarizationAutofillPlan
	drafts: UploadDraftAutofillPlan
}

function groupAutofillOverwrites(overwrites: readonly AutofillOverwriteRow[]) {
	const groups: {
		fileObjectId: string
		documentName: string
		rows: AutofillOverwriteRow[]
	}[] = []
	for (const row of overwrites) {
		const last = groups[groups.length - 1]
		if (last && last.fileObjectId === row.fileObjectId) last.rows.push(row)
		else
			groups.push({ fileObjectId: row.fileObjectId, documentName: row.documentName, rows: [row] })
	}
	return groups
}

function mutationErrorMessage(error: unknown): string {
	// T-007 §9: a revoked or unapproved ENP reads the same here as on the booking card.
	return notarizationRefusalMessage(
		getOrpcMutationErrorMessage(error, "Could not submit your upload. Try again.")
	)
}

interface PrincipalUploadDocumentFormProps {
	pageLayout?: boolean
	rmsHandoffToken?: string
	/** Cancelled open-pool review to restore into this create form. */
	seedFromCancelledId?: string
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
	/** True once a file is selected, so an empty modal can close without a warning. */
	onHasSelectedFiles?: (hasFiles: boolean) => void
	/**
	 * The server rejected the submit with UPLOAD_LOCATION_VERIFICATION_REQUIRED. The host
	 * re-opens the location gate. Form state is kept and nothing is resubmitted automatically.
	 */
	onUploadLocationVerificationRequired?: () => void
	/**
	 * Runs the location check as the last step of submit, after the form is valid. Resolves false
	 * when the user closes the check; the form is kept and nothing is submitted.
	 */
	ensureLocationVerified?: () => Promise<boolean>
	/**
	 * Page layout: on Document details this gets the step's "back to upload documents"
	 * action (null on the upload step), so the page header's back icon can use it.
	 */
	onBackToUploadChange?: (back: (() => void) | null) => void
	/** After a cancelled review is seeded, strip `fromCancelled` from the URL. */
	onCancelledSeedApplied?: () => void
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

/**
 * Mobile Document details: bring the first missing field on screen. A field inside a
 * collapsed signer opens that signer first. Text fields are not focused, so the
 * keyboard does not pop up over the field the user is being shown.
 */
function revealMobileMissingField(container: HTMLElement) {
	const visible = firstInvalidField(container)?.focus ?? null
	const collapsed = container.querySelector<HTMLElement>(
		'[data-signer-body][hidden] [aria-invalid="true"]'
	)
	if (
		collapsed &&
		(!visible || collapsed.compareDocumentPosition(visible) & Node.DOCUMENT_POSITION_FOLLOWING)
	) {
		const toggle = collapsed
			.closest("[data-signer-body]")
			?.parentElement?.querySelector<HTMLElement>('button[aria-expanded="false"]')
		if (toggle) {
			toggle.click()
			requestAnimationFrame(() => revealMobileMissingField(container))
			return
		}
	}
	if (!visible) return
	visible.style.scrollMarginTop = "6rem"
	visible.scrollIntoView({
		block: "center",
		behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
	})
	if (!visible.matches("input,textarea")) visible.focus({ preventScroll: true })
}

function revealPageField(target: HTMLElement) {
	target.style.scrollMarginTop = "6rem"
	target.scrollIntoView({
		block: "center",
		behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
	})
	const control = target.matches("input,textarea,select,button,[tabindex]")
		? target
		: target.querySelector<HTMLElement>(
				'input:not([type="hidden"]):not(:disabled),textarea:not(:disabled),select:not(:disabled),button:not(:disabled),[tabindex="0"]'
			)
	if (control) control.focus({ preventScroll: true })
	else {
		target.tabIndex = -1
		target.focus({ preventScroll: true })
	}
}

export function PrincipalUploadDocumentForm({
	pageLayout = false,
	onCancel,
	onSubmitted,
	rmsHandoffToken,
	seedFromCancelledId,
	lockedEnp = null,
	initialScheduledAtIso = null,
	lockConsultationRen = false,
	lockedPurpose,
	lockNotarizationRen = false,
	initialDurationMinutes = null,
	onHasSelectedFiles,
	onUploadLocationVerificationRequired,
	ensureLocationVerified,
	onBackToUploadChange,
	onCancelledSeedApplied,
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
	const [changingNotary, setChangingNotary] = React.useState(false)
	/** Consultation only — the fields of law the concern falls under (`LEGAL_EXPERTISE_FIELDS`). */
	const [legalSpecializations, setLegalSpecializations] = React.useState<string[]>([])
	const [scheduledSlotIso, setScheduledSlotIso] = React.useState<string | null>(() =>
		initialScheduledAtIso?.trim() ? initialScheduledAtIso.trim() : null
	)
	const [scheduleError, setScheduleError] = React.useState<string | null>(null)
	/** Preferred appointment: "Now" (default, no time sent) or "Schedule" (date/time picker). */
	const [appointmentTiming, setAppointmentTiming] = React.useState<AppointmentTimingMode>(() =>
		initialScheduledAtIso?.trim() ? "schedule" : "now"
	)
	const scheduleAppointment = appointmentTiming === "schedule"
	const [consultationDurationMinutes, setConsultationDurationMinutes] =
		React.useState<ConsultationDurationMinutes>(() =>
			typeof initialDurationMinutes === "number" &&
			isConsultationDurationMinutes(initialDurationMinutes)
				? initialDurationMinutes
				: DEFAULT_CONSULTATION_DURATION_MINUTES
		)
	const [sessionDurationMinutes, setSessionDurationMinutes] =
		React.useState<RenSessionDurationMinutes>(() =>
			typeof initialDurationMinutes === "number" &&
			isRenSessionDurationMinutes(initialDurationMinutes)
				? initialDurationMinutes
				: DEFAULT_REN_SESSION_DURATION_MINUTES
		)

	/** Keep selected notary presence in sync with directory polls. */
	const directoryQ = useNotaryDirectoryQuery({})
	const firmNotaryIds = React.useMemo(() => {
		if (!isFirmClient) return null
		if (!directoryQ.data) return null
		return new Set(directoryQ.data.map(entry => entry.id))
	}, [directoryQ.data, isFirmClient])
	const effectiveLockedEnp = effectiveLockedEnpForUpload({
		lockedEnp,
		isFirmClient,
		firmNotaryIds,
	})

	React.useEffect(() => {
		if (!isFirmClient || !lockedEnp || effectiveLockedEnp) return
		if (!directoryQ.data) return
		clearEnpClientInviteTarget()
		if (!pageLayout) return
		const stripped = stripLockedEnpSearchParams(new URLSearchParams(kycSearchParams.toString()))
		if (stripped.toString() === kycSearchParams.toString()) return
		const qs = stripped.toString()
		router.replace((qs ? `${kycPathname}?${qs}` : kycPathname) as Route)
	}, [
		directoryQ.data,
		effectiveLockedEnp,
		isFirmClient,
		kycPathname,
		kycSearchParams,
		lockedEnp,
		pageLayout,
		router,
	])

	const targetEnpId = effectiveLockedEnp?.id ?? notary?.id ?? null
	const requiresNotaryPick = isFirmClient && !effectiveLockedEnp
	/** Direct bookings and firm clients may note a company retainer; open-pool hides it. */
	const showCompanyRetainerField = Boolean(effectiveLockedEnp) || isFirmClient

	const seededHandoffIsoRef = React.useRef<string | null>(
		initialScheduledAtIso?.trim() ? initialScheduledAtIso.trim() : null
	)
	const [notarizationRequest, setNotarizationRequest] = React.useState<NotarizationRequestDetails>(
		() => {
			const initial = createInitialNotarizationRequestDetails()
			const preferred = initialScheduledAtIso?.trim()
				? isoToManilaDateTimeLocal(initialScheduledAtIso.trim())
				: null
			return preferred ? { ...initial, scheduledNotarizationAt: preferred } : initial
		}
	)

	React.useEffect(() => {
		const next = initialScheduledAtIso?.trim() || null
		setScheduledSlotIso(next)
		if (next === seededHandoffIsoRef.current) return
		seededHandoffIsoRef.current = next
		const preferred = next ? isoToManilaDateTimeLocal(next) : null
		if (preferred) {
			setNotarizationRequest(current =>
				current.scheduledNotarizationAt === preferred
					? current
					: { ...current, scheduledNotarizationAt: preferred }
			)
		}
	}, [initialScheduledAtIso, effectiveLockedEnp?.id])

	React.useEffect(() => {
		if (
			typeof initialDurationMinutes === "number" &&
			isRenSessionDurationMinutes(initialDurationMinutes)
		) {
			setSessionDurationMinutes(initialDurationMinutes)
		}
		if (
			typeof initialDurationMinutes === "number" &&
			isConsultationDurationMinutes(initialDurationMinutes)
		) {
			setConsultationDurationMinutes(initialDurationMinutes)
		}
	}, [initialDurationMinutes])

	React.useEffect(() => {
		if (effectiveLockedEnp) return
		setScheduledSlotIso(null)
	}, [notary?.id, notary?.isOnline, effectiveLockedEnp])

	const enpDisplayName = notary
		? `${notary.firstName} ${notary.lastName}`.trim()
		: effectiveLockedEnp?.displayName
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
	const [companyRetainerName, setCompanyRetainerName] = React.useState("")
	const [clientRecordingRequested, setClientRecordingRequested] = React.useState(false)

	const [rmsDocument, setRmsDocument] = React.useState<{
		fileName: string
		sizeBytes: number
	} | null>(null)
	const [rmsError, setRmsError] = React.useState("")
	const [rmsImporting, setRmsImporting] = React.useState(false)
	const [rmsRetry, setRmsRetry] = React.useState(0)
	const importedRmsId = React.useRef<string | null>(null)
	const [uploadedDocs, setUploadedDocs] = React.useState<UploadedDocument[]>([])
	const cancelledSeedAppliedRef = React.useRef<string | null>(null)
	const [cancelledSeedError, setCancelledSeedError] = React.useState("")
	const [cancelledSeedLoading, setCancelledSeedLoading] = React.useState(false)
	React.useEffect(() => {
		if (!rmsHandoffToken) return
		let active = true
		void rmsHandoffClient.partnerConnect
			.getHandoff({ token: rmsHandoffToken })
			.then(data => {
				if (active) {
					setRmsDocument(data)
					if (data.note) setNote(current => (current.trim() ? current : data.note!))
				}
			})
			.catch(() => {
				if (active)
					setRmsError(
						"This RMS document is unavailable. Sign in to the linked Qlegal account or send it again from RMS."
					)
			})
		return () => {
			active = false
		}
	}, [rmsHandoffToken])
	React.useEffect(() => {
		if (!rmsHandoffToken || !kycVerified || (requiresNotaryPick && !targetEnpId)) return
		let active = true
		const previousId = importedRmsId.current
		if (previousId)
			setUploadedDocs(previous => previous.filter(doc => doc.fileObjectId !== previousId))
		setRmsImporting(true)
		setRmsError("")
		void rmsHandoffClient.partnerConnect
			.prepareRmsUpload({ token: rmsHandoffToken, notaryId: targetEnpId ?? undefined })
			.then(result => {
				if (!active) return
				if (result.reviewRequestId) {
					router.replace(`/upload-document/${result.reviewRequestId}` as Route)
					return
				}
				if (result.document) {
					const document = result.document
					const previousFileId = importedRmsId.current
					setUploadedDocs(previous => [
						...previous.filter(
							doc =>
								doc.fileObjectId !== previousFileId && doc.fileObjectId !== document.fileObjectId
						),
						document,
					])
					importedRmsId.current = document.fileObjectId
				}
			})
			.catch(error => {
				if (active)
					setRmsError(error instanceof Error ? error.message : "Could not attach the RMS PDF")
			})
			.finally(() => {
				if (active) setRmsImporting(false)
			})
		return () => {
			active = false
		}
	}, [rmsHandoffToken, kycVerified, requiresNotaryPick, targetEnpId, rmsRetry, router])
	const [manualDocsUploading, setDocsUploading] = React.useState(false)
	const docsUploading = manualDocsUploading || rmsImporting || cancelledSeedLoading
	React.useEffect(() => {
		onHasSelectedFiles?.(uploadedDocs.length > 0 || docsUploading)
	}, [docsUploading, onHasSelectedFiles, uploadedDocs.length])
	const [uploadLimitMb, setUploadLimitMb] = React.useState<DocumentUploadLimitMb>(
		DOCUMENT_UPLOAD_LIMIT_BASE_MB
	)
	/**
	 * FEAT-033: notarization is two steps, Upload documents then Document details.
	 * Consultation keeps its single combined step.
	 */
	const [wizardStep, setWizardStep] = React.useState<"request" | "details">("request")
	/** Below `md` the page uses the bottom-sheet layout (files in a sheet, floating Next). */
	const isMobile = useIsMobile()
	const mobileSheetLayout = pageLayout && isMobile
	/** Keyboard up for a field on the page: the sheet and the floating action row step aside. */
	const keyboardOpen = useMobileKeyboardOpen(mobileSheetLayout)
	const uploadSectionRef = React.useRef<HTMLElement>(null)
	const scrollToDocumentsPending = React.useRef(false)
	React.useLayoutEffect(() => {
		if (wizardStep !== "request" || !scrollToDocumentsPending.current) return
		scrollToDocumentsPending.current = false
		const target = pageLayout
			? (document.getElementById("create-transaction-heading") ?? uploadSectionRef.current)
			: uploadSectionRef.current
		if (!target) return
		target.focus({ preventScroll: true })
		target.scrollIntoView({
			block: "start",
			behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
		})
	}, [wizardStep, pageLayout])
	const [detailsAttempted, setDetailsAttempted] = React.useState(false)
	const [dismissedSubmissionWarning, setDismissedSubmissionWarning] = React.useState<string | null>(
		null
	)
	const [detailsErrorAttempt, setDetailsErrorAttempt] = React.useState(0)
	/** Multi-doc details: one card at a time (same pattern as Send quote). */
	const [documentPageIndex, setDocumentPageIndex] = React.useState(0)
	/**
	 * Mobile Document details: the documents sheet is the switcher. The first document is
	 * picked by default; picking another row switches the form. With one document the sheet
	 * starts collapsed, with several it opens expanded.
	 */
	const [mobileDocumentPicked, setMobileDocumentPicked] = React.useState(true)
	const [mobileSheetExpanded, setMobileSheetExpanded] = React.useState(true)
	/** Next was tapped before a document was picked: the sheet's rows and the instruction turn red. */
	const [mobileSelectionMissing, setMobileSelectionMissing] = React.useState(false)
	const detailsScrollRef = React.useRef<HTMLDivElement>(null)
	const [draftByFile, setDraftByFile] = React.useState<Record<string, UploadDocumentDraft>>({})
	const [notarizationByFile, setNotarizationByFile] = React.useState<
		Record<string, NotarizationDocumentDetails>
	>({})
	/**
	 * Stays as the user left it when the list drops below two files. Hiding the
	 * checkbox is not an uncheck, and the remaining file is not rewritten.
	 * Only an id that newly appears in `uploadedDocs` is seeded while this is on.
	 */
	const [autofillAllDocuments, setAutofillAllDocuments] = React.useState(false)
	const [autofillPreview, setAutofillPreview] = React.useState<AutofillPreviewState | null>(null)
	const seenUploadIdsRef = React.useRef<Set<string>>(new Set())
	/** Destinations that already received a committed one-shot details snapshot. */
	const autofillPinnedDetailsIdsRef = React.useRef<Set<string>>(new Set())
	/** Destinations that already received a committed one-shot signing/meeting snapshot. */
	const autofillPinnedDraftIdsRef = React.useRef<Set<string>>(new Set())
	/** Last first-document details mirrored onto live (unpinned) destinations. */
	const autofillMirroredSourceRef = React.useRef<NotarizationDocumentDetails | null>(null)
	/** Last first-document draft mirrored onto live (unpinned) destinations. */
	const autofillMirroredDraftRef = React.useRef<UploadDocumentDraft | null>(null)

	function clearAutofillLiveState() {
		autofillPinnedDetailsIdsRef.current = new Set()
		autofillPinnedDraftIdsRef.current = new Set()
		autofillMirroredSourceRef.current = null
		autofillMirroredDraftRef.current = null
	}

	function destinationIdsFromPlan(orderedIds: readonly string[], sourceId: string): Set<string> {
		const pinned = new Set<string>()
		for (const id of orderedIds) {
			if (id !== sourceId) pinned.add(id)
		}
		return pinned
	}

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

	// Keep the open document page when files are added/removed; never leave the index dangling.
	React.useEffect(() => {
		setDocumentPageIndex(current => {
			const currentId = uploadedDocs[current]?.fileObjectId ?? null
			return pageIndexForDocumentId(
				uploadedDocs.map(doc => doc.fileObjectId),
				currentId,
				current
			)
		})
	}, [uploadedDocs])

	// Error text is committed with this attempt. Reveal the first invalid control in the
	// form scrollport before paint; focus({ preventScroll }) keeps the page behind still.
	React.useLayoutEffect(() => {
		if (detailsErrorAttempt === 0) return
		const container = detailsScrollRef.current
		if (!container) return
		if (mobileSheetLayout) revealMobileMissingField(container)
		else if (pageLayout) {
			const target = firstInvalidField(container)?.focus
			if (target) revealPageField(target)
		} else revealAndFocusFirstInvalidField(container, container)
	}, [detailsErrorAttempt, pageLayout, mobileSheetLayout])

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

	const uploader = React.useMemo<UploaderIdentity>(
		() => ({
			name: profile?.name ?? "",
			firstName: profile?.firstName,
			middleName: profile?.middleName,
			lastName: profile?.lastName,
			suffix: profile?.nameSuffix,
			email: profile?.email,
		}),
		[
			profile?.name,
			profile?.firstName,
			profile?.middleName,
			profile?.lastName,
			profile?.nameSuffix,
			profile?.email,
		]
	)
	const previousUploaderRef = React.useRef<UploaderIdentity>(uploader)
	const updateProfile = useUpdateAuthProfileMutation()
	/** Find an ENP booking: every document is REN. */
	const lockedDocumentMode = lockNotarizationRen ? ("remote" as const) : null

	// Restore a cancelled open-pool upload into this create form (Reupload modal / card CTA).
	React.useEffect(() => {
		const id = seedFromCancelledId?.trim()
		if (!id || rmsHandoffToken) return
		if (cancelledSeedAppliedRef.current === id) return
		if (!uploader.name.trim() && !uploader.email) return

		let active = true
		cancelledSeedAppliedRef.current = id
		setCancelledSeedLoading(true)
		setCancelledSeedError("")
		void (orpcClient as unknown as ContractRouterClient<typeof v1Contract>).documentReviewRequest
			.get({ id })
			.then(review => {
				if (!active) return
				if (review.status !== "cancelled") {
					setCancelledSeedError("That upload is not available to reupload.")
					cancelledSeedAppliedRef.current = null
					return
				}
				const seed = seedUploadFromCancelledReview(review, uploader)
				setUploadedDocs(seed.uploadedDocs)
				setDraftByFile(seed.draftByFile)
				setNotarizationByFile(seed.notarizationByFile)
				setNote(seed.note)
				setCompanyRetainerName(seed.companyRetainerName)
				if (!lockedPurpose && !lockConsultationRen) {
					setAppointmentPurpose(seed.appointmentPurpose)
				}
				if (!lockConsultationRen && !lockNotarizationRen && seed.sessionMode) {
					setSessionMode(seed.sessionMode)
				}
				setClientAppearanceMode(seed.clientAppearanceMode)
				setHybridParticipants(seed.hybridParticipants)
				setClientRecordingRequested(seed.clientRecordingRequested)
				setLegalSpecializations(seed.legalSpecializations)
				if (seed.scheduledSlotIso) {
					setScheduledSlotIso(seed.scheduledSlotIso)
					setNotarizationRequest(current => ({
						...current,
						scheduledNotarizationAt:
							seed.scheduledNotarizationAtLocal || current.scheduledNotarizationAt,
					}))
				}
				if (seed.consultationDurationMinutes) {
					setConsultationDurationMinutes(seed.consultationDurationMinutes)
				}
				if (seed.sessionDurationMinutes) {
					setSessionDurationMinutes(seed.sessionDurationMinutes)
				}
				setUploadLimitMb(seed.uploadLimitMb)
				if (seed.advanceToDetails) setWizardStep("details")
				toast.message("Details restored from your cancelled upload", {
					description: "Review everything, update the meeting time if needed, then submit.",
				})
				onCancelledSeedApplied?.()
			})
			.catch(() => {
				if (!active) return
				cancelledSeedAppliedRef.current = null
				setCancelledSeedError(
					"Could not restore that cancelled upload. Start a new upload instead."
				)
			})
			.finally(() => {
				if (active) setCancelledSeedLoading(false)
			})

		return () => {
			active = false
		}
	}, [
		lockConsultationRen,
		lockNotarizationRen,
		lockedPurpose,
		onCancelledSeedApplied,
		rmsHandoffToken,
		seedFromCancelledId,
		uploader,
	])

	// One draft per uploaded document; the uploader row follows the account
	// unless the client has already edited their legal name in this form.
	React.useEffect(() => {
		const previousUploader = previousUploaderRef.current
		setDraftByFile(current => {
			let changed = false
			const next: Record<string, UploadDocumentDraft> = {}
			for (const doc of uploadedDocs) {
				const existing = current[doc.fileObjectId]
				// Stored drafts stay unanswered until the client changes them, so autofill still
				// sees them as empty. draftFor() shows the defaults (1 signer, Online (REN)).
				const synced = existing
					? syncUploaderIdentity(existing, uploader, previousUploader)
					: createUploadDocumentDraft(uploader, lockedDocumentMode)
				if (synced !== existing) changed = true
				next[doc.fileObjectId] = synced
			}
			if (Object.keys(current).some(id => !(id in next))) changed = true
			return changed ? next : current
		})
		previousUploaderRef.current = uploader
	}, [lockedDocumentMode, uploadedDocs, uploader])

	/**
	 * Client upload: the notary adds the signers on the quote, so every draft has at least
	 * one signer, an Online (REN) or In person (IEN) mode and no per-signer answers.
	 */
	function draftFor(fileObjectId: string): UploadDocumentDraft {
		return withClientUploadDefaults(
			draftByFile[fileObjectId] ?? createUploadDocumentDraft(uploader, lockedDocumentMode),
			lockedDocumentMode
		)
	}

	const documentDrafts = uploadedDocs.map(doc => draftFor(doc.fileObjectId))
	/** Notarization: the request mode follows the documents (all the same, else Hybrid). */
	const requestSessionMode: WizardSessionMode | null =
		appointmentPurpose === "consultation"
			? sessionMode
			: lockNotarizationRen
				? "remote"
				: requestSessionModeFromDrafts(documentDrafts)

	function notarizationDetailsFor(fileObjectId: string): NotarizationDocumentDetails {
		return notarizationByFile[fileObjectId] ?? createInitialNotarizationDocumentDetails()
	}

	/** "Copy details from document X": one-shot copy into one document, with an undo toast. */
	function copyDetailsInto(targetId: string, sourceId: string) {
		const result = copyDocumentDetailsFrom({
			sourceId,
			targetId,
			detailsByFile: notarizationByFile,
			draftsByFile: draftByFile,
			uploader,
			lockedMode: lockedDocumentMode,
		})
		setNotarizationByFile(result.detailsByFile)
		setDraftByFile(result.draftsByFile)
		// Keep "Autofill all documents" from overwriting the copied document.
		autofillPinnedDetailsIdsRef.current.add(targetId)
		autofillPinnedDraftIdsRef.current.add(targetId)
		const sourceIndex = uploadedDocs.findIndex(doc => doc.fileObjectId === sourceId)
		const sourceName =
			uploadedDocs[sourceIndex]?.displayName?.trim() || `Document ${sourceIndex + 1}`
		toast.success(`Copied details from ${sourceName}.`, {
			action: {
				label: "Undo",
				onClick: () => {
					setNotarizationByFile(current =>
						restoreDocumentEntry(current, targetId, result.snapshot.details)
					)
					setDraftByFile(current => restoreDocumentEntry(current, targetId, result.snapshot.draft))
				},
			},
		})
	}

	// Book Notarization tour: the dropzone step shows Step 1 (upload only); the
	// document-details step shows Step 2.
	const tourWizardStep: "request" | "details" | null =
		currentTour === BOOK_NOTARIZATION_TOUR &&
		isNextStepVisible &&
		currentStep >= UPLOAD_FORM_TOUR_STEP_INDEX
			? currentStep >= UPLOAD_DETAILS_TOUR_STEP_INDEX
				? "details"
				: "request"
			: null
	React.useEffect(() => {
		if (!tourWizardStep) return
		setWizardStep(tourWizardStep)
	}, [tourWizardStep])

	// Drop details for removed files. Seed only ids that newly appear in the upload
	// list while autofill is on. Absence from `notarizationByFile` is not "new".
	// When autofill stays on, also fill still-blank destinations from the first file
	// (covers check-then-fill on paginated document pages).
	React.useEffect(() => {
		const currentIds = uploadedDocs.map(doc => doc.fileObjectId)
		const noted = noteNewlyAddedUploadIds(seenUploadIdsRef.current, currentIds)
		seenUploadIdsRef.current = noted.seen
		const sourceId = currentIds[0]
		const currentIdSet = new Set(currentIds)
		for (const id of [...autofillPinnedDetailsIdsRef.current]) {
			if (!currentIdSet.has(id)) autofillPinnedDetailsIdsRef.current.delete(id)
		}
		for (const id of [...autofillPinnedDraftIdsRef.current]) {
			if (!currentIdSet.has(id)) autofillPinnedDraftIdsRef.current.delete(id)
		}
		setNotarizationByFile(current => {
			const pruned = pruneNotarizationDetails(current, currentIds)
			let next = pruned
			if (autofillAllDocuments && sourceId && currentIds.length >= 2 && noted.addedIds.length > 0) {
				const source = resolveNotarizationDocumentDetails(pruned, sourceId)
				next = seedNewlyAddedDocumentDetails({
					autofillEnabled: true,
					sourceId,
					source,
					addedIds: noted.addedIds,
					detailsByFile: pruned,
				})
				for (const id of noted.addedIds) {
					if (id !== sourceId) autofillPinnedDetailsIdsRef.current.add(id)
				}
			}
			const propagated = propagateAutofillDetailsWhileEnabled({
				autofillEnabled: autofillAllDocuments,
				documents: uploadedDocs,
				detailsByFile: next,
				pinnedIds: autofillPinnedDetailsIdsRef.current,
				lastMirroredSource: autofillMirroredSourceRef.current,
			})
			autofillMirroredSourceRef.current = propagated.lastMirroredSource
			return propagated.detailsByFile
		})
		setDraftByFile(current => {
			const pruned: Record<string, UploadDocumentDraft> = {}
			for (const id of currentIds) {
				if (current[id]) pruned[id] = current[id]!
			}
			let next = pruned
			if (autofillAllDocuments && sourceId && currentIds.length >= 2 && noted.addedIds.length > 0) {
				const source = resolveUploadDocumentDraft(pruned, sourceId, uploader, lockedDocumentMode)
				next = seedNewlyAddedUploadDrafts({
					autofillEnabled: true,
					sourceId,
					source,
					addedIds: noted.addedIds,
					draftsByFile: pruned,
					uploader,
					lockedMode: lockedDocumentMode,
				})
				for (const id of noted.addedIds) {
					if (id !== sourceId) autofillPinnedDraftIdsRef.current.add(id)
				}
			}
			const propagated = propagateUploadDraftAutofillWhileEnabled({
				autofillEnabled: autofillAllDocuments,
				documents: uploadedDocs,
				draftsByFile: next,
				uploader,
				lockedMode: lockedDocumentMode,
				pinnedIds: autofillPinnedDraftIdsRef.current,
				lastMirroredSource: autofillMirroredDraftRef.current,
			})
			autofillMirroredDraftRef.current = propagated.lastMirroredSource
			return propagated.draftsByFile
		})
	}, [autofillAllDocuments, lockedDocumentMode, uploadedDocs, uploader])

	React.useEffect(() => {
		if (!autofillPreview) return
		const freshDetails = planNotarizationDetailsAutofill(uploadedDocs, notarizationByFile)
		const freshDrafts = planUploadDraftAutofill(uploadedDocs, draftByFile, {
			uploader,
			lockedMode: lockedDocumentMode,
		})
		if (
			!freshDetails ||
			!freshDrafts ||
			!autofillPlansMatch(autofillPreview.details, freshDetails) ||
			!uploadDraftAutofillPlansMatch(autofillPreview.drafts, freshDrafts)
		) {
			setAutofillPreview(null)
		}
	}, [autofillPreview, draftByFile, lockedDocumentMode, notarizationByFile, uploadedDocs, uploader])

	const createMutation = useCreateDocumentReviewRequestMutation()

	function advanceFromRequestStep() {
		if (!uploadStepReady) return
		guide.noteNextPressed()
		setDetailsAttempted(false)
		setDocumentPageIndex(0)
		setMobileDocumentPicked(true)
		// One document: the sheet stays collapsed so its form is visible straight away.
		// Guided upload also keeps the switcher closed over the form.
		setMobileSheetExpanded(uploadedDocs.length > 1 && !guide.enabled)
		setMobileSelectionMissing(false)
		setWizardStep("details")
	}

	const backToUploadStep = React.useCallback(() => {
		setDetailsAttempted(false)
		scrollToDocumentsPending.current = true
		setWizardStep("request")
	}, [setDetailsAttempted, setWizardStep])

	function goToUploadDocument(nextIndex: number) {
		setDocumentPageIndex(clampQuoteDocumentPage(nextIndex, uploadedDocs.length))
		requestAnimationFrame(() => {
			document.getElementById(tourAnchors.documentDetails)?.scrollIntoView({
				block: "start",
				behavior: "smooth",
			})
		})
	}

	const title = resolveUploadRequestTitle(uploadedDocs, { appointmentPurpose })
	const isConsultation = appointmentPurpose === "consultation"
	React.useEffect(() => {
		if (!onBackToUploadChange) return
		onBackToUploadChange(wizardStep === "details" && !isConsultation ? backToUploadStep : null)
		return () => onBackToUploadChange(null)
	}, [backToUploadStep, isConsultation, onBackToUploadChange, wizardStep])
	/**
	 * A consultation is booked directly with a chosen professional — it never goes to the
	 * shared pool the way an unassigned notarization upload does (only certified notaries
	 * browse that pool, so a lawyer would never see it). Without a locked or picked
	 * professional, the consultation fields give way to the directory prompt below, and
	 * `baseValid` refuses the submit.
	 */
	const consultationNeedsLawyer = isConsultation && !requiresNotaryPick && !targetEnpId
	const showConsultationSchedulePicker = shouldShowConsultationSchedulePicker({
		prefilledIso: initialScheduledAtIso,
		slotIso: scheduledSlotIso,
		slotError: scheduleError,
	})
	// Notarization checks each document's mode on submit, with inline errors.
	const baseValid =
		(!isConsultation || sessionMode !== null) &&
		(!isConsultation || Boolean(targetEnpId)) &&
		canSubmitDocumentUpload({
			appointmentPurpose,
			documents: uploadedDocs,
			note,
		}) &&
		Boolean(title) &&
		(!(isConsultation || lockNotarizationRen) || isFutureSlot(scheduledSlotIso)) &&
		(!requiresNotaryPick || Boolean(notary)) &&
		(!effectiveLockedEnp || Boolean(effectiveLockedEnp.id))
	const isValid = baseValid
	const submissionBlockers = [
		!kycVerified && "Complete identity verification before submitting.",
		!hasPhone && "Add your mobile number before submitting.",
		!isConsultation && uploadedDocs.length === 0 && "Attach at least one document.",
		requiresNotaryPick && !notary && "Select the notary who will receive your document.",
		effectiveLockedEnp &&
			!effectiveLockedEnp.id &&
			"The selected notary is unavailable. Return to upload and select a notary.",
		(isConsultation || lockNotarizationRen) &&
			!isFutureSlot(scheduledSlotIso) &&
			"Choose an appointment date and time in the future.",
		isConsultation && !sessionMode && "Select a consultation mode.",
		isConsultation && !targetEnpId && "Select a professional for your consultation.",
		rmsImporting && "Wait for the document from DMS to finish attaching.",
		manualDocsUploading && "Wait for your files to finish uploading.",
	].filter((message): message is string => typeof message === "string")
	// Step 1 (notarization) only needs files, and the firm notary they are sent to.
	const uploadStepReady =
		hasPhone &&
		uploadedDocs.length > 0 &&
		!docsUploading &&
		(!requiresNotaryPick || Boolean(notary)) &&
		(!effectiveLockedEnp || Boolean(effectiveLockedEnp.id))
	const wizardSteps = isConsultation
		? [{ key: "request" as const, label: "Request details" }]
		: [
				{ key: "request" as const, label: "Upload Document" },
				{ key: "details" as const, label: "Document details" },
			]
	const activeWizardIndex = Math.max(
		0,
		wizardSteps.findIndex(step => step.key === wizardStep)
	)
	const paginateDocuments = shouldPaginateQuoteDocuments(uploadedDocs.length)
	const safeDocumentPage = clampQuoteDocumentPage(documentPageIndex, uploadedDocs.length)
	/** Keep every card mounted while paginating so per-card local state (Copy Request) survives. */
	const renderedUploadDocs = uploadedDocs.map((doc, index) => ({ doc, index }))
	const onLastUploadDocument = !paginateDocuments || safeDocumentPage >= uploadedDocs.length - 1

	const draftErrorsByFile: Record<string, ReturnType<typeof validateUploadDocumentDraft>> = {}
	for (const doc of uploadedDocs) {
		// The notary sets the notarial act on the quote, so no act-based rule applies here.
		draftErrorsByFile[doc.fileObjectId] = validateUploadDocumentDraft(draftFor(doc.fileObjectId), {
			uploaderEmail: profile?.email,
			requireUnsigned: false,
			signerCountWording: true,
			signersByNotary: true,
		})
	}

	function collectDocumentDetailErrors(): string[] {
		const errors: string[] = []
		uploadedDocs.forEach((doc, index) => {
			const label = documentUploadLabel(index, doc.displayName)
			const notarization = validateNotarizationDocumentDetails(
				notarizationDetailsFor(doc.fileObjectId),
				CLIENT_DOCUMENT_DETAILS_OPTIONS
			)
			if (!notarization.valid) {
				errors.push(...notarization.errors.map(error => `${label}: ${error}`))
			}
			errors.push(
				...summarizeUploadDocumentDraftErrors(
					index,
					doc.displayName,
					draftFor(doc.fileObjectId),
					draftErrorsByFile[doc.fileObjectId] ?? {}
				)
			)
		})
		// "Now" sends no preferred time, so the appointment is only checked when Schedule is picked.
		if (scheduleAppointment) {
			const appointment = validateNotarizationAppointment(
				notarizationRequest.scheduledNotarizationAt
			)
			if (!appointment.valid) errors.push(...appointment.errors)
		}
		return errors
	}

	/** First document whose details still fail, so submit can open that page before focusing. */
	function firstInvalidDocumentIndex(): number | null {
		for (let index = 0; index < uploadedDocs.length; index++) {
			const doc = uploadedDocs[index]!
			const notarization = validateNotarizationDocumentDetails(
				notarizationDetailsFor(doc.fileObjectId),
				CLIENT_DOCUMENT_DETAILS_OPTIONS
			)
			if (!notarization.valid) return index
			const draftMessages = describeUploadDocumentDraftErrors(
				draftFor(doc.fileObjectId),
				draftErrorsByFile[doc.fileObjectId] ?? {}
			)
			if (draftMessages.length > 0) return index
		}
		return null
	}

	/** One document's own fields (act, type, purpose, who signs); not the shared appointment. */
	function documentDetailsComplete(index: number): boolean {
		const doc = uploadedDocs[index]
		if (!doc) return false
		if (
			!validateNotarizationDocumentDetails(
				notarizationDetailsFor(doc.fileObjectId),
				CLIENT_DOCUMENT_DETAILS_OPTIONS
			).valid
		) {
			return false
		}
		return (
			describeUploadDocumentDraftErrors(
				draftFor(doc.fileObjectId),
				draftErrorsByFile[doc.fileObjectId] ?? {}
			).length === 0
		)
	}

	const mobileDetailsStep = mobileSheetLayout && wizardStep === "details" && !isConsultation
	// Entering Document details other than through Next (e.g. a restored cancelled upload):
	// the first document is picked, and a single document keeps the sheet collapsed.
	const enteredMobileDetailsRef = React.useRef(false)
	React.useLayoutEffect(() => {
		if (!mobileDetailsStep) {
			enteredMobileDetailsRef.current = false
			return
		}
		if (enteredMobileDetailsRef.current || uploadedDocs.length === 0) return
		enteredMobileDetailsRef.current = true
		setMobileDocumentPicked(true)
		if (uploadedDocs.length === 1) setMobileSheetExpanded(false)
	}, [mobileDetailsStep, uploadedDocs.length])
	const documentsComplete = uploadedDocs.map((_, index) => documentDetailsComplete(index))
	const mobileCurrentIndex = mobileDocumentPicked ? safeDocumentPage : null
	const mobileCurrentComplete =
		mobileCurrentIndex !== null && documentsComplete[mobileCurrentIndex] === true
	// One document submits from the start; several say Next document until all are done.
	const mobileShowsSubmit = uploadedDocs.length <= 1 || documentsComplete.every(Boolean)

	function selectMobileDocument(index: number) {
		setDocumentPageIndex(clampQuoteDocumentPage(index, uploadedDocs.length))
		setMobileDocumentPicked(true)
		setMobileSheetExpanded(false)
		setMobileSelectionMissing(false)
		// A different document starts without red fields; Next or Submit shows them again.
		if (index !== mobileCurrentIndex) setDetailsAttempted(false)
		requestAnimationFrame(() => {
			document.getElementById("create-transaction-heading")?.scrollIntoView({ block: "start" })
		})
	}

	/** Next document, or the first unfinished one once the last is reached. */
	function goToNextMobileDocument() {
		const current = mobileCurrentIndex ?? -1
		const next =
			current + 1 < uploadedDocs.length
				? current + 1
				: documentsComplete.findIndex(complete => !complete)
		if (next >= 0) selectMobileDocument(next)
	}

	function applyAutofillPlan(preview: AutofillPreviewState) {
		const { details, drafts } = preview
		setNotarizationByFile(details.nextDetails)
		setDraftByFile(drafts.nextDrafts)
		setAutofillAllDocuments(true)
		setAutofillPreview(null)
		const detailsLive = isUntouchedNotarizationDetails(details.source)
		const draftsLive = isUntouchedUploadDocumentDraft(drafts.source, uploader, lockedDocumentMode)
		autofillPinnedDetailsIdsRef.current = detailsLive
			? new Set()
			: destinationIdsFromPlan(details.orderedIds, details.sourceId)
		autofillPinnedDraftIdsRef.current = draftsLive
			? new Set()
			: destinationIdsFromPlan(drafts.orderedIds, drafts.sourceId)
		autofillMirroredSourceRef.current = copyEligibleNotarizationDetails(details.source)
		autofillMirroredDraftRef.current = copyEligibleUploadDocumentDraft(drafts.source, {
			uploader,
			lockedMode: lockedDocumentMode,
		})
	}

	function requestAutofill(checked: boolean) {
		if (!checked) {
			setAutofillAllDocuments(false)
			setAutofillPreview(null)
			clearAutofillLiveState()
			return
		}
		const details = planNotarizationDetailsAutofill(uploadedDocs, notarizationByFile)
		const drafts = planUploadDraftAutofill(uploadedDocs, draftByFile, {
			uploader,
			lockedMode: lockedDocumentMode,
		})
		if (!details || !drafts) return
		const preview = { details, drafts }
		if (details.overwrites.length > 0 || drafts.overwrites.length > 0) {
			setAutofillPreview(preview)
			return
		}
		applyAutofillPlan(preview)
	}

	function confirmAutofill() {
		if (!autofillPreview) return
		const freshDetails = planNotarizationDetailsAutofill(uploadedDocs, notarizationByFile)
		const freshDrafts = planUploadDraftAutofill(uploadedDocs, draftByFile, {
			uploader,
			lockedMode: lockedDocumentMode,
		})
		if (
			!freshDetails ||
			!freshDrafts ||
			!autofillPlansMatch(autofillPreview.details, freshDetails) ||
			!uploadDraftAutofillPlansMatch(autofillPreview.drafts, freshDrafts)
		) {
			setAutofillPreview(null)
			return
		}
		applyAutofillPlan({ details: freshDetails, drafts: freshDrafts })
	}

	/** Close without the cancel-confirm detour; picking a professional reopens this dialog locked. */
	function browseProfessionals() {
		onSubmitted?.()
		router.push(bookAppointmentHref("find-lawyer") as Route)
	}

	function revealMissingPageFields(): boolean {
		setDismissedSubmissionWarning(null)
		if (!pageLayout) return false
		if (!isConsultation && wizardStep === "details" && collectDocumentDetailErrors().length > 0) {
			const index = firstInvalidDocumentIndex()
			if (index !== null) setDocumentPageIndex(index)
			setDetailsAttempted(true)
			setDetailsErrorAttempt(attempt => attempt + 1)
			// Mobile: the red field is the guide (mockup 24), so no toast on top of it.
			if (mobileDetailsStep) setMobileSheetExpanded(false)
			else toast.error(collectDocumentDetailErrors()[0])
			return true
		}
		const ready = wizardStep === "request" && !isConsultation ? uploadStepReady : isValid
		if (ready) return false
		let selector = '[data-guide-field="notary"]'
		if (!hasPhone) selector = 'input[type="tel"]'
		else if (requiresNotaryPick && !notary) selector = '[data-guide-field="notary"]'
		else if (!isConsultation && uploadedDocs.length === 0) selector = '[data-guide-field="files"]'
		else if ((isConsultation || lockNotarizationRen) && !isFutureSlot(scheduledSlotIso)) {
			setScheduleError("Choose an available appointment date and time.")
			selector = "#consultation-schedule"
		}
		const root = guideRootRef.current
		const target =
			root?.querySelector<HTMLElement>(selector) ??
			(root ? firstInvalidField(root)?.focus : null) ??
			detailsScrollRef.current
		if (target) revealPageField(target)
		toast.error(submissionBlockers[0] ?? "Complete the required fields before continuing.")
		return true
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (revealMissingPageFields()) return
		if (
			!kycVerified ||
			!hasPhone ||
			!isValid ||
			!title ||
			createMutation.isPending ||
			updateProfile.isPending ||
			docsUploading ||
			(requiresNotaryPick && !notary) ||
			(effectiveLockedEnp && !effectiveLockedEnp.id)
		)
			return
		if (!isConsultation && wizardStep !== "details") return
		if (!isConsultation) {
			const detailErrors = collectDocumentDetailErrors()
			if (detailErrors.length > 0) {
				const invalidDocument = firstInvalidDocumentIndex()
				if (invalidDocument !== null) setDocumentPageIndex(invalidDocument)
				setDetailsAttempted(true)
				setDetailsErrorAttempt(attempt => attempt + 1)
				toast.error(detailErrors[0])
				return
			}
		}
		const submitSessionMode = requestSessionMode
		if (!submitSessionMode) return

		if ((isConsultation || lockNotarizationRen) && !isFutureSlot(scheduledSlotIso)) {
			toast.error("Choose a date and time in the future for your appointment.")
			return
		}

		// Notarization signers live on each document now (FEAT-033), so no
		// request-level hybrid participants are sent.
		const participantsToSend = isConsultation ? hybridParticipantsForSubmit() : []
		if (participantsToSend === null) return
		const submitAppearanceMode = isConsultation
			? clientAppearanceMode
			: uploaderAppearanceFromDrafts(documentDrafts)

		// Location verification is the last step: only once everything else is valid.
		if (!rmsHandoffToken && ensureLocationVerified && !(await ensureLocationVerified())) return

		try {
			const preferredNotarizationAtIso =
				isConsultation || !scheduleAppointment
					? undefined
					: (manilaDateTimeLocalToIso(notarizationRequest.scheduledNotarizationAt) ?? undefined)
			if (!isConsultation) {
				const uploaderSigner = documentDrafts[0]?.signers[0]
				if (uploaderSigner?.isUploader && uploaderLegalNameChanged(uploaderSigner, uploader)) {
					const parts = legalNamePartsFromSigner(uploaderSigner)
					if (!parts.firstName || !parts.lastName) {
						toast.error("Enter your first name and last name.")
						return
					}
					try {
						await updateProfile.mutateAsync({
							firstName: parts.firstName,
							middleName: parts.middleName,
							lastName: parts.lastName,
							suffix: parts.suffix,
						})
					} catch (profileError) {
						toast.error(
							getOrpcMutationErrorMessage(
								profileError,
								"Could not update your legal name on your profile. Your request was not submitted."
							)
						)
						return
					}
				}
			}
			const created = await createMutation.mutateAsync({
				title,
				note: note.trim() || undefined,
				...(showCompanyRetainerField && companyRetainerName.trim()
					? { companyRetainerName: companyRetainerName.trim() }
					: {}),
				sessionMode: submitSessionMode,
				signingMode: "live",
				scheduledNotarizationAt: preferredNotarizationAtIso,
				appointmentPurpose,
				...(submitSessionMode === "hybrid" ? { clientAppearanceMode: submitAppearanceMode } : {}),
				hybridParticipants: participantsToSend,
				clientRecordingRequested:
					appointmentPurpose === "notarization" ? clientRecordingRequested : false,
				documentTypeIds: [],
				enpId: targetEnpId ?? undefined,
				enpClientInviteToken: effectiveLockedEnp?.inviteToken,
				// RMS handoff: the server checks this token itself and then skips the location gate.
				...(rmsHandoffToken ? { rmsHandoffToken } : {}),
				...(effectiveLockedEnp?.source === "directory" ||
				(!effectiveLockedEnp && Boolean(notary?.id))
					? { enpSelectedByClient: true }
					: {}),
				documents: uploadedDocs.map(doc => {
					const details = notarizationDetailsFor(doc.fileObjectId)
					if (isConsultation) {
						return { fileObjectId: doc.fileObjectId, displayName: doc.displayName }
					}
					// Document type, notarial act and the signers' names and emails stay empty: the
					// notary sets them on the quote. Only the number of signers is sent.
					const purposeOfNotarization = details.purposeOfNotarization.trim()
					return {
						fileObjectId: doc.fileObjectId,
						displayName: doc.displayName,
						...(purposeOfNotarization ? { purposeOfNotarization } : {}),
						signingDetails: uploadDraftToSigningDetails(draftFor(doc.fileObjectId), uploader, {
							clientMinimal: true,
							signersByNotary: true,
						}),
					}
				}),
				proposedSlots:
					!isConsultation && !scheduleAppointment
						? []
						: scheduledSlotIso
							? [scheduledSlotIso]
							: preferredNotarizationAtIso
						? [preferredNotarizationAtIso]
						: [],
				...(appointmentPurpose === "consultation"
					? {
							durationMinutes: consultationDurationMinutes,
							legalSpecializations,
						}
					: { durationMinutes: sessionDurationMinutes }),
				...(appointmentPurpose === "consultation" ? {} : { uploadLimitMb }),
			})
			// Drop invite/directory lock so the next plain Upload is open-pool again.
			clearEnpClientInviteTarget()
			// Close immediately after create resolves — do not wait on navigation compile.
			onSubmitted?.()
			toast.success(
				effectiveLockedEnp
					? `Document sent to ${effectiveLockedEnp.displayName}.`
					: isFirmClient
						? "Document sent to your firm’s notary."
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
			if (
				isUploadLocationVerificationRequiredError(error) &&
				onUploadLocationVerificationRequired
			) {
				// Keep the form as it is and ask for a fresh location check. No generic error toast.
				onUploadLocationVerificationRequired()
				return
			}
			const message = mutationErrorMessage(error)
			if (message === CONSULTATION_SLOT_TAKEN_MESSAGE) {
				setScheduleError(CONSULTATION_SLOT_TAKEN_MESSAGE)
			}
			toast.error(message)
		}
	}

	// Guided upload (NEXT_PUBLIC_GUIDED_UPLOAD): a layer over this same form. Off by default; consultation
	// and the Book Notarization tour keep the plain form.
	const guideEnabled = isGuidedUploadEnabled() && !isConsultation && !isNextStepVisible
	const guideRootRef = React.useRef<HTMLFormElement>(null)
	const guideSteps = guideEnabled
		? deriveGuidedSteps({
				needsPhone: !hasPhone,
				needsNotary: requiresNotaryPick,
				notaryPicked: Boolean(notary),
				fileCount: uploadedDocs.length,
				uploading: docsUploading,
				needsOfflineSlot: false,
				offlineSlotPicked: false,
				docs: uploadedDocs.map(doc => ({
					fileObjectId: doc.fileObjectId,
					info: notarizationDetailsFor(doc.fileObjectId),
					draft: draftFor(doc.fileObjectId),
				})),
				lockedMode: lockedDocumentMode,
				uploaderEmail: profile?.email,
				autofillAllDocuments,
				scheduledAt: notarizationRequest.scheduledNotarizationAt,
				// "Now" has no appointment to pick, so the guide skips that step.
				includeAppointment: scheduleAppointment,
				clientMinimal: true,
			})
		: []
	const guide = useUploadGuide({
		enabled: guideEnabled,
		wizard: wizardStep,
		steps: guideSteps,
		scrollRef: detailsScrollRef,
		rootRef: guideRootRef,
		documentPage: safeDocumentPage,
		showDocumentPage: index =>
			setDocumentPageIndex(clampQuoteDocumentPage(index, uploadedDocs.length)),
	})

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

	const notarySection = effectiveLockedEnp ? (
		<section className="space-y-3">
			<SectionHeading
				icon={UserMultiple02Icon}
				title="Your notary"
				description="This upload goes directly to your selected notary."
			/>
			<div className="border-primary/25 bg-primary/5 rounded-xl border px-4 py-3">
				<p className="text-sm font-semibold tracking-tight">{effectiveLockedEnp.displayName}</p>
				<p className="text-muted-foreground mt-0.5 text-xs">
					No approval needed — they receive your upload automatically.
				</p>
			</div>
		</section>
	) : isFirmClient ? (
		<section className="space-y-3" data-guide-field="notary">
			<SectionHeading
				icon={UserMultiple02Icon}
				title={pageLayout && notary ? "Your selected notary" : "Your firm’s notaries"}
				description={
					pageLayout && notary
						? "Your documents will be sent to this notary."
						: "Choose a notary from your law firm. Marketplace notaries cannot receive this upload."
				}
			/>
			{pageLayout && notary && !changingNotary ? (
				<div
					className="bg-primary/5 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
					aria-live="polite"
				>
					<div>
						<p className="font-medium">
							{notary.firstName} {notary.lastName}
						</p>
						<p className="text-muted-foreground text-sm">
							Selected from {profile?.firmBranding?.name ?? "your firm"}
						</p>
					</div>
					<Button
						type="button"
						variant="outline"
						disabled={docsUploading || createMutation.isPending}
						onClick={() => setChangingNotary(true)}
					>
						Change notary
					</Button>
				</div>
			) : (
				<>
					<NotaryPickerStep
						selectedId={notary?.id ?? null}
						onSelect={next => {
							setNotary(next)
							setChangingNotary(false)
						}}
						pollPresence
					/>
					{pageLayout && changingNotary && (
						<Button type="button" variant="outline" onClick={() => setChangingNotary(false)}>
							Keep current notary
						</Button>
					)}
				</>
			)}
		</section>
	) : null
	const uploadSection = (
		<section
			ref={uploadSectionRef}
			tabIndex={-1}
			id={tourAnchors.documentUpload}
			className="scroll-mt-24 space-y-3 outline-none"
		>
			<SectionHeading
				icon={File01Icon}
				title={isConsultation ? "Attach documents (optional for Consultation)" : "Attach documents"}
				description={
					isConsultation
						? "You can request a consultation without files. Attach PDFs if they help the lawyer prepare."
						: pageLayout
							? "Upload files, then continue to document details."
							: "Upload your PDF first. For notarial requests such as Certified True Copy, use the already notarized document, then fill out the form details on the next step."
				}
			/>
			{rmsHandoffToken && (
				<div className="rounded-lg border p-3 text-sm">
					<p className="font-medium">{rmsDocument?.fileName ?? "Document from RMS"}</p>
					<p className="text-muted-foreground">
						{requiresNotaryPick && !targetEnpId
							? "PDF received from RMS. Choose your firm's notary below to attach it."
							: docsUploading
								? "Attaching your RMS PDF…"
								: "Your RMS document is included in this upload."}
					</p>
					{rmsError && (
						<>
							<p role="alert" className="text-destructive">
								{rmsError}
							</p>
							<Button
								type="button"
								variant="outline"
								onClick={() => setRmsRetry(value => value + 1)}
							>
								Retry attaching PDF
							</Button>
						</>
					)}
				</div>
			)}
			{cancelledSeedLoading ? (
				<p className="text-muted-foreground rounded-lg border border-dashed p-3 text-sm">
					Restoring your cancelled upload…
				</p>
			) : null}
			{cancelledSeedError ? (
				<p
					role="alert"
					className="text-destructive border-destructive/30 rounded-lg border p-3 text-sm"
				>
					{cancelledSeedError}
				</p>
			) : null}
			<ClientUploadPhoneGate phone={profile?.phone} onSaved={() => setPhoneReady(true)}>
				{requiresNotaryPick && !notary ? (
					<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
						Select your firm’s notary to continue to document upload.
					</p>
				) : (
					<DocumentsUploadStep
						compact={pageLayout}
						notaryId={targetEnpId}
						notaryUploadPurpose={isConsultation ? "consultation" : "notarization"}
						uploaded={uploadedDocs}
						onChange={setUploadedDocs}
						onUploadingChange={setDocsUploading}
						skipTotalUploadLimit={isConsultation}
						uploadLimitMb={uploadLimitMb}
						allowUploadLimitChoice={!isConsultation}
						onUploadLimitChange={setUploadLimitMb}
						mobileFileSheet={pageLayout}
					/>
				)}
			</ClientUploadPhoneGate>
		</section>
	)

	const stepTwoDetailErrors =
		detailsAttempted && !isConsultation && wizardStep === "details"
			? collectDocumentDetailErrors()
			: []
	// Mobile step 1 has no details content once the stepper and panel hint are gone,
	// so drop the empty details card and leave only the floating Next.
	// Mobile details with no document picked yet shows only the instruction and the sheet.
	// Left column (documents panel) is gone on the details step unless the notary card is there.
	const pageLeftColumn =
		pageLayout && (Boolean(notarySection) || wizardStep === "request" || isConsultation)
	const mobileDetailsEmpty =
		(mobileSheetLayout &&
			wizardStep === "request" &&
			!isConsultation &&
			!showCompanyRetainerField &&
			!guide.enabled) ||
		(mobileDetailsStep && !mobileDocumentPicked && !guide.enabled)

	return (
		<form
			ref={guideRootRef}
			onSubmit={handleSubmit}
			onInvalidCapture={event => {
				if (pageLayout) {
					const first = event.currentTarget.querySelector<HTMLElement>(":invalid")
					if (first) revealPageField(first)
				}
			}}
			className={cn(
				"flex min-h-0 flex-1 flex-col",
				pageLeftColumn &&
					"min-w-0 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(380px,520px)] lg:items-start lg:gap-6 [&_input]:min-h-11 [&_input]:text-base lg:[&_input]:text-sm [&_select]:min-h-11 [&_select]:text-base lg:[&_select]:text-sm [&_textarea]:text-base lg:[&_textarea]:text-sm"
			)}
			{...(guide.enabled ? guide.handlers : {})}
		>
			{pageLeftColumn && (
				<div data-create-guide="files" className="min-w-0 space-y-4 lg:self-stretch">
					{notarySection && (
						<div className="bg-card space-y-5 rounded-2xl border p-4 sm:p-5">{notarySection}</div>
					)}
					{(wizardStep === "request" || isConsultation) && (
						<div className="bg-card rounded-2xl border p-4 sm:p-5">{uploadSection}</div>
					)}
					{uploadedDocs.length > 0 &&
						!mobileSheetLayout &&
						(wizardStep === "request" || isConsultation) && (
							<UploadedDocumentsOpenList documents={uploadedDocs} />
						)}
				</div>
			)}
			{mobileDetailsStep && !mobileDocumentPicked ? (
				<p
					className={cn(
						"text-muted-foreground px-1 text-sm leading-relaxed md:hidden",
						mobileSelectionMissing && "text-destructive font-semibold"
					)}
					role={mobileSelectionMissing ? "alert" : undefined}
				>
					Select a document below to fill in its details.
				</p>
			) : null}
			{mobileSheetLayout && uploadedDocs.length > 0 ? (
				<UploadedDocumentsSheet
					documents={uploadedDocs}
					offscreen={keyboardOpen}
					onRemove={
						wizardStep === "request" || isConsultation
							? fileObjectId =>
									setUploadedDocs(prev => prev.filter(doc => doc.fileObjectId !== fileObjectId))
							: undefined
					}
					{...(mobileDetailsStep
						? {
								expanded: mobileSheetExpanded,
								onExpandedChange: setMobileSheetExpanded,
								selectedIndex: mobileCurrentIndex,
								onSelect: selectMobileDocument,
								isDone: (_doc: UploadedDocument, index: number) =>
									documentsComplete[index] === true,
								selectionMissing: mobileSelectionMissing && !mobileDocumentPicked,
								// Expanded, the switcher reaches up to the title (below the instruction
								// before anything is picked) so the form behind stays covered.
								expandedClassName: mobileDocumentPicked
									? "h-[calc(100lvh-7rem)] max-h-[calc(100lvh-7rem)]"
									: "h-[calc(100lvh-10.5rem)] max-h-[calc(100lvh-10.5rem)]",
							}
						: {})}
				/>
			) : null}
			<div
				className={cn(
					"flex min-h-0 flex-1 flex-col",
					pageLayout && !mobileDetailsEmpty && "bg-card min-w-0 rounded-2xl border",
					mobileDetailsStep && "max-md:rounded-none max-md:border-0 max-md:bg-transparent"
				)}
			>
				<div
					data-create-guide="details"
					ref={detailsScrollRef}
					className={cn(
						"min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6",
						guide.enabled && "relative",
						pageLayout && "overflow-visible px-3 sm:px-6",
						mobileDetailsEmpty && "hidden",
						mobileDetailsStep && "max-md:space-y-4 max-md:px-0 max-md:pt-1"
					)}
				>
					<UploadGuideOverlay guide={guide} />
					<nav aria-label="Upload request progress" className={cn(pageLayout && "max-md:hidden")}>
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
					{wizardStep === "request" || isConsultation ? (
						<>
							{/* Step 1 holds only the files (plus the firm notary they go to). */}

							{pageLayout && (
								<p className="text-muted-foreground text-sm max-md:hidden">
									Manage files and the upload limit in the documents panel, then continue when
									ready.
								</p>
							)}
							{!pageLayout && (
								<>
									{uploadSection}
									{notarySection}
								</>
							)}
							{showCompanyRetainerField ? (
								<section className="space-y-1.5">
									<Label htmlFor="upload-company-retainer">Company retainer (optional)</Label>
									<Input
										id="upload-company-retainer"
										value={companyRetainerName}
										onChange={e => setCompanyRetainerName(e.target.value)}
										placeholder="Company name"
										maxLength={200}
										disabled={createMutation.isPending}
										autoComplete="organization"
									/>
									<p className="text-muted-foreground text-xs">
										Optional. Name the company if this is covered by a retainer. Your notary still
										chooses the billing arrangement when they send the quote.
									</p>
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
												{formatConsultationSchedule(scheduledSlotIso, sessionDurationMinutes)}
											</p>
											<p className="text-muted-foreground text-xs">
												Your ENP will confirm this time after reviewing your document.
											</p>
										</section>
									) : null}

									{consultationNeedsLawyer ? (
										<section className="space-y-3">
											<SectionHeading
												icon={UserMultiple02Icon}
												title="Choose your professional"
												description="A consultation is booked directly with a lawyer or ENP. Pick one from the directory to see their schedule and continue."
											/>
											<Button type="button" variant="outline" onClick={browseProfessionals}>
												<HugeiconsIcon icon={UserMultiple02Icon} className="size-4" aria-hidden />
												Browse Professionals
											</Button>
										</section>
									) : (
										<>
											<ConsultationDurationPicker
												value={consultationDurationMinutes}
												onChange={mins => {
													setScheduleError(null)
													setConsultationDurationMinutes(mins)
												}}
											/>

											{/*
											 * The client already picked a time in Find a Lawyer; it arrives as
											 * `initialScheduledAtIso` and is sent as the requested time, so the picker stays
											 * hidden. It comes back when there is no usable pre-chosen time (a direct invite,
											 * the time has passed) or the server says the slot was taken.
											 * A firm client picks one of the firm's notaries above before the slots load.
											 */}
											{showConsultationSchedulePicker && (!requiresNotaryPick || notary) ? (
												<ConsultationSchedulePicker
													value={scheduledSlotIso}
													onChange={iso => {
														setScheduleError(null)
														setScheduledSlotIso(iso)
													}}
													durationMinutes={consultationDurationMinutes}
													enpId={targetEnpId}
													error={scheduleError}
												/>
											) : null}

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

											<LegalExpertiseFieldsPicker
												value={legalSpecializations}
												onChange={setLegalSpecializations}
											/>
										</>
									)}
								</>
							) : null}
						</>
					) : (
						<div className={cn("space-y-8", pageLayout && "max-md:space-y-4")}>
							<UploadModeSection
								purposeOnly
								appointmentPurpose={appointmentPurpose}
								sessionMode={sessionMode}
								lockedToConsultationRen={lockConsultationRen}
								lockedPurpose={lockedPurpose}
								lockedToNotarizationRen={lockNotarizationRen}
								onAppointmentPurposeChange={purpose => {
									if (lockConsultationRen || lockNotarizationRen || lockedPurpose) return
									if (purpose === appointmentPurpose) return
									setAppointmentPurpose(purpose)
									setSessionMode(purpose === "consultation" ? "remote" : null)
									setDetailsAttempted(false)
									setWizardStep("request")
								}}
								onSessionModeChange={() => {}}
							/>

							{lockNotarizationRen && scheduledSlotIso ? (
								<section className="border-primary/25 bg-primary/5 space-y-1 rounded-xl border px-4 py-3">
									<p className="text-sm font-semibold">Requested notarization schedule</p>
									<p className="text-muted-foreground text-sm">
										{formatConsultationSchedule(scheduledSlotIso, sessionDurationMinutes)}
									</p>
									<p className="text-muted-foreground text-xs">
										Your ENP will confirm this time after reviewing your document.
									</p>
								</section>
							) : null}
							{stepTwoDetailErrors.length > 0 ? (
								<ul
									className={cn(
										"text-destructive list-disc space-y-1 pl-5 text-sm",
										// Mobile: each field shows its own error, so no summary list at the top.
										pageLayout && "max-md:hidden"
									)}
									role="alert"
								>
									{stepTwoDetailErrors.map((error, index) => (
										<li key={`${index}-${error}`}>{error}</li>
									))}
								</ul>
							) : null}
							<section id={tourAnchors.documentDetails} className="space-y-4">
								<h3 className={cn("text-sm font-semibold", pageLayout && "max-md:hidden")}>
									Document details
								</h3>
								{/* QUA-382 owns requiring the Copy Request letter. This checkbox does not copy that letter. */}
								{uploadedDocs.length >= 2 ? (
									<div
										className={cn(
											"border-border/80 bg-muted/20 flex items-start gap-3 rounded-xl border px-3.5 py-3",
											// Mobile: not in the approved Document details layout.
											pageLayout && "max-md:hidden"
										)}
									>
										<Checkbox
											checked={autofillAllDocuments}
											disabled={createMutation.isPending}
											onCheckedChange={value => requestAutofill(value === true)}
											aria-labelledby="autofill-all-documents-label"
											aria-describedby="autofill-all-documents-help"
											className="mt-0.5"
										/>
										<div className="min-w-0 space-y-1">
											<span
												id="autofill-all-documents-label"
												className="text-sm leading-none font-medium"
											>
												Autofill all documents
											</span>
											<p
												id="autofill-all-documents-help"
												className="text-muted-foreground text-xs leading-relaxed"
											>
												Automatically copies the document type, name, notarial act, purpose, who
												signs, meeting mode, and signer details from the first document to all other
												documents. Any files added while this option is enabled will use the same
												details. You can still edit each document afterward. Copy Request forms must
												be completed separately for each document.
											</p>
										</div>
									</div>
								) : null}
								{paginateDocuments ? (
									<nav
										aria-label="Uploaded documents"
										className={cn(
											"flex w-full flex-wrap items-center justify-between gap-2",
											// Mobile: the documents sheet switches documents instead.
											pageLayout && "max-md:hidden"
										)}
									>
										<Button
											type="button"
											variant="outline"
											size="sm"
											className="shrink-0"
											disabled={
												!canShowPreviousQuoteDocument(safeDocumentPage) || createMutation.isPending
											}
											onClick={() => goToUploadDocument(safeDocumentPage - 1)}
											aria-label="Show previous document"
										>
											Previous
										</Button>
										<p
											aria-live="polite"
											aria-atomic="true"
											className="text-muted-foreground min-w-0 flex-1 text-center text-xs sm:text-sm"
										>
											{quoteDocumentPositionLabel(safeDocumentPage, uploadedDocs.length)}
										</p>
										<Button
											type="button"
											variant="outline"
											size="sm"
											className="shrink-0"
											disabled={
												!canShowNextQuoteDocument(safeDocumentPage, uploadedDocs.length) ||
												createMutation.isPending
											}
											onClick={() => goToUploadDocument(safeDocumentPage + 1)}
											aria-label="Show next document"
										>
											Next
										</Button>
									</nav>
								) : null}
								{renderedUploadDocs.map(({ doc, index }) => {
									const isActive = !paginateDocuments || index === safeDocumentPage
									return (
										<div
											key={doc.fileObjectId}
											className={isActive ? undefined : "hidden"}
											aria-hidden={isActive ? undefined : true}
										>
											<UploadDocumentDetailsCard
												index={index}
												openDocumentFileId={doc.fileObjectId}
												documentName={doc.displayName?.trim() || `Document ${index + 1}`}
												copySources={copySourceOptions(uploadedDocs, doc.fileObjectId)}
												onCopyFrom={sourceId => copyDetailsInto(doc.fileObjectId, sourceId)}
												info={notarizationDetailsFor(doc.fileObjectId)}
												onInfoChange={value =>
													setNotarizationByFile(current => {
														const withUpdate = {
															...current,
															[doc.fileObjectId]: value,
														}
														const sourceId = uploadedDocs[0]?.fileObjectId
														// Only push from the first document. Editing a later page must
														// not pull source values back into a field the user just cleared.
														if (
															!autofillAllDocuments ||
															!sourceId ||
															doc.fileObjectId !== sourceId
														) {
															return withUpdate
														}
														const propagated = propagateAutofillDetailsWhileEnabled({
															autofillEnabled: true,
															documents: uploadedDocs,
															detailsByFile: withUpdate,
															pinnedIds: autofillPinnedDetailsIdsRef.current,
															lastMirroredSource: autofillMirroredSourceRef.current,
														})
														autofillMirroredSourceRef.current = propagated.lastMirroredSource
														return propagated.detailsByFile
													})
												}
												draft={draftFor(doc.fileObjectId)}
												onDraftChange={next =>
													setDraftByFile(current => {
														const previous = current[doc.fileObjectId] ?? draftFor(doc.fileObjectId)
														let withUpdate = {
															...current,
															[doc.fileObjectId]: next,
														}
														const previousUploaderSigner = previous.signers[0]
														const nextUploaderSigner = next.signers[0]
														if (
															previousUploaderSigner?.isUploader &&
															nextUploaderSigner?.isUploader &&
															!legalNamePartsEqual(
																legalNamePartsFromSigner(previousUploaderSigner),
																legalNamePartsFromSigner(nextUploaderSigner)
															)
														) {
															withUpdate = propagateUploaderLegalName(
																withUpdate,
																legalNamePartsFromSigner(nextUploaderSigner)
															)
														}
														const sourceId = uploadedDocs[0]?.fileObjectId
														if (
															!autofillAllDocuments ||
															!sourceId ||
															doc.fileObjectId !== sourceId
														) {
															return withUpdate
														}
														const propagated = propagateUploadDraftAutofillWhileEnabled({
															autofillEnabled: true,
															documents: uploadedDocs,
															draftsByFile: withUpdate,
															uploader,
															lockedMode: lockedDocumentMode,
															pinnedIds: autofillPinnedDraftIdsRef.current,
															lastMirroredSource: autofillMirroredDraftRef.current,
														})
														autofillMirroredDraftRef.current = propagated.lastMirroredSource
														return propagated.draftsByFile
													})
												}
												uploaderNameEditable
												accountEmailSearch
												uploader={uploader}
												notarizationType="acknowledgment"
												lockedMode={lockedDocumentMode}
												errors={draftErrorsByFile[doc.fileObjectId] ?? {}}
												showErrors={detailsAttempted}
												disabled={createMutation.isPending}
												enpName={enpDisplayName}
												guided={guide.enabled}
												holdPurposeError={guide.active}
												mobileFlat={pageLayout}
												clientMinimal
											/>
										</div>
									)
								})}
							</section>
							<NotarizationAppointmentCard
								timingMode={appointmentTiming}
								onTimingModeChange={setAppointmentTiming}
								scheduledNotarizationAt={notarizationRequest.scheduledNotarizationAt}
								onScheduleChange={scheduledNotarizationAt => {
									setScheduleError(null)
									setNotarizationRequest(current => ({ ...current, scheduledNotarizationAt }))
								}}
								disabled={createMutation.isPending}
								showErrors={detailsAttempted}
								scheduleError={scheduleError}
								enpId={effectiveLockedEnp?.inviteToken ? effectiveLockedEnp.id : null}
								inviteToken={effectiveLockedEnp?.inviteToken ?? null}
								sessionMode={
									requestSessionMode === "remote" ||
									requestSessionMode === "in_person" ||
									requestSessionMode === "hybrid"
										? requestSessionMode
										: null
								}
								holdMinutes={sessionDurationMinutes}
								mobileFlat={pageLayout}
							/>
							{renRecordingAvailable({
								sessionMode: requestSessionMode,
								appointmentPurpose,
							}) ? (
								<RenRecordingPreferenceCheckbox
									id="client-request-recording"
									checked={clientRecordingRequested}
									onCheckedChange={setClientRecordingRequested}
									disabled={createMutation.isPending}
									label="Request a recording of the meeting"
									description="Your ENP will see this request before sending the quote and may turn recording off. Recording is available for remote or hybrid notarization meetings."
								/>
							) : null}
						</div>
					)}
					<UploadGuideSpacer guide={guide} />
				</div>
				<UploadGuideBar guide={guide} wizard={wizardStep} />
				<div
					data-create-guide="actions"
					id={tourAnchors.submitUpload}
					className={cn(
						"border-border/70 bg-popover shrink-0 space-y-3 border-t px-5 py-4 sm:px-6",
						pageLayout &&
							"sticky bottom-0 z-20 rounded-b-2xl px-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-sm lg:static",
						// Mobile: Next floats over the page and the documents sheet, with no bar behind it.
						pageLayout &&
							"max-md:pointer-events-none max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:rounded-none max-md:border-t-0 max-md:bg-transparent max-md:pt-0 max-md:shadow-none",
						keyboardOpen && "max-md:invisible"
					)}
				>
					{(wizardStep === "details" || isConsultation) && submissionBlockers.length > 0 ? (
						<div
							role="status"
							className={cn(
								"text-destructive text-sm",
								pageLayout &&
									dismissedSubmissionWarning === JSON.stringify(submissionBlockers) &&
									"hidden sm:block",
								pageLayout &&
									"max-md:bg-card max-md:pointer-events-auto max-md:rounded-xl max-md:border max-md:px-3 max-md:pb-2 max-md:shadow-md"
							)}
						>
							<div className="flex items-start justify-between gap-2">
								<p className="pt-2 font-medium">Before you can submit:</p>
								{pageLayout && (
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="text-destructive hover:text-destructive size-9 shrink-0 sm:hidden"
										aria-label="Dismiss submission warning"
										onClick={() =>
											setDismissedSubmissionWarning(JSON.stringify(submissionBlockers))
										}
									>
										<svg
											className="size-4"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2"
											aria-hidden="true"
										>
											<path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
										</svg>
									</Button>
								)}
							</div>
							<ul className="list-inside list-disc">
								{submissionBlockers.map(message => (
									<li key={message}>{message}</li>
								))}
							</ul>
						</div>
					) : null}
					<div
						className={cn(
							"flex flex-wrap items-center justify-end gap-2 [&>button]:min-h-11 [&>button]:flex-1 sm:[&>button]:flex-none",
							pageLayout && "max-md:[&>button]:pointer-events-auto"
						)}
					>
						{pageLayout && !mobileSheetLayout && <CreatePageGuide kind="transaction" />}
						{onCancel ? (
							<Button
								type="button"
								variant="outline"
								onClick={onCancel}
								className={cn(pageLayout && "max-md:hidden")}
							>
								Cancel
							</Button>
						) : null}
						{wizardStep === "details" && !isConsultation ? (
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									setDetailsAttempted(false)
									scrollToDocumentsPending.current = true
									setWizardStep("request")
								}}
								disabled={createMutation.isPending}
								// Mobile: the header back icon returns to upload documents.
								className={cn(pageLayout && "max-md:hidden")}
							>
								Back to documents
							</Button>
						) : null}

						<Button
							type={
								mobileDetailsStep
									? mobileShowsSubmit
										? "submit"
										: "button"
									: wizardStep === "details" && onLastUploadDocument && !isConsultation
										? "submit"
										: isConsultation
											? "submit"
											: "button"
							}
							onClick={event => {
								if (mobileDetailsStep && !mobileDocumentPicked) {
									// Nothing picked yet: open the sheet and point at its rows.
									event.preventDefault()
									setMobileSelectionMissing(true)
									setMobileSheetExpanded(true)
									return
								}
								if (mobileDetailsStep && !mobileShowsSubmit) {
									event.preventDefault()
									if (mobileCurrentComplete) goToNextMobileDocument()
									else {
										setDetailsAttempted(true)
										setDetailsErrorAttempt(attempt => attempt + 1)
									}
									return
								}
								if (revealMissingPageFields()) {
									event.preventDefault()
									return
								}
								if (wizardStep === "request" && !isConsultation) {
									event.preventDefault()
									advanceFromRequestStep()
									return
								}
								if (
									wizardStep === "details" &&
									!isConsultation &&
									paginateDocuments &&
									!onLastUploadDocument
								) {
									event.preventDefault()
									goToUploadDocument(safeDocumentPage + 1)
									return
								}
								// Continue and Submit are the same button. The second click of a
								// double-click arrives after step 2 opens and must not send the request.
								if (event.detail > 1) event.preventDefault()
							}}
							disabled={
								!kycVerified ||
								(!pageLayout &&
									(!hasPhone ||
										(isConsultation
											? !isValid
											: wizardStep === "request"
												? !uploadStepReady
												: paginateDocuments && !onLastUploadDocument
													? false
													: !isValid))) ||
								createMutation.isPending ||
								docsUploading
							}
							className={cn("min-w-28", pageLayout && "max-md:h-12 max-md:shadow-md")}
							data-guide-field={guide.enabled && wizardStep === "request" ? "next" : undefined}
						>
							{createMutation.isPending
								? "Submitting…"
								: docsUploading
									? "Uploading…"
									: mobileDetailsStep
										? mobileShowsSubmit
											? "Submit request"
											: "Next document"
										: wizardStep === "request" && !isConsultation
											? "Next"
											: wizardStep === "details" &&
												  !isConsultation &&
												  paginateDocuments &&
												  !onLastUploadDocument
												? "Next"
												: "Submit request"}
						</Button>
					</div>
				</div>
				<AlertDialog
					open={autofillPreview !== null}
					onOpenChange={open => {
						if (!open) setAutofillPreview(null)
					}}
				>
					<AlertDialogContent className="data-[size=default]:max-w-lg data-[size=default]:sm:max-w-lg">
						<AlertDialogHeader>
							<AlertDialogTitle>Overwrite document details?</AlertDialogTitle>
							<AlertDialogDescription>
								Some documents already have details that differ from the first document. Autofill
								replaces only the fields listed here.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<ul className="max-h-64 space-y-3 overflow-y-auto text-left text-sm">
							{groupAutofillOverwrites([
								...(autofillPreview?.details.overwrites ?? []),
								...(autofillPreview?.drafts.overwrites ?? []),
							]).map(group => (
								<li key={group.fileObjectId}>
									<p className="font-medium">{group.documentName}</p>
									<ul className="text-muted-foreground mt-1 list-disc space-y-1 pl-5">
										{group.rows.map(row => (
											<li key={`${row.field}-${row.label}`}>
												{row.label}: {row.fromLabel} → {row.toLabel}
											</li>
										))}
									</ul>
								</li>
							))}
						</ul>
						<AlertDialogFooter>
							<AlertDialogCancel type="button">Cancel</AlertDialogCancel>
							<AlertDialogAction type="button" onClick={confirmAutofill}>
								Autofill and overwrite
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</div>
			{mobileSheetLayout ? (
				<div
					aria-hidden="true"
					className={cn(
						"shrink-0",
						mobileDetailsStep
							? "h-[calc(10.5rem+max(1rem,env(safe-area-inset-bottom)))]"
							: uploadedDocs.length > 0
								? "h-[calc(9rem+max(1rem,env(safe-area-inset-bottom)))]"
								: "h-[calc(3.75rem+max(1rem,env(safe-area-inset-bottom)))]"
					)}
				/>
			) : null}
		</form>
	)
}
