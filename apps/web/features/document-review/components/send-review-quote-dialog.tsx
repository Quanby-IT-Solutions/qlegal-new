"use client"

import * as React from "react"
import { Download04FreeIcons, ViewFreeIcons } from "@hugeicons/core-free-icons"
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
	notarialActRequiresUnsigned,
	FEE_REMARKS_REQUIRED_MESSAGE,
	formatRenSessionDurationLabel,
	hybridSessionSignerMinimumMessage,
	isRenSessionDurationMinutes,
	MEETING_ADDRESS_MIN_LENGTH,
	migrateSessionSignerSlotsToSigningMode,
	minEdstCountForNotarialAct,
	normalizeEdstAtcCode,
	notarialActRateFor,
	parseEdstAmountPhp,
	parseQuotedFeePhp,
	resolveQuotedFeeAndEdst,
	resolveQuotedSessionSignerSeats,
	rolesFromSessionSignerSlots,
	seedQuotedFeePhp,
	sessionSignerDisplayNames,
	sessionSignerRolesFromDocumentSigning,
	sessionSignerSlotsFromRoles,
	sessionUsesVideoMeeting,
	syncEnpScheduledAtFromNonEnpSigners,
	validateSessionSignerSlots,
	type DocumentReviewRequest,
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
import { Textarea } from "@/core/components/ui/textarea"
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/core/components/ui/tooltip"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES, scheduleSlotsNow } from "@/core/lib/schedule-visibility"
import {
	FeeRemarksField,
	quoteLineFeeRemarksForSubmit,
	showSendQuoteZeroFeeControls,
	ZERO_CONSULTATION_FEE_HELPER,
	ZERO_PLATFORM_FEE_HELPER,
} from "@/features/appointments/components/external-paid-quote-statement"
import { MarketplaceOfferCountdown } from "@/features/document-review/components/marketplace-offer-countdown"
import { QuoteClientNotice } from "@/features/appointments/components/quote-client-notice"
import {
	QuoteEinvoiceRequirementNotice,
	useEsnappedQuoteBlocked,
} from "@/features/appointments/components/quote-einvoice-requirement-notice"
import {
	QuotePaymentChannelFields,
	quoteSendPaymentSelection,
	useQuotePaymentChannelDraft,
} from "@/features/appointments/components/quote-payment-channel-fields"
import {
	renRecordingAvailable,
	RenRecordingPreferenceCheckbox,
} from "@/features/appointments/components/ren-recording-preference-checkbox"
import { SessionSignerRolesField } from "@/features/appointments/components/session-signer-roles-field"
import { resolveEnpNotarialActOptions } from "@/features/appointments/lib/resolve-enp-notarial-act-options"
import { useAvailableBillingCompaniesQuery } from "@/features/client-billing/api/client-billing.hooks"
import { ConsultationLawyerDisclaimer } from "@/features/consultation/components/consultation-lawyer-disclaimer"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EdstQuoteAttach } from "@/features/edst/components/edst-quote-attach"
import { useEnpDocumentTypesForEnpQuery } from "@/features/enp-document-types/api/enp-document-types.hooks"
import { enpSavedAddressesQueryKey } from "@/features/enp-saved-addresses/api/enp-saved-addresses.hooks"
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
import { clientRequestedScheduleSentence } from "../lib/client-requested-time"
import {
	clampConsultationDurationMinutes,
	CONSULTATION_DURATION_MAX_MINUTES,
	formatConsultationDurationLabel,
	stepConsultationDurationMinutes,
} from "../lib/consultation-duration"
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
	quoteSeedSignerCount,
	withSharedQuoteSchedule,
} from "../lib/seed-quote-session-slots"
import { downloadReviewFile } from "../lib/review-file-actions"
import { resetReviewerConfirmations } from "../lib/reviewer-confirmation-state"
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
import { EnpReviewDocumentDialog, type EnpReviewDocumentTarget } from "./enp-review-document-dialog"
import { HybridSetupPanel, type HybridSetupDraftState } from "./hybrid-setup-panel"
import { MeetingAddressField } from "./meeting-address-field"
import { NotarialCategoryField } from "./notarial-category-field"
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
	edstAmountPhp: string
	edstAtcCode: string
	documentTypeConfirmed: boolean
	signingStatusConfirmed: boolean
	/**
	 * Per-party Pre-signed / Unsigned overrides for multi-party pre-signed docs.
	 * Facts are kept so flipping Unsigned → Pre-signed can restore date/place.
	 */
	partySigningStatuses: QuotePartySigningStatusUpdate[]
	/** Client's reason for notarizing this file. */
	purposeOfNotarization: string
}

/**
 * Seed overrides only when the ENP can edit them (pre-signed + multiple parties).
 * Otherwise return [] so live / single-party quotes keep the file's stored statuses
 * and do not invent Pre-signed badges or rewrite clientSigningDetails on send.
 */
function seedPartySigningStatuses(
	parties:
		| ReadonlyArray<{
				signingStatus?: string | null
				signedAt?: string | null
				signedLocation?: string | null
		  }>
		| null
		| undefined,
	opts: { signingMode: SigningMode; partyStructure?: string | null }
): QuotePartySigningStatusUpdate[] {
	if (!parties?.length) return []
	if (!quotePartySigningStatusEditable(opts.signingMode, parties, opts.partyStructure)) {
		return []
	}
	return parties.map(party => {
		const signingStatus: PartySigningStatus =
			party.signingStatus === "to_sign" ? "to_sign" : "pre_signed"
		return {
			signingStatus,
			signedAt: party.signedAt ?? null,
			signedLocation: party.signedLocation ?? null,
		}
	})
}

function partiesWithQuoteSigningStatuses<
	T extends {
		signingStatus?: string | null
		signedAt?: string | null
		signedLocation?: string | null
	},
>(parties: readonly T[], statuses: readonly QuotePartySigningStatusUpdate[]): T[] {
	if (statuses.length === 0) return [...parties]
	return parties.map((party, index) => {
		const update = statuses[index]
		if (!update) return party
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
	focusTarget?.focus()
	scrollQuoteTarget(focusTarget)
}

function scrollQuoteTarget(element: HTMLElement | null) {
	if (!element || typeof element.scrollIntoView !== "function") return
	element.scrollIntoView({ block: "nearest" })
}

export type DraftQuotePayload = Omit<SendDocumentReviewQuote, "id">

/**
 * No review exists yet: the parent creates it together with the quote
 * (ENP uploading a prepared document for a client).
 */
export interface DraftQuoteSubmit {
	pending: boolean
	error: unknown
	submit: (quote: DraftQuotePayload) => Promise<void>
	title: string
	description: string
	submitLabel: string
	onBack?: () => void
}

interface SendReviewQuoteDialogProps {
	request: ReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onSent?: () => void
	draft?: DraftQuoteSubmit
}

export function SendReviewQuoteDialog({
	request,
	open,
	onOpenChange,
	onSent,
	draft,
}: SendReviewQuoteDialogProps) {
	const sendQuote = useSendDocumentReviewQuoteMutation()
	const sendPending = draft ? draft.pending : sendQuote.isPending
	const profileQ = useAuthProfileMeQuery()
	/** e-Snapped / AltPayNet e-invoice is being retired; keep hidden until fully removed. */
	const altpaynetEnabled = false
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
	const [autofillPreview, setAutofillPreview] = React.useState<QuoteLineAutofillPlan<QuoteLineDraft> | null>(
		null
	)
	const [quoteFieldError, setQuoteFieldError] = React.useState<QuoteLineFieldIssue | null>(null)
	const pendingQuoteFocus = React.useRef<
		| { kind: "heading"; fileObjectId: string }
		| { kind: "field"; fileObjectId: string; field: QuoteLineField }
		| null
	>(null)
	const paymentChannel = useQuotePaymentChannelDraft({
		open,
		saved: profileQ.data?.externalPaymentDetails,
		altpaynetEnabled,
	})
	const quoteEnpId = request?.enpId?.trim() || null
	const availableCompaniesQ = useAvailableBillingCompaniesQuery(
		open && Boolean(quoteEnpId),
		quoteEnpId
	)
	const availableCompanies = availableCompaniesQ.data?.items ?? []
	const canInlineGrant = availableCompaniesQ.data?.canInlineGrant === true
	const isArrangementChannel =
		paymentChannel.channel === "billing_arrangement" || paymentChannel.channel === "waived"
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
					const derivedRoles = f.clientSigningDetails
						? sessionSignerRolesFromDocumentSigning({
								mode: signingMode,
								parties: f.clientSigningDetails.parties,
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
						feePhp: String(
							isConsultation
								? seedQuotedFeePhp(
										typeof request.quoteFeePhp === "number" && request.quoteFeePhp > 0
											? request.quoteFeePhp
											: 0,
										0
									)
								: seedQuotedFeePhp(notarialActRateFor(rates, initialAct) ?? 0, 0)
						),
						feeRemarks: f.feeRemarks?.trim() ?? "",
						documentType: documentTypeName,
						documentTypeSelection: selection,
						enpDocumentTypeId:
							configured?.value === f.enpDocumentTypeId ? f.enpDocumentTypeId : undefined,
						signingMode,
						sessionSignerSlots,
						edstCount: defaultEdstCountForNotarialAct(initialAct),
						edstAmountPhp: "",
						edstAtcCode: "",
						documentTypeConfirmed: false,
						signingStatusConfirmed: false,
						partySigningStatuses: seedPartySigningStatuses(f.clientSigningDetails?.parties, {
							signingMode,
							partyStructure: f.clientSigningDetails?.partyStructure ?? null,
						}),
						purposeOfNotarization: f.purposeOfNotarization?.trim() ?? "",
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

		const payment = quoteSendPaymentSelection({
			totalPhp,
			selection:
				totalPhp === 0 || totalPhp > 0 || isArrangementChannel
					? paymentChannel.resolve()
					: { paymentChannel: "altpaynet" },
			availableCompanies,
			isConsultation,
		})
		if (!payment.ok) {
			toast.error(payment.message)
			return
		}

		const clientPaysOnPlatform =
			totalPhp > 0 && payment.payment.paymentChannel !== "billing_arrangement"
		const consultationTimeDecision = isConsultation
			? resolveConsultationTimeDecision(request.proposedSlots?.[0], consultationMeetingIso)
			: null

		const quote: DraftQuotePayload = {
			...payment.payment,
			...(payment.billingCompanyId ? { billingCompanyId: payment.billingCompanyId } : {}),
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
				.then(() => {
					onOpenChange(false)
					onSent?.()
				})
				.catch(err => {
					toast.error(getOrpcMutationErrorMessage(err, "Failed to send quote"))
				})
			return
		}

		sendQuote.mutate(
			{ id: quoteDraft.id, ...quote },
			{
				onSuccess: () => {
					toast.success("Quote sent to client")
					if (needsMeetingAddress) {
						void queryClient.invalidateQueries({ queryKey: enpSavedAddressesQueryKey() })
					}
					onOpenChange(false)
					onSent?.()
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

		const fieldIssue = findFirstInvalidQuoteLine(lines, {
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
			if (lines.length >= 2) {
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

		const lineItems = []
		for (const line of lines) {
			const edstAmountPhp =
				!isConsultation && line.edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
			const edstAtcCode =
				!isConsultation && line.edstCount > 0 ? normalizeEdstAtcCode(line.edstAtcCode) : null
			const resolved = isConsultation
				? { feePhp: parseQuotedFeePhp(line.feePhp), edstCount: 0, edstAmountPhp: 0 }
				: resolveQuotedFeeAndEdst(parseQuotedFeePhp(line.feePhp), line.edstCount, edstAmountPhp)
			const feePhp = resolved.feePhp
			const edstCount = resolved.edstCount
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
				...(edstCount > 0 && edstAtcCode ? { edstAmountPhp, edstAtcCode } : {}),
				documentTypeConfirmed: line.documentTypeConfirmed,
				...(isConsultation
					? {}
					: {
							signingStatusConfirmed: line.signingStatusConfirmed,
							signingMode: line.signingMode,
							expectedSessionSignerCount: slotsForQuote.length,
							sessionSignerRoles: rolesFromSessionSignerSlots(slotsForQuote),
							sessionSignerSlots: slotsForQuote,
							...(line.partySigningStatuses.length > 0
								? { partySigningStatuses: line.partySigningStatuses }
								: {}),
						}),
				...(line.documentType ? { documentType: line.documentType } : {}),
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
	const clientPaysOnPlatform = totalPhp > 0 && !isArrangementChannel
	const needsPaymentChannel = clientPaysOnPlatform
	/** Keep Cash/External visible even when billing is selected so the ENP can switch back. */
	const showOutrightPayments = totalPhp > 0
	/** Waive / billing arrangement are notarization-only, so a ₱0 consultation shows no picker. */
	const showPaymentFields = isConsultationQuote
		? showOutrightPayments
		: showOutrightPayments || totalPhp === 0 || isArrangementChannel
	const esnappedBlocked = useEsnappedQuoteBlocked(
		needsPaymentChannel && paymentChannel.channel === "altpaynet"
	)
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
			const missingRemarks = lines
				.filter(line => parseQuotedFeePhp(line.feePhp) === 0 && line.feeRemarks.trim().length === 0)
				.map(line => line.label)
			if (missingRemarks.length > 0) {
				documentBlockers.push(
					`Add remarks for the ₱0 fee on ${missingRemarks.join(", ")}. ${FEE_REMARKS_REQUIRED_MESSAGE}`
				)
			}
		}
		if (
			!isConsultationQuote &&
			request.sessionMode === "in_person" &&
			meetingAddress.trim().length < MEETING_ADDRESS_MIN_LENGTH
		) {
			sessionBlockers.push("Add the meeting address for this in-person session.")
		}
		if (esnappedBlocked) {
			sessionBlockers.push("Complete the required e-Snapped setup before using AltPayNet.")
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
		esnappedBlocked,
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
	const visibleLine = lines[safeDocumentPage]
	const renderedQuoteLines = paginateDocuments
		? visibleLine
			? [{ line: visibleLine, index: safeDocumentPage }]
			: []
		: lines.map((line, index) => ({ line, index }))
	const onLastQuoteDocument =
		!paginateDocuments || safeDocumentPage >= lines.length - 1
	const sendLocked =
		quoteGate.sessionBlockers.length > 0 ||
		(!paginateDocuments && quoteGate.documentBlockers.length > 0)
	const quoteBlockers = [...quoteGate.sessionBlockers, ...quoteGate.documentBlockers]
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

	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
				<DialogContent className="flex max-h-[90vh] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
					<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
						<DialogHeader className="space-y-2 pb-1 text-left">
							<DialogTitle className="text-lg">{draft?.title ?? "Send quote"}</DialogTitle>
							<DialogDescription className="leading-relaxed">
								{draft ? `${draft.description} ` : null}
								{consultationOnlyQuote
									? "Set your consultation fee and send the quote to the client."
									: "Review each document and send quote."}
								{isConsultationQuote
									? " Consultation sessions are an online meeting between you and the client."
									: " EDST is non-refundable. Once completed go to Appointments for plotting of signatures."}
							</DialogDescription>
						</DialogHeader>

						{request?.offersOpenUntil && request.status === "pending" ? (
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
								noValidate={paginateDocuments}
								onSubmit={handleSubmit}
								className="mt-6 space-y-6"
							>
								{isConsultationQuote ? (
									<section className="space-y-3">
										{signerAdmissionFields}
										<div>
											<h3 className="text-sm font-medium">Meeting time</h3>
											<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
												{request.proposedSlots?.[0]
													? clientRequestedScheduleSentence(request.proposedSlots[0])
													: "Set the consultation time (Philippine time)."}
											</p>
										</div>
										<ConsultationDateTimeFields
											key={request.id}
											id="quote-consultation-schedule"
											value={consultationMeetingIso}
											onChange={setConsultationMeetingIso}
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
									<div className="flex items-baseline justify-between gap-3">
										<h3 className="text-sm font-medium">
											{consultationOnlyQuote ? "Consultation fee" : "Documents & fees"}
										</h3>
										{!consultationOnlyQuote ? (
											<p className="text-muted-foreground text-xs">
												{lines.length} document{lines.length === 1 ? "" : "s"}
											</p>
										) : null}
									</div>

									{!consultationOnlyQuote && lines.length >= 2 ? (
										<div className="border-border/80 bg-muted/20 flex items-start gap-3 rounded-xl border px-3.5 py-3">
											<Checkbox
												checked={autofillAllDocuments}
												disabled={sendPending}
												onCheckedChange={value => requestAutofill(value === true)}
												aria-labelledby="quote-autofill-all-documents-label"
												aria-describedby="quote-autofill-all-documents-help"
												className="mt-0.5"
											/>
											<div className="min-w-0 space-y-1">
												<span
													id="quote-autofill-all-documents-label"
													className="text-sm leading-none font-medium"
												>
													Autofill all documents
												</span>
												<p
													id="quote-autofill-all-documents-help"
													className="text-muted-foreground text-xs leading-relaxed"
												>
													Copies document type, notarial act, fee, eDST, signing status, and
													signer roles from the first document onto every other document in this
													quote.
												</p>
											</div>
										</div>
									) : null}

									{consultationOnlyQuote ? (
										<div className="bg-muted/20 space-y-4 rounded-lg border p-4">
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
													className="w-full"
													placeholder="e.g. 500"
													value={consultationFeePhp}
													onChange={e => setConsultationFeePhp(e.target.value)}
												/>
												<p className="text-muted-foreground text-xs">{consultationFeeHelper}</p>
											</div>
											<div className="space-y-2">
												<Label>Session length</Label>
												<div className="flex flex-wrap items-center gap-2">
													<p className="min-w-0 flex-1 text-sm font-medium tabular-nums">
														{formatConsultationDurationLabel(consultationDurationMinutes)}
													</p>
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={
															sendPending ||
															consultationDurationMinutes <= CONSULTATION_DEFAULT_DURATION_MINUTES
														}
														onClick={() =>
															setConsultationDurationMinutes(mins =>
																stepConsultationDurationMinutes(mins, -1)
															)
														}
													>
														Remove 30 min
													</Button>
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={
															sendPending ||
															consultationDurationMinutes >= CONSULTATION_DURATION_MAX_MINUTES
														}
														onClick={() =>
															setConsultationDurationMinutes(mins =>
																stepConsultationDurationMinutes(mins, 1)
															)
														}
													>
														Add 30 min
													</Button>
												</div>
												<p className="text-muted-foreground text-xs">
													1 Qredit per 30 minutes. You can extend up to 3 hours.
												</p>
											</div>
										</div>
									) : (
										<div className="space-y-4">
											{request.proposedSlots?.[0] && !HIDE_SCHEDULE_TIMES ? (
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
												const lineParties = partiesWithQuoteSigningStatuses(
													lineFile?.clientSigningDetails?.parties ?? [],
													line.partySigningStatuses
												)
												const isViewBusy =
													fileBusy?.id === line.fileObjectId && fileBusy.action === "view"
												const isDownloadBusy =
													fileBusy?.id === line.fileObjectId && fileBusy.action === "download"
												const showZeroFeeControls = showSendQuoteZeroFeeControls(
													line.feePhp,
													isConsultationQuote
												)
												const dstNote =
													line.edstCount > 0 && parseEdstAmountPhp(line.edstAmountPhp) > 0
														? `DST (${formatPhpLabel(parseEdstAmountPhp(line.edstAmountPhp))}) stays on the document.`
														: null
												const feeHelper = isConsultationQuote
													? ZERO_CONSULTATION_FEE_HELPER
													: showZeroFeeControls
														? ZERO_PLATFORM_FEE_HELPER
														: null
												const feeHelpText = [dstNote, feeHelper].filter(Boolean).join(" ")
												const typeConfirmError = quoteLineFieldMessage(
													line.fileObjectId,
													"documentTypeConfirmed"
												)
												const signingConfirmError = quoteLineFieldMessage(
													line.fileObjectId,
													"signingStatusConfirmed"
												)
												const feeRemarksError = quoteLineFieldMessage(
													line.fileObjectId,
													"feeRemarks"
												)
												const edstError =
													quoteLineFieldMessage(line.fileObjectId, "edstCount") ??
													quoteLineFieldMessage(line.fileObjectId, "edstAmount") ??
													quoteLineFieldMessage(line.fileObjectId, "edstAtc")
												const signerError = quoteLineFieldMessage(
													line.fileObjectId,
													"sessionSigners"
												)
												return (
													<article
														key={line.fileObjectId}
														id={`quote-document-card-${line.fileObjectId}`}
														className="bg-muted/20 min-w-0 space-y-4 rounded-lg border p-4"
													>
														<div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
															<div className="min-w-0 space-y-1">
																{paginateDocuments ? (
																	<h4
																		id={`quote-document-heading-${line.fileObjectId}`}
																		tabIndex={-1}
																		className="focus:ring-ring scroll-mt-4 rounded-sm text-sm font-medium break-all outline-none focus:ring-2"
																	>
																		<span className="text-muted-foreground block text-xs font-medium tracking-wide uppercase">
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
																{line.purposeOfNotarization ? (
																	<p className="text-muted-foreground text-xs">
																		Purpose: {line.purposeOfNotarization}
																	</p>
																) : null}
															</div>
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
														</div>

														<div className="grid gap-4 sm:grid-cols-2">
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
																		const choosingOther =
																			selected === DOCUMENT_INSTRUMENT_OTHER_VALUE
																		const catalog = documentTypesQ.data?.find(
																			type => type.id === selected
																		)
																		const stampAmount =
																			line.edstCount > 0
																				? parseEdstAmountPhp(line.edstAmountPhp)
																				: 0
																		const serviceRate =
																			catalog?.pricePhp ??
																			notarialActRateFor(actRates, line.notarizationType)
																		const nextDocumentType = choosingOther
																			? line.documentTypeSelection ===
																				DOCUMENT_INSTRUMENT_OTHER_VALUE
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
																						feePhp: String(
																							seedQuotedFeePhp(serviceRate, stampAmount)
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
																<p className="text-muted-foreground text-xs">
																	Confirm the client&apos;s suggested type or change it before
																	sending.
																</p>
																<div className="flex items-start gap-2 text-sm">
																	<ConfirmationTooltip
																		disabled={false}
																		message={
																			sendQuote.isPending
																				? "This confirmation is temporarily locked while the quote is being sent."
																				: line.documentType.trim()
																					? "Confirm the document type shown above."
																					: "The client document type has not reached this request yet. Refresh the request or create a new upload."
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
																			className="border-input accent-primary relative z-10 size-4 shrink-0 cursor-pointer rounded border"
																		/>
																	</ConfirmationTooltip>
																	<Label
																		htmlFor={`rq-document-type-confirm-${line.fileObjectId}`}
																		className="cursor-pointer text-sm font-normal"
																	>
																		I confirm this is the correct document type.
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
															</div>
															{!isConsultationQuote ? (
																<NotarialCategoryField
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
																				? { edstCount: nextEdstCount }
																				: {}),
																			...(rate !== null
																				? {
																						feePhp: String(
																							seedQuotedFeePhp(
																								rate,
																								nextEdstCount > 0
																									? parseEdstAmountPhp(line.edstAmountPhp)
																									: 0
																							)
																						),
																					}
																				: {}),
																		})
																	}}
																/>
															) : null}
															<div className="space-y-2">
																<Label htmlFor={`rq-fee-${line.fileObjectId}`}>
																	{documentFeeLabel}
																</Label>
																<Input
																	id={`rq-fee-${line.fileObjectId}`}
																	type="number"
																	min={0}
																	step={1}
																	className="w-full"
																	placeholder={isConsultationQuote ? "e.g. 500" : "e.g. 1500"}
																	value={line.feePhp}
																	onChange={e =>
																		patchLine(line.fileObjectId, { feePhp: e.target.value })
																	}
																/>
																{feeHelpText ? (
																	<p className="text-muted-foreground text-xs">{feeHelpText}</p>
																) : null}
																{showZeroFeeControls ? (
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
														{!isConsultationQuote ? (
															<>
																<QuoteSigningModeField
																	idPrefix={`rq-signing-${line.fileObjectId}`}
																	value={line.signingMode}
																	allowedModes={signingModesAllowedForNotarialAct(
																		line.notarizationType
																	)}
																	unsignedOnly={quoteLineMustStayUnsigned({
																		notarizationType: line.notarizationType,
																		documentType: line.documentType,
																		phDocumentType: lineFile?.phDocumentType,
																	})}
																	onChange={signingMode =>
																		patchLine(line.fileObjectId, {
																			signingMode,
																			signingStatusConfirmed: false,
																			partySigningStatuses: seedPartySigningStatuses(
																				lineFile?.clientSigningDetails?.parties,
																				{
																					signingMode,
																					partyStructure:
																						lineFile?.clientSigningDetails?.partyStructure ?? null,
																				}
																			),
																			sessionSignerSlots: migrateSessionSignerSlotsToSigningMode(
																				line.sessionSignerSlots,
																				signingMode,
																				line.sessionSignerSlots[0]?.scheduledAt ||
																					new Date().toISOString()
																			),
																		})
																	}
																	disabled={sendPending}
																/>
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
																			className="border-input accent-primary relative z-10 size-4 shrink-0 cursor-pointer rounded border"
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
																{index === 0 ? signerAdmissionFields : null}
																<SessionSignerRolesField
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
																			request.sessionMode === "hybrid"
																				? hybridParticipantLabels
																				: null,
																	})}
																	onChange={sessionSignerSlots =>
																		patchLine(line.fileObjectId, { sessionSignerSlots })
																	}
																	disabled={sendPending}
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
																{index === 0 && isVideoMeeting ? (
																	<div className="max-w-md space-y-2">
																		<Label>Session length</Label>
																		<div className="flex flex-wrap items-center gap-2">
																			<p className="min-w-0 flex-1 text-sm font-medium tabular-nums">
																				{formatConsultationDurationLabel(
																					consultationDurationMinutes
																				)}
																			</p>
																			<Button
																				type="button"
																				variant="outline"
																				size="sm"
																				disabled={
																					sendPending ||
																					consultationDurationMinutes <=
																						CONSULTATION_DEFAULT_DURATION_MINUTES
																				}
																				onClick={() =>
																					setConsultationDurationMinutes(mins =>
																						stepConsultationDurationMinutes(mins, -1)
																					)
																				}
																			>
																				Remove 30 min
																			</Button>
																			<Button
																				type="button"
																				variant="outline"
																				size="sm"
																				disabled={
																					sendPending ||
																					consultationDurationMinutes >=
																						CONSULTATION_DURATION_MAX_MINUTES
																				}
																				onClick={() =>
																					setConsultationDurationMinutes(mins =>
																						stepConsultationDurationMinutes(mins, 1)
																					)
																				}
																			>
																				Add 30 min
																			</Button>
																		</div>
																		<p className="text-muted-foreground text-xs">
																			First 30 minutes included. Each extra 30 minutes adds 1
																			Qredit.
																		</p>
																	</div>
																) : null}
																<QuoteSigningPartyList
																	parties={lineParties}
																	signingMode={line.signingMode}
																	expectedSessionSignerCount={line.sessionSignerSlots.length}
																	notarizationMode={
																		lineFile?.clientSigningDetails?.notarizationMode ?? null
																	}
																	partyStructure={
																		lineFile?.clientSigningDetails?.partyStructure ?? null
																	}
																	editable
																	disabled={sendPending}
																	onPartySigningStatusChange={(partyIndex, status) => {
																		const seedOpts = {
																			signingMode: line.signingMode,
																			partyStructure:
																				lineFile?.clientSigningDetails?.partyStructure ?? null,
																		}
																		const nextStatuses = (
																			line.partySigningStatuses.length > 0
																				? line.partySigningStatuses
																				: seedPartySigningStatuses(
																						lineFile?.clientSigningDetails?.parties,
																						seedOpts
																					)
																		).map((entry, i) =>
																			i === partyIndex
																				? {
																						...entry,
																						signingStatus: status,
																					}
																				: entry
																		)
																		patchLine(line.fileObjectId, {
																			partySigningStatuses: nextStatuses,
																		})
																	}}
																/>
															</>
														) : null}
														{!isConsultationQuote ? (
															<div id={`rq-edst-${line.fileObjectId}`} className="space-y-2">
																{edstError ? (
																	<p role="alert" className="text-destructive text-xs font-medium">
																		{edstError}
																	</p>
																) : null}
																<EdstQuoteAttach
																	editable
																	count={line.edstCount}
																	amountPhp={line.edstAmountPhp}
																	atcCode={line.edstAtcCode}
																	feeWaived={parseQuotedFeePhp(line.feePhp) === 0}
																	minCount={minEdstCountForNotarialAct(line.notarizationType)}
																	documentType={line.documentType || line.label}
																	onCountChange={edstCount => {
																		const previousAmount =
																			line.edstCount > 0
																				? parseEdstAmountPhp(line.edstAmountPhp)
																				: 0
																		const nextAmount =
																			edstCount > 0 ? parseEdstAmountPhp(line.edstAmountPhp) : 0
																		patchLine(line.fileObjectId, {
																			edstCount,
																			...(edstCount === 0
																				? { edstAmountPhp: "", edstAtcCode: "" }
																				: {}),
																			feePhp: String(
																				adjustQuotedFeePhpForEdstAmount(
																					parseQuotedFeePhp(line.feePhp),
																					previousAmount,
																					nextAmount
																				)
																			),
																		})
																	}}
																	onAmountChange={edstAmountPhp => {
																		const previousAmount =
																			line.edstCount > 0
																				? parseEdstAmountPhp(line.edstAmountPhp)
																				: 0
																		patchLine(line.fileObjectId, {
																			edstAmountPhp,
																			feePhp: String(
																				adjustQuotedFeePhpForEdstAmount(
																					parseQuotedFeePhp(line.feePhp),
																					previousAmount,
																					parseEdstAmountPhp(edstAmountPhp)
																				)
																			),
																		})
																	}}
																	onAtcCodeChange={edstAtcCode =>
																		patchLine(line.fileObjectId, { edstAtcCode })
																	}
																/>
															</div>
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
									<section className="space-y-2">
										<Label>Session length</Label>
										<div className="flex flex-wrap items-center gap-2">
											<p className="min-w-0 flex-1 text-sm font-medium tabular-nums">
												{formatConsultationDurationLabel(consultationDurationMinutes)}
											</p>
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={
													sendPending ||
													consultationDurationMinutes <= CONSULTATION_DEFAULT_DURATION_MINUTES
												}
												onClick={() =>
													setConsultationDurationMinutes(mins =>
														stepConsultationDurationMinutes(mins, -1)
													)
												}
											>
												Remove 30 min
											</Button>
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={
													sendPending ||
													consultationDurationMinutes >= CONSULTATION_DURATION_MAX_MINUTES
												}
												onClick={() =>
													setConsultationDurationMinutes(mins =>
														stepConsultationDurationMinutes(mins, 1)
													)
												}
											>
												Add 30 min
											</Button>
										</div>
										<p className="text-muted-foreground text-xs">
											1 Qredit per 30 minutes. You can extend up to 3 hours.
										</p>
									</section>
								) : null}

								{showHybridSetup ? (
									<section className="space-y-3">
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
												className="border-input accent-primary mt-0.5 size-4 shrink-0 cursor-pointer rounded border"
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
										<section className="space-y-2">
											<Label htmlFor="rq-secretary-name">Secretary name (optional)</Label>
											<Input
												id="rq-secretary-name"
												value={secretaryName}
												onChange={e => setSecretaryName(e.target.value)}
												maxLength={120}
												placeholder="Name the client should contact"
											/>
										</section>
										<section className="space-y-2">
											<Label htmlFor="rq-secretary-phone">Contact number (optional)</Label>
											<Input
												id="rq-secretary-phone"
												value={secretaryPhone}
												onChange={e => setSecretaryPhone(e.target.value)}
												maxLength={40}
												placeholder="Phone number"
											/>
										</section>
										<section className="space-y-2">
											<p className="text-muted-foreground text-xs">What the client will see</p>
											<QuoteClientNotice
												secretaryName={secretaryName.trim()}
												secretaryPhone={secretaryPhone.trim()}
												feeRequired={paymentChannel.channel !== "cash"}
												enpName={profileQ.data?.name}
												enpPolicy={profileQ.data?.paymentCancellationPolicy}
											/>
										</section>
									</>
								) : null}
								<section className="space-y-2">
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
									<section className="space-y-3">
										{typeof request.quoteDurationMinutes === "number" &&
										request.quoteDurationMinutes > 0 ? (
											<div className="border-primary/25 bg-primary/5 text-primary rounded-lg border px-3 py-2 text-xs leading-relaxed">
												The client requested a{" "}
												<strong>
													{formatRenSessionDurationLabel(request.quoteDurationMinutes)}
												</strong>{" "}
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

								{canRecordSession ? (
									<div className="space-y-2">
										{request?.clientRecordingRequested ? (
											<div className="border-primary/25 bg-primary/5 text-primary rounded-lg border px-3 py-2 text-xs">
												The client requested that this meeting be recorded. Recording is enabled by
												default, but you can turn it off below.
											</div>
										) : null}
										<RenRecordingPreferenceCheckbox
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

								{showQreditQuotation ? (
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
														consultationDurationMinutes
													)
												: null
										}
										showVat={enpVatRegistered}
									/>
								) : null}
								{showPaymentFields && request.companyRetainerName?.trim() ? (
									<div
										className="border-primary/20 bg-primary/5 rounded-lg border px-3 py-2 text-sm"
										role="status"
									>
										<p className="font-medium">
											Client noted company retainer: {request.companyRetainerName.trim()}
										</p>
										<p className="text-muted-foreground mt-0.5 text-xs">
											Choose billing arrangement yourself below if this quote should draw from a
											company retainer.
										</p>
									</div>
								) : null}
								{showPaymentFields ? (
									<QuotePaymentChannelFields
										state={paymentChannel}
										disabled={sendPending}
										idPrefix="review-quote-payment"
										showOutright={showOutrightPayments}
										showWaiver={!isConsultationQuote && totalPhp === 0}
										allowBilling={!isConsultationQuote}
										allowInlineGrant={canInlineGrant}
										altpaynetEnabled={altpaynetEnabled}
										allowCash={allowCashQuote}
										availableCompanies={availableCompanies}
										companiesLoading={availableCompaniesQ.isLoading}
									/>
								) : null}
								{paymentChannel.channel === "altpaynet" || !needsPaymentChannel ? (
									<QuoteEinvoiceRequirementNotice
										error={draft ? draft.error : sendQuote.error}
										blocked={esnappedBlocked}
									/>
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
							</form>
						)}
					</div>

					<div className="bg-background flex shrink-0 flex-col gap-4 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-muted-foreground text-sm leading-none">
							{isArrangementChannel ? (
								<>
									Platform due{" "}
									<span className="text-foreground text-base font-semibold tabular-nums">
										{formatPhpLabel(0)}
									</span>
								</>
							) : (
								<>
									Total quoted{" "}
									<span className="text-foreground text-base font-semibold tabular-nums">
										{formatPhpLabel(showQreditQuotation ? quotedClientTotalPhp : totalPhp)}
									</span>
								</>
							)}
						</p>
						<div className="flex shrink-0 flex-row justify-end gap-2">
							<Button
								variant="outline"
								onClick={() => (draft?.onBack ? draft.onBack() : onOpenChange(false))}
								disabled={sendPending}
							>
								{draft?.onBack ? "Back" : "Cancel"}
							</Button>
							{!onLastQuoteDocument ? (
								<Button
									type="button"
									disabled={sendPending}
									onClick={() => goToQuoteDocument(safeDocumentPage + 1)}
								>
									{quotePrimaryLabel}
								</Button>
							) : sendLocked ? (
								<TooltipProvider delay={200}>
									<Tooltip>
										<TooltipTrigger
											render={<span className="inline-flex cursor-not-allowed" tabIndex={0} />}
										>
											<Button type="submit" form="send-review-quote-form" disabled>
												{quotePrimaryLabel}
											</Button>
										</TooltipTrigger>
										<TooltipContent
											side="top"
											align="end"
											className="max-w-80 flex-col items-start gap-1 p-3"
										>
											<p className="font-semibold">Complete before sending</p>
											<ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">
												{quoteBlockers.map(blocker => (
													<li key={blocker}>{blocker}</li>
												))}
											</ul>
										</TooltipContent>
									</Tooltip>
								</TooltipProvider>
							) : (
								<Button type="submit" form="send-review-quote-form" disabled={sendPending}>
									{quotePrimaryLabel}
								</Button>
							)}
						</div>
					</div>
				</DialogContent>
			</Dialog>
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
		</>
	)
}
