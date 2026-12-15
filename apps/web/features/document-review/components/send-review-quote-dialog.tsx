"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	ArrowUp01Icon,
	Download04FreeIcons,
	File01Icon,
	ViewFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	adjustQuotedFeePhpForEdstAmount,
	CONSULTATION_DEFAULT_DURATION_MINUTES,
	DEFAULT_REN_SESSION_DURATION_MINUTES,
	defaultEdstCountForNotarialAct,
	defaultSessionSignerRoles,
	defaultSessionSignerRolesForSigningMode,
	EXPECTED_SESSION_SIGNER_COUNT_DEFAULT,
	formatRenSessionDurationLabel,
	hybridSessionSignerMinimumMessage,
	isRenSessionDurationMinutes,
	MEETING_ADDRESS_MIN_LENGTH,
	migrateSessionSignerSlotsToSigningMode,
	minEdstCountForNotarialAct,
	normalizeEdstAtcCode,
	notarialActRateFor,
	notarialActRequiresUnsigned,
	parseEdstAmountPhp,
	parseQuotedFeePhp,
	QUOTE_SIGNING_PARTIES_MAX,
	quotedSessionSignerRolesFromDocumentSigning,
	resolveQuotedFeeAndEdst,
	resolveQuotedSessionSignerSeats,
	rolesFromSessionSignerSlots,
	seedQuotedFeePhp,
	sessionSignerDisplayNames,
	sessionSignerSlotsFromRoles,
	sessionUsesVideoMeeting,
	edstQuotedAmountPhp,
	syncEnpScheduledAtFromNonEnpSigners,
	validateNotarialFeeRemarks,
	validateSessionSignerSlots,
	type DocumentReviewRequest,
	type DocumentSigningPartyDetail,
	type HybridParticipant,
	type NotarialActRates,
	type PartySigningStatus,
	type QuotePartySigningStatusUpdate,
	type RenSessionDurationMinutes,
	type SendDocumentReviewQuote,
	type SessionSignerSlot,
	type SigningMode,
} from "@repo/contracts"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import { FieldHelp } from "@/core/components/field-help"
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
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { SearchableSelectScope } from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { FUTURE_DATE_ERROR, isFutureDateKey } from "@/core/lib/manila-date-bounds"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES, scheduleSlotsNow } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import {
	EnpClientPaymentOptionsPreview,
	EnpExternalPaymentSetupFields,
	useEnpExternalPaymentSetup,
} from "@/features/appointments/components/enp-external-payment-setup"
import {
	FeeRemarksField,
	quoteLineFeeRemarksForSubmit,
	showSendQuoteFeeRemarks,
	showSendQuoteZeroFeeControls,
	ZERO_CONSULTATION_FEE_HELPER,
	ZERO_PLATFORM_FEE_HELPER,
} from "@/features/appointments/components/external-paid-quote-statement"
import {
	renRecordingAvailable,
	RenRecordingPreferenceCheckbox,
} from "@/features/appointments/components/ren-recording-preference-checkbox"
import { SessionSignerRolesField } from "@/features/appointments/components/session-signer-roles-field"
import { resolveEnpNotarialActOptions } from "@/features/appointments/lib/resolve-enp-notarial-act-options"
import { ConsultationLawyerDisclaimer } from "@/features/consultation/components/consultation-lawyer-disclaimer"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { MarketplaceOfferCountdown } from "@/features/document-review/components/marketplace-offer-countdown"
import { SendQuoteMobileHintsContext } from "../lib/send-quote-mobile-hints"
import {
	EdstQuoteAttach,
	resizeEdstStampDrafts,
} from "@/features/edst/components/edst-quote-attach"
import { useEnpDocumentTypesForEnpQuery } from "@/features/enp-document-types/api/enp-document-types.hooks"
import { enpSavedAddressesQueryKey } from "@/features/enp-saved-addresses/api/enp-saved-addresses.hooks"
import { createPendingFeeRemarksPrefiller } from "@/features/registry/lib/renotarization-handoff"
import {
	DOCUMENT_INSTRUMENT_OPTIONS,
	DOCUMENT_INSTRUMENT_OTHER_VALUE,
} from "@/features/legal-templates/lib/document-instrument-options"
import {
	consultationQreditCountLabel,
	useDocumentReviewQreditPreview,
} from "@/features/tokens/components/enp-session-qredit-estimate"
import { SessionQuotationBreakdown } from "@/features/tokens/components/session-quotation-breakdown"
import { splitDisplayedNotarialFee } from "@/features/tokens/lib/quotation-edst"
import { computeQuotationPesoPreview } from "@/features/tokens/lib/session-quotation-math"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

import {
	useDocumentReviewRequestQuery,
	useRemoveDocumentReviewFileMutation,
	useSendDocumentReviewQuoteMutation,
	type DocumentReviewRequest as ReviewRequest,
} from "../api/document-review.hooks"
import { SendCtcQuoteDialog } from "./ctc-decision-panel"
import { clientRequestedScheduleSentence } from "../lib/client-requested-time"
import { clampConsultationDurationMinutes } from "../lib/consultation-duration"
import {
	isFutureSlot,
	isSameSlot,
	resolveConsultationTimeDecision,
} from "../lib/consultation-schedule"
import { signingModesAllowedForNotarialAct } from "../lib/notarial-category"
import {
	groupQuoteAutofillOverwrites,
	planQuoteLineAutofill,
	quoteAutofillPlansMatch,
	type QuoteLineAutofillPlan,
} from "../lib/quote-line-autofill"
import {
	quoteSignerCount,
	quoteSignersAsParties,
	quoteSignersAwaitNotary,
	quoteSignersError,
	quoteSignersMustBeSent,
	quoteSigningPartiesPayload,
	realignQuotePartySigningStatuses,
	seedQuoteSignerDrafts,
	type QuoteSignerDraft,
} from "../lib/quote-signer-drafts"
import { downloadReviewFile } from "../lib/review-file-actions"
import { resetReviewerConfirmations } from "../lib/reviewer-confirmation-state"
import { quoteSeedSignerCount, withSharedQuoteSchedule } from "../lib/seed-quote-session-slots"
import {
	canShowNextQuoteDocument,
	canShowPreviousQuoteDocument,
	clampQuoteDocumentPage,
	findFirstInvalidQuoteLine,
	pageIndexForDocumentId,
	quoteDocumentPositionLabel,
	quoteLineFieldFocusId,
	quoteLinePatchClearsFieldError,
	quoteSubmitToastForIssue,
	removeQuoteLineById,
	shouldPaginateQuoteDocuments,
	sumQuotedFeePhp,
	type QuoteLineField,
	type QuoteLineFieldIssue,
} from "../lib/send-quote-document-pages"
import { ConsultationDateTimeFields } from "./consultation-schedule-picker"
import { ConsultationSessionLengthStepper } from "./consultation-session-length-stepper"
import { EnpReviewDocumentDialog, type EnpReviewDocumentTarget } from "./enp-review-document-dialog"
import { UploadedDocumentPreviewSheet } from "./uploaded-documents-sheet"
import type { UploadedDocument } from "./documents-upload-step"
import { HybridSetupPanel, type HybridSetupDraftState } from "./hybrid-setup-panel"
import { MeetingAddressField } from "./meeting-address-field"
import { NotarialCategoryField } from "./notarial-category-field"
import { QuoteSignersEditor } from "./quote-signers-editor"
import {
	CLIENT_SIGNING_STATUS_CONFIRM_LABEL,
	QuoteSigningModeField,
} from "./quote-signing-mode-field"
import { quotePartySigningStatusEditable, QuoteSigningPartyList } from "./quote-signing-party-list"
import { SessionDurationPicker } from "./session-duration-picker"
import { SharedSessionAdmissionNotice } from "./shared-session-admission-notice"

type NotarizationType = NonNullable<DocumentReviewRequest["notarizationType"]>

function formatPhpLabel(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

/**
 * Fee (PHP) input text for a computed amount. A zero amount leaves the field empty so the
 * ENP types from a blank field, unless the ENP had already typed a fee (then it shows ₱0).
 */
function quotedFeeInputText(amount: number, previous?: string): string {
	if (amount > 0) return String(amount)
	return previous !== undefined && previous.trim() !== "" ? "0" : ""
}

function quoteLineMustStayUnsigned(input: {
	notarizationType: string
	documentType?: string
	phDocumentType?: string | null
}): boolean {
	return notarialActRequiresUnsigned(input.notarizationType)
}

function ConfirmationTooltip({
	disabled,
	message,
	children,
}: {
	disabled: boolean
	message: string
	children: React.ReactNode
}) {
	if (!disabled) return <>{children}</>

	return (
		<>
			{children}
			<TooltipProvider delay={200}>
				<Tooltip>
					<TooltipTrigger
						render={
							<span
								aria-label="Why is this confirmation unavailable?"
								className="text-muted-foreground inline-flex size-4 cursor-help items-center justify-center text-[0.6875rem]"
								tabIndex={0}
							>
								?
							</span>
						}
					/>
					<TooltipContent>{message}</TooltipContent>
				</Tooltip>
			</TooltipProvider>
		</>
	)
}

interface QuoteLineDraft {
	fileObjectId: string
	label: string
	notarizationType: NotarizationType
	/** Whole-peso fee entered by the ENP. */
	feePhp: string
	feeRemarks: string
	documentType: string
	documentTypeSelection: string
	enpDocumentTypeId?: string
	signingMode: SigningMode
	sessionSignerSlots: SessionSignerSlot[]
	edstCount: number
	/** Shared per-stamp amount + ATC draft; quantity lives in edstCount. */
	edstStamps: { amountPhp: string; atcCode: string }[]
	documentTypeConfirmed: boolean
	signingStatusConfirmed: boolean
	/**
	 * Per-party Pre-signed / Unsigned overrides for multi-party pre-signed docs.
	 * Facts are kept so flipping Unsigned → Pre-signed can restore date/place.
	 */
	partySigningStatuses: QuotePartySigningStatusUpdate[]
	/** Client's reason for notarizing this file. */
	purposeOfNotarization: string
	/** Signers the ENP confirms for this document (from the client's upload). */
	signers: QuoteSignerDraft[]
	/** The rows as seeded, to tell whether the ENP changed the client's list. */
	seededSigners: QuoteSignerDraft[]
	/**
	 * The stored details still have `signersPendingNotary` (the client gave only a count):
	 * the quote always sends the ENP's confirmed list, which clears it.
	 */
	signersPending: boolean
}

/**
 * Seed party overrides whenever the quote is Signed (pre_signed) so the ENP can
 * enter date/place and the send payload can persist them. Live quotes keep [].
 * Multi-party docs may keep per-party Unsigned; a lone signing party is always
 * Pre-signed under document-level Signed. Requester-only uploaders keep a null slot.
 */
function seedPartySigningStatuses(
	parties:
		| ReadonlyArray<{
				signingStatus?: string | null
				signedAt?: string | null
				signedLocation?: string | null
				requesterOnly?: boolean | null
		  }>
		| null
		| undefined,
	opts: { signingMode: SigningMode; partyStructure?: string | null }
): QuotePartySigningStatusUpdate[] {
	if (!parties?.length) return []
	if (opts.signingMode !== "pre_signed") return []
	const mixedStatusesEditable = quotePartySigningStatusEditable(
		opts.signingMode,
		parties,
		opts.partyStructure
	)
	return parties.map(party => {
		if (party.requesterOnly) {
			return { signingStatus: null, signedAt: null, signedLocation: null }
		}
		const signingStatus: PartySigningStatus =
			mixedStatusesEditable && party.signingStatus === "to_sign" ? "to_sign" : "pre_signed"
		return {
			signingStatus,
			signedAt: signingStatus === "to_sign" ? null : (party.signedAt ?? null),
			signedLocation: signingStatus === "to_sign" ? null : (party.signedLocation ?? null),
		}
	})
}

/** First signing party that still needs date/place under Signed mode. */
function quotePreSignedFactsIssue(
	parties: ReadonlyArray<{
		requesterOnly?: boolean | null
		signingStatus?: string | null
		signedAt?: string | null
		signedLocation?: string | null
		name?: string | null
	}>,
	signingMode: SigningMode,
	partyStructure?: string | null
): { partyIndex: number; field: "signedAt" | "signedLocation"; message: string } | null {
	if (signingMode !== "pre_signed") return null
	const mixed = quotePartySigningStatusEditable(signingMode, parties, partyStructure)
	for (let index = 0; index < parties.length; index++) {
		const party = parties[index]
		if (!party || party.requesterOnly) continue
		const status = party.signingStatus
		const needsFacts = mixed ? status === "pre_signed" : status !== "to_sign"
		if (!needsFacts) continue
		const label = party.name?.trim() || `Signer ${index + 1}`
		const signedAt = party.signedAt?.trim() ?? ""
		const signedLocation = party.signedLocation?.trim() ?? ""
		if (!signedAt) {
			return {
				partyIndex: index,
				field: "signedAt",
				message: `${label}: enter the date of signing.`,
			}
		}
		if (isFutureDateKey(signedAt)) {
			return {
				partyIndex: index,
				field: "signedAt",
				message: `${label}: ${FUTURE_DATE_ERROR}`,
			}
		}
		if (!signedLocation) {
			return {
				partyIndex: index,
				field: "signedLocation",
				message: `${label}: enter the place of signing.`,
			}
		}
	}
	return null
}

/**
 * The ENP can edit a document's signers unless the session is hybrid (participants come
 * from the hybrid signing setup) or the document itself is hybrid.
 */
function quoteSignersEditableFor(
	sessionMode: string | null | undefined,
	documentNotarizationMode: string | null | undefined,
	isDraftQuote = false
): boolean {
	// ENP-initiated uploads already name their signers in the upload step.
	if (isDraftQuote) return false
	return sessionMode !== "hybrid" && documentNotarizationMode !== "hybrid"
}

function partiesWithQuoteSigningStatuses<
	T extends {
		signingStatus?: string | null
		signedAt?: string | null
		signedLocation?: string | null
		requesterOnly?: boolean | null
	},
>(parties: readonly T[], statuses: readonly QuotePartySigningStatusUpdate[]): T[] {
	if (statuses.length === 0) return [...parties]
	return parties.map((party, index) => {
		const update = statuses[index]
		if (!update || party.requesterOnly || update.signingStatus === null) return party
		if (update.signingStatus === "to_sign") {
			return {
				...party,
				signingStatus: "to_sign",
				signedAt: null,
				signedLocation: null,
			}
		}
		return {
			...party,
			signingStatus: "pre_signed",
			signedAt: update.signedAt ?? party.signedAt ?? null,
			signedLocation: update.signedLocation ?? party.signedLocation ?? null,
		}
	})
}

function focusQuoteDocumentTarget(
	target:
		| { kind: "heading"; fileObjectId: string }
		| { kind: "field"; fileObjectId: string; field: QuoteLineField }
) {
	const heading = document.getElementById(`quote-document-heading-${target.fileObjectId}`)
	if (target.kind === "heading") {
		heading?.focus()
		scrollQuoteTarget(heading)
		return
	}
	const fieldId = quoteLineFieldFocusId(target.fileObjectId, target.field)
	let field: HTMLElement | null = fieldId ? document.getElementById(fieldId) : null
	// Remarks starts as a reason selector; its textarea exists only for "Other".
	if (!field && target.field === "feeRemarks" && fieldId) {
		field = document.getElementById(`${fieldId}-reason`)
	}
	if (
		!field &&
		(target.field === "edstCount" || target.field === "edstAmount" || target.field === "edstAtc")
	) {
		const root = document.getElementById(`rq-edst-${target.fileObjectId}`)
		const selector =
			target.field === "edstAmount"
				? "input[placeholder='Amount paid']"
				: target.field === "edstAtc"
					? "input[placeholder='e.g. DS2114']"
					: "button[aria-label='Add eDST stamp']"
		field = root?.querySelector<HTMLElement>(selector) ?? null
	}
	const focusTarget = field ?? heading
	focusTarget?.focus({ preventScroll: true })
	scrollQuoteTarget(focusTarget)
}

function scrollQuoteTarget(element: HTMLElement | null) {
	if (!element || typeof element.scrollIntoView !== "function") return
	element.scrollIntoView({
		block: "center",
		behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
	})
}

export type DraftQuotePayload = Omit<SendDocumentReviewQuote, "id">

/** Appointment created (or reused) when the quote is sent — used to open session prep. */
export type SentQuoteResult = {
	quoteAppointmentId?: string | null
}

/**
 * No review exists yet: the parent creates it together with the quote
 * (ENP uploading a prepared document for a client).
 */
export interface DraftQuoteSubmit {
	pending: boolean
	error: unknown
	submit: (quote: DraftQuotePayload) => Promise<SentQuoteResult | void>
	title: string
	description: string
	submitLabel: string
	onBack?: () => void
}

interface SendReviewQuoteDialogProps {
	request: ReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onSent?: (sent: SentQuoteResult) => void
	draft?: DraftQuoteSubmit
	/**
	 * "page" renders the quote form inline (the Send quote page) instead of a modal.
	 * `open` should stay true; `onOpenChange(false)` means leave the page.
	 */
	presentation?: "dialog" | "page"
	/**
	 * Page only: the left column (document preview, chat). Receives the document the
	 * ENP is currently quoting so the preview can follow it.
	 */
	renderPageAside?: (activeFileObjectId: string | null) => React.ReactNode
}

/**
 * RON-192: a Certified True Copy has no signing session, signers, jurat notice, or schedule.
 * Every Send quote entry point (review list deep link, detail page, secretary menu) routes a
 * CTC to the fee-only quote dialog, so the booking controls are never rendered for it.
 */
export function SendReviewQuoteDialog(props: SendReviewQuoteDialogProps) {
	const { request, open, onOpenChange, draft } = props
	if (request?.ctc && !draft) {
		return <SendCtcQuoteDialog requestId={request.id} open={open} onOpenChange={onOpenChange} />
	}
	return <BookingSendReviewQuoteDialog {...props} />
}

function BookingSendReviewQuoteDialog({
	request,
	open,
	onOpenChange,
	onSent,
	draft,
	presentation = "dialog",
	renderPageAside,
}: SendReviewQuoteDialogProps) {
	const isPage = presentation === "page"
	const sendQuote = useSendDocumentReviewQuoteMutation()
	const sendPending = draft ? draft.pending : sendQuote.isPending
	/** Below md the modal becomes a full-screen page with a Documents sheet (layout only). */
	const isMobile = useIsMobile()
	const [mobileDocsOpen, setMobileDocsOpen] = React.useState(false)
	const profileQ = useAuthProfileMeQuery()
	const documentTypesQ = useEnpDocumentTypesForEnpQuery(request?.enpId ?? null)
	const [notes, setNotes] = React.useState("")
	const [secretaryName, setSecretaryName] = React.useState("")
	const [secretaryPhone, setSecretaryPhone] = React.useState("")
	/**
	 * The lawyer's Professional Acknowledgment, ticked.
	 *
	 * Per quote, not per account: it is an undertaking about this consultation, and sending
	 * the quote is the moment the lawyer commits to conducting it.
	 */
	const [lawyerDisclaimerAccepted, setLawyerDisclaimerAccepted] = React.useState(false)
	const [meetingAddress, setMeetingAddress] = React.useState("")
	const queryClient = useQueryClient()
	const [enpRecordingRequested, setEnpRecordingRequested] = React.useState(false)
	const [lines, setLines] = React.useState<QuoteLineDraft[]>([])
	const [documentPageIndex, setDocumentPageIndex] = React.useState(0)
	const [autofillAllDocuments, setAutofillAllDocuments] = React.useState(false)
	const [autofillPreview, setAutofillPreview] =
		React.useState<QuoteLineAutofillPlan<QuoteLineDraft> | null>(null)
	const [quoteFieldError, setQuoteFieldError] = React.useState<QuoteLineFieldIssue | null>(null)
	const pendingQuoteFocus = React.useRef<
		| { kind: "heading"; fileObjectId: string }
		| { kind: "field"; fileObjectId: string; field: QuoteLineField }
		| null
	>(null)
	// Secretaries have no ENP profile: prefill from the acting ENP's saved details (returned
	// on the request only for the assigned ENP or a secretary who may act for them).
	const viewerIsSecretary = profileQ.data?.role === "secretary"
	const externalPaymentSetup = useEnpExternalPaymentSetup({
		open,
		saved: viewerIsSecretary
			? request?.quoteEnpExternalPaymentDetails
			: profileQ.data?.externalPaymentDetails,
	})
	// Secretary: show "Card or QR Ph (PayMongo)" only when the acting ENP's link is active.
	const paymongoAvailable = viewerIsSecretary ? request?.quoteEnpPaymongoEnabled === true : true
	const [consultationFeePhp, setConsultationFeePhp] = React.useState("")
	const [consultationDurationMinutes, setConsultationDurationMinutes] = React.useState<number>(
		CONSULTATION_DEFAULT_DURATION_MINUTES
	)
	const [sessionDurationMinutes, setSessionDurationMinutes] =
		React.useState<RenSessionDurationMinutes>(DEFAULT_REN_SESSION_DURATION_MINUTES)
	const [consultationMeetingIso, setConsultationMeetingIso] = React.useState<string | null>(null)
	const [clientTimeDecision, setClientTimeDecision] = React.useState<
		"accept_client_time" | "propose_another_time" | "no_client_time"
	>("no_client_time")
	const [reviewerProposedSlot, setReviewerProposedSlot] = React.useState<string | null>(null)
	const [fileBusy, setFileBusy] = React.useState<{
		id: string
		action: "view" | "download"
	} | null>(null)
	const [reviewTarget, setReviewTarget] = React.useState<EnpReviewDocumentTarget | null>(null)
	const [reviewDialogOpen, setReviewDialogOpen] = React.useState(false)
	const [mobilePreviewDoc, setMobilePreviewDoc] = React.useState<UploadedDocument | null>(null)
	const removeFile = useRemoveDocumentReviewFileMutation()
	const [removeTarget, setRemoveTarget] = React.useState<{
		fileObjectId: string
		label: string
	} | null>(null)
	const [removeReason, setRemoveReason] = React.useState("")
	const [removedDuringSession, setRemovedDuringSession] = React.useState<
		{ fileObjectId: string; label: string; reason: string }[]
	>([])
	const initializedRequestRef = React.useRef<string | null>(null)
	const [hybridDraft, setHybridDraft] = React.useState<HybridSetupDraftState>({
		dirty: false,
		valid: true,
	})
	const showHybridSetup = Boolean(request && !draft && request.sessionMode === "hybrid")
	// Callers hand over a snapshot taken when the dialog opened, so after "Save setup" it would
	// still hold the old participants and the setup would look unsaved forever. Follow the live row.
	const liveRequestQ = useDocumentReviewRequestQuery(
		open && showHybridSetup ? request?.id : undefined
	)
	const hybridRequest = liveRequestQ.data ?? request
	const isNotarizationQuote = (request?.appointmentPurpose ?? "notarization") !== "consultation"
	/** Consultation length the client chose when booking; the lawyer/ENP cannot change it. */
	const consultationLengthSetByClient =
		!isNotarizationQuote &&
		typeof request?.quoteDurationMinutes === "number" &&
		request.quoteDurationMinutes > 0
	const hybridParticipantsKey =
		request?.sessionMode === "hybrid" && isNotarizationQuote
			? JSON.stringify(hybridRequest?.hybridParticipants ?? [])
			: null
	const hybridParticipants = React.useMemo(
		() =>
			hybridParticipantsKey ? (JSON.parse(hybridParticipantsKey) as HybridParticipant[]) : null,
		[hybridParticipantsKey]
	)
	const [hybridAllSignersConfirmed, setHybridAllSignersConfirmed] = React.useState(false)
	// Any change to the participants needs a fresh confirmation.
	React.useEffect(() => {
		setHybridAllSignersConfirmed(false)
	}, [hybridParticipantsKey, hybridDraft.dirty])
	const hybridSetupBlocksSend =
		showHybridSetup && (!hybridDraft.valid || hybridDraft.dirty || !hybridAllSignersConfirmed)

	const actOptions = React.useMemo(
		() => resolveEnpNotarialActOptions(profileQ.data?.directorySpecializations),
		[profileQ.data?.directorySpecializations]
	)
	const defaultAct = (actOptions[0] ?? "acknowledgment") as NotarizationType
	const actRates = profileQ.data?.notarialActRates
	const actRatesKey = JSON.stringify(actRates ?? {})
	const documentTypeOptions = React.useMemo(() => {
		const configured = (documentTypesQ.data ?? []).map(documentType => ({
			value: documentType.id,
			label: `${documentType.name} · ₱${documentType.pricePhp.toLocaleString("en-PH")}`,
			name: documentType.name,
		}))
		const configuredNames = new Set(configured.map(option => option.name))
		const builtIns = DOCUMENT_INSTRUMENT_OPTIONS.filter(
			option => !configuredNames.has(option.value)
		).map(option => ({ ...option, name: option.value }))
		const knownValues = new Set([
			...configured.map(option => option.value),
			...builtIns.map(option => option.value),
		])
		const clientTypes = (request?.files ?? [])
			.map(file => file.clientDocumentType?.trim() || file.documentType?.trim() || null)
			.map(value => value?.trim())
			.filter(
				(value): value is string =>
					typeof value === "string" && value.length > 0 && !knownValues.has(value)
			)
			.filter((value, index, values) => values.indexOf(value) === index)
			.map(value => ({ value, label: value, name: value }))
		return [...configured, ...builtIns, ...clientTypes]
	}, [documentTypesQ.data, request?.files])
	React.useEffect(() => {
		if (!open || !request) {
			if (!open) {
				initializedRequestRef.current = null
				setRemovedDuringSession([])
				setRemoveTarget(null)
				setRemoveReason("")
				setDocumentPageIndex(0)
				setQuoteFieldError(null)
				setAutofillAllDocuments(false)
				setAutofillPreview(null)
			}
			return
		}
		if (initializedRequestRef.current === request.id) return
		initializedRequestRef.current = request.id
		setDocumentPageIndex(0)
		setQuoteFieldError(null)
		setAutofillAllDocuments(false)
		setAutofillPreview(null)
		const clientProposed = request.proposedSlots?.[0]?.trim()
		const seededAt =
			clientProposed && !Number.isNaN(Date.parse(clientProposed))
				? new Date(clientProposed).toISOString()
				: undefined
		// One shared clock for all docs so Autofill does not treat fresh drafts as slot overwrites.
		const defaultScheduledAt = seededAt ?? new Date().toISOString()
		const seedFeeRemarks = createPendingFeeRemarksPrefiller()
		const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
		const rates = JSON.parse(actRatesKey) as NotarialActRates
		const fallbackAct = (request.notarizationType ?? defaultAct) as NotarizationType
		setLines(
			request.files
				.filter(f => !f.removedAt && !f.removedReason?.trim())
				.map(f => {
					const clientDocumentType = f.clientDocumentType?.trim() || f.documentType?.trim() || null
					const configured = documentTypeOptions.find(
						option => option.value === f.enpDocumentTypeId || option.name === clientDocumentType
					)
					const selection =
						configured?.value ??
						(documentTypeOptions.some(option => option.value === clientDocumentType)
							? (clientDocumentType ?? "")
							: clientDocumentType
								? DOCUMENT_INSTRUMENT_OTHER_VALUE
								: "")
					const initialAct = (f.notarizationType ?? fallbackAct) as NotarizationType
					const documentTypeName = clientDocumentType ?? configured?.name ?? ""
					const allowedModes = signingModesAllowedForNotarialAct(initialAct)
					const requestedSigningMode = quoteLineMustStayUnsigned({
						notarizationType: initialAct,
						documentType: documentTypeName,
						phDocumentType: f.phDocumentType,
					})
						? "live"
						: (f.clientSigningMode ?? f.signingMode ?? "live")
					const signingMode: SigningMode = allowedModes.includes(requestedSigningMode)
						? requestedSigningMode
						: (allowedModes[0] ?? "live")
					const seededSigners = seedQuoteSignerDrafts(f.clientSigningDetails, {
						name: request.clientName,
						email: request.clientEmail,
					})
					const derivedRoles = f.clientSigningDetails
						? quotedSessionSignerRolesFromDocumentSigning({
								mode: signingMode,
								// Client gave only the number of signers: seat the blank rows too.
								parties: quoteSignersAwaitNotary(seededSigners)
									? quoteSignersAsParties(seededSigners)
									: f.clientSigningDetails.parties,
							})
						: defaultSessionSignerRolesForSigningMode(
								signingMode,
								f.expectedSessionSignerCount ?? 2
							)
					const signerCount = quoteSeedSignerCount({
						hasClientSigningDetails: Boolean(f.clientSigningDetails),
						expectedSessionSignerCount: f.expectedSessionSignerCount,
						derivedRolesLength: derivedRoles.length,
					})
					const scheduledAt = defaultScheduledAt
					const savedSlots =
						f.sessionSignerSlots && f.sessionSignerSlots.length === signerCount
							? f.sessionSignerSlots
							: sessionSignerSlotsFromRoles(
									derivedRoles.length === signerCount
										? derivedRoles
										: defaultSessionSignerRolesForSigningMode(signingMode, signerCount),
									scheduledAt
								)
					const sessionSignerSlots = withSharedQuoteSchedule(savedSlots, scheduledAt)
					return {
						fileObjectId: f.fileObjectId,
						label: f.displayName ?? f.fileObjectId.slice(0, 8),
						notarizationType: initialAct,
						feePhp: quotedFeeInputText(
							isConsultation
								? seedQuotedFeePhp(
										typeof request.quoteFeePhp === "number" && request.quoteFeePhp > 0
											? request.quoteFeePhp
											: 0,
										0
									)
								: seedQuotedFeePhp(notarialActRateFor(rates, initialAct) ?? 0, 0)
						),
						feeRemarks: seedFeeRemarks(f.feeRemarks, f.fileObjectId),
						documentType: documentTypeName,
						documentTypeSelection: selection,
						enpDocumentTypeId:
							configured?.value === f.enpDocumentTypeId ? f.enpDocumentTypeId : undefined,
						signingMode,
						sessionSignerSlots,
						edstCount: defaultEdstCountForNotarialAct(initialAct),
						edstStamps: resizeEdstStampDrafts([], defaultEdstCountForNotarialAct(initialAct)),
						documentTypeConfirmed: false,
						signingStatusConfirmed: false,
						partySigningStatuses: seedPartySigningStatuses(f.clientSigningDetails?.parties, {
							signingMode,
							partyStructure: f.clientSigningDetails?.partyStructure ?? null,
						}),
						purposeOfNotarization: f.purposeOfNotarization?.trim() ?? "",
						signers: seededSigners,
						seededSigners,
						signersPending: f.clientSigningDetails?.signersPendingNotary === true,
					}
				})
		)
		setConsultationFeePhp(
			typeof request.quoteFeePhp === "number" && request.quoteFeePhp > 0
				? String(request.quoteFeePhp)
				: ""
		)
		setConsultationDurationMinutes(clampConsultationDurationMinutes(request.quoteDurationMinutes))
		const seededSessionDuration = request.quoteDurationMinutes
		setSessionDurationMinutes(
			typeof seededSessionDuration === "number" &&
				isRenSessionDurationMinutes(seededSessionDuration)
				? seededSessionDuration
				: DEFAULT_REN_SESSION_DURATION_MINUTES
		)
		setConsultationMeetingIso(isConsultation && isFutureSlot(seededAt) ? (seededAt ?? null) : null)
		setClientTimeDecision(seededAt ? "accept_client_time" : "no_client_time")
		setReviewerProposedSlot(null)
		setNotes("")
		setSecretaryName("")
		setSecretaryPhone("")
		setEnpRecordingRequested(
			Boolean(request.enpRecordingRequested || request.clientRecordingRequested)
		)
		// Asked again each time the dialog opens: the undertaking is about this consultation.
		setLawyerDisclaimerAccepted(false)
	}, [open, request, defaultAct, actRatesKey])

	React.useEffect(() => {
		if (!open || !request || !documentTypesQ.data?.length) return
		setLines(current =>
			current.map(line => {
				const configured = documentTypeOptions.find(
					option =>
						option.name === line.documentType &&
						documentTypesQ.data?.some(type => type.id === option.value)
				)
				if (!configured || line.documentTypeSelection === configured.value) return line
				return {
					...line,
					documentTypeSelection: configured.value,
					enpDocumentTypeId: configured.value,
				}
			})
		)
	}, [documentTypeOptions, documentTypesQ.data, open, request?.id])

	React.useLayoutEffect(() => {
		const pending = pendingQuoteFocus.current
		if (!pending) return
		pendingQuoteFocus.current = null
		focusQuoteDocumentTarget(pending)
	}, [documentPageIndex, quoteFieldError])

	function patchLine(fileObjectId: string, patch: Partial<QuoteLineDraft>) {
		setQuoteFieldError(current =>
			current?.fileObjectId === fileObjectId && quoteLinePatchClearsFieldError(current.field, patch)
				? null
				: current
		)
		setLines(prev =>
			prev.map(l => {
				if (l.fileObjectId !== fileObjectId) return l
				const next = { ...l, ...patch }
				return {
					...next,
					...resetReviewerConfirmations(next, {
						documentTypeChanged: "documentTypeSelection" in patch || "documentType" in patch,
						signingModeChanged: "signingMode" in patch || "partySigningStatuses" in patch,
					}),
				}
			})
		)
		if (autofillPreview) setAutofillPreview(null)
	}

	/**
	 * The ENP changed the signers on a document. Per-party status overrides follow their
	 * rows, and the session seats are re-derived when the number of signers changes.
	 */
	function updateLineSigners(line: QuoteLineDraft, next: QuoteSignerDraft[]) {
		const nextParties = quoteSignersAsParties(next)
		const roles = quotedSessionSignerRolesFromDocumentSigning({
			mode: line.signingMode,
			parties: nextParties,
		})
		const scheduledAt = line.sessionSignerSlots[0]?.scheduledAt || new Date().toISOString()
		patchLine(line.fileObjectId, {
			signers: next,
			partySigningStatuses: realignQuotePartySigningStatuses(
				line.signers,
				line.partySigningStatuses,
				next
			),
			...(roles.length !== line.sessionSignerSlots.length
				? {
						sessionSignerSlots: withSharedQuoteSchedule(
							sessionSignerSlotsFromRoles(roles, scheduledAt),
							scheduledAt
						),
					}
				: {}),
		})
	}

	function applyAutofillPlan(plan: QuoteLineAutofillPlan<QuoteLineDraft>) {
		setLines(plan.nextLines)
		setAutofillAllDocuments(true)
		setAutofillPreview(null)
		setQuoteFieldError(null)
	}

	function requestAutofill(checked: boolean) {
		if (!checked) {
			setAutofillAllDocuments(false)
			setAutofillPreview(null)
			return
		}
		const plan = planQuoteLineAutofill(lines)
		if (!plan) return
		if (plan.overwrites.length > 0) {
			setAutofillPreview(plan)
			return
		}
		applyAutofillPlan(plan)
	}

	function confirmAutofill() {
		if (!autofillPreview) return
		const fresh = planQuoteLineAutofill(lines)
		if (!fresh || !quoteAutofillPlansMatch(autofillPreview, fresh)) {
			setAutofillPreview(null)
			return
		}
		applyAutofillPlan(fresh)
	}

	function handleView(fileObjectId: string, displayName: string | null) {
		if (isMobile) {
			const file = request?.files?.find(f => f.fileObjectId === fileObjectId)
			setMobilePreviewDoc({
				fileObjectId,
				displayName: (displayName ?? file?.displayName ?? fileObjectId).trim() || fileObjectId,
				sizeBytes: typeof file?.sizeBytes === "number" ? file.sizeBytes : 0,
				mimeType: file?.mimeType?.trim() || "application/pdf",
			})
			return
		}
		setReviewTarget({ fileObjectId, displayName })
		setReviewDialogOpen(true)
	}

	const LAST_DOCUMENT_MESSAGE = "A notarization needs at least one document"

	function openRemove(fileObjectId: string, label: string) {
		if (lines.length < 2) {
			toast.error(LAST_DOCUMENT_MESSAGE)
			return
		}
		setRemoveReason("")
		setRemoveTarget({ fileObjectId, label })
	}

	async function confirmRemove() {
		if (!request || !removeTarget) return
		const reason = removeReason.trim()
		if (reason.length < 5) return
		if (lines.length < 2) {
			toast.error(LAST_DOCUMENT_MESSAGE)
			setRemoveTarget(null)
			return
		}
		try {
			await removeFile.mutateAsync({
				id: request.id,
				fileObjectId: removeTarget.fileObjectId,
				reason,
			})
			const removedId = removeTarget.fileObjectId
			const nextPage = { index: documentPageIndex }
			setLines(current => {
				const currentId =
					current[clampQuoteDocumentPage(documentPageIndex, current.length)]?.fileObjectId ?? null
				const next = removeQuoteLineById(current, removedId)
				nextPage.index = pageIndexForDocumentId(
					next.map(line => line.fileObjectId),
					currentId === removedId ? null : currentId,
					documentPageIndex
				)
				return next
			})
			setDocumentPageIndex(nextPage.index)
			setQuoteFieldError(current => (current?.fileObjectId === removedId ? null : current))
			setRemovedDuringSession(current => [
				...current,
				{ fileObjectId: removeTarget.fileObjectId, label: removeTarget.label, reason },
			])
			setRemoveTarget(null)
			setRemoveReason("")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error) || LAST_DOCUMENT_MESSAGE)
		}
	}

	async function handleDownload(fileObjectId: string, name: string) {
		setFileBusy({ id: fileObjectId, action: "download" })
		try {
			await downloadReviewFile(fileObjectId, name)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not download document")
		} finally {
			setFileBusy(null)
		}
	}

	function sendReviewQuote(quoteDraft: {
		id: string
		quoteProposedSlots: string[]
		clientTimeDecision: "accept_client_time" | "propose_another_time" | "no_client_time"
		reviewerProposedSlot?: string
		notes?: string
		lineItems: Array<Record<string, unknown>>
		consultationFeePhp?: number
		quoteFeeRemarks?: string
		durationMinutes?: number
	}) {
		if (!request || sendPending) return

		const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
		if (isConsultation && !isFutureSlot(consultationMeetingIso)) {
			toast.error("Choose a future meeting time for this consultation.")
			return
		}
		const needsMeetingAddress = !isConsultation && request.sessionMode === "in_person"
		if (needsMeetingAddress && meetingAddress.trim().length < MEETING_ADDRESS_MIN_LENGTH) {
			toast.error("Add the meeting address for this in-person session.")
			return
		}

		const clientPaysOnPlatform = totalPhp > 0
		const externalSetup = clientPaysOnPlatform
			? externalPaymentSetup.resolve()
			: { ok: true as const }
		if (!externalSetup.ok) {
			toast.error(externalSetup.message)
			return
		}
		const consultationTimeDecision = isConsultation
			? resolveConsultationTimeDecision(request.proposedSlots?.[0], consultationMeetingIso)
			: null

		const quote: DraftQuotePayload = {
			...(totalPhp === 0 ? { paymentChannel: "waived" as const } : {}),
			...("externalPayment" in externalSetup && externalSetup.externalPayment
				? { externalPayment: externalSetup.externalPayment }
				: {}),
			quoteProposedSlots: quoteDraft.quoteProposedSlots,
			clientTimeDecision:
				consultationTimeDecision?.clientTimeDecision ?? quoteDraft.clientTimeDecision,
			...((consultationTimeDecision?.reviewerProposedSlot ?? quoteDraft.reviewerProposedSlot)
				? {
						reviewerProposedSlot:
							consultationTimeDecision?.reviewerProposedSlot ?? quoteDraft.reviewerProposedSlot,
					}
				: {}),
			notes: quoteDraft.notes,
			secretaryName: clientPaysOnPlatform ? secretaryName.trim() : "",
			secretaryPhone: clientPaysOnPlatform ? secretaryPhone.trim() : "",
			enpRecordingRequested: sessionUsesVideoMeeting(request.sessionMode)
				? enpRecordingRequested
				: false,
			signerAdmissionMode: "shared_room",
			lineItems: quoteDraft.lineItems as never,
			...(needsMeetingAddress ? { meetingAddress: meetingAddress.trim() } : {}),
			...(quoteDraft.consultationFeePhp !== undefined
				? { consultationFeePhp: quoteDraft.consultationFeePhp }
				: {}),
			...(quoteDraft.quoteFeeRemarks ? { quoteFeeRemarks: quoteDraft.quoteFeeRemarks } : {}),
			// One place, for every consultation quote: the undertaking travels with the quote.
			...(isConsultation
				? {
						professionalAcknowledgmentAccepted: lawyerDisclaimerAccepted,
						durationMinutes: clampConsultationDurationMinutes(
							quoteDraft.durationMinutes ?? consultationDurationMinutes
						),
						...(consultationMeetingIso ? { consultationScheduledAt: consultationMeetingIso } : {}),
					}
				: {
						durationMinutes: quoteDraft.durationMinutes ?? sessionDurationMinutes,
					}),
		}

		if (draft) {
			draft
				.submit(quote)
				.then(result => {
					onOpenChange(false)
					onSent?.(result ?? {})
				})
				.catch(err => {
					toast.error(getOrpcMutationErrorMessage(err, "Failed to send quote"))
				})
			return
		}

		sendQuote.mutate(
			{ id: quoteDraft.id, ...quote },
			{
				onSuccess: data => {
					toast.success("Quote sent to client")
					if (needsMeetingAddress) {
						void queryClient.invalidateQueries({ queryKey: enpSavedAddressesQueryKey() })
					}
					// The page navigates in onSent; closing first would race it back to the request.
					if (!isPage || !onSent) onOpenChange(false)
					onSent?.({ quoteAppointmentId: data.quoteAppointmentId })
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Failed to send quote"))
				},
			}
		)
	}

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!request || sendPending) return
		if (hybridSetupBlocksSend) {
			toast.error(
				!hybridDraft.valid
					? "Enter a valid email for every participant before sending the quote."
					: hybridDraft.dirty
						? "Save the signing setup before sending the quote."
						: "Confirm these are all the participants needed before sending the quote."
			)
			return
		}

		const isConsultation = (request.appointmentPurpose ?? "notarization") === "consultation"
		// Keep the submit path defensive for keyboard submission and stale UI state.
		if (isConsultation && !lawyerDisclaimerAccepted) {
			toast.error("Read and accept the Professional Acknowledgment to send this quote.")
			return
		}
		const hasNoDocuments = lines.length === 0

		if (hasNoDocuments) {
			if (!isConsultation) {
				toast.error("This review has no documents to quote")
				return
			}
			const feePhp = parseQuotedFeePhp(consultationFeePhp)

			sendReviewQuote({
				id: request.id,
				quoteProposedSlots: [],
				clientTimeDecision,
				notes: notes.trim() || undefined,
				lineItems: [],
				consultationFeePhp: feePhp,
				durationMinutes: consultationDurationMinutes,
			})
			return
		}

		const signersIssue = isConsultation
			? null
			: lines
					.map(line => {
						const file = request.files.find(item => item.fileObjectId === line.fileObjectId)
						if (
							!quoteSignersEditableFor(
								request.sessionMode,
								file?.clientSigningDetails?.notarizationMode,
								Boolean(draft)
							) ||
							!quoteSignersMustBeSent(line.signers, line.seededSigners, line.signersPending)
						) {
							return null
						}
						const message = quoteSignersError(line.signers, { clientEmail: request.clientEmail })
						return message
							? {
									fileObjectId: line.fileObjectId,
									label: line.label,
									field: "signingParties" as const,
									message,
								}
							: null
					})
					.find(issue => issue !== null)
		const signedFactsIssue = isConsultation
			? null
			: lines
					.map(line => {
						const file = request.files.find(item => item.fileObjectId === line.fileObjectId)
						const signersEdited = quoteSignersMustBeSent(
							line.signers,
							line.seededSigners,
							line.signersPending
						)
						const baseParties = signersEdited
							? quoteSignersAsParties(line.signers)
							: (file?.clientSigningDetails?.parties ?? [])
						const partyStructure = signersEdited
							? quoteSignerCount(line.signers) > 1
								? "multiple"
								: "individual"
							: (file?.clientSigningDetails?.partyStructure ?? null)
						const statuses =
							line.partySigningStatuses.length > 0
								? line.partySigningStatuses
								: seedPartySigningStatuses(baseParties, {
										signingMode: line.signingMode,
										partyStructure,
									})
						const parties = partiesWithQuoteSigningStatuses(baseParties, statuses)
						const issue = quotePreSignedFactsIssue(parties, line.signingMode, partyStructure)
						return issue
							? {
									fileObjectId: line.fileObjectId,
									label: line.label,
									field: "signedFacts" as const,
									message: issue.message,
								}
							: null
					})
					.find(issue => issue !== null)
		const fieldIssue =
			signersIssue ??
			signedFactsIssue ??
			findFirstInvalidQuoteLine(lines, {
				isConsultation,
				signerError: line => {
					const draftLine = lines.find(item => item.fileObjectId === line.fileObjectId)
					if (!draftLine || isConsultation) return null
					const slotsForQuote = HIDE_SCHEDULE_TIMES
						? scheduleSlotsNow(draftLine.sessionSignerSlots)
						: sessionUsesVideoMeeting(request.sessionMode) || request.sessionMode === "in_person"
							? syncEnpScheduledAtFromNonEnpSigners(draftLine.sessionSignerSlots)
							: draftLine.sessionSignerSlots
					return validateSessionSignerSlots(slotsForQuote, draftLine.signingMode, {
						sharedSchedule: sessionUsesVideoMeeting(request.sessionMode),
					})
				},
			})
		if (fieldIssue) {
			toast.error(quoteSubmitToastForIssue(fieldIssue, lines, isConsultation))
			{
				const nextIndex = lines.findIndex(line => line.fileObjectId === fieldIssue.fileObjectId)
				pendingQuoteFocus.current = {
					kind: "field",
					fileObjectId: fieldIssue.fileObjectId,
					field: fieldIssue.field,
				}
				setQuoteFieldError(fieldIssue)
				if (nextIndex >= 0) setDocumentPageIndex(nextIndex)
			}
			return
		}
		if (quoteFieldError) setQuoteFieldError(null)
		if (quoteGate.sessionBlockers.length) {
			toast.error(quoteGate.sessionBlockers[0])
			const form = document.getElementById("send-review-quote-form")
			const invalid = form?.querySelector<HTMLElement>(
				'[aria-invalid="true"], input:invalid, textarea:invalid, select:invalid'
			)
			invalid?.focus({ preventScroll: true })
			scrollQuoteTarget(invalid ?? null)
			return
		}

		const lineItems = []
		for (const line of lines) {
			const edstStamps =
				!isConsultation && line.edstCount > 0
					? line.edstStamps
							.map(stamp => ({
								amountPhp: parseEdstAmountPhp(stamp.amountPhp),
								atcCode: normalizeEdstAtcCode(stamp.atcCode),
							}))
							.filter(
								(stamp): stamp is { amountPhp: number; atcCode: string } =>
									stamp.amountPhp > 0 && Boolean(stamp.atcCode)
							)
					: []
			const resolved = isConsultation
				? { feePhp: parseQuotedFeePhp(line.feePhp), edstCount: 0, edstAmountPhp: 0, edstStamps: [] }
				: resolveQuotedFeeAndEdst(parseQuotedFeePhp(line.feePhp), line.edstCount, 0, edstStamps)
			const feePhp = resolved.feePhp
			const edstCount = resolved.edstCount
			const edstAmountPhp = resolved.edstAmountPhp
			const slotsForQuote = HIDE_SCHEDULE_TIMES
				? scheduleSlotsNow(line.sessionSignerSlots)
				: !isConsultation &&
					  (sessionUsesVideoMeeting(request.sessionMode) || request.sessionMode === "in_person")
					? syncEnpScheduledAtFromNonEnpSigners(line.sessionSignerSlots)
					: line.sessionSignerSlots
			const feeRemarks = quoteLineFeeRemarksForSubmit({
				feePhp: line.feePhp,
				feeRemarks: line.feeRemarks,
				isConsultation,
			})
			lineItems.push({
				fileObjectId: line.fileObjectId,
				notarizationType: line.notarizationType,
				feePhp,
				...(feeRemarks ? { feeRemarks } : {}),
				edstCount,
				...(edstStamps.length > 0
					? {
							edstStamps,
							edstAmountPhp,
							edstAtcCode: edstStamps[0]!.atcCode,
						}
					: {}),
				documentTypeConfirmed: line.documentTypeConfirmed,
				...(isConsultation
					? {}
					: {
							signingStatusConfirmed: line.signingStatusConfirmed,
							signingMode: line.signingMode,
							expectedSessionSignerCount: slotsForQuote.length,
							sessionSignerRoles: rolesFromSessionSignerSlots(slotsForQuote),
							sessionSignerSlots: slotsForQuote,
							...(() => {
								const file = request.files.find(
									item => item.fileObjectId === line.fileObjectId
								)
								const signersEdited = quoteSignersMustBeSent(
									line.signers,
									line.seededSigners,
									line.signersPending
								)
								const parties = signersEdited
									? quoteSignersAsParties(line.signers)
									: (file?.clientSigningDetails?.parties ?? [])
								const partyStructure = signersEdited
									? quoteSignerCount(line.signers) > 1
										? "multiple"
										: "individual"
									: (file?.clientSigningDetails?.partyStructure ?? null)
								const statuses =
									line.partySigningStatuses.length > 0
										? line.partySigningStatuses
										: seedPartySigningStatuses(parties, {
												signingMode: line.signingMode,
												partyStructure,
											})
								return statuses.length > 0 ? { partySigningStatuses: statuses } : {}
							})(),
							...(quoteSignersEditableFor(
								request.sessionMode,
								request.files.find(file => file.fileObjectId === line.fileObjectId)
									?.clientSigningDetails?.notarizationMode,
								Boolean(draft)
							) && quoteSignersMustBeSent(line.signers, line.seededSigners, line.signersPending)
								? { signingParties: quoteSigningPartiesPayload(line.signers) }
								: {}),
						}),
				...(line.documentType ? { documentType: line.documentType } : {}),
				...(isConsultation
					? {}
					: { purposeOfNotarization: line.purposeOfNotarization.trim() }),
				...(line.enpDocumentTypeId ? { enpDocumentTypeId: line.enpDocumentTypeId } : {}),
			})
		}

		sendReviewQuote({
			id: request.id,
			quoteProposedSlots: [],
			clientTimeDecision,
			...(reviewerProposedSlot ? { reviewerProposedSlot } : {}),
			notes: notes.trim() || undefined,
			lineItems,
			durationMinutes: isConsultation ? consultationDurationMinutes : sessionDurationMinutes,
		})
	}

	const isConsultationQuote = (request?.appointmentPurpose ?? "notarization") === "consultation"
	const allowCashQuote =
		!isConsultationQuote &&
		(request?.sessionMode === "remote" || request?.sessionMode === "in_person")
	const consultationOnlyQuote = isConsultationQuote && lines.length === 0

	const totalPhp = consultationOnlyQuote
		? (() => {
				const feePhp = Number.parseInt(consultationFeePhp, 10)
				return Number.isFinite(feePhp) && feePhp > 0 ? feePhp : 0
			})()
		: sumQuotedFeePhp(lines.map(line => line.feePhp))

	const quoteFees = splitDisplayedNotarialFee({
		inclusiveFeePhp: totalPhp,
		lines,
		includeEdst: !isConsultationQuote,
	})

	const isVideoMeeting = request ? sessionUsesVideoMeeting(request.sessionMode) : false
	// A consultation is a video meeting that is never recorded, so the quote does not offer it.
	const canRecordSession = renRecordingAvailable({
		sessionMode: request?.sessionMode,
		appointmentPurpose: request?.appointmentPurpose,
	})
	const signerAdmissionFields = isVideoMeeting ? <SharedSessionAdmissionNotice /> : null

	const sessionQuoteSeats = React.useMemo(() => {
		if (isConsultationQuote || lines.length === 0) return null
		const fallbackScheduledAt =
			lines.find(line => line.sessionSignerSlots[0]?.scheduledAt)?.sessionSignerSlots[0]
				?.scheduledAt || new Date().toISOString()
		return resolveQuotedSessionSignerSeats({
			lines: lines.map(line => ({
				expectedSessionSignerCount: line.sessionSignerSlots.length,
				sessionSignerRoles: rolesFromSessionSignerSlots(line.sessionSignerSlots),
				signingMode: line.signingMode,
				sessionSignerSlots: line.sessionSignerSlots,
			})),
			participants: hybridParticipants,
			fallbackScheduledAt,
			includeHybridParticipants:
				request?.sessionMode === "hybrid" && (hybridParticipants?.length ?? 0) > 0,
		})
	}, [hybridParticipants, isConsultationQuote, lines, request?.sessionMode])
	const draftSessionSignerCount = isConsultationQuote
		? 2
		: (sessionQuoteSeats?.roles.length ??
			request?.expectedSessionSignerCount ??
			EXPECTED_SESSION_SIGNER_COUNT_DEFAULT)
	const draftSessionSignerRoles = isConsultationQuote
		? defaultSessionSignerRoles(2)
		: (sessionQuoteSeats?.roles ?? defaultSessionSignerRoles(draftSessionSignerCount))

	const quotedDurationMinutes = isConsultationQuote
		? consultationDurationMinutes
		: sessionDurationMinutes
	const qreditLiveDraft = React.useMemo(
		() =>
			request
				? {
						expectedSessionSignerCount: draftSessionSignerCount,
						sessionSignerRoles: draftSessionSignerRoles,
						documentCount: lines.length,
						sessionMode: request.sessionMode,
						appointmentPurpose: request.appointmentPurpose ?? "notarization",
						durationMinutes: quotedDurationMinutes,
						clientRecordingRequested: Boolean(request.clientRecordingRequested),
						enpRecordingRequested,
						uploadLimitMb: request.uploadLimitMb,
					}
				: null,
		[
			draftSessionSignerCount,
			draftSessionSignerRoles,
			lines.length,
			request,
			enpRecordingRequested,
			quotedDurationMinutes,
		]
	)
	const qreditPreviewQ = useDocumentReviewQreditPreview(
		draft ? null : request?.id,
		qreditLiveDraft,
		{
			enabled: open && Boolean(request),
		}
	)
	const qreditsConsumed = qreditPreviewQ.preview?.totalTokens ?? 0
	const profileEnpName = [profileQ.data?.firstName?.trim(), profileQ.data?.lastName?.trim()]
		.filter(Boolean)
		.join(" ")
		.trim()
	const quoteEnpName =
		request?.enpName?.trim() || profileEnpName || profileQ.data?.name?.trim() || null
	const hybridParticipantLabels = (hybridParticipants ?? []).map(participant => participant.email)
	const enpVatRegistered = profileQ.data?.vatRegistrationType === "vat"
	const quotedClientTotalPhp = computeQuotationPesoPreview({
		notarialFeePhp: totalPhp,
		qreditsConsumed,
		vatApplicable: enpVatRegistered,
	}).totalPhp
	const showQreditQuotation =
		!isConsultationQuote || (request ? sessionUsesVideoMeeting(request.sessionMode) : false)
	const clientPaysOnPlatform = totalPhp > 0
	const consultationFeeHelper = ZERO_CONSULTATION_FEE_HELPER
	const documentFeeLabel = isConsultationQuote ? "Consultation fee (PHP)" : "Fee (PHP)"
	const consultationFeeLabel = "Consultation fee (PHP)"
	const quoteGate = React.useMemo(() => {
		if (!request) return { sessionBlockers: [] as string[], documentBlockers: [] as string[] }

		const sessionBlockers: string[] = []
		const documentBlockers: string[] = []
		if (hybridSetupBlocksSend) {
			sessionBlockers.push(
				!hybridDraft.valid
					? "Enter a valid email for every hybrid-session participant."
					: hybridDraft.dirty
						? "Save the hybrid signing setup before sending the quote."
						: "Confirm that the hybrid participant list is complete."
			)
		}
		if (isConsultationQuote && !lawyerDisclaimerAccepted) {
			sessionBlockers.push("Read and accept the Professional Acknowledgment.")
		}
		if (isConsultationQuote && !isFutureSlot(consultationMeetingIso)) {
			sessionBlockers.push("Choose a future consultation meeting time.")
		}
		if (!isConsultationQuote && lines.length === 0) {
			sessionBlockers.push("Add at least one document before sending the quote.")
		}
		if (!isConsultationQuote && request.sessionMode === "hybrid") {
			const hybridMinimum = hybridSessionSignerMinimumMessage(draftSessionSignerCount)
			if (hybridMinimum) sessionBlockers.push(hybridMinimum)
		}

		const missingType = lines.filter(line => line.documentType.trim().length === 0)
		if (missingType.length > 0) {
			documentBlockers.push(
				`Select a document type for ${missingType.map(line => line.label).join(", ")}.`
			)
		}
		const unconfirmedType = lines.filter(line => !line.documentTypeConfirmed)
		if (unconfirmedType.length > 0) {
			documentBlockers.push(
				`Confirm the document type for ${unconfirmedType.map(line => line.label).join(", ")}.`
			)
		}
		if (!isConsultationQuote) {
			const unconfirmedSigning = lines.filter(line => !line.signingStatusConfirmed)
			if (unconfirmedSigning.length > 0) {
				documentBlockers.push(
					`Confirm the signing status for ${unconfirmedSigning.map(line => line.label).join(", ")}.`
				)
			}
		}

		if (!isConsultationQuote) {
			const remarkIssues = lines
				.map(line => {
					const message = validateNotarialFeeRemarks({ feeRemarks: line.feeRemarks })
					return message ? `${line.label}: ${message}` : null
				})
				.filter((message): message is string => Boolean(message))
			if (remarkIssues.length > 0) {
				documentBlockers.push(remarkIssues.join(" "))
			}
		}
		if (
			!isConsultationQuote &&
			request.sessionMode === "in_person" &&
			meetingAddress.trim().length < MEETING_ADDRESS_MIN_LENGTH
		) {
			sessionBlockers.push("Add the meeting address for this in-person session.")
		}
		if (
			qreditPreviewQ.preview &&
			qreditPreviewQ.insufficientQredits &&
			qreditPreviewQ.shortfall > 0
		) {
			sessionBlockers.push(
				`You need ${formatQreditsLabel(qreditPreviewQ.shortfall)} more to send this quote.`
			)
		}

		return { sessionBlockers, documentBlockers }
	}, [
		consultationFeePhp,
		consultationOnlyQuote,
		hybridDraft.dirty,
		hybridDraft.valid,
		draftSessionSignerCount,
		hybridSetupBlocksSend,
		isConsultationQuote,
		lawyerDisclaimerAccepted,
		lines,
		meetingAddress,
		qreditPreviewQ.insufficientQredits,
		qreditPreviewQ.preview,
		qreditPreviewQ.shortfall,
		request,
	])

	const paginateDocuments = shouldPaginateQuoteDocuments(lines.length)
	const safeDocumentPage = clampQuoteDocumentPage(documentPageIndex, lines.length)
	const activeQuoteFileObjectId =
		(paginateDocuments ? lines[safeDocumentPage] : lines[0])?.fileObjectId ?? null
	const visibleLine = lines[safeDocumentPage]
	const renderedQuoteLines = paginateDocuments
		? visibleLine
			? [{ line: visibleLine, index: safeDocumentPage }]
			: []
		: lines.map((line, index) => ({ line, index }))
	const onLastQuoteDocument = !paginateDocuments || safeDocumentPage >= lines.length - 1
	const quotePrimaryLabel = sendPending
		? "Sending…"
		: !onLastQuoteDocument
			? "Next document"
			: (draft?.submitLabel ?? "Send quote")

	function quoteLineFieldMessage(fileObjectId: string, field: QuoteLineField) {
		if (quoteFieldError?.fileObjectId !== fileObjectId || quoteFieldError.field !== field) {
			return undefined
		}
		return quoteFieldError.message
	}

	function goToQuoteDocument(nextIndex: number) {
		const clamped = clampQuoteDocumentPage(nextIndex, lines.length)
		if (clamped === safeDocumentPage) return
		const line = lines[clamped]
		if (!line) return
		pendingQuoteFocus.current = { kind: "heading", fileObjectId: line.fileObjectId }
		setDocumentPageIndex(clamped)
	}

	const quoteBody = (
		<>
			<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
				{isMobile ? (
					<div className="space-y-3">
						<button
							type="button"
							className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold dark:text-blue-300"
							onClick={() => (draft?.onBack ? draft.onBack() : onOpenChange(false))}
							disabled={sendPending}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden />
							{draft?.onBack ? "Back" : isPage ? "Back to request" : "Back to reviews"}
						</button>
						<div className="bg-card space-y-2 rounded-2xl border p-4 text-left">
							<QuoteHeading page={isPage} className="text-xl font-bold">
								{draft?.title ?? "Send quote"}
							</QuoteHeading>
							<QuoteSubheading page={isPage} className="text-sm leading-relaxed">
								Review the details and fees before sending to {request?.clientName || "your client"}
								.
							</QuoteSubheading>
							<div className="text-muted-foreground flex items-center gap-2 text-xs">
								<span>
									{isConsultationQuote ? "Online consultation" : "eDST is non-refundable"}
								</span>
								<FieldHelp label="About sending this quote">
									{draft?.description}{" "}
									{isConsultationQuote
										? "Consultations are online meetings between you and your client."
										: "Review each document before sending. After completion, open Appointments to place signatures."}
								</FieldHelp>
							</div>
							{request?.offersOpenUntil && request.status === "pending" ? (
								<MarketplaceOfferCountdown
									offersOpenUntil={request.offersOpenUntil}
									isEnp
									mode="send-quote"
									variant="embedded"
								/>
							) : null}
						</div>
					</div>
				) : null}
				{isMobile ? null : (
					<DialogHeader className={cn("space-y-2 border-b pb-4 text-left", !isPage && "pr-8")}>
						<QuoteHeading page={isPage} className="text-lg">
							{draft?.title ?? "Send quote"}
						</QuoteHeading>
						<QuoteSubheading page={isPage} className="text-sm leading-relaxed">
							Review the details and fees before sending to {request?.clientName || "your client"}.
						</QuoteSubheading>
						<div className="text-muted-foreground flex items-center gap-2 text-xs">
							<span>{isConsultationQuote ? "Online consultation" : "eDST is non-refundable."}</span>
							<FieldHelp label="About sending this quote">
								{draft?.description}{" "}
								{isConsultationQuote
									? "Consultations are online meetings between you and your client."
									: "Review each document before sending. After completion, open Appointments to place signatures."}
							</FieldHelp>
						</div>
					</DialogHeader>
				)}

				{!isMobile && request?.offersOpenUntil && request.status === "pending" ? (
					<div className="mt-4">
						<MarketplaceOfferCountdown
							offersOpenUntil={request.offersOpenUntil}
							isEnp
							mode="send-quote"
						/>
					</div>
				) : null}

				{request && (
					<form
						id="send-review-quote-form"
						noValidate
						onSubmit={handleSubmit}
						className="mt-4 space-y-5"
					>
						{isConsultationQuote ? (
							<section className={cn("space-y-3", isMobile && MOBILE_CARD)}>
								{signerAdmissionFields}
								<div>
									<h3 className="text-sm font-medium">Meeting time</h3>
									{request.proposedSlots?.[0] ? (
										<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
											{clientRequestedScheduleSentence(request.proposedSlots[0])}
										</p>
									) : isMobile ? null : (
										<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
											Set the consultation time (Philippine time).
										</p>
									)}
								</div>
								<ConsultationDateTimeFields
									key={request.id}
									id="quote-consultation-schedule"
									value={consultationMeetingIso}
									onChange={setConsultationMeetingIso}
									durationMinutes={consultationDurationMinutes}
									showTakenSchedules
									excludeReviewId={request.id}
								/>
								{consultationMeetingIso &&
								request.proposedSlots?.[0] &&
								!isSameSlot(consultationMeetingIso, request.proposedSlots[0]) ? (
									<p className="text-muted-foreground text-xs">
										The client will see that you proposed a different time.
									</p>
								) : null}
							</section>
						) : null}
						<section className="space-y-3">
							<div
								className={cn(
									"flex items-baseline justify-between gap-3",
									isMobile && !consultationOnlyQuote && "sr-only"
								)}
							>
								<h3 className="text-sm font-medium">
									{consultationOnlyQuote ? "Consultation fee" : "Documents & fees"}
								</h3>
								{!consultationOnlyQuote ? (
									<p className="text-muted-foreground text-xs">
										{lines.length} document{lines.length === 1 ? "" : "s"}
									</p>
								) : null}
							</div>

							{consultationOnlyQuote ? (
								<div
									className={cn(
										"bg-muted/20 space-y-4 rounded-lg border p-4",
										isMobile && "bg-card rounded-2xl"
									)}
								>
									<p className="text-muted-foreground text-sm">
										This client requested a consultation
										{typeof request?.quoteDurationMinutes === "number"
											? ` for ${request.quoteDurationMinutes} minutes`
											: ""}
										{typeof request?.quoteFeePhp === "number" && request.quoteFeePhp > 0
											? ` (₱${request.quoteFeePhp.toLocaleString("en-PH")} at ₱50 / 30 min)`
											: ""}
										. Confirm or adjust the fee before sending.
									</p>
									<div className="space-y-2">
										<Label htmlFor="rq-consultation-fee">{consultationFeeLabel}</Label>
										<Input
											id="rq-consultation-fee"
											type="number"
											min={0}
											step={1}
											inputMode="numeric"
											className="w-full"
											placeholder="e.g. 500"
											value={consultationFeePhp}
											onChange={e => setConsultationFeePhp(e.target.value)}
										/>
										{isMobile ? null : (
											<p className="text-muted-foreground text-xs">{consultationFeeHelper}</p>
										)}
									</div>
									<ConsultationSessionLengthStepper
										minutes={consultationDurationMinutes}
										onMinutesChange={setConsultationDurationMinutes}
										disabled={sendPending}
										readOnly={consultationLengthSetByClient}
									/>
								</div>
							) : (
								<div className="space-y-4">
									{request.proposedSlots?.[0] && !HIDE_SCHEDULE_TIMES && !isMobile ? (
										<p className="text-muted-foreground text-xs leading-relaxed">
											{clientRequestedScheduleSentence(request.proposedSlots[0])}
										</p>
									) : null}
									{paginateDocuments ? (
										<nav
											aria-label="Quote documents"
											className="flex w-full flex-wrap items-center justify-between gap-2"
										>
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="shrink-0"
												disabled={!canShowPreviousQuoteDocument(safeDocumentPage)}
												onClick={() => goToQuoteDocument(safeDocumentPage - 1)}
												aria-label="Show previous document"
											>
												Previous
											</Button>
											<p
												aria-live="polite"
												aria-atomic="true"
												className="text-muted-foreground min-w-0 flex-1 text-center text-xs sm:text-sm"
											>
												{quoteDocumentPositionLabel(safeDocumentPage, lines.length)}
											</p>
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="shrink-0"
												disabled={!canShowNextQuoteDocument(safeDocumentPage, lines.length)}
												onClick={() => goToQuoteDocument(safeDocumentPage + 1)}
												aria-label="Show next document"
											>
												Next
											</Button>
										</nav>
									) : null}
									{renderedQuoteLines.map(({ line, index }) => {
										const lineFile = request.files.find(
											file => file.fileObjectId === line.fileObjectId
										)
										const signersEdited = quoteSignersMustBeSent(
											line.signers,
											line.seededSigners,
											line.signersPending
										)
										// The ENP's edited signer list replaces the client's for every
										// seat, status and name shown on this document.
										const baseParties: DocumentSigningPartyDetail[] = signersEdited
											? quoteSignersAsParties(line.signers)
											: (lineFile?.clientSigningDetails?.parties ?? [])
										const basePartyStructure = signersEdited
											? quoteSignerCount(line.signers) > 1
												? "multiple"
												: "individual"
											: (lineFile?.clientSigningDetails?.partyStructure ?? null)
										const lineParties = partiesWithQuoteSigningStatuses(
											baseParties,
											line.partySigningStatuses
										)
										const partyStatusEditable = quotePartySigningStatusEditable(
											line.signingMode,
											lineParties,
											basePartyStructure
										)
										const documentSignedParty = !partyStatusEditable
											? lineParties.find(party => !party.requesterOnly)
											: undefined
										const showDocumentSignedFacts =
											line.signingMode === "pre_signed" && Boolean(documentSignedParty)
										const signedFactsErrorMessage = quoteLineFieldMessage(
											line.fileObjectId,
											"signedFacts"
										)
										const signedFactsErrors =
											showDocumentSignedFacts && signedFactsErrorMessage
												? {
														signedAt: /date/i.test(signedFactsErrorMessage)
															? signedFactsErrorMessage
															: undefined,
														signedLocation: /place/i.test(signedFactsErrorMessage)
															? signedFactsErrorMessage
															: undefined,
													}
												: undefined
										const ensurePartyStatuses = () =>
											line.partySigningStatuses.length > 0
												? line.partySigningStatuses
												: seedPartySigningStatuses(baseParties, {
														signingMode: line.signingMode,
														partyStructure: basePartyStructure,
													})
										const signersEditable = quoteSignersEditableFor(
											request.sessionMode,
											lineFile?.clientSigningDetails?.notarizationMode,
											Boolean(draft)
										)
										const isViewBusy =
											fileBusy?.id === line.fileObjectId && fileBusy.action === "view"
										const isDownloadBusy =
											fileBusy?.id === line.fileObjectId && fileBusy.action === "download"
										const showFeeRemarks = showSendQuoteFeeRemarks(isConsultationQuote)
										const showZeroFeeControls = showSendQuoteZeroFeeControls(
											line.feePhp,
											isConsultationQuote
										)
										const dstNote =
											line.edstCount > 0 && edstQuotedAmountPhp(line.edstStamps, line.edstCount) > 0
												? `DST (${formatPhpLabel(edstQuotedAmountPhp(line.edstStamps, line.edstCount))}) stays on the document.`
												: null
										const feeHelper = isConsultationQuote
											? ZERO_CONSULTATION_FEE_HELPER
											: showZeroFeeControls
												? ZERO_PLATFORM_FEE_HELPER
												: null
										const feeHelpText = [dstNote, feeHelper].filter(Boolean).join(" ")
										const feeError = quoteLineFieldMessage(line.fileObjectId, "feePhp")
										const feeRemarksError = quoteLineFieldMessage(line.fileObjectId, "feeRemarks")
										const edstError =
											quoteLineFieldMessage(line.fileObjectId, "edstCount") ??
											quoteLineFieldMessage(line.fileObjectId, "edstAmount") ??
											quoteLineFieldMessage(line.fileObjectId, "edstAtc")
										const signerError = quoteLineFieldMessage(line.fileObjectId, "sessionSigners")
										const signingModeField = (
											<QuoteSigningModeField
												idPrefix={`rq-signing-${line.fileObjectId}`}
												value={line.signingMode}
												allowedModes={signingModesAllowedForNotarialAct(line.notarizationType)}
												unsignedOnly={quoteLineMustStayUnsigned({
													notarizationType: line.notarizationType,
													documentType: line.documentType,
													phDocumentType: lineFile?.phDocumentType,
												})}
												onChange={signingMode =>
													patchLine(line.fileObjectId, {
														signingMode,
														signingStatusConfirmed: false,
														partySigningStatuses: seedPartySigningStatuses(baseParties, {
															signingMode,
															partyStructure: basePartyStructure,
														}),
														sessionSignerSlots: migrateSessionSignerSlotsToSigningMode(
															line.sessionSignerSlots,
															signingMode,
															line.sessionSignerSlots[0]?.scheduledAt || new Date().toISOString()
														),
													})
												}
												disabled={sendPending}
												signedFacts={
													showDocumentSignedFacts
														? {
																signedAt: documentSignedParty?.signedAt?.trim() ?? "",
																signedLocation:
																	documentSignedParty?.signedLocation?.trim() ?? "",
															}
														: null
												}
												onSignedFactsChange={
													showDocumentSignedFacts
														? patch => {
																const nextStatuses = ensurePartyStatuses().map(
																	(entry, index) => {
																		const party = baseParties[index]
																		if (
																			!party ||
																			party.requesterOnly ||
																			entry.signingStatus === null ||
																			entry.signingStatus === "to_sign"
																		) {
																			return entry
																		}
																		return {
																			...entry,
																			signingStatus: "pre_signed" as const,
																			signedAt:
																				patch.signedAt !== undefined
																					? patch.signedAt || null
																					: entry.signedAt,
																			signedLocation:
																				patch.signedLocation !== undefined
																					? patch.signedLocation || null
																					: entry.signedLocation,
																		}
																	}
																)
																patchLine(line.fileObjectId, {
																	partySigningStatuses: nextStatuses,
																	signingStatusConfirmed: false,
																})
															}
														: undefined
												}
												signedFactsErrors={signedFactsErrors}
											/>
										)
										const signerRolesField = (
											<>
												<SessionSignerRolesField
													addSignerButtons
													id={`rq-signers-${line.fileObjectId}`}
													value={line.sessionSignerSlots}
													signingMode={line.signingMode}
													sessionMode={request.sessionMode}
													sharedSchedule={isVideoMeeting}
													signerNames={sessionSignerDisplayNames({
														slots: line.sessionSignerSlots,
														signingMode: line.signingMode,
														enpName: quoteEnpName,
														clientName: request.clientName,
														parties: lineParties,
														hybridParticipantLabels:
															request.sessionMode === "hybrid" ? hybridParticipantLabels : null,
													})}
													onChange={sessionSignerSlots =>
														patchLine(line.fileObjectId, { sessionSignerSlots })
													}
													disabled={sendPending}
													excludeReviewId={request.id}
												/>
												{signerError ? (
													<p
														id={`rq-signers-error-${line.fileObjectId}`}
														role="alert"
														className="text-destructive text-xs font-medium"
													>
														{signerError}
													</p>
												) : null}
											</>
										)
										const signingPartyList = (
											<QuoteSigningPartyList
												parties={lineParties}
												signingMode={line.signingMode}
												expectedSessionSignerCount={line.sessionSignerSlots.length}
												notarizationMode={lineFile?.clientSigningDetails?.notarizationMode ?? null}
												partyStructure={basePartyStructure}
												editable
												disabled={sendPending}
												onPartySigningStatusChange={(partyIndex, status) => {
													const nextStatuses = ensurePartyStatuses().map((entry, i) =>
														i === partyIndex
															? {
																	...entry,
																	signingStatus: status,
																	signedAt:
																		status === "to_sign" ? null : (entry.signedAt ?? null),
																	signedLocation:
																		status === "to_sign"
																			? null
																			: (entry.signedLocation ?? null),
																}
															: entry
													)
													patchLine(line.fileObjectId, {
														partySigningStatuses: nextStatuses,
														signingStatusConfirmed: false,
													})
												}}
												onPartySignedFactsChange={(partyIndex, patch) => {
													const nextStatuses = ensurePartyStatuses().map((entry, i) =>
														i === partyIndex
															? {
																	...entry,
																	signingStatus: "pre_signed" as const,
																	signedAt:
																		patch.signedAt !== undefined
																			? patch.signedAt || null
																			: entry.signedAt,
																	signedLocation:
																		patch.signedLocation !== undefined
																			? patch.signedLocation || null
																			: entry.signedLocation,
																}
															: entry
													)
													patchLine(line.fileObjectId, {
														partySigningStatuses: nextStatuses,
														signingStatusConfirmed: false,
													})
												}}
											/>
										)
										const signersError = quoteLineFieldMessage(line.fileObjectId, "signingParties")
										const signersEditor = (
											<QuoteSignersEditor
												fileObjectId={line.fileObjectId}
												signers={line.signers}
												onChange={next => updateLineSigners(line, next)}
												clientSignerCount={
													lineFile?.clientSigningDetails?.parties?.length
														? quoteSignerCount(line.seededSigners)
														: null
												}
												editable={signersEditable}
												readOnlyReason={
													draft
														? "Signers were set when you uploaded this document."
														: "Signers on a hybrid session are set in the signing setup."
												}
												disabled={sendPending}
												error={signersError}
												maxSigners={QUOTE_SIGNING_PARTIES_MAX}
												uploadedOnBehalf={Boolean(request?.uploadedOnBehalfOfClient)}
											/>
										)
										return (
											<article
												key={line.fileObjectId}
												id={`quote-document-card-${line.fileObjectId}`}
												className="min-w-0 space-y-4"
											>
												{isMobile && lines.length <= 1 ? null : (
													<div
														className={cn(
															"flex flex-wrap items-start justify-between gap-3 border-b pb-3",
															isMobile && "border-b-0 pb-0"
														)}
													>
														<div className="min-w-0 space-y-1">
															{paginateDocuments ? (
																<h4
																	id={`quote-document-heading-${line.fileObjectId}`}
																	tabIndex={-1}
																	className="focus:ring-ring scroll-mt-4 rounded-sm text-sm font-medium break-all outline-none focus:ring-2"
																>
																	<span className="sr-only">
																		{quoteDocumentPositionLabel(index, lines.length)}
																	</span>
																	<span className="mt-1 block" title={line.label}>
																		{line.label}
																	</span>
																</h4>
															) : (
																<>
																	<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
																		Document {index + 1}
																	</p>
																	<p className="truncate text-sm font-medium" title={line.label}>
																		{line.label}
																	</p>
																</>
															)}
															{line.purposeOfNotarization && !isMobile ? (
																<p className="text-muted-foreground text-xs">
																	Purpose: {line.purposeOfNotarization}
																</p>
															) : null}
														</div>
														{isMobile ? null : (
															<div className={draft ? "hidden" : "flex shrink-0 flex-wrap gap-2"}>
																<Button
																	type="button"
																	variant="outline"
																	size="sm"
																	disabled={fileBusy !== null}
																	onClick={() => handleView(line.fileObjectId, line.label)}
																>
																	<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" />
																	<span className="ml-1.5">{isViewBusy ? "…" : "Review"}</span>
																</Button>
																<Button
																	type="button"
																	variant="outline"
																	size="sm"
																	disabled={fileBusy !== null}
																	onClick={() => void handleDownload(line.fileObjectId, line.label)}
																>
																	<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" />
																	<span className="ml-1.5">{isDownloadBusy ? "…" : "Save"}</span>
																</Button>
																<Button
																	type="button"
																	variant="outline"
																	size="sm"
																	className="hover:border-destructive hover:text-destructive"
																	disabled={fileBusy !== null || removeFile.isPending}
																	onClick={() => openRemove(line.fileObjectId, line.label)}
																>
																	Remove
																</Button>
															</div>
														)}
													</div>
												)}

												<QuoteSection title="Document details & fees" mobile={isMobile}>
													<div className="grid items-start gap-5 sm:grid-cols-2">
														<div className="min-w-0 space-y-1.5 sm:col-span-2">
															<Label htmlFor={`rq-purpose-${line.fileObjectId}`}>
																Purpose of notarization or notarial request
															</Label>
															<p className="text-muted-foreground text-xs">
																Optional. Recorded for this document and used in the notarial register.
															</p>
															<Input
																id={`rq-purpose-${line.fileObjectId}`}
																value={line.purposeOfNotarization}
																onChange={e =>
																	patchLine(line.fileObjectId, {
																		purposeOfNotarization: e.target.value,
																	})
																}
																maxLength={255}
																disabled={sendPending}
																placeholder="Why does the client need this document notarized?"
																autoComplete="off"
															/>
														</div>
														<div className="space-y-2 sm:col-span-2">
															<DocumentInstrumentSelect
																id={`rq-document-type-${line.fileObjectId}`}
																selected={line.documentTypeSelection}
																customTitle={line.documentType}
																options={documentTypeOptions}
																onSelectedChange={selected => {
																	const option = documentTypeOptions.find(
																		item => item.value === selected
																	)
																	const choosingOther = selected === DOCUMENT_INSTRUMENT_OTHER_VALUE
																	const catalog = documentTypesQ.data?.find(
																		type => type.id === selected
																	)
																	const stampAmount =
																		line.edstCount > 0
																			? edstQuotedAmountPhp(line.edstStamps, line.edstCount)
																			: 0
																	const serviceRate =
																		catalog?.pricePhp ??
																		notarialActRateFor(actRates, line.notarizationType)
																	const nextDocumentType = choosingOther
																		? line.documentTypeSelection === DOCUMENT_INSTRUMENT_OTHER_VALUE
																			? line.documentType
																			: ""
																		: (option?.name ?? selected)
																	const stayUnsigned = quoteLineMustStayUnsigned({
																		notarizationType: line.notarizationType,
																		documentType: nextDocumentType,
																		phDocumentType: lineFile?.phDocumentType,
																	})
																	const scheduledAt =
																		line.sessionSignerSlots[0]?.scheduledAt ||
																		new Date().toISOString()
																	patchLine(line.fileObjectId, {
																		documentTypeSelection: selected,
																		documentType: nextDocumentType,
																		enpDocumentTypeId: catalog ? selected : undefined,
																		...(typeof serviceRate === "number"
																			? {
																					feePhp: quotedFeeInputText(
																						seedQuotedFeePhp(serviceRate, stampAmount),
																						line.feePhp
																					),
																				}
																			: {}),
																		...(stayUnsigned && line.signingMode !== "live"
																			? {
																					signingMode: "live" as const,
																					partySigningStatuses: [],
																					sessionSignerSlots:
																						migrateSessionSignerSlotsToSigningMode(
																							line.sessionSignerSlots,
																							"live",
																							scheduledAt
																						),
																				}
																			: {}),
																	})
																}}
																onCustomTitleChange={customTitle => {
																	const stayUnsigned = quoteLineMustStayUnsigned({
																		notarizationType: line.notarizationType,
																		documentType: customTitle,
																		phDocumentType: lineFile?.phDocumentType,
																	})
																	const scheduledAt =
																		line.sessionSignerSlots[0]?.scheduledAt ||
																		new Date().toISOString()
																	patchLine(line.fileObjectId, {
																		documentType: customTitle,
																		...(stayUnsigned && line.signingMode !== "live"
																			? {
																					signingMode: "live" as const,
																					partySigningStatuses: [],
																					sessionSignerSlots:
																						migrateSessionSignerSlotsToSigningMode(
																							line.sessionSignerSlots,
																							"live",
																							scheduledAt
																						),
																				}
																			: {}),
																	})
																}}
																disabled={sendQuote.isPending}
																placeholder="Select document type"
																error={quoteLineFieldMessage(line.fileObjectId, "documentType")}
															/>
														</div>
														{!isConsultationQuote ? (
															<NotarialCategoryField
																compact
																idPrefix={`rq-notarial-${line.fileObjectId}`}
																value={line.notarizationType}
																allowedTypes={actOptions}
																disabled={sendPending}
																onChange={act => {
																	const rate = notarialActRateFor(actRates, act)
																	const allowedModes = signingModesAllowedForNotarialAct(act)
																	const mustStayUnsigned = quoteLineMustStayUnsigned({
																		notarizationType: act,
																		documentType: line.documentType,
																		phDocumentType: lineFile?.phDocumentType,
																	})
																	const nextSigningMode: SigningMode = mustStayUnsigned
																		? "live"
																		: allowedModes.includes(line.signingMode)
																			? line.signingMode
																			: (allowedModes[0] ?? "live")
																	const scheduledAt =
																		line.sessionSignerSlots[0]?.scheduledAt ||
																		new Date().toISOString()
																	const nextEdstCount = Math.max(
																		line.edstCount,
																		minEdstCountForNotarialAct(act)
																	)
																	const nextEdstStamps =
																		nextEdstCount !== line.edstCount
																			? resizeEdstStampDrafts(line.edstStamps, nextEdstCount)
																			: line.edstStamps
																	patchLine(line.fileObjectId, {
																		notarizationType: act,
																		signingMode: nextSigningMode,
																		sessionSignerSlots: migrateSessionSignerSlotsToSigningMode(
																			line.sessionSignerSlots,
																			nextSigningMode,
																			scheduledAt
																		),
																		...(nextSigningMode !== line.signingMode
																			? {
																					signingStatusConfirmed: false,
																					partySigningStatuses: seedPartySigningStatuses(
																						lineFile?.clientSigningDetails?.parties,
																						{
																							signingMode: nextSigningMode,
																							partyStructure:
																								lineFile?.clientSigningDetails?.partyStructure ??
																								null,
																						}
																					),
																				}
																			: {}),
																		...(nextEdstCount !== line.edstCount
																			? {
																					edstCount: nextEdstCount,
																					edstStamps: nextEdstStamps,
																				}
																			: {}),
																		...(rate !== null
																			? {
																					feePhp: quotedFeeInputText(
																						seedQuotedFeePhp(
																							rate,
																							nextEdstCount > 0
																								? edstQuotedAmountPhp(nextEdstStamps, nextEdstCount)
																								: 0
																						),
																						line.feePhp
																					),
																				}
																			: {}),
																	})
																}}
															/>
														) : null}
														<div className="space-y-2">
															<div className="flex items-center justify-between gap-2">
																<Label htmlFor={`rq-fee-${line.fileObjectId}`}>
																	{documentFeeLabel}
																</Label>
																{feeHelpText ? (
																	<FieldHelp label="About this fee">{feeHelpText}</FieldHelp>
																) : null}
															</div>
															<Input
																id={`rq-fee-${line.fileObjectId}`}
																type="number"
																min={0}
																step={1}
																inputMode="numeric"
																className="h-10 w-full"
																placeholder={isConsultationQuote ? "e.g. 500" : "e.g. 1500"}
																value={line.feePhp}
																onChange={e =>
																	patchLine(line.fileObjectId, { feePhp: e.target.value })
																}
																aria-invalid={feeError ? true : undefined}
																aria-describedby={
																	feeError ? `rq-fee-error-${line.fileObjectId}` : undefined
																}
															/>
															{feeError ? (
																<p
																	id={`rq-fee-error-${line.fileObjectId}`}
																	role="alert"
																	className="text-destructive text-xs font-medium"
																>
																	{feeError}
																</p>
															) : null}

															{showFeeRemarks ? (
																<FeeRemarksField
																	id={`rq-fee-remarks-${line.fileObjectId}`}
																	value={line.feeRemarks}
																	onChange={feeRemarks =>
																		patchLine(line.fileObjectId, { feeRemarks })
																	}
																	required
																	disabled={sendPending}
																	aria-invalid={feeRemarksError ? true : undefined}
																	aria-describedby={
																		feeRemarksError
																			? `rq-fee-remarks-error-${line.fileObjectId}`
																			: undefined
																	}
																/>
															) : null}
															{feeRemarksError ? (
																<p
																	id={`rq-fee-remarks-error-${line.fileObjectId}`}
																	role="alert"
																	className="text-destructive text-xs font-medium"
																>
																	{feeRemarksError}
																</p>
															) : null}
														</div>
													</div>
												</QuoteSection>
												{!isConsultationQuote && isMobile ? (
													<>
														<div className={MOBILE_CARD}>{signersEditor}</div>
														<QuoteSection title="Signers & signing" mobile>
															{signingModeField}
															{index === 0 ? signerAdmissionFields : null}
														</QuoteSection>
														<div className={cn("space-y-3", MOBILE_CARD)}>{signerRolesField}</div>
														<div className={MOBILE_CARD}>{signingPartyList}</div>
													</>
												) : null}
												{!isConsultationQuote && !isMobile ? (
													<QuoteSection title="Signers & signing">
														<>
															{signersEditor}
															{signingModeField}
															{index === 0 ? signerAdmissionFields : null}
															{signerRolesField}
															{signingPartyList}
														</>
													</QuoteSection>
												) : null}
												{!isConsultationQuote ? (
													<QuoteSection title="eDST" mobile={isMobile}>
														<div id={`rq-edst-${line.fileObjectId}`} className="space-y-2">
															{edstError ? (
																<p role="alert" className="text-destructive text-xs font-medium">
																	{edstError}
																</p>
															) : null}
															<EdstQuoteAttach
																editable
																count={line.edstCount}
																stamps={line.edstStamps}
																feeWaived={parseQuotedFeePhp(line.feePhp) === 0}
																minCount={minEdstCountForNotarialAct(line.notarizationType)}
																documentType={line.documentType || line.label}
																onCountChange={edstCount => {
																	const previousAmount = edstQuotedAmountPhp(
																		line.edstStamps,
																		line.edstCount
																	)
																	const nextStamps = resizeEdstStampDrafts(
																		line.edstStamps,
																		edstCount
																	)
																	const nextAmount = edstQuotedAmountPhp(nextStamps, edstCount)
																	patchLine(line.fileObjectId, {
																		edstCount,
																		edstStamps: nextStamps,
																		feePhp: quotedFeeInputText(
																			adjustQuotedFeePhpForEdstAmount(
																				parseQuotedFeePhp(line.feePhp),
																				previousAmount,
																				nextAmount
																			),
																			line.feePhp
																		),
																	})
																}}
																onStampsChange={edstStamps => {
																	const previousAmount = edstQuotedAmountPhp(
																		line.edstStamps,
																		line.edstCount
																	)
																	const nextAmount = edstQuotedAmountPhp(edstStamps, line.edstCount)
																	patchLine(line.fileObjectId, {
																		edstStamps,
																		feePhp: quotedFeeInputText(
																			adjustQuotedFeePhpForEdstAmount(
																				parseQuotedFeePhp(line.feePhp),
																				previousAmount,
																				nextAmount
																			),
																			line.feePhp
																		),
																	})
																}}
															/>
														</div>
													</QuoteSection>
												) : null}
											</article>
										)
									})}
									{removedDuringSession.map(row => (
										<article
											key={row.fileObjectId}
											className="bg-muted/40 text-muted-foreground rounded-lg border p-4 opacity-70"
										>
											<p className="truncate text-sm font-medium line-through">{row.label}</p>
											<p className="mt-1 text-xs">Removed — {row.reason}</p>
										</article>
									))}
								</div>
							)}
						</section>

						{isConsultationQuote && !consultationOnlyQuote ? (
							<ConsultationSessionLengthStepper
								minutes={consultationDurationMinutes}
								onMinutesChange={setConsultationDurationMinutes}
								disabled={sendPending}
								readOnly={consultationLengthSetByClient}
							/>
						) : null}

						{showHybridSetup ? (
							<section className={cn("space-y-3", isMobile && MOBILE_CARD)}>
								<HybridSetupPanel
									viewer="enp"
									request={hybridRequest ?? request}
									onDraftChange={setHybridDraft}
								/>
								<div className="flex items-start gap-2">
									<input
										id="rq-hybrid-all-signers"
										type="checkbox"
										checked={hybridAllSignersConfirmed}
										onChange={e => setHybridAllSignersConfirmed(e.target.checked)}
										disabled={sendPending}
										className="border-muted-foreground accent-primary mt-0.5 size-4 shrink-0 cursor-pointer rounded border"
									/>
									<Label
										htmlFor="rq-hybrid-all-signers"
										className="cursor-pointer text-sm font-normal"
									>
										I confirm these are all the participants needed.
									</Label>
								</div>
							</section>
						) : null}

						{clientPaysOnPlatform ? (
							<>
								<section className={cn("space-y-2", isMobile && MOBILE_CARD)}>
									<Label htmlFor="rq-secretary-name">Secretary name (optional)</Label>
									<Input
										id="rq-secretary-name"
										value={secretaryName}
										onChange={e => setSecretaryName(e.target.value)}
										maxLength={120}
										placeholder="Name the client should contact"
									/>
								</section>
								<section className={cn("space-y-2", isMobile && MOBILE_CARD)}>
									<Label htmlFor="rq-secretary-phone">Contact number (optional)</Label>
									<Input
										id="rq-secretary-phone"
										value={secretaryPhone}
										onChange={e => setSecretaryPhone(e.target.value)}
										maxLength={40}
										placeholder="Phone number"
									/>
								</section>
							</>
						) : null}
						<section className={cn("space-y-2", isMobile && MOBILE_CARD)}>
							<Label htmlFor="rq-notes">Notes for client (optional)</Label>
							<Textarea
								id="rq-notes"
								value={notes}
								onChange={e => setNotes(e.target.value)}
								rows={3}
								placeholder="Add any instructions or context for the client…"
								className="min-h-20 resize-none"
							/>
						</section>

						{!isConsultationQuote ? (
							<section className={cn("space-y-3", isMobile && MOBILE_CARD)}>
								{typeof request.quoteDurationMinutes === "number" &&
								request.quoteDurationMinutes > 0 ? (
									<div className="border-primary/25 bg-primary/5 text-primary rounded-lg border px-3 py-2 text-xs leading-relaxed">
										The client requested a{" "}
										<strong>{formatRenSessionDurationLabel(request.quoteDurationMinutes)}</strong>{" "}
										session. Confirm or change the length below before sending.
									</div>
								) : null}
								<SessionDurationPicker
									value={sessionDurationMinutes}
									onChange={setSessionDurationMinutes}
									documentCount={lines.length}
									disabled={sendPending}
									id="review-quote-session-duration"
								/>
							</section>
						) : null}

						{!isConsultationQuote && request.sessionMode === "in_person" ? (
							<MeetingAddressField
								key={`${request.id}-${open}`}
								onChange={setMeetingAddress}
								disabled={sendQuote.isPending}
							/>
						) : null}

						{showQreditQuotation ? (
							<QuoteSection title="Quote total" mobile={isMobile}>
								<SessionQuotationBreakdown
									qreditLines={qreditPreviewQ.preview?.breakdown ?? []}
									qreditsConsumed={qreditsConsumed}
									notarialFeePhp={quoteFees.serviceFeePhp}
									inclusiveNotarialFeePhp={quoteFees.inclusiveFeePhp}
									edstFeePhp={quoteFees.edstFeePhp}
									isLoading={qreditPreviewQ.isLoading}
									isError={qreditPreviewQ.isError}
									availableTokens={qreditPreviewQ.preview?.availableTokens}
									postpaidActive={qreditPreviewQ.preview?.postpaidActive}
									tokenDebt={qreditPreviewQ.preview?.tokenDebt}
									isEstimate={qreditPreviewQ.preview?.isEstimate ?? true}
									isConsultation={isConsultationQuote}
									signerCountLabel={
										isConsultationQuote
											? consultationQreditCountLabel(
													qreditPreviewQ.preview?.isEstimate ?? true,
													consultationDurationMinutes,
													qreditPreviewQ.preview?.breakdown.some(row =>
														row.label.includes("× 5 Qredit")
													)
														? false
														: null
												)
											: null
									}
									showVat={enpVatRegistered}
								/>
							</QuoteSection>
						) : null}
						{!isMobile && !isConsultationQuote && !clientPaysOnPlatform ? (
							<p className="text-muted-foreground text-xs">
								₱0 quote — the client only needs to accept. Remarks above are shown to them.
							</p>
						) : !isMobile && isConsultationQuote && !clientPaysOnPlatform ? (
							<p className="text-muted-foreground text-xs">
								₱0 consultation — the client only needs to accept.
							</p>
						) : null}

						{clientPaysOnPlatform ? (
							<>
								<EnpClientPaymentOptionsPreview
									isConsultation={isConsultationQuote}
									allowCash={allowCashQuote}
									paymongoAvailable={paymongoAvailable}
								/>
								<EnpExternalPaymentSetupFields
									state={externalPaymentSetup}
									disabled={sendPending}
									idPrefix="review-quote-external"
								/>
							</>
						) : null}

						{/*
						 * Last thing before sending, under the documents and the fee: what the
						 * lawyer is undertaking by taking this consultation.
						 */}
						{isConsultationQuote ? (
							<ConsultationLawyerDisclaimer
								accepted={lawyerDisclaimerAccepted}
								onAcceptedChange={setLawyerDisclaimerAccepted}
								disabled={sendQuote.isPending}
							/>
						) : null}
						<QuoteSection title="Confirmations & recording" mobile={isMobile}>
							{renderedQuoteLines.map(({ line }) => {
								const typeConfirmError = quoteLineFieldMessage(
									line.fileObjectId,
									"documentTypeConfirmed"
								)
								const signingConfirmError = quoteLineFieldMessage(
									line.fileObjectId,
									"signingStatusConfirmed"
								)
								return (
									<div key={line.fileObjectId} className="space-y-3">
										<p className="text-sm font-medium break-words">{line.label}</p>
										<div className="flex items-start gap-2 text-sm">
											<ConfirmationTooltip
												disabled={false}
												message={
													sendQuote.isPending
														? "This confirmation is temporarily locked while the quote is being sent."
														: line.documentType.trim()
															? "Confirm the document type shown above."
															: "Choose the document type in Document details first."
												}
											>
												<input
													type="checkbox"
													id={`rq-document-type-confirm-${line.fileObjectId}`}
													checked={line.documentTypeConfirmed}
													required
													aria-invalid={typeConfirmError ? true : undefined}
													aria-describedby={
														typeConfirmError
															? `rq-document-type-confirm-error-${line.fileObjectId}`
															: undefined
													}
													onChange={event =>
														patchLine(line.fileObjectId, {
															documentTypeConfirmed: event.currentTarget.checked,
														})
													}
													className="border-muted-foreground accent-primary relative z-10 size-4 shrink-0 cursor-pointer rounded border"
												/>
											</ConfirmationTooltip>
											<Label
												htmlFor={`rq-document-type-confirm-${line.fileObjectId}`}
												className="cursor-pointer text-sm font-normal"
											>
												I confirm the document type.
											</Label>
										</div>
										{typeConfirmError ? (
											<p
												id={`rq-document-type-confirm-error-${line.fileObjectId}`}
												role="alert"
												className="text-destructive text-xs font-medium"
											>
												{typeConfirmError}
											</p>
										) : null}
										{!isConsultationQuote && (
											<>
												<div className="flex items-start gap-2 text-sm">
													<ConfirmationTooltip
														disabled={false}
														message={
															sendQuote.isPending
																? "This confirmation is temporarily locked while the quote is being sent."
																: "Confirm the signing status selected above."
														}
													>
														<input
															type="checkbox"
															id={`rq-signing-status-confirm-${line.fileObjectId}`}
															checked={line.signingStatusConfirmed}
															required={!isConsultationQuote}
															aria-invalid={signingConfirmError ? true : undefined}
															aria-describedby={
																signingConfirmError
																	? `rq-signing-status-confirm-error-${line.fileObjectId}`
																	: undefined
															}
															onChange={event =>
																patchLine(line.fileObjectId, {
																	signingStatusConfirmed: event.currentTarget.checked,
																})
															}
															className="border-muted-foreground accent-primary relative z-10 size-4 shrink-0 cursor-pointer rounded border"
														/>
													</ConfirmationTooltip>
													<Label
														htmlFor={`rq-signing-status-confirm-${line.fileObjectId}`}
														className="cursor-pointer text-sm font-normal"
													>
														{CLIENT_SIGNING_STATUS_CONFIRM_LABEL}
													</Label>
												</div>
												{signingConfirmError ? (
													<p
														id={`rq-signing-status-confirm-error-${line.fileObjectId}`}
														role="alert"
														className="text-destructive text-xs font-medium"
													>
														{signingConfirmError}
													</p>
												) : null}
											</>
										)}
									</div>
								)
							})}
							<div className="space-y-2">
								{canRecordSession ? (
									<div className="space-y-2">
										{request?.clientRecordingRequested ? (
											<div className="border-primary/25 bg-primary/5 text-primary rounded-lg border px-3 py-2 text-xs">
												The client requested that this meeting be recorded. Recording is enabled by
												default, but you can turn it off below.
											</div>
										) : null}
										<RenRecordingPreferenceCheckbox
											inline
											id="review-quote-enp-recording"
											checked={enpRecordingRequested}
											onCheckedChange={setEnpRecordingRequested}
											disabled={sendPending}
											label="Record my screen in this session (optional)"
										/>
									</div>
								) : request?.clientRecordingRequested ? (
									<div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:text-amber-50">
										The client requested a meeting recording. Recording is only available for remote
										or hybrid notarization sessions, so it cannot be enabled for this in-person
										quote.
									</div>
								) : null}
							</div>
						</QuoteSection>
					</form>
				)}
			</div>

			{isMobile && request && lines.length > 0 ? (
				<section
					aria-label="Documents"
					className="bg-background shrink-0 rounded-t-3xl border-t shadow-[0_-8px_24px_rgba(15,23,42,0.08)]"
				>
					<button
						type="button"
						aria-expanded={mobileDocsOpen}
						onClick={() => setMobileDocsOpen(value => !value)}
						className="flex w-full flex-col items-center px-4 pt-2 pb-3 text-left"
					>
						<span aria-hidden className="bg-muted-foreground/80 h-1.5 w-10 rounded-full" />
						<span className="mt-2 flex w-full items-center gap-3">
							<span className="min-w-0 flex-1">
								<span className="block text-base font-semibold">Documents</span>
								<span className="text-muted-foreground block text-xs">
									{lines.length} document{lines.length === 1 ? "" : "s"}
								</span>
							</span>
							<HugeiconsIcon
								icon={mobileDocsOpen ? ArrowDown01Icon : ArrowUp01Icon}
								className="size-5"
								aria-hidden
							/>
						</span>
					</button>
					{mobileDocsOpen ? (
						<div className="max-h-[45dvh] space-y-4 overflow-y-auto px-4 pb-4">
							{lines.map(line => {
								const isViewBusy = fileBusy?.id === line.fileObjectId && fileBusy.action === "view"
								const isDownloadBusy =
									fileBusy?.id === line.fileObjectId && fileBusy.action === "download"
								return (
									<div key={line.fileObjectId} className="space-y-3">
										<div className="flex items-start gap-3">
											<span className="bg-background text-destructive flex size-11 shrink-0 items-center justify-center rounded-xl border">
												<HugeiconsIcon icon={File01Icon} className="size-5" aria-hidden />
											</span>
											<div className="min-w-0 flex-1">
												<p className="truncate font-semibold" title={line.label}>
													{line.label}
												</p>
												{line.purposeOfNotarization ? (
													<p className="text-muted-foreground text-xs">
														Purpose: {line.purposeOfNotarization}
													</p>
												) : null}
											</div>
										</div>
										{draft ? null : (
											<div className="grid grid-cols-3 gap-2">
												<Button
													type="button"
													variant="outline"
													className="h-10 rounded-xl"
													disabled={fileBusy !== null}
													onClick={() => handleView(line.fileObjectId, line.label)}
												>
													<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" />
													<span className="ml-1.5">{isViewBusy ? "…" : "Review"}</span>
												</Button>
												<Button
													type="button"
													variant="outline"
													className="h-10 rounded-xl"
													disabled={fileBusy !== null}
													onClick={() => void handleDownload(line.fileObjectId, line.label)}
												>
													<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" />
													<span className="ml-1.5">{isDownloadBusy ? "…" : "Save"}</span>
												</Button>
												<Button
													type="button"
													variant="outline"
													className="border-destructive/60 text-destructive h-10 rounded-xl"
													disabled={fileBusy !== null || removeFile.isPending}
													onClick={() => openRemove(line.fileObjectId, line.label)}
												>
													Remove
												</Button>
											</div>
										)}
									</div>
								)
							})}
							{request.proposedSlots?.[0] && !HIDE_SCHEDULE_TIMES && !isConsultationQuote ? (
								<p className="text-muted-foreground text-xs leading-relaxed">
									{clientRequestedScheduleSentence(request.proposedSlots[0])}
								</p>
							) : null}
						</div>
					) : null}
				</section>
			) : null}

			<div
				className={cn(
					"bg-background shrink-0 border-t px-4 py-3 sm:px-6",
					isPage && "sticky bottom-0 z-20",
					isMobile
						? "flex flex-col flex-nowrap items-stretch gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
						: "flex flex-wrap items-center justify-between gap-3"
				)}
			>
				<p
					className={cn(
						"text-muted-foreground text-sm leading-none",
						isMobile && "flex w-full items-baseline justify-between gap-2"
					)}
				>
					Total quoted{" "}
					<span
						className={cn(
							"text-foreground text-base font-semibold tabular-nums",
							isMobile && "shrink-0 whitespace-nowrap"
						)}
					>
						{formatPhpLabel(showQreditQuotation ? quotedClientTotalPhp : totalPhp)}
					</span>
				</p>
				<div
					className={
						isMobile
							? "flex w-full flex-col gap-3"
							: "flex shrink-0 flex-row flex-wrap items-center justify-end gap-3"
					}
				>
					{!consultationOnlyQuote && lines.length >= 2 ? (
						<div
							className={cn(
								"flex items-center gap-2",
								isMobile ? "w-full justify-end" : "shrink-0"
							)}
						>
							<Checkbox
								checked={autofillAllDocuments}
								disabled={sendPending}
								onCheckedChange={value => requestAutofill(value === true)}
								aria-labelledby="quote-autofill-all-documents-label"
								aria-describedby="quote-autofill-all-documents-help"
							/>
							<span
								id="quote-autofill-all-documents-label"
								className="text-sm leading-none font-medium"
							>
								Autofill all documents
							</span>
							<FieldHelp label="How autofill works">
								Copies document type, notarial act, fee, eDST, signing status, and signer roles from
								the first document to every other document.
							</FieldHelp>
							<span id="quote-autofill-all-documents-help" className="sr-only">
								Copies details from the first document to all documents.
							</span>
						</div>
					) : null}
					<div
						className={
							isMobile
								? "grid w-full grid-cols-2 gap-3"
								: "flex shrink-0 flex-row justify-end gap-2"
						}
					>
						<Button
							variant="outline"
							className={isMobile ? MOBILE_FOOTER_BUTTON : undefined}
							onClick={() => (draft?.onBack ? draft.onBack() : onOpenChange(false))}
							disabled={sendPending}
						>
							{draft?.onBack ? "Back" : "Cancel"}
						</Button>
						{!onLastQuoteDocument ? (
							<Button
								type="button"
								className={isMobile ? MOBILE_FOOTER_BUTTON : undefined}
								disabled={sendPending}
								onClick={() => goToQuoteDocument(safeDocumentPage + 1)}
							>
								{quotePrimaryLabel}
							</Button>
						) : (
							<Button
								type="submit"
								form="send-review-quote-form"
								className={isMobile ? MOBILE_FOOTER_BUTTON : undefined}
								disabled={sendPending}
							>
								{quotePrimaryLabel}
							</Button>
						)}
					</div>
				</div>
			</div>
		</>
	)

	return (
		<SearchableSelectScope mobileSheet={isMobile}>
			<SendQuoteMobileHintsContext.Provider value={isMobile}>
			{isPage ? (
				<div data-testid="send-quote-page" className="w-full min-w-0">
					<div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:p-4">
						{renderPageAside ? (
							<aside className="flex min-w-0 flex-col gap-4 px-4 pt-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:w-1/2 lg:overflow-y-auto lg:px-0 lg:pt-0">
								{renderPageAside(activeQuoteFileObjectId)}
							</aside>
						) : null}
						<div className="bg-background flex min-w-0 flex-1 flex-col lg:rounded-2xl lg:border">
							{quoteBody}
						</div>
					</div>
				</div>
			) : (
				<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
					<DialogContent
						showCloseButton={!isMobile}
						data-testid={isMobile ? "send-quote-mobile-page" : undefined}
						overlayClassName={
							isMobile
								? "inset-0 z-50 bg-background opacity-100 data-open:animate-none data-closed:animate-none supports-backdrop-filter:backdrop-blur-none"
								: undefined
						}
						className={cn(
							"flex max-h-[90vh] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl",
							isMobile &&
								"bg-muted data-open:zoom-in-100 data-closed:zoom-out-100 inset-0 z-50 h-dvh max-h-dvh max-w-none translate-x-0 translate-y-0 rounded-none ring-0 pt-[env(safe-area-inset-top)] data-closed:animate-none data-open:animate-none sm:max-w-none"
						)}
					>
						{quoteBody}
					</DialogContent>
				</Dialog>
			)}
			<Dialog
				open={removeTarget !== null}
				onOpenChange={next => {
					if (!next && !removeFile.isPending) {
						setRemoveTarget(null)
						setRemoveReason("")
					}
				}}
			>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Remove document</DialogTitle>
						<DialogDescription>
							{removeTarget
								? `Tell the client why ${removeTarget.label} is being removed from this quote.`
								: "Tell the client why this document is being removed."}
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5">
						<Label htmlFor="remove-document-reason">Reason</Label>
						<Textarea
							id="remove-document-reason"
							value={removeReason}
							onChange={event => setRemoveReason(event.target.value)}
							rows={4}
							maxLength={500}
							placeholder="At least 5 characters. The client will see this reason."
						/>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => setRemoveTarget(null)}
							disabled={removeFile.isPending}
						>
							Cancel
						</Button>
						<Button
							type="button"
							variant="destructive"
							onClick={() => void confirmRemove()}
							disabled={removeReason.trim().length < 5 || removeFile.isPending}
						>
							{removeFile.isPending ? "Removing…" : "Remove"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			{isMobile && mobilePreviewDoc ? (
				<UploadedDocumentPreviewSheet
					documents={[mobilePreviewDoc]}
					index={0}
					onIndexChange={next => {
						if (next === null) setMobilePreviewDoc(null)
					}}
				/>
			) : null}
			{request && !draft ? (
				<EnpReviewDocumentDialog
					open={reviewDialogOpen}
					onOpenChange={next => {
						setReviewDialogOpen(next)
						if (!next) setReviewTarget(null)
					}}
					reviewRequestId={request.id}
					clientName={request.clientName}
					target={reviewTarget}
					showClientKyc
				/>
			) : null}
			<AlertDialog
				open={autofillPreview !== null}
				onOpenChange={openDialog => {
					if (!openDialog) setAutofillPreview(null)
				}}
			>
				<AlertDialogContent className="data-[size=default]:max-w-lg data-[size=default]:sm:max-w-lg">
					<AlertDialogHeader>
						<AlertDialogTitle>Overwrite document details?</AlertDialogTitle>
						<AlertDialogDescription>
							Some documents already have quote details that differ from the first document.
							Autofill replaces only the fields listed here.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<ul className="max-h-64 space-y-3 overflow-y-auto text-left text-sm">
						{groupQuoteAutofillOverwrites(autofillPreview?.overwrites ?? []).map(group => (
							<li key={group.fileObjectId}>
								<p className="font-medium">{group.documentName}</p>
								<ul className="text-muted-foreground mt-1 list-disc space-y-1 pl-5">
									{group.rows.map(row => (
										<li key={`${row.fileObjectId}-${row.field}`}>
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
			</SendQuoteMobileHintsContext.Provider>
		</SearchableSelectScope>
	)
}

/** Mobile send-quote page: each form section sits on its own light rounded card. */
const MOBILE_CARD = "bg-card rounded-2xl border p-4"

/** Dialog title in the modal; a plain page heading on the Send quote page (no dialog context). */
function QuoteHeading({
	page,
	className,
	children,
}: {
	page: boolean
	className?: string
	children: React.ReactNode
}) {
	if (page) {
		return <h1 className={cn("font-heading leading-none font-medium", className)}>{children}</h1>
	}
	return <DialogTitle className={className}>{children}</DialogTitle>
}

function QuoteSubheading({
	page,
	className,
	children,
}: {
	page: boolean
	className?: string
	children: React.ReactNode
}) {
	if (page) {
		return <p className={cn("text-muted-foreground", className)}>{children}</p>
	}
	return <DialogDescription className={className}>{children}</DialogDescription>
}
/** Mobile sticky-footer buttons: same rounded-rectangle radius as the other sheets (not a pill). */
const MOBILE_FOOTER_BUTTON = "h-12 w-full rounded-xl px-4 text-base"

function QuoteSection({
	title,
	children,
	mobile = false,
}: {
	title: string
	children: React.ReactNode
	mobile?: boolean
}) {
	return (
		<Card className={cn("gap-3 overflow-visible shadow-none", mobile && "rounded-2xl")}>
			<CardHeader className="border-b">
				<CardTitle>
					<h3 className="text-sm font-semibold">{title}</h3>
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">{children}</CardContent>
		</Card>
	)
}
