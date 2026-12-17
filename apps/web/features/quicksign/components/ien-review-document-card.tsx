"use client"

import * as React from "react"
import {
	ArrowDown01Icon,
	CheckmarkCircle02Icon,
	Message01FreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	nonEnpSessionSignerSlots,
	syncEnpScheduledAtFromNonEnpSigners,
	type DocumentSigningPartyDetail,
	type ListIenAttestationsResponse,
	type ListMeetingDocumentSignersResult,
	type MeetingEnbSigningStatus,
	type QuicksignProject,
	type SessionSignerRole,
	type SessionSignerSlot,
	type SigningMode,
	type SigningScope,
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
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import { Spinner } from "@/core/components/ui/spinner"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { showPopupBlockedBanner } from "@/core/lib/mobile-banner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentQuery,
	useRescheduleIenSignerSlotsMutation,
} from "@/features/appointments/api/appointments.hooks"
import { useListAppointmentIenAttestationsQuery } from "@/features/appointments/api/ien-attestation.hooks"
import {
	useListMeetingDocumentSignersQuery,
	useMeetingEnbSigningStatusQuery,
	useMeetingSigningUpdatedSync,
} from "@/features/appointments/api/meeting.hooks"
import {
	clearEnpSignPending,
	useIenEnpSignCompletion,
} from "@/features/appointments/api/use-ien-enp-sign-completion"
import { PlotConfirmDialog } from "@/features/appointments/components/meeting/dialogs/plot-confirm-dialog"
import { SignConfirmDialog } from "@/features/appointments/components/meeting/dialogs/sign-confirm-dialog"
import { EnbPrincipalHandoffPanel } from "@/features/appointments/components/meeting/enb-principal-handoff-panel"
import { attestationSignerCountFromSigners } from "@/features/appointments/lib/attestation-signer-count"
import {
	closeDoconchainTab,
	openDoconchainPendingTab,
} from "@/features/appointments/lib/open-doconchain-plot-window"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EdstDetailsCard } from "@/features/edst/components/edst-details-card"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { QsignFieldPlacement } from "@/features/qsign-signing/components/qsign-field-placement"
import {
	notifyQsignWorkDone,
	notifyQsignWorkOpened,
	openQsignWorkTab,
	QSIGN_WORK_POPUP_BLOCKED,
	subscribeQsignWorkDone,
	watchQsignWorkTab,
} from "@/features/qsign-signing/lib/qsign-work-tab"
import {
	isQsignSigningProvider,
	placementSignersFromQuicksign,
} from "@/features/qsign-signing/lib/signing-ui-data-source"

import {
	useFinalizeQuicksignMutation,
	useInitiateQuicksignSigningMutation,
	useQuicksignProjectQuery,
	useSetQuicksignQuoteSignersMutation,
} from "../api/quicksign.hooks"
import { useQuicksignPlotting } from "../api/use-quicksign-plotting"
import { buildScheduledAtIso } from "../lib/build-meeting-schedule"
import type {
	MeetingPayload,
	NotarizationType,
	SignerPayload,
	WitnessPayload,
} from "../lib/fixtures"
import {
	resolveEffectiveIenDocumentLinksSent,
	resolveIenDocumentEnpSigned,
	resolveIenDocumentHeadlinePhase,
	resolveIenDocumentPartySigningStatus,
	shouldShowIenLiveSigningPanel,
	type IenSessionHeadlinePhase,
} from "../lib/ien-document-party-signing-status"
import { resolveIenDocumentPrincipal } from "../lib/ien-document-principal"
import { isIenSinglePlotSession, resolveIenEnpCeremonyTarget } from "../lib/ien-enp-ceremony-target"
import { ienStageAfterPartiesDone, resolveIenDocumentSteps } from "../lib/ien-enp-signing-steps"
import {
	formatIenReviewPartySummary,
	resolveIenReviewPartyEmail,
	savedIenReviewSignerCounts,
	splitIenReviewPartyName,
} from "../lib/ien-review-add-signers"
import {
	clearIenSessionDeepLinkAction,
	isIenSessionDeepLinkTarget,
	readIenSessionDeepLink,
} from "../lib/ien-session-deep-link"
import {
	resolveIenMobileFooter,
	type IenMobileFooterActionKey,
} from "../lib/ien-session-mobile-footer"
import { hasQuicksignSigningProject, isQuicksignPlotReady } from "../lib/quicksign-plot-ready"
import { EnpLocationAnchorCard } from "./enp-location-anchor-card"
import { IenDocumentPreview } from "./ien-document-preview"
import {
	formatQuoteSignerRoleSummary,
	IenQuoteSignerFields,
	padSignersToCount,
	quoteEditableSignerSlots,
	quoteSignersMatchQuoteCounts,
} from "./ien-quote-signer-fields"
import { IenReviewAddSignersControl } from "./ien-review-add-signers-control"
import { IenSessionStepper } from "./ien-session-stepper"
import {
	IenEnpSealRows,
	IenNotarizedDocumentSheet,
	IenSealDocumentChips,
	IenSealDocumentsSheet,
	useIenSessionChat,
} from "./mobile/ien-enp-seal-mobile"
import {
	IenMobileDocumentsSheet,
	IenMobileHowSigningWorks,
	IenMobilePartyLinkRow,
	type IenMobileSheetDocument,
} from "./mobile/ien-parties-mobile"
import { ienPeekSheetSpacerClass } from "./mobile/ien-peek-sheet"
import {
	ienMobileFooterSpacerClass,
	IenSessionMobileFooter,
	IenSessionMobileStepProgress,
} from "./mobile/ien-session-mobile"
import { QuicksignNotarizedPdfActions } from "./quicksign-notarized-pdf-actions"
import { normalizedWitnessPayloads } from "./quicksign-witness-editor"

function buildIenRoleSignUrl(
	appointmentId: string,
	documentFileId: string,
	role: "principal" | "witness" | "enp"
): string {
	if (typeof window === "undefined") return ""
	const params = new URLSearchParams({ documentFileId, role })
	return `${window.location.origin}/appointments/${appointmentId}/ien-sign?${params.toString()}`
}

function buildIenPrincipalSignUrl(appointmentId: string, documentFileId: string): string {
	return buildIenRoleSignUrl(appointmentId, documentFileId, "principal")
}

function buildIenQsignSigningHref(input: {
	projectId: string
	appointmentId: string | null
	documentFileId: string
	documentTitle: string
	scope: SigningScope
}): string {
	const sessionId = input.appointmentId ?? input.projectId
	const params = new URLSearchParams({
		scope: input.scope.kind,
		sessionId,
		projectId: input.projectId,
		documentFileId: input.documentFileId,
		documentTitle: input.documentTitle,
	})
	if (input.scope.kind === "meeting") params.set("appointmentId", input.scope.appointmentId)
	return `/ien-session/sign?${params.toString()}`
}

function signatoryPayloadsFromProject(
	project: QuicksignProject | undefined,
	role: "principal" | "witness" | "notary",
	options?: { excludeEmail?: string; skipFirst?: boolean }
): WitnessPayload[] {
	if (!project?.signatories?.length) return []
	const exclude = options?.excludeEmail?.trim().toLowerCase()
	let rows = project.signatories.filter(s => s.role === role).sort((a, b) => a.order - b.order)
	if (exclude) {
		rows = rows.filter(s => s.email.trim().toLowerCase() !== exclude)
	}
	if (options?.skipFirst) rows = rows.slice(1)
	return rows.map(s => {
		const parts = s.name.trim().split(/\s+/)
		const firstName = parts[0] ?? ""
		const lastName = parts.slice(1).join(" ")
		return { email: s.email, firstName, lastName }
	})
}

function witnessesFromProject(project: QuicksignProject | undefined): WitnessPayload[] {
	return signatoryPayloadsFromProject(project, "witness")
}

type QuoteSignerFormState = {
	additionalPrincipals: WitnessPayload[]
	additionalEnps: WitnessPayload[]
	witnesses: WitnessPayload[]
}

type IenDocumentStage = ReturnType<typeof resolveIenDocumentSteps>["steps"][number]["key"]
type EnpLocationDialogAction = "setup" | "continue-to-enp"

function payloadFromMeetingSigner(signer: {
	email: string
	displayName?: string | null
}): WitnessPayload {
	const parts = (signer.displayName || "").trim().split(/\s+/).filter(Boolean)
	return {
		email: signer.email || "",
		firstName: parts[0] ?? "",
		lastName: parts.slice(1).join(" ") || "",
	}
}

function payloadFromFinalizeWitnessStatus(witness: {
	email: string
	name: string
}): WitnessPayload {
	const parts = witness.name.trim().split(/\s+/).filter(Boolean)
	return {
		email: witness.email,
		firstName: parts[0] ?? "",
		lastName: parts.slice(1).join(" ") || "",
	}
}

function quoteSignerPayloadsHaveData(payloads: WitnessPayload[]): boolean {
	return payloads.some(s => s.email.trim().length > 0)
}

function pickQuoteSignerPayloads(
	projectPayloads: WitnessPayload[],
	meetingPayloads: WitnessPayload[],
	snapshotPayloads: WitnessPayload[] | undefined,
	expectedCount: number
): WitnessPayload[] {
	if (expectedCount === 0) return []
	if (quoteSignerPayloadsHaveData(projectPayloads)) {
		return padSignersToCount(projectPayloads, expectedCount)
	}
	if (quoteSignerPayloadsHaveData(meetingPayloads)) {
		return padSignersToCount(meetingPayloads, expectedCount)
	}
	if (snapshotPayloads && quoteSignerPayloadsHaveData(snapshotPayloads)) {
		return padSignersToCount(snapshotPayloads, expectedCount)
	}
	return padSignersToCount(
		projectPayloads.length ? projectPayloads : meetingPayloads,
		expectedCount
	)
}

function formatSavedSignersSummary(state: QuoteSignerFormState): string {
	const labels: string[] = []
	for (const [index, client] of state.additionalPrincipals.entries()) {
		if (!client.email.trim()) continue
		const name = [client.firstName, client.lastName].filter(Boolean).join(" ").trim()
		labels.push(name ? `Client ${index + 2}: ${name}` : `Client ${index + 2}: ${client.email}`)
	}
	for (const [index, witness] of state.witnesses.entries()) {
		if (!witness.email.trim()) continue
		const name = [witness.firstName, witness.lastName].filter(Boolean).join(" ").trim()
		labels.push(name ? `Witness ${index + 1}: ${name}` : `Witness ${index + 1}: ${witness.email}`)
	}
	for (const [index, enp] of state.additionalEnps.entries()) {
		if (!enp.email.trim()) continue
		const name = [enp.firstName, enp.lastName].filter(Boolean).join(" ").trim()
		labels.push(name ? `ENP ${index + 2}: ${name}` : `ENP ${index + 2}: ${enp.email}`)
	}
	return labels.join(" · ")
}

interface DocumentSignerLink {
	key: string
	role: "principal" | "witness" | "enp"
	name: string
	signUrl: string
}

type FinalizeResult = Pick<
	{
		appointmentId: string
		documentFileId: string
		signDocumentUrl: string
		clientSignDocumentUrl: string
		enpSignDocumentUrl: string
		witnessSignerStatuses?: Array<{
			email: string
			name: string
			hasSigned: boolean
			signedAt: string | null
			signDocumentUrl?: string
		}>
		signingLinksSent?: boolean
	},
	| "appointmentId"
	| "documentFileId"
	| "clientSignDocumentUrl"
	| "enpSignDocumentUrl"
	| "witnessSignerStatuses"
	| "signingLinksSent"
> & {
	signDocumentUrl: string
}

type QuicksignProjectWithInviteState = QuicksignProject & {
	principalSigningInviteSentAt?: string | null
}

interface IenReviewDocumentCardProps {
	projectId: string
	documentIndex: number
	documentTitle: string
	edstReviewRequestId?: string | null
	principal: SignerPayload
	sessionSignerRoles: SessionSignerRole[]
	sessionSignerSlots?: SessionSignerSlot[]
	reviewParties?: DocumentSigningPartyDetail[]
	signingMode?: SigningMode | null
	/** The review request's session mode (T-012: IEN-only single plot before Prepare). */
	reviewSessionMode?: string | null
	notarizationType: NotarizationType
	meeting: MeetingPayload
	onStatusChange?: () => void
	/** Fires when all document signatures, including the ENP seal, are complete. */
	onDocumentCompleteChange?: (
		projectId: string,
		complete: boolean,
		meta?: { appointmentId: string | null; documentFileId: string | null }
	) => void
	onSessionPhaseChange?: (projectId: string, phase: IenSessionHeadlinePhase) => void
	/**
	 * Mobile (< md) step footer: `fixed` to the viewport for a single document, `inline` at the
	 * end of each card when the review has several documents.
	 */
	mobileFooterPlacement?: "fixed" | "inline"
	/** Mobile Parties sign: every document of the review, for the Documents sheet switcher. */
	mobileDocuments?: IenMobileSheetDocument[]
	/** Mobile: the session-level Finish session footer owns the bottom of the screen. */
	hideMobileFooter?: boolean
	/**
	 * Mobile: the session footer (Finish session) to dock inside this card's notarized
	 * document sheet while `hideMobileFooter` is on (one document only).
	 */
	mobileSheetFooter?: React.ReactNode
	/** Mobile: the notarial book is updated. Only the notarized document sheet remains. */
	mobileCompleted?: boolean
}

export function IenReviewDocumentCard({
	projectId,
	documentIndex,
	documentTitle,
	edstReviewRequestId = null,
	principal,
	sessionSignerRoles,
	sessionSignerSlots: quoteSessionSignerSlots = [],
	reviewParties = [],
	signingMode: reviewSigningMode = null,
	reviewSessionMode = null,
	notarizationType,
	meeting,
	onStatusChange,
	onDocumentCompleteChange,
	onSessionPhaseChange,
	mobileFooterPlacement = "fixed",
	mobileDocuments,
	hideMobileFooter = false,
	mobileSheetFooter,
	mobileCompleted = false,
}: IenReviewDocumentCardProps) {
	const isMobile = useIsMobile()
	const [finalizeResult, setFinalizeResult] = React.useState<FinalizeResult | null>(null)
	const [additionalPrincipals, setAdditionalPrincipals] = React.useState<WitnessPayload[]>([])
	const [additionalEnps, setAdditionalEnps] = React.useState<WitnessPayload[]>([])
	const [enpAnchorReady, setEnpAnchorReady] = React.useState(false)
	const [enpLocationDialogOpen, setEnpLocationDialogOpen] = React.useState(false)
	const [enpLocationDialogAction, setEnpLocationDialogAction] =
		React.useState<EnpLocationDialogAction>("setup")
	const [witnesses, setWitnesses] = React.useState<WitnessPayload[]>([])
	const [quoteSignersDirty, setQuoteSignersDirty] = React.useState(false)
	const [quoteSignersPersisted, setQuoteSignersPersisted] = React.useState(false)
	const [quoteSignersExpanded, setQuoteSignersExpanded] = React.useState(true)
	const [draftSignerSlots, setDraftSignerSlots] = React.useState<SessionSignerSlot[]>([])
	const [schedulesDirty, setSchedulesDirty] = React.useState(false)
	const quoteSignersSnapshotRef = React.useRef<QuoteSignerFormState | null>(null)
	const quoteSignersDidInitialCollapseRef = React.useRef(false)
	const presignedAutoSessionRef = React.useRef(false)
	const [qsignPlacementActive, setQsignPlacementActive] = React.useState(false)
	const [reviewSignersSheetOpen, setReviewSignersSheetOpen] = React.useState(false)
	const [qsignSignTabOpen, setQsignSignTabOpen] = React.useState(false)
	const [selectedStage, setSelectedStage] = React.useState<IenDocumentStage | null>(null)
	const placementFlushRef = React.useRef<(() => Promise<void>) | null>(null)
	const qsignSignTabWatchStopRef = React.useRef<(() => void) | null>(null)

	const profileQ = useAuthProfileMeQuery()
	const projectQ = useQuicksignProjectQuery(projectId)
	const project = projectQ.data as QuicksignProjectWithInviteState | undefined
	const initiateSigning = useInitiateQuicksignSigningMutation()
	const plotting = useQuicksignPlotting(projectId)
	const finalizeMeeting = useFinalizeQuicksignMutation()
	const setQuoteSignersMutation = useSetQuicksignQuoteSignersMutation()
	const rescheduleSlotsMutation = useRescheduleIenSignerSlotsMutation()

	const quoteSlots = quoteEditableSignerSlots(sessionSignerRoles)
	const sessionEnp: SignerPayload = React.useMemo(() => {
		const profile = profileQ.data
		const email = profile?.email?.trim() ?? ""
		const name = profile?.name?.trim() ?? ""
		const parts = name.split(/\s+/).filter(Boolean)
		return {
			email,
			firstName: parts[0] ?? "",
			lastName: parts.slice(1).join(" "),
		}
	}, [profileQ.data])
	const plotDone = Boolean(project?.plotCompletedAt)
	/**
	 * RON-216: a Certified True Copy is certified by the ENP alone. There is nothing to plot (the
	 * system signs and seals the certificate page) and no party signs, so the card completes the
	 * plot with no fields, prepares the session, and goes straight to ENP seal.
	 */
	const isCtcCopy = notarizationType === "copy_certification"
	const isPreSigned = project?.signingMode === "pre_signed" || reviewSigningMode === "pre_signed"
	const liveQsign = isQsignSigningProvider(project?.signingProvider) && !isPreSigned
	const useReviewAddSigners = isPreSigned && reviewParties.length > 0
	const reviewSignersReadyForPlot = Boolean(project?.signersConfirmedAt)
	const reviewSignerEmails = (project?.signatories ?? [])
		.filter(signatory => signatory.role !== "notary")
		.map(signatory => signatory.email)
	const savedReviewSignerCounts = project?.signersConfirmedAt
		? savedIenReviewSignerCounts(project?.signatories ?? [])
		: null
	const appointmentPrepared = Boolean(project?.appointmentId || finalizeResult?.appointmentId)
	const inviteLinksSent = Boolean(
		project?.principalSigningInviteSentAt || finalizeResult?.signingLinksSent
	)
	const linksSent = inviteLinksSent
	const presignedUsesEnpSeal =
		isPreSigned && Boolean(project?.plotCompletedAt && hasQuicksignSigningProject(project))
	const plotReady = isQuicksignPlotReady(project)
	const savedWitnessCount = witnessesFromProject(project).length
	const savedAdditionalPrincipalCount = signatoryPayloadsFromProject(project, "principal", {
		skipFirst: true,
	}).length
	const savedAdditionalEnpCount = signatoryPayloadsFromProject(project, "notary", {
		excludeEmail: sessionEnp.email,
	}).length
	const quoteSignersSavedForQuote =
		savedWitnessCount === quoteSlots.witnessCount &&
		savedAdditionalPrincipalCount === quoteSlots.additionalPrincipalCount &&
		savedAdditionalEnpCount === quoteSlots.additionalEnpCount
	const quoteSignersCompleteForQuote = quoteSignersMatchQuoteCounts(
		{ additionalPrincipals, additionalEnps, witnesses },
		sessionSignerRoles
	)
	const editableQuoteSignerCount =
		quoteSlots.additionalPrincipalCount + quoteSlots.additionalEnpCount + quoteSlots.witnessCount
	const quoteSignersReadyForPlot =
		editableQuoteSignerCount === 0 ||
		(quoteSignersSavedForQuote && quoteSignersCompleteForQuote && !quoteSignersDirty)
	const quoteSignersBlockPlot =
		!useReviewAddSigners && editableQuoteSignerCount > 0 && !quoteSignersReadyForPlot
	const reviewSignersBlockPlot = useReviewAddSigners && !reviewSignersReadyForPlot
	const quoteSignersSectionSaved =
		!quoteSignersDirty &&
		quoteSignersCompleteForQuote &&
		(quoteSignersReadyForPlot || quoteSignersPersisted)
	const quoteSignersSectionCollapsible =
		(quoteSignersSectionSaved || linksSent) && !quoteSignersDirty
	const savedSignersSummary = formatSavedSignersSummary({
		additionalPrincipals,
		additionalEnps,
		witnesses,
	})

	const appointmentId = finalizeResult?.appointmentId ?? project?.appointmentId ?? null
	const documentFileId = finalizeResult?.documentFileId ?? project?.documentFileId ?? null
	const placementSigners = React.useMemo(
		() => placementSignersFromQuicksign(project?.signatories, { preSigned: isPreSigned }),
		[isPreSigned, project?.signatories]
	)
	const anchorReturnPath = "/ien-session"

	const enpSignCompletion = useIenEnpSignCompletion(appointmentId, documentFileId)
	const appointmentQ = useAppointmentQuery(appointmentId ?? undefined)
	// Mobile ENP seal / notarized sheets: QChat with the session client rides on the sheet.
	const sessionChat = useIenSessionChat({
		userId: appointmentQ.data?.clientId,
		name: appointmentQ.data?.clientName,
		contextLabel: appointmentQ.data?.title ?? documentTitle,
	})
	// T-012 (IEN only): as on the server, the linked appointment's mode, else the review's.
	const sessionMode = appointmentId ? appointmentQ.data?.sessionMode : reviewSessionMode
	/** T-012 (IEN only): signers stay editable until Send; a change asks to re-plot. */
	const ienSinglePlot = isIenSinglePlotSession(liveQsign, sessionMode)
	const [replotPrompt, setReplotPrompt] = React.useState<{
		resolve: (confirmed: boolean) => void
	} | null>(null)
	const confirmReplotIfPlotted = React.useCallback(
		() =>
			ienSinglePlot && plotDone
				? new Promise<boolean>(resolve => setReplotPrompt({ resolve }))
				: Promise.resolve(true),
		[ienSinglePlot, plotDone]
	)
	const settleReplotPrompt = (confirmed: boolean) => {
		replotPrompt?.resolve(confirmed)
		setReplotPrompt(null)
	}
	// T-012: no quicksign fallback once a live IEN document is linked; the ENP action waits instead.
	const enpCeremony = resolveIenEnpCeremonyTarget({
		projectId,
		projectLoaded: project !== undefined,
		projectLoadError: projectQ.isError,
		loadError: appointmentQ.isError || profileQ.isError,
		liveQsign,
		appointmentId,
		sessionMode,
		plotCompletedAt: project?.plotCompletedAt,
		documentFileId,
		enpProfileId: profileQ.data?.id,
		notarySignerId: project?.signatories?.find(s => s.role === "notary")?.id,
	})
	// Until the project loads the provider is unknown, so the ENP action waits too.
	const enpCeremonyQsign = !project || isQsignSigningProvider(project.signingProvider)
	const enpCeremonyLoading = enpCeremonyQsign && enpCeremony.status === "loading"
	const enpCeremonyError = enpCeremonyQsign && enpCeremony.status === "error"
	// A failed query keeps isError while it refetches; one Retry at a time.
	const enpCeremonyRetrying =
		(appointmentQ.isError && appointmentQ.isFetching) ||
		(profileQ.isError && profileQ.isFetching) ||
		(projectQ.isError && projectQ.isFetching)
	const retryEnpCeremony = () => {
		if (enpCeremonyRetrying) return
		if (appointmentQ.isError) void appointmentQ.refetch()
		if (profileQ.isError) void profileQ.refetch()
		if (projectQ.isError) void projectQ.refetch()
	}
	const sourceSignerSlots = React.useMemo(() => {
		const fromAppointment = appointmentQ.data?.sessionSignerSlots
		if (fromAppointment && fromAppointment.length > 0) return fromAppointment as SessionSignerSlot[]
		if (quoteSessionSignerSlots.length > 0) return quoteSessionSignerSlots
		return []
	}, [appointmentQ.data?.sessionSignerSlots, quoteSessionSignerSlots])

	React.useEffect(() => {
		if (schedulesDirty) return
		setDraftSignerSlots(sourceSignerSlots)
	}, [schedulesDirty, sourceSignerSlots])

	const displaySignerSlots = schedulesDirty ? draftSignerSlots : sourceSignerSlots
	const schedulesEditable =
		Boolean(appointmentId) &&
		appointmentQ.data?.status !== "ended" &&
		appointmentQ.data?.status !== "cancelled" &&
		appointmentQ.data?.status !== "declined"

	const enbSigningQ = useMeetingEnbSigningStatusQuery(appointmentId ?? undefined, {
		enabled: isPreSigned && Boolean(appointmentId),
	})
	const refetchEnbSigning = enbSigningQ.refetch
	const enbSigningData = enbSigningQ.data as MeetingEnbSigningStatus | undefined

	const meetingSignersQ = useListMeetingDocumentSignersQuery(
		appointmentId ?? undefined,
		documentFileId ?? undefined,
		{
			// Pre-signed: keep polling through ENP seal until the notarized PDF is ready (sync runs on each fetch).
			pollWhileSigning:
				linksSent &&
				(appointmentQ.data?.status === "in_session" || appointmentQ.data?.status === "confirmed") &&
				(isPreSigned ? !Boolean(project?.notarizedPdfReady) : !project?.signingComplete),
		}
	)
	const meetingSigners = meetingSignersQ.data as ListMeetingDocumentSignersResult | undefined
	const attestationSignerCount = attestationSignerCountFromSigners(meetingSigners?.signers)

	const onSigningStatusChange = React.useCallback(() => {
		void meetingSignersQ.refetch()
		void projectQ.refetch()
		void refetchEnbSigning()
		onStatusChange?.()
	}, [meetingSignersQ, onStatusChange, projectQ, refetchEnbSigning])
	const qsignWorkSessionId = appointmentId ?? projectId
	const qsignSignDocumentId = documentFileId ?? project?.documentFileId ?? ""

	React.useEffect(() => {
		return subscribeQsignWorkDone(qsignWorkSessionId, message => {
			if (message.documentId !== qsignSignDocumentId || message.kind !== "sign") return
			setQsignSignTabOpen(false)
			onSigningStatusChange()
		})
	}, [onSigningStatusChange, qsignSignDocumentId, qsignWorkSessionId])

	React.useEffect(() => {
		if (!qsignSignTabOpen) return
		const refresh = () => {
			void meetingSignersQ.refetch()
			void projectQ.refetch()
		}
		const onVisibility = () => {
			if (document.visibilityState === "visible") refresh()
		}
		window.addEventListener("focus", refresh)
		document.addEventListener("visibilitychange", onVisibility)
		return () => {
			window.removeEventListener("focus", refresh)
			document.removeEventListener("visibilitychange", onVisibility)
		}
	}, [meetingSignersQ, projectQ, qsignSignTabOpen])

	React.useEffect(
		() => () => {
			qsignSignTabWatchStopRef.current?.()
			qsignSignTabWatchStopRef.current = null
		},
		[]
	)

	const trackQsignSignTab = React.useCallback(
		(tab: Window) => {
			qsignSignTabWatchStopRef.current?.()
			notifyQsignWorkOpened({
				meetingId: qsignWorkSessionId,
				documentId: qsignSignDocumentId,
				kind: "sign",
			})
			setQsignSignTabOpen(true)
			qsignSignTabWatchStopRef.current = watchQsignWorkTab(tab, () => {
				qsignSignTabWatchStopRef.current = null
				notifyQsignWorkDone({
					meetingId: qsignWorkSessionId,
					documentId: qsignSignDocumentId,
					kind: "sign",
				})
				setQsignSignTabOpen(false)
				onSigningStatusChange()
			})
			tab.focus()
		},
		[onSigningStatusChange, qsignSignDocumentId, qsignWorkSessionId]
	)

	useMeetingSigningUpdatedSync(appointmentId ?? undefined, documentFileId ?? undefined, {
		enabled: linksSent && Boolean(appointmentId && documentFileId),
		onUpdated: onSigningStatusChange,
	})

	React.useEffect(() => {
		if (!appointmentId || !isPreSigned) return undefined
		const unsubscribe = subscribeQlegalEvent("session:enb-signing", event => {
			if (event.appointmentId !== appointmentId) return
			void refetchEnbSigning()
		})
		return unsubscribe
	}, [appointmentId, isPreSigned, refetchEnbSigning])

	const meetingPrincipals = React.useMemo(
		() => meetingSigners?.signers.filter(s => s.role === "principal") ?? [],
		[meetingSigners?.signers]
	)
	const meetingPrincipal = meetingPrincipals[0]
	const meetingNotary = meetingSigners?.signers.find(s => s.role === "notary")

	/**
	 * This document's own principal for the header. The `principal` prop is the session-level
	 * signer (the resumed project's first principal), so on a multi-document session it named the
	 * live document's principal on every card, including a pre-signed document whose declared
	 * principal is someone else.
	 */
	const documentPrincipal = React.useMemo(
		() =>
			resolveIenDocumentPrincipal({
				meetingPrincipal,
				projectPrincipal: signatoryPayloadsFromProject(project, "principal")[0],
				reviewParties,
				fallback: principal,
			}),
		[meetingPrincipal, principal, project, reviewParties]
	)
	const principalLabel =
		[documentPrincipal.firstName, documentPrincipal.lastName].filter(Boolean).join(" ").trim() ||
		documentPrincipal.email

	const sessionStartedAtMs = React.useMemo(() => {
		const raw = appointmentQ.data?.confirmedAt ?? appointmentQ.data?.createdAt
		if (!raw) return null
		const ms = new Date(raw).getTime()
		return Number.isNaN(ms) ? null : ms
	}, [appointmentQ.data?.confirmedAt, appointmentQ.data?.createdAt])
	const enpSignedAtMs = meetingNotary?.signedAt ? new Date(meetingNotary.signedAt).getTime() : null
	const plotCompletedAtMs = React.useMemo(() => {
		const raw = meetingSigners?.plotCompletedAt ?? project?.plotCompletedAt
		if (!raw) return null
		const ms = new Date(raw).getTime()
		return Number.isNaN(ms) ? null : ms
	}, [meetingSigners?.plotCompletedAt, project?.plotCompletedAt])
	const enpSignedDuringSession =
		sessionStartedAtMs !== null &&
		enpSignedAtMs !== null &&
		!Number.isNaN(enpSignedAtMs) &&
		enpSignedAtMs >= sessionStartedAtMs
	const enpSignedAfterPlot =
		plotCompletedAtMs !== null &&
		enpSignedAtMs !== null &&
		!Number.isNaN(enpSignedAtMs) &&
		enpSignedAtMs >= plotCompletedAtMs
	const enpSignedValidForPresignedSeal =
		meetingNotary?.status === "signed" &&
		(plotCompletedAtMs !== null ? enpSignedAfterPlot : enpSignedDuringSession)

	const meetingWitnesses = React.useMemo(
		() => meetingSigners?.signers.filter(s => s.role === "witness") ?? [],
		[meetingSigners?.signers]
	)
	const meetingAdditionalEnps = React.useMemo(
		() =>
			meetingSigners?.signers.filter(
				s =>
					s.role === "notary" &&
					(s.email?.trim().toLowerCase() ?? "") !== sessionEnp.email.trim().toLowerCase()
			) ?? [],
		[meetingSigners?.signers, sessionEnp.email]
	)

	const slotSignedByIndex = React.useMemo(() => {
		if (!displaySignerSlots.length) return []
		const principalSignedFlags = meetingPrincipals.map(s => s.status === "signed")
		const witnessSignedFlags = meetingWitnesses.map(s => s.status === "signed")
		const enpSignedFlag = meetingNotary?.status === "signed"
		const additionalEnpSigned = meetingAdditionalEnps.map(s => s.status === "signed")
		let principalOcc = 0
		let witnessOcc = 0
		let enpOcc = 0
		return displaySignerSlots.map(slot => {
			if (slot.role === "principal") {
				const signed = principalSignedFlags[principalOcc] ?? false
				principalOcc++
				return signed
			}
			if (slot.role === "witness") {
				const signed = witnessSignedFlags[witnessOcc] ?? false
				witnessOcc++
				return signed
			}
			if (enpOcc === 0) {
				enpOcc++
				return Boolean(enpSignedFlag)
			}
			const signed = additionalEnpSigned[enpOcc - 1] ?? false
			enpOcc++
			return signed
		})
	}, [
		displaySignerSlots,
		meetingAdditionalEnps,
		meetingNotary?.status,
		meetingPrincipals,
		meetingWitnesses,
	])

	React.useEffect(() => {
		if (quoteSignersDirty) return

		const slots = quoteEditableSignerSlots(sessionSignerRoles)
		const snapshot = quoteSignersSnapshotRef.current
		const fromProjectWitnesses = witnessesFromProject(project)
		const fromProjectAdditionalPrincipals = signatoryPayloadsFromProject(project, "principal", {
			skipFirst: true,
		})
		const fromProjectAdditionalEnps = signatoryPayloadsFromProject(project, "notary", {
			excludeEmail: sessionEnp.email,
		})
		const fromMeetingAdditionalPrincipals = meetingPrincipals.slice(1).map(payloadFromMeetingSigner)
		const fromMeetingWitnesses = meetingWitnesses.map(payloadFromMeetingSigner)
		const fromMeetingAdditionalEnps = meetingAdditionalEnps.map(payloadFromMeetingSigner)
		// Before the IEN appointment is prepared, meeting signers do not exist yet.
		// Hydrate the ENP's confirmation form from the identities already captured in
		// the accepted quote instead of asking the ENP to enter them again.
		const fromQuoteAdditionalPrincipals = reviewParties
			.filter(party => party.partyIndex > 0 && party.role !== "witness")
			.map(party => {
				const names = splitIenReviewPartyName(party)
				return {
					email: resolveIenReviewPartyEmail(party),
					firstName: names.firstName,
					lastName: names.lastName,
				}
			})
		const fromQuoteWitnesses = reviewParties
			.filter(party => party.partyIndex > 0 && party.role === "witness")
			.map(party => {
				const names = splitIenReviewPartyName(party)
				return {
					email: resolveIenReviewPartyEmail(party),
					firstName: names.firstName,
					lastName: names.lastName,
				}
			})
		const fromFinalizeWitnesses =
			finalizeResult?.witnessSignerStatuses?.map(payloadFromFinalizeWitnessStatus) ?? []

		const nextWitnesses = pickQuoteSignerPayloads(
			fromProjectWitnesses,
			fromMeetingWitnesses.length > 0
				? fromMeetingWitnesses
				: fromFinalizeWitnesses.length > 0
					? fromFinalizeWitnesses
					: fromQuoteWitnesses,
			snapshot?.witnesses,
			slots.witnessCount
		)
		const nextAdditionalPrincipals = pickQuoteSignerPayloads(
			fromProjectAdditionalPrincipals,
			fromMeetingAdditionalPrincipals.length > 0
				? fromMeetingAdditionalPrincipals
				: fromQuoteAdditionalPrincipals,
			snapshot?.additionalPrincipals,
			slots.additionalPrincipalCount
		)
		const nextAdditionalEnps = pickQuoteSignerPayloads(
			fromProjectAdditionalEnps,
			fromMeetingAdditionalEnps,
			snapshot?.additionalEnps,
			slots.additionalEnpCount
		)

		const nextState: QuoteSignerFormState = {
			additionalPrincipals: nextAdditionalPrincipals,
			additionalEnps: nextAdditionalEnps,
			witnesses: nextWitnesses,
		}

		const hasHydratedData =
			quoteSignerPayloadsHaveData(nextState.witnesses) ||
			quoteSignerPayloadsHaveData(nextState.additionalPrincipals) ||
			quoteSignerPayloadsHaveData(nextState.additionalEnps)

		if (hasHydratedData || quoteSignersPersisted || linksSent) {
			quoteSignersSnapshotRef.current = nextState
		}

		setWitnesses(nextState.witnesses)
		setAdditionalPrincipals(nextState.additionalPrincipals)
		setAdditionalEnps(nextState.additionalEnps)

		if (hasHydratedData || quoteSignersPersisted || linksSent) {
			setQuoteSignersPersisted(true)
			if (
				!quoteSignersDirty &&
				(linksSent || (hasHydratedData && !quoteSignersDidInitialCollapseRef.current))
			) {
				setQuoteSignersExpanded(false)
				quoteSignersDidInitialCollapseRef.current = true
			}
		}
	}, [
		finalizeResult?.witnessSignerStatuses,
		linksSent,
		meetingAdditionalEnps,
		meetingPrincipals,
		meetingWitnesses,
		reviewParties,
		project,
		quoteSignersDirty,
		quoteSignersPersisted,
		sessionEnp.email,
		sessionSignerRoles,
	])

	const witnessStatusesFromFinalize = finalizeResult?.witnessSignerStatuses ?? []
	const enpSigned = resolveIenDocumentEnpSigned({
		isPreSigned: Boolean(isPreSigned),
		localEnpSigned: enpSignCompletion.localEnpSigned,
		projectSigningComplete: project?.signingComplete,
		meetingCompleted: meetingSigners?.completed,
		presignedUsesDoconchainSeal: presignedUsesEnpSeal,
		enpSignedValidForPresignedSeal,
		projectNotarySignedAt: project?.signatories?.find(s => s.role === "notary")?.signedAt,
		meetingNotarySignedAt: meetingNotary?.signedAt,
		meetingNotaryStatus: meetingNotary?.status,
	})
	const { principalSigned, witnessesSigned, partiesDocumentComplete } =
		resolveIenDocumentPartySigningStatus({
			projectSignatories: project?.signatories,
			meetingSigners: meetingSigners?.signers,
			witnessStatusesFromFinalize,
			quoteWitnessCount: quoteSlots.witnessCount,
		})
	const hasWitnesses =
		meetingWitnesses.length > 0 ||
		witnessStatusesFromFinalize.length > 0 ||
		witnessesFromProject(project).length > 0 ||
		quoteSlots.witnessCount > 0
	const effectiveLinksSent = resolveEffectiveIenDocumentLinksSent({
		isPreSigned: Boolean(isPreSigned),
		appointmentPrepared,
		inviteLinksSent,
		meetingSigners: meetingSigners?.signers,
	})
	const partyAttestationsQ = useListAppointmentIenAttestationsQuery(
		appointmentId ?? null,
		documentFileId ?? null,
		{
			// Live docs too: the ENP's "once per session" certification copy depends on it.
			enabled: Boolean(
				(isPreSigned && effectiveLinksSent && !enpSigned) ||
				(!isPreSigned && !enpSigned && appointmentId && documentFileId)
			),
		}
	)
	const partyAttestationsData = partyAttestationsQ.data as ListIenAttestationsResponse | undefined
	const partyAttestations = partyAttestationsData?.partyAttestations ?? []
	const partyAttestationsComplete = partyAttestationsData?.partyAttestationsComplete === true
	const { refetch: refetchPartyAttestations } = partyAttestationsQ
	// The server emits a signing update when the last pre-signed party attests: re-read the
	// attestations at once instead of waiting for the 5 s poll below.
	const refetchPartyAttestationsNow = React.useCallback(() => {
		void refetchPartyAttestations()
	}, [refetchPartyAttestations])
	useMeetingSigningUpdatedSync(appointmentId ?? undefined, documentFileId ?? undefined, {
		enabled: Boolean(
			isPreSigned && effectiveLinksSent && !enpSigned && appointmentId && documentFileId
		),
		onUpdated: refetchPartyAttestationsNow,
	})
	React.useEffect(() => {
		if (!isPreSigned || !effectiveLinksSent || enpSigned || partyAttestationsComplete) return
		const timer = window.setInterval(() => void refetchPartyAttestations(), 5000)
		return () => window.clearInterval(timer)
	}, [
		effectiveLinksSent,
		enpSigned,
		isPreSigned,
		partyAttestationsComplete,
		refetchPartyAttestations,
	])
	/**
	 * Live: ENP seals once parties finished this document — ENB is independent.
	 * Pre-signed: ENP seals once required (to-sign) parties have attested, and any
	 * mixed to-sign parties have also finished signing the document. Pure viewers
	 * are already marked signed, so partiesDocumentComplete is true for those docs.
	 */
	const enpReadyToSign = isPreSigned
		? effectiveLinksSent && partyAttestationsComplete && partiesDocumentComplete && !enpSigned
		: effectiveLinksSent && partiesDocumentComplete && !enpSigned
	/**
	 * Live (not pre-signed): once the ENP seals, the document is complete — parties already
	 * signed before ENP could open the seal step. Do not wait on ENB for completion.
	 */
	const signingComplete = isPreSigned ? enpSigned : partiesDocumentComplete && enpSigned
	const enbSigningStatus = enbSigningData?.status
	const enbSigningActive = enbSigningStatus === "active"
	const enbSigningComplete = enbSigningStatus === "completed"
	/**
	 * Live: witnesses stay editable until the principal finishes signing.
	 * Pre-signed: editable until ENP seals or ENB signing opens (parties then use Messages).
	 */
	const signersLocked = isPreSigned
		? Boolean(enpSigned || enbSigningActive || enbSigningComplete)
		: Boolean(
				principalSigned || signingComplete || enpSigned || (ienSinglePlot && effectiveLinksSent)
			)
	const quoteSignersSaveDisabled =
		signersLocked ||
		setQuoteSignersMutation.isPending ||
		!quoteSignersMatchQuoteCounts(
			{ additionalPrincipals, additionalEnps, witnesses },
			sessionSignerRoles
		) ||
		(!quoteSignersDirty &&
			quoteSignersCompleteForQuote &&
			(quoteSignersReadyForPlot || quoteSignersPersisted))
	const canAccessNotarized = isPreSigned ? enpSigned : signingComplete
	const documentSigningComplete = signingComplete
	const documentSteps = resolveIenDocumentSteps({
		enpOnly: isCtcCopy,
		isPreSigned: Boolean(isPreSigned),
		signersReady: !quoteSignersDirty && !quoteSignersBlockPlot && !reviewSignersBlockPlot,
		plotDone,
		linksSent: effectiveLinksSent,
		partiesDone: isPreSigned
			? partyAttestationsComplete && partiesDocumentComplete
			: partiesDocumentComplete,
		enpSigned,
	})
	const activeStage = isCtcCopy
		? ("enp" as const)
		: (selectedStage ?? documentSteps.steps[documentSteps.currentIndex]?.key ?? ("enp" as const))
	const activeStepIndex = Math.max(
		0,
		documentSteps.steps.findIndex(step => step.key === activeStage)
	)
	const activeStep = documentSteps.steps[activeStepIndex]
	const activeStepDescription = {
		witnesses: appointmentId
			? "Review the signers and adjust pending signing times here, even for urgent sessions."
			: "Confirm the parties and schedules before continuing.",
		plot: "Place each signer’s fields in the right spot on the document.",
		parties: isPreSigned
			? "Set the signing location so parties can verify presence and attest."
			: "Choose the signing location, then share a link with each party.",
		enp: isCtcCopy
			? "Sign and seal as the ENP. Your signature and seal go on the Certification of True Copy page only; the copied pages stay unchanged."
			: "Review the document and sign it as the ENP.",
	}[activeStage]
	const showEnpLocationAnchor =
		Boolean(appointmentId && documentFileId && !enpSigned) &&
		(activeStage === "parties" || activeStage === "enp")
	/**
	 * Once the ENP has sealed, the location/attestation card unmounts (`!enpSigned`).
	 * Treat the gate as satisfied so Step 3 does not keep a dead "Confirm location" CTA
	 * that opens a dialog which is no longer rendered.
	 */
	const enpLocationGateReady = enpAnchorReady || enpSigned

	React.useEffect(() => {
		if (!enpSigned) return
		setEnpAnchorReady(true)
	}, [enpSigned])

	React.useEffect(() => {
		if (!selectedStage) return
		if (documentSteps.steps.find(step => step.key === selectedStage)?.state !== "locked") return
		setSelectedStage(null)
	}, [documentSteps.steps, selectedStage])
	// The moment the last attestation (or live signature) lands, leave Parties sign for the seal.
	const enpReadyToSignRef = React.useRef(enpReadyToSign)
	React.useEffect(() => {
		const becameReady = enpReadyToSign && !enpReadyToSignRef.current
		enpReadyToSignRef.current = enpReadyToSign
		if (!becameReady || isCtcCopy) return
		setSelectedStage(current =>
			ienStageAfterPartiesDone({ selectedStage: current, enpReadyToSign, enpSigned })
		)
	}, [enpReadyToSign, enpSigned, isCtcCopy])
	const headlinePhase = resolveIenDocumentHeadlinePhase({
		plotDone,
		clientDone: isPreSigned
			? partyAttestationsComplete && partiesDocumentComplete
			: partiesDocumentComplete,
		enpSigned,
	})

	const onDocumentCompleteChangeRef = React.useRef(onDocumentCompleteChange)
	onDocumentCompleteChangeRef.current = onDocumentCompleteChange
	const onSessionPhaseChangeRef = React.useRef(onSessionPhaseChange)
	onSessionPhaseChangeRef.current = onSessionPhaseChange
	const lastReportedCompleteRef = React.useRef<boolean | null>(null)
	const lastReportedPhaseRef = React.useRef<IenSessionHeadlinePhase | null>(null)

	React.useEffect(() => {
		if (lastReportedCompleteRef.current === documentSigningComplete) return
		lastReportedCompleteRef.current = documentSigningComplete
		onDocumentCompleteChangeRef.current?.(projectId, documentSigningComplete, {
			appointmentId: appointmentId ?? null,
			documentFileId: documentFileId ?? null,
		})
	}, [appointmentId, documentFileId, documentSigningComplete, projectId])

	React.useEffect(() => {
		if (lastReportedPhaseRef.current === headlinePhase) return
		lastReportedPhaseRef.current = headlinePhase
		onSessionPhaseChangeRef.current?.(projectId, headlinePhase)
	}, [headlinePhase, projectId])

	React.useEffect(() => {
		if (!enpSignCompletion.localEnpSigned) return
		void projectQ.refetch()
		onStatusChange?.()
	}, [enpSignCompletion.localEnpSigned, onStatusChange, projectQ])

	React.useEffect(() => {
		if (!isPreSigned || !effectiveLinksSent) return
		if (!enpSignedValidForPresignedSeal && meetingSigners?.completed !== true) return
		void projectQ.refetch()
		onStatusChange?.()
	}, [
		effectiveLinksSent,
		enpSignedValidForPresignedSeal,
		isPreSigned,
		meetingSigners?.completed,
		onStatusChange,
		projectQ,
	])

	const principalSignUrl = React.useMemo(() => {
		if (appointmentId && documentFileId) {
			return (
				finalizeResult?.clientSignDocumentUrl ??
				buildIenPrincipalSignUrl(appointmentId, documentFileId)
			)
		}
		return finalizeResult?.signDocumentUrl ?? finalizeResult?.clientSignDocumentUrl ?? ""
	}, [appointmentId, documentFileId, finalizeResult])

	const enpSignUrl = React.useMemo(() => {
		if (appointmentId && documentFileId) {
			return (
				finalizeResult?.enpSignDocumentUrl ??
				buildIenRoleSignUrl(appointmentId, documentFileId, "enp")
			)
		}
		return finalizeResult?.enpSignDocumentUrl ?? ""
	}, [appointmentId, documentFileId, finalizeResult])

	const signerLinks = React.useMemo((): DocumentSignerLink[] => {
		if (isPreSigned) return []
		if (!effectiveLinksSent || !principalSignUrl) return []

		if (!appointmentId || !documentFileId) return []

		const links: DocumentSignerLink[] = [
			{
				key: "principal",
				role: "principal",
				name: principalLabel || documentPrincipal.email || "Principal",
				signUrl: principalSignUrl,
			},
		]

		for (const [index, extraPrincipal] of meetingPrincipals.slice(1).entries()) {
			links.push({
				key: `principal-${extraPrincipal.email || extraPrincipal.userId || index}`,
				role: "principal",
				name: extraPrincipal.displayName || extraPrincipal.email || `Client ${index + 2}`,
				signUrl: principalSignUrl,
			})
		}
		if (meetingPrincipals.length <= 1) {
			for (const [index, row] of signatoryPayloadsFromProject(project, "principal", {
				skipFirst: true,
			}).entries()) {
				const name = [row.firstName, row.lastName].filter(Boolean).join(" ").trim() || row.email
				links.push({
					key: `principal-${row.email || index}`,
					role: "principal",
					name: name || `Client ${index + 2}`,
					signUrl: principalSignUrl,
				})
			}
		}

		const additionalEnpRows = signatoryPayloadsFromProject(project, "notary", {
			excludeEmail: sessionEnp.email,
		})
		for (const [index, row] of additionalEnpRows.entries()) {
			const name = [row.firstName, row.lastName].filter(Boolean).join(" ").trim() || row.email
			links.push({
				key: `enp-${row.email || index}`,
				role: "enp",
				name,
				signUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "enp"),
			})
		}

		if (meetingWitnesses.length > 0) {
			for (const witness of meetingWitnesses) {
				links.push({
					key: `witness-${witness.email || witness.userId}`,
					role: "witness",
					name: witness.displayName || witness.email || "Witness",
					signUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "witness"),
				})
			}
			return links
		}

		const witnessStatuses = finalizeResult?.witnessSignerStatuses
		if (witnessStatuses?.length) {
			for (const witness of witnessStatuses) {
				links.push({
					key: `witness-${witness.email}`,
					role: "witness",
					name: witness.name || witness.email,
					signUrl:
						witness.signDocumentUrl ??
						buildIenRoleSignUrl(appointmentId, documentFileId, "witness"),
				})
			}
			return links
		}

		for (const witness of witnessesFromProject(project)) {
			const name = [witness.firstName, witness.lastName].filter(Boolean).join(" ").trim()
			links.push({
				key: `witness-${witness.email}`,
				role: "witness",
				name: name || witness.email,
				signUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "witness"),
			})
		}

		return links
	}, [
		appointmentId,
		documentFileId,
		effectiveLinksSent,
		finalizeResult,
		isPreSigned,
		meetingPrincipals,
		meetingWitnesses,
		documentPrincipal.email,
		principalLabel,
		principalSignUrl,
		project,
		sessionEnp.email,
	])
	const showLiveSigningPanel = shouldShowIenLiveSigningPanel({
		isPreSigned: Boolean(isPreSigned),
		effectiveLinksSent,
		signerLinksCount: signerLinks.length,
		enpReadyToSign,
		enpSigned,
	})

	const prevPrincipalSignedRef = React.useRef(principalSigned)
	React.useEffect(() => {
		if (isPreSigned || !effectiveLinksSent) return
		if (!principalSigned || prevPrincipalSignedRef.current) {
			prevPrincipalSignedRef.current = principalSigned
			return
		}
		prevPrincipalSignedRef.current = principalSigned
		void projectQ.refetch()
		void meetingSignersQ.refetch()
		const witnessCount = Math.max(
			meetingWitnesses.length,
			witnessesFromProject(project).length,
			finalizeResult?.witnessSignerStatuses?.length ?? 0
		)
		if (witnessCount > 0) {
			toast.success(
				`Principal signed. Witness signing links are ready — QR, copy link, email, and Messages.`
			)
		}
	}, [
		finalizeResult?.witnessSignerStatuses?.length,
		effectiveLinksSent,
		isPreSigned,
		meetingSignersQ,
		meetingWitnesses.length,
		principalSigned,
		project,
		projectQ,
	])

	const signerSignedAtByEmail = React.useMemo(() => {
		const map = new Map<string, string | null>()
		for (const s of project?.signatories ?? []) {
			map.set(s.email.toLowerCase(), s.signedAt ?? null)
		}
		for (const s of meetingSigners?.signers ?? []) {
			if (s.status !== "signed") continue
			const email = s.email.trim().toLowerCase()
			if (!email) continue
			map.set(email, s.signedAt ?? map.get(email) ?? new Date().toISOString())
		}
		return map
	}, [meetingSigners?.signers, project?.signatories])

	function isSignerLinkSigned(link: DocumentSignerLink): boolean {
		if (link.role === "principal") {
			const email = (principal.email || "").toLowerCase()
			if (email && signerSignedAtByEmail.get(email)) return true
			return meetingPrincipal?.status === "signed" || Boolean(meetingPrincipal?.signedAt)
		}

		const email = link.key.replace(/^witness-/, "").toLowerCase()
		if (email && signerSignedAtByEmail.get(email)) return true
		const meetingSigner =
			meetingSigners?.signers.find(
				s => s.role === "witness" && (s.email.trim().toLowerCase() === email || s.userId === email)
			) ??
			meetingSigners?.signers.find(
				s =>
					s.role === "witness" &&
					(s.displayName || "").trim().toLowerCase() === link.name.trim().toLowerCase()
			)
		return meetingSigner?.status === "signed" || Boolean(meetingSigner?.signedAt)
	}

	async function handleSaveQuoteSigners() {
		if (editableQuoteSignerCount === 0) return
		if (
			!quoteSignersMatchQuoteCounts(
				{ additionalPrincipals, additionalEnps, witnesses },
				sessionSignerRoles
			)
		) {
			toast.error("Complete every signer field from your quote (name and email).")
			return
		}
		if (!(await confirmReplotIfPlotted())) return

		try {
			const savedState: QuoteSignerFormState = {
				additionalPrincipals: normalizedWitnessPayloads(additionalPrincipals),
				additionalEnps: normalizedWitnessPayloads(additionalEnps),
				witnesses: normalizedWitnessPayloads(witnesses),
			}
			quoteSignersSnapshotRef.current = savedState
			await setQuoteSignersMutation.mutateAsync({
				id: projectId,
				additionalPrincipals: savedState.additionalPrincipals,
				additionalEnps: savedState.additionalEnps,
				witnesses: savedState.witnesses,
			})
			setQuoteSignersDirty(false)
			setQuoteSignersPersisted(true)
			setQuoteSignersExpanded(false)
			quoteSignersDidInitialCollapseRef.current = true
			void projectQ.refetch()
			onStatusChange?.()
			if (plotDone) {
				toast.success(
					ienSinglePlot
						? "Signers saved. If you changed who signs, plot their signature fields again."
						: "Signers saved. Re-open the plotter to place their signature fields."
				)
			} else {
				toast.success("Signers saved for this document.")
			}
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save signers for this document."))
		}
	}

	async function handleSaveReviewSigners(input: {
		additionalPrincipals: { firstName: string; lastName: string; email: string }[]
		additionalEnps: { firstName: string; lastName: string; email: string }[]
		witnesses: { firstName: string; lastName: string; email: string }[]
		presignedViewers: { firstName: string; lastName: string; email: string }[]
	}) {
		if (!(await confirmReplotIfPlotted())) return
		await setQuoteSignersMutation.mutateAsync({
			id: projectId,
			additionalPrincipals: input.additionalPrincipals,
			additionalEnps: input.additionalEnps,
			witnesses: input.witnesses,
			presignedViewers: input.presignedViewers,
		})
		setQuoteSignersPersisted(true)
		setQuoteSignersExpanded(false)
		quoteSignersDidInitialCollapseRef.current = true
		void projectQ.refetch()
		onStatusChange?.()
		toast.success(
			plotDone && ienSinglePlot
				? "Signers saved. If you changed who signs, plot their signature fields again."
				: plotDone
					? "Signers saved. Re-open the plotter so DocOnChain roles match this document."
					: "Signers saved. To-sign parties will plot as Signers, presigned parties as Viewers, and you sign last."
		)
	}

	async function handleUpdateSchedules() {
		if (!appointmentId || !schedulesDirty || !draftSignerSlots.length) return
		const sessionSignerSlots = draftSignerSlots.map(slot => ({
			...slot,
			scheduledAt: slot.scheduledAt.trim(),
		}))
		const normalizedSlots =
			nonEnpSessionSignerSlots(sessionSignerSlots).length > 0
				? syncEnpScheduledAtFromNonEnpSigners(sessionSignerSlots)
				: sessionSignerSlots
		if (normalizedSlots.some(slot => !slot.scheduledAt || !slot.role)) {
			toast.error("Each signer needs a valid schedule before updating.")
			return
		}
		try {
			await rescheduleSlotsMutation.mutateAsync({
				id: appointmentId,
				sessionSignerSlots: normalizedSlots,
			})
			setDraftSignerSlots(normalizedSlots)
			setSchedulesDirty(false)
			void appointmentQ.refetch()
			void meetingSignersQ.refetch()
			onStatusChange?.()
			toast.success("Signer schedules updated. Affected signers were notified in Messages.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not update signer schedules."))
		}
	}

	async function handleSendSignLink() {
		if (!plotDone) {
			toast.error(
				isPreSigned
					? "Plot notary fields before creating the session."
					: "Plot signature fields before sending signing links."
			)
			return
		}
		if (quoteSignersDirty) {
			toast.error("Save signers for this document before sending signing links.")
			return
		}
		if (reviewSignersBlockPlot) {
			toast.error("Add or confirm signers first, then create the signing session.")
			return
		}
		if (quoteSignersBlockPlot) {
			toast.error("Complete and save all quote signer slots before sending signing links.")
			return
		}
		if (effectiveLinksSent) {
			return
		}
		if (appointmentId && !enpLocationGateReady) {
			openEnpLocationDialog("setup")
			return
		}

		try {
			quoteSignersSnapshotRef.current = {
				additionalPrincipals: additionalPrincipals.map(s => ({ ...s })),
				additionalEnps: additionalEnps.map(s => ({ ...s })),
				witnesses: witnesses.map(s => ({ ...s })),
			}
			// First prepare the appointment for every signing mode. Pre-signed
			// attestation invites go out only on the later Send sign links action,
			// after the ENP has verified the signing location.
			const prepareOnly = !appointmentId
			const result = (await finalizeMeeting.mutateAsync({
				id: projectId,
				scheduledAt: buildScheduledAtIso(meeting.date, meeting.time),
				title: documentTitle.trim() || undefined,
				notarizationType,
				sessionMode: "in_person",
				notes: meeting.notes.trim() || undefined,
				prepareOnly,
			})) as unknown as FinalizeResult

			setFinalizeResult({
				appointmentId: result.appointmentId,
				documentFileId: result.documentFileId,
				signDocumentUrl: result.signDocumentUrl,
				clientSignDocumentUrl: result.clientSignDocumentUrl,
				enpSignDocumentUrl: result.enpSignDocumentUrl,
				witnessSignerStatuses: result.witnessSignerStatuses ?? [],
				signingLinksSent: result.signingLinksSent,
			})
			setQuoteSignersExpanded(false)
			quoteSignersDidInitialCollapseRef.current = true
			setQuoteSignersPersisted(true)
			void projectQ.refetch()
			onStatusChange?.()
			if (isPreSigned) {
				if (prepareOnly) {
					toast.success(
						`Session prepared for document ${documentIndex}. Confirm your signing location before sending attestation links.`
					)
				} else {
					toast.success(
						result.signingLinksSent
							? `Attestation links sent for document ${documentIndex}. You can sign and seal once everyone attests.`
							: `Session ready for document ${documentIndex}, but attestation links were not sent. Try Send sign links again.`
					)
				}
			} else if (!result.signingLinksSent) {
				toast.success(
					`Session prepared for document ${documentIndex}. Capture your ENP signing location before sending links.`
				)
			} else {
				const witnessCount = result.witnessSignerStatuses?.length ?? savedWitnessCount
				toast.success(
					witnessCount > 0
						? `Signing links sent to principal and witness(es) for document ${documentIndex} (email + Messages). Signers whose schedule has not opened yet stay locked until then.`
						: `Signing link sent for document ${documentIndex} (email + Messages).`
				)
			}
		} catch (e) {
			// This endpoint can partially succeed (appointment linked, links maybe sent) and still
			// throw. Refetch to learn what actually happened — but only report success when the
			// invite flag proves the links went out. On a multi-document session the appointment
			// always already exists, so "appointment present" alone must NOT read as success.
			try {
				const refreshed = await projectQ.refetch()
				const refreshedProject = refreshed.data as QuicksignProjectWithInviteState | undefined
				const appointmentId = refreshedProject?.appointmentId?.trim()
				const documentFileId = refreshedProject?.documentFileId?.trim()
				const linksActuallySent = Boolean(refreshedProject?.principalSigningInviteSentAt)
				if (appointmentId && documentFileId) {
					setFinalizeResult({
						appointmentId,
						documentFileId,
						signDocumentUrl: buildIenPrincipalSignUrl(appointmentId, documentFileId),
						clientSignDocumentUrl: buildIenPrincipalSignUrl(appointmentId, documentFileId),
						enpSignDocumentUrl: buildIenRoleSignUrl(appointmentId, documentFileId, "enp"),
						witnessSignerStatuses: [],
						signingLinksSent: linksActuallySent,
					})
					onStatusChange?.()
					if (linksActuallySent) {
						setQuoteSignersExpanded(false)
						quoteSignersDidInitialCollapseRef.current = true
						setQuoteSignersPersisted(true)
						toast.success(
							isPreSigned
								? `Session is ready for document ${documentIndex}.`
								: `Signing links are ready for document ${documentIndex}.`
						)
						return
					}
				}
			} catch {
				// ignore refetch errors; fall through to toast
			}

			const message = getOrpcMutationErrorMessage(e, "Could not send signing links.")
			const displayMessage =
				(e as { data?: { quicksign?: { code?: string } } })?.data?.quicksign?.code ===
				"SIGNER_NOT_REGISTERED"
					? `A signer email must match a registered ${brand.shortName} account (client or ENP).`
					: message
			toast.error(displayMessage)
		}
	}

	async function handleConfirmPlotDone() {
		if (quoteSignersDirty) {
			toast.error("Save signers before confirming plotting.")
			return false
		}
		if (reviewSignersBlockPlot) {
			toast.error("Add or confirm signers first, then plot signature fields.")
			return false
		}
		if (quoteSignersBlockPlot) {
			toast.error("Complete and save all quote signer slots before plotting.")
			return false
		}
		const ok = await plotting.handleConfirmPlotDone()
		if (ok) onStatusChange?.()
		return ok
	}

	async function handleInlinePlotDone() {
		const complete = await handleConfirmPlotDone()
		if (!complete) return
		placementFlushRef.current = null
		setQsignPlacementActive(false)
		setSelectedStage("parties")
		onStatusChange?.()
	}

	// RON-216: complete the (empty) plot once for a Certified True Copy so the pre-signed auto
	// session below prepares it; the ENP never plots a field on the copied pages.
	const ctcAutoPlotRef = React.useRef(false)
	React.useEffect(() => {
		if (!isCtcCopy || !project || plotDone || enpSigned || ctcAutoPlotRef.current) return
		ctcAutoPlotRef.current = true
		void handleConfirmPlotDone().then(ok => {
			if (!ok) ctcAutoPlotRef.current = false
		})
		// eslint-disable-next-line react-hooks/exhaustive-deps -- run once per CTC project load
	}, [isCtcCopy, project, plotDone, enpSigned])

	const refetchProject = projectQ.refetch
	const handleStageChange = React.useCallback(
		(stage: IenDocumentStage) => {
			// RON-216: a Certified True Copy has only the ENP seal step.
			if (isCtcCopy && stage !== "enp") return
			const finishNavigation = () => {
				placementFlushRef.current = null
				setQsignPlacementActive(false)
				setSelectedStage(stage)
				if (qsignPlacementActive) {
					void refetchProject()
					onStatusChange?.()
				}
			}
			const flush = placementFlushRef.current
			if (!qsignPlacementActive || !flush) {
				finishNavigation()
				return
			}
			void flush()
				.then(finishNavigation)
				.catch(() => toast.error("Could not save the fields before changing steps."))
		},
		[isCtcCopy, onStatusChange, qsignPlacementActive, refetchProject]
	)

	function openEnpLocationDialog(action: EnpLocationDialogAction = "setup") {
		setEnpLocationDialogAction(action)
		setEnpLocationDialogOpen(true)
	}

	async function handlePlotClick() {
		if (quoteSignersDirty) {
			toast.error("Save signers for this document before plotting.")
			return
		}
		if (reviewSignersBlockPlot) {
			toast.error("Add or confirm signers first, then plot signature fields.")
			return
		}
		if (quoteSignersBlockPlot) {
			toast.error("Complete and save all quote signer slots before plotting.")
			return
		}
		if (isQsignSigningProvider(project?.signingProvider)) {
			setQsignPlacementActive(true)
			return
		}

		const pendingTab = openDoconchainPendingTab()
		if (!pendingTab) {
			toast.error(
				"Could not open plotting. Allow pop-ups for this site, then try Plot Signature Fields again."
			)
			return
		}

		if (appointmentId && documentFileId) {
			clearEnpSignPending(appointmentId, documentFileId)
			enpSignCompletion.setSignConfirmOpen(false)
		}
		if (!project?.doconchainProjectUuid?.trim()) {
			try {
				await initiateSigning.mutateAsync(projectId)
				await projectQ.refetch()
			} catch (e) {
				closeDoconchainTab(pendingTab)
				const message = getOrpcMutationErrorMessage(
					e,
					"Could not prepare the signing project for this document. Use Initiate Signing Process first."
				)
				if (/roll number and NPN commission number/i.test(message)) {
					toast.info(message)
				} else {
					toast.error(message)
				}
				return
			}
		}
		await plotting.handlePlotClick(pendingTab)
	}

	function openEnpSign() {
		if (!enpLocationGateReady) {
			openEnpLocationDialog("setup")
			return
		}
		if (enpCeremonyQsign) {
			if (enpCeremony.status === "error") {
				retryEnpCeremony()
				toast.error("Could not load the session document. Trying again.")
				return
			}
			if (enpCeremony.status !== "ready") {
				toast.info("Loading the session document. Try again in a moment.")
				return
			}
			const href = buildIenQsignSigningHref({
				projectId,
				appointmentId,
				documentFileId: qsignSignDocumentId,
				documentTitle,
				scope: enpCeremony.scope,
			})
			const tab = openQsignWorkTab(
				href,
				`qsign-ien-sign-${qsignWorkSessionId}-${qsignSignDocumentId}`
			)
			if (!tab) {
				toast.error(QSIGN_WORK_POPUP_BLOCKED)
				// Phones hide the toast: "Open" retries from a tap.
				showPopupBlockedBanner(() => {
					const retryTab = openQsignWorkTab(
						href,
						`qsign-ien-sign-${qsignWorkSessionId}-${qsignSignDocumentId}`
					)
					if (!retryTab) return false
					trackQsignSignTab(retryTab)
				})
				return
			}
			trackQsignSignTab(tab)
			return
		}
		if (!enpSignUrl.trim()) {
			toast.error("Signing link is not ready yet. Try again in a moment.")
			return
		}
		enpSignCompletion.openEnpSigningTab(enpSignUrl)
	}

	const sendLoading =
		finalizeMeeting.isPending || setQuoteSignersMutation.isPending || initiateSigning.isPending
	const sendButtonLabel =
		isPreSigned && sendLoading
			? appointmentPrepared
				? "Sending sign links…"
				: "Preparing signing session…"
			: appointmentPrepared
				? "Send sign links"
				: "Prepare signing session"

	React.useEffect(() => {
		// Pre-signed: after plotting + location/attestation, create the session so the ENP can sign & seal.
		if (!isPreSigned) {
			presignedAutoSessionRef.current = false
			return
		}
		if (!plotDone || effectiveLinksSent || sendLoading) return
		if (appointmentId && !enpLocationGateReady) return
		if (presignedAutoSessionRef.current) return

		presignedAutoSessionRef.current = true
		void handleSendSignLink()
		// eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: we only auto-trigger on state edge
	}, [appointmentId, effectiveLinksSent, enpLocationGateReady, isPreSigned, plotDone, sendLoading])

	// /ien-session?appointmentId=…&documentFileId=…&action=enp-sign (ENP email / old ENP page):
	// scroll to and highlight the card, then select the ENP step when signing is ready. The ENP
	// opens the standalone signing tab from its button so the browser recognizes a user gesture.
	const [deepLink] = React.useState(readIenSessionDeepLink)
	const deepLinkTarget = isIenSessionDeepLinkTarget(deepLink, { appointmentId, documentFileId })
	const deepLinkCardRef = React.useRef<HTMLDivElement>(null)
	const deepLinkScrolledRef = React.useRef(false)
	const deepLinkStageSelectedRef = React.useRef(false)
	React.useEffect(() => {
		if (!deepLinkTarget || deepLinkScrolledRef.current) return
		deepLinkScrolledRef.current = true
		deepLinkCardRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" })
	}, [deepLinkTarget])
	const deepLinkEnpSignReady =
		isQsignSigningProvider(project?.signingProvider) &&
		(isPreSigned ? effectiveLinksSent : plotDone) &&
		(!isPreSigned || enpLocationGateReady) &&
		enpReadyToSign &&
		enpCeremony.status === "ready"
	React.useEffect(() => {
		if (!deepLinkTarget || deepLink?.action !== "enp-sign" || deepLinkStageSelectedRef.current)
			return
		if (enpSigned) {
			deepLinkStageSelectedRef.current = true
			clearIenSessionDeepLinkAction()
			return
		}
		if (!deepLinkEnpSignReady) return
		deepLinkStageSelectedRef.current = true
		clearIenSessionDeepLinkAction()
		handleStageChange("enp")
	}, [deepLink?.action, deepLinkEnpSignReady, deepLinkTarget, enpSigned, handleStageChange])

	const mobileFooter =
		isMobile && !hideMobileFooter
			? resolveIenMobileFooter({
					stage: activeStage,
					nextStepLocked: documentSteps.steps[activeStepIndex + 1]?.state === "locked",
					isPreSigned: Boolean(isPreSigned),
					needsSigners: useReviewAddSigners && !reviewSignersReadyForPlot,
					addSignersDisabled: signersLocked || plotDone || setQuoteSignersMutation.isPending,
					plotDone,
					placementActive: qsignPlacementActive,
					placeLabel: isQsignSigningProvider(project?.signingProvider)
						? "Place signature field"
						: "Plot signature fields",
					placeDisabled:
						!plotReady ||
						plotting.isPlottingPending ||
						sendLoading ||
						quoteSignersDirty ||
						quoteSignersBlockPlot ||
						reviewSignersBlockPlot,
					placeLoading: plotting.isPlottingPending,
					linksSent: effectiveLinksSent,
					locationRequired: Boolean(appointmentId) && !enpLocationGateReady,
					sendLabel: sendButtonLabel,
					sendDisabled:
						!plotDone ||
						sendLoading ||
						quoteSignersDirty ||
						quoteSignersBlockPlot ||
						reviewSignersBlockPlot ||
						(Boolean(appointmentId) && !enpLocationGateReady),
					sendLoading,
					partiesComplete: partiesDocumentComplete,
					enpSigned,
					enpReady: Boolean(
						enpReadyToSign && (isQsignSigningProvider(project?.signingProvider) || enpSignUrl)
					),
					signLabel: qsignSignTabOpen ? "Continue signing" : "Sign document",
					signDisabled: enpCeremonyLoading || enpCeremonyError,
				})
			: null
	// Mobile Parties sign: the preview moves into the bottom Documents sheet (peek in the footer).
	const mobilePreviewInSheet = isMobile && activeStage === "parties"
	// Mobile ENP seal: flat rows on the page; the document (then the notarized copy) lives in a
	// peeking sheet that carries the step's footer.
	const mobileSealSheet = isMobile && activeStage === "enp"
	// Mobile Witnesses: the document moves into a peeking Documents sheet that carries the footer.
	const mobileWitnessesSheet = isMobile && activeStage === "witnesses"
	// Mobile Witnesses (pre-signed review): a read-only roster; Add signers is the sticky footer.
	const mobileReviewRoster = mobileWitnessesSheet && useReviewAddSigners
	const witnessesSectionCollapsible = quoteSignersSectionCollapsible && !mobileReviewRoster
	const mobileNotarizedSheet = Boolean(
		mobileSealSheet && canAccessNotarized && appointmentId && documentFileId
	)
	const mobileSheetDocuments: IenMobileSheetDocument[] = (
		mobileDocuments?.length
			? mobileDocuments
			: [{ key: projectId, title: documentTitle, documentFileId }]
	).map(document =>
		document.key === projectId
			? { ...document, documentFileId: documentFileId ?? document.documentFileId }
			: document
	)
	// Mobile: the footer owns each step's actions, so the step panel shows only what is left.
	const mobileHidesStepPanel =
		isMobile &&
		(activeStage === "plot" ||
			(activeStage === "parties" &&
				!appointmentId &&
				!showLiveSigningPanel &&
				!(isPreSigned && effectiveLinksSent && !enpSigned && partyAttestations.length > 0)) ||
			(activeStage === "enp" &&
				!(enpReadyToSign && !enpSigned && enpCeremonyError) &&
				!(isPreSigned && enbSigningActive && !enbSigningComplete)))

	function handleMobileFooterAction(key: IenMobileFooterActionKey) {
		switch (key) {
			case "add-signers":
				setReviewSignersSheetOpen(true)
				return
			case "continue-to-plot":
				handleStageChange("plot")
				return
			case "place-field":
				void handlePlotClick()
				return
			case "continue-to-parties":
				handleStageChange("parties")
				return
			case "confirm-location":
				openEnpLocationDialog("setup")
				return
			case "send-links":
				void handleSendSignLink()
				return
			case "continue-to-enp":
				if (showEnpLocationAnchor) openEnpLocationDialog("continue-to-enp")
				else handleStageChange("enp")
				return
			case "sign-document":
				openEnpSign()
				return
		}
	}

	// Mobile, notarial book updated: the page shows the session status; each document is just
	// its notarized copy in a sheet (Download + View, password inside).
	if (isMobile && mobileCompleted && appointmentId && documentFileId) {
		return (
			<div className="min-w-0" data-testid="ien-review-document-card-completed">
				{mobileFooterPlacement === "fixed" ? (
					<div aria-hidden className={ienPeekSheetSpacerClass(true)} />
				) : null}
				<IenNotarizedDocumentSheet
					quicksignProjectId={projectId}
					appointmentId={appointmentId}
					documentFileId={documentFileId}
					documentTitle={documentTitle}
					principalLabel={principalLabel}
					isPreSigned={isPreSigned && !presignedUsesEnpSeal}
					documentPassword={project?.documentPassword ?? null}
					placement={mobileFooterPlacement}
					floatingAction={mobileFooterPlacement === "fixed" ? sessionChat.fab : undefined}
				/>
				{sessionChat.sheet}
			</div>
		)
	}

	return (
		<div className="min-w-0">
			{/* One always-mounted live region, so a branch that first renders while loading is announced. */}
			<span role="status" aria-live="polite" className="sr-only">
				{enpCeremonyLoading
					? "Loading the session document."
					: enpCeremonyError
						? "Could not load the session document."
						: ""}
			</span>
			<div
				ref={deepLinkCardRef}
				data-deep-link-target={deepLinkTarget || undefined}
				className={cn(
					"scroll-mt-4 space-y-4",
					deepLinkTarget && !signingComplete && "ring-primary/60 ring-2"
				)}
			>
				{isMobile ? (
					<div className="space-y-3">
						<IenSessionMobileStepProgress
							steps={documentSteps.steps}
							activeIndex={activeStepIndex}
							onSelectStage={handleStageChange}
						/>
						{mobileSealSheet || mobileWitnessesSheet ? null : (
							<p className="text-muted-foreground text-sm leading-snug">{activeStepDescription}</p>
						)}
					</div>
				) : (
					<div className="bg-background rounded-2xl border px-4 py-3">
						<IenSessionStepper {...documentSteps} onSelectedStageChange={handleStageChange} />
					</div>
				)}
				<div
					className={cn(
						"bg-background flex min-w-0 items-center gap-3 rounded-2xl border px-4 py-3",
						(mobileSealSheet || mobileWitnessesSheet) && "hidden"
					)}
				>
					<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold">
						{documentIndex}
					</div>
					<div className="min-w-0 flex-1 space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<p className="truncate text-sm font-medium" title={documentTitle}>
								{documentTitle}
							</p>
							<Badge variant="secondary" className="text-[0.625rem] font-normal">
								Document {documentIndex}
							</Badge>
						</div>
						<p className="text-muted-foreground truncate text-[0.6875rem]">
							Principal: {principalLabel || "—"}
							{documentPrincipal.email && documentPrincipal.email !== principalLabel
								? ` (${documentPrincipal.email})`
								: null}
						</p>
					</div>
					<div className="flex shrink-0 flex-wrap justify-end gap-1.5">
						{savedAdditionalPrincipalCount > 0 ? (
							<Badge variant="outline" className="text-[0.625rem] font-normal">
								{savedAdditionalPrincipalCount + 1} client
								{savedAdditionalPrincipalCount + 1 === 1 ? "" : "s"}
							</Badge>
						) : null}
						{savedWitnessCount > 0 ? (
							<Badge variant="outline" className="text-[0.625rem] font-normal">
								{savedWitnessCount} witness{savedWitnessCount === 1 ? "" : "es"}
							</Badge>
						) : null}
						{savedAdditionalEnpCount > 0 ? (
							<Badge variant="outline" className="text-[0.625rem] font-normal">
								{savedAdditionalEnpCount + 1} ENP{savedAdditionalEnpCount + 1 === 1 ? "" : "s"}
							</Badge>
						) : null}
						{plotDone && !signingComplete ? (
							<Badge variant="secondary" className="text-[0.625rem] font-normal">
								Plotted
							</Badge>
						) : null}
						{effectiveLinksSent && !enpSigned ? (
							<Badge className="gap-1 text-[0.625rem] font-normal">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								{isPreSigned ? "Session ready" : "Links sent"}
							</Badge>
						) : null}
						{signingComplete ? (
							<Badge className="gap-1 bg-emerald-600 text-[0.625rem] font-normal text-white hover:bg-emerald-600">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								Notarized
							</Badge>
						) : enpSigned ? (
							<Badge className="gap-1 text-[0.625rem] font-normal">
								<HugeiconsIcon icon={CheckmarkCircle02Icon} className="size-3" strokeWidth={2} />
								ENP signed
							</Badge>
						) : null}
					</div>
				</div>
				{mobileSealSheet ? (
					<IenEnpSealRows
						principalLabel={principalLabel}
						signUrl={!enpSigned && enpReadyToSign ? enpSignUrl : null}
						copyDisabled={!enpLocationGateReady}
						edstReviewRequestId={documentIndex === 1 ? edstReviewRequestId : null}
					/>
				) : null}
				<div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
					<div
						className={cn(
							"min-w-0",
							(mobilePreviewInSheet || mobileSealSheet || mobileWitnessesSheet) && "hidden"
						)}
					>
						{activeStage === "plot" &&
						qsignPlacementActive &&
						isQsignSigningProvider(project?.signingProvider) ? (
							<div className="h-[min(72vh,820px)] min-h-[28rem] overflow-hidden rounded-2xl border">
								<QsignFieldPlacement
									scope={{ kind: "quicksign", quicksignProjectId: projectId }}
									signers={placementSigners}
									documentName={documentTitle}
									fill
									className="h-full"
									doneLabel="Complete plotting"
									requireSignaturesToComplete
									onSaved={() => void projectQ.refetch()}
									onRegisterFlush={flush => {
										placementFlushRef.current = flush
									}}
									onDone={() => void handleInlinePlotDone()}
								/>
							</div>
						) : mobilePreviewInSheet || mobileSealSheet || mobileWitnessesSheet ? null : (
							<IenDocumentPreview
								documentFileId={documentFileId ?? project?.documentFileId}
								documentName={documentTitle}
								mobile={isMobile}
							/>
						)}
					</div>
					<div className={cn("min-w-0 space-y-4", isMobile && "order-first")}>
						<section
							className={cn(
								"bg-background overflow-hidden rounded-2xl border",
								mobileHidesStepPanel && "hidden"
							)}
						>
							<header
								className={cn("border-border space-y-1 border-b px-4 py-3.5", isMobile && "hidden")}
							>
								<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
									Step {activeStepIndex + 1} of {documentSteps.steps.length}
								</p>
								<h3 className="text-sm font-semibold">{activeStep?.label}</h3>
								<p className="text-muted-foreground text-xs leading-relaxed">
									{activeStepDescription}
								</p>
							</header>
							<div className="space-y-4 p-4">
								{activeStage === "parties" &&
								appointmentId &&
								(showEnpLocationAnchor || enpSigned) &&
								isMobile ? (
									<div
										data-testid="ien-mobile-location-row"
										className="flex items-center gap-2 border-b pb-4"
									>
										<p className="min-w-0 flex-1 text-sm leading-snug font-medium">
											Signing location and ENP attestation
										</p>
										<Badge
											variant={enpLocationGateReady ? "default" : "outline"}
											className="shrink-0 text-[0.6875rem] font-medium"
										>
											{enpLocationGateReady ? "Ready" : "Required"}
										</Badge>
										{showEnpLocationAnchor && enpLocationGateReady ? (
											<Button
												type="button"
												variant="link"
												size="sm"
												className="h-auto shrink-0 px-1"
												onClick={() => openEnpLocationDialog("setup")}
											>
												Review
											</Button>
										) : null}
									</div>
								) : activeStage === "parties" &&
								  appointmentId &&
								  (showEnpLocationAnchor || enpSigned) ? (
									<div className="space-y-2 border-b pb-4">
										<div className="flex items-start justify-between gap-3">
											<div className="space-y-1">
												<p className="text-xs font-medium">Signing location and ENP attestation</p>
												<p className="text-muted-foreground text-[0.6875rem] leading-snug">
													{enpLocationGateReady
														? "Your notarial certification and signing location are ready for this session."
														: "Confirm your notarial certification and signing location so parties can verify their presence."}
												</p>
											</div>
											<Badge
												variant={enpLocationGateReady ? "default" : "outline"}
												className="shrink-0 text-[0.625rem] font-normal"
											>
												{enpLocationGateReady ? "Ready" : "Required"}
											</Badge>
										</div>
										{showEnpLocationAnchor ? (
											<Button
												type="button"
												size="sm"
												variant="outline"
												className={cn("w-full", isMobile && !enpLocationGateReady && "hidden")}
												onClick={() => openEnpLocationDialog("setup")}
											>
												{enpLocationGateReady
													? "Review location and attestation"
													: "Confirm location and attestation"}
											</Button>
										) : null}
									</div>
								) : null}

								{activeStage === "witnesses" ? (
									<Collapsible
										id={tourAnchors.ienAddWitnesses}
										open={witnessesSectionCollapsible ? quoteSignersExpanded : true}
										onOpenChange={open => {
											if (witnessesSectionCollapsible) setQuoteSignersExpanded(open)
										}}
										className={cn(
											"space-y-3 border-b pb-4",
											mobileReviewRoster && "border-b-0 pb-0"
										)}
									>
										{witnessesSectionCollapsible ? (
											<CollapsibleTrigger className="group flex w-full items-start justify-between gap-2 text-left">
												<div className="min-w-0 space-y-1">
													<p className="text-xs font-medium">Signers for this document</p>
													<p className="text-muted-foreground text-[0.6875rem] leading-snug">
														{useReviewAddSigners
															? formatIenReviewPartySummary(reviewParties, savedReviewSignerCounts)
															: formatQuoteSignerRoleSummary(sessionSignerRoles)}{" "}
														{effectiveLinksSent
															? "Signing links sent — expand to review signers."
															: useReviewAddSigners && reviewSignersReadyForPlot
																? "Signers saved — expand to review or edit."
																: useReviewAddSigners
																	? "Add or confirm signers, then plot."
																	: "Signers saved — expand to review or edit."}
													</p>
													{savedSignersSummary ? (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															{savedSignersSummary}
														</p>
													) : null}
												</div>
												<HugeiconsIcon
													icon={ArrowDown01Icon}
													strokeWidth={2}
													className="text-muted-foreground mt-0.5 size-4 shrink-0 transition-transform duration-200 group-data-panel-open:rotate-180"
												/>
											</CollapsibleTrigger>
										) : (
											<p
												className={cn(
													"text-xs font-medium",
													mobileReviewRoster && "text-base font-semibold tracking-tight"
												)}
											>
												Signers for this document
											</p>
										)}
										<CollapsibleContent className="space-y-2">
											{!isPreSigned && ienSinglePlot && effectiveLinksSent ? (
												<p className="text-muted-foreground text-xs">
													Signers can&apos;t be changed after signing links are sent.
												</p>
											) : null}
											{useReviewAddSigners ? (
												<IenReviewAddSignersControl
													parties={reviewParties}
													party0Email={
														reviewParties.find(party => party.partyIndex === 0)?.email?.trim() ||
														documentPrincipal.email ||
														principal.email
													}
													enp={{
														userId: profileQ.data?.id ?? `qs-enp:${sessionEnp.email || "self"}`,
														email: sessionEnp.email,
														firstName: sessionEnp.firstName,
														lastName: sessionEnp.lastName,
														displayName:
															[sessionEnp.firstName, sessionEnp.lastName]
																.filter(Boolean)
																.join(" ") || sessionEnp.email,
													}}
													savedEmails={reviewSignerEmails}
													signersConfirmedAt={project?.signersConfirmedAt}
													disabled={signersLocked || plotDone}
													saving={setQuoteSignersMutation.isPending}
													onSave={handleSaveReviewSigners}
													open={reviewSignersSheetOpen}
													onOpenChange={setReviewSignersSheetOpen}
												/>
											) : null}
											{useReviewAddSigners ? null : (
												<IenQuoteSignerFields
													sessionSignerRoles={sessionSignerRoles}
													sessionEnp={sessionEnp}
													primaryPrincipal={principal}
													additionalPrincipals={additionalPrincipals}
													additionalEnps={additionalEnps}
													witnesses={witnesses}
													disabled={signersLocked || setQuoteSignersMutation.isPending}
													hideRoleSummary={quoteSignersSectionCollapsible}
													idPrefix={`ien-doc-${documentIndex}`}
													sessionSignerSlots={displaySignerSlots}
													schedulesEditable={schedulesEditable}
													allowAnyScheduleTime={Boolean(appointmentId)}
													slotSignedByIndex={slotSignedByIndex}
													onSessionSignerSlotsChange={next => {
														setDraftSignerSlots(next)
														setSchedulesDirty(true)
														setQuoteSignersExpanded(true)
													}}
													onAdditionalPrincipalsChange={next => {
														setAdditionalPrincipals(
															padSignersToCount(next, quoteSlots.additionalPrincipalCount)
														)
														setQuoteSignersDirty(true)
														setQuoteSignersPersisted(false)
														setQuoteSignersExpanded(true)
													}}
													onAdditionalEnpsChange={next => {
														setAdditionalEnps(
															padSignersToCount(next, quoteSlots.additionalEnpCount)
														)
														setQuoteSignersDirty(true)
														setQuoteSignersPersisted(false)
														setQuoteSignersExpanded(true)
													}}
													onWitnessesChange={next => {
														setWitnesses(padSignersToCount(next, quoteSlots.witnessCount))
														setQuoteSignersDirty(true)
														setQuoteSignersPersisted(false)
														setQuoteSignersExpanded(true)
													}}
												/>
											)}
											{!HIDE_SCHEDULE_TIMES && displaySignerSlots.length > 0 ? (
												<div className={cn("space-y-1.5", mobileReviewRoster && "pt-1")}>
													<Button
														type="button"
														size="sm"
														variant="outline"
														className={cn(
															"w-full sm:w-auto",
															mobileWitnessesSheet &&
																"h-11 rounded-xl text-sm font-semibold sm:w-full"
														)}
														disabled={
															!schedulesEditable ||
															!schedulesDirty ||
															rescheduleSlotsMutation.isPending ||
															draftSignerSlots.length === 0
														}
														onClick={() => void handleUpdateSchedules()}
													>
														{rescheduleSlotsMutation.isPending && <Spinner className="mr-2" />}
														Update schedules
													</Button>
													{mobileWitnessesSheet ? null : !appointmentId ? (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															Schedules were set on Send Quote. Prepare the session to reschedule
															signers.
														</p>
													) : schedulesDirty ? (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															Save to update signing windows. Signers who already received links get
															a Messages update.
														</p>
													) : (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															Pending signers can be rescheduled. Signed signers show “Signed —
															locked” and cannot be rescheduled.
														</p>
													)}
												</div>
											) : null}
											{!useReviewAddSigners && editableQuoteSignerCount > 0 ? (
												<>
													<Button
														type="button"
														size="sm"
														variant="outline"
														className="w-full sm:w-auto"
														disabled={quoteSignersSaveDisabled}
														onClick={() => void handleSaveQuoteSigners()}
													>
														{setQuoteSignersMutation.isPending && <Spinner className="mr-2" />}
														Save signers
													</Button>
													{quoteSignersDirty ? (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															{isPreSigned
																? "Save signers before sealing so they receive signing links in Messages."
																: "Save signers before plotting so their fields appear in the signature plotter."}
														</p>
													) : quoteSignersReadyForPlot || quoteSignersPersisted ? (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															Signers saved for this document.
														</p>
													) : !quoteSignersReadyForPlot ? (
														<p className="text-muted-foreground text-[0.6875rem] leading-snug">
															Complete all {editableQuoteSignerCount} editable signer slot
															{editableQuoteSignerCount === 1 ? "" : "s"} from your quote, then
															save.
														</p>
													) : null}
												</>
											) : null}
										</CollapsibleContent>
									</Collapsible>
								) : null}

								{activeStage === "plot" && !isMobile ? (
									<div className="space-y-3 border-b pb-4">
										<div>
											<p className="text-sm font-medium">Document fields</p>
											<p className="text-muted-foreground text-xs">
												{plotDone
													? "Signature fields are placed for this document."
													: "Place each signer’s signature field in the document preview."}
											</p>
										</div>
										{!plotDone ? (
											isQsignSigningProvider(project?.signingProvider) && qsignPlacementActive ? (
												<Button
													type="button"
													size="sm"
													variant="outline"
													className="w-full"
													onClick={() => handleStageChange("plot")}
												>
													Done
												</Button>
											) : (
												<Button
													type="button"
													size="sm"
													className="w-full"
													disabled={
														!plotReady ||
														plotting.isPlottingPending ||
														sendLoading ||
														quoteSignersDirty ||
														quoteSignersBlockPlot ||
														reviewSignersBlockPlot
													}
													onClick={() => void handlePlotClick()}
												>
													{plotting.isPlottingPending && <Spinner className="mr-2" />}
													{isQsignSigningProvider(project?.signingProvider)
														? "Place signature field"
														: "Plot signature fields"}
												</Button>
											)
										) : (
											<p className="text-muted-foreground text-xs">
												Fields are plotted for this document.
											</p>
										)}
									</div>
								) : null}

								{activeStage === "parties" && !effectiveLinksSent && !isMobile ? (
									<div className="space-y-3 border-b pb-4">
										<Button
											type="button"
											size="sm"
											variant="default"
											className="sm:flex-1"
											disabled={
												!plotDone ||
												sendLoading ||
												quoteSignersDirty ||
												quoteSignersBlockPlot ||
												reviewSignersBlockPlot ||
												(Boolean(appointmentId) && !enpLocationGateReady)
											}
											onClick={() => void handleSendSignLink()}
										>
											{sendLoading && <Spinner className="mr-2" />}
											{sendButtonLabel}
										</Button>
										{appointmentId && !enpLocationGateReady ? (
											<p className="text-muted-foreground text-[0.6875rem] leading-snug">
												Confirm signing location and ENP attestation above before sending links.
											</p>
										) : null}
									</div>
								) : null}

								{activeStage === "enp" ? (
									<div className="space-y-3 border-b pb-4">
										{enpSigned ? (
											isMobile ? null : (
												<p className="text-xs font-medium">
													This document has been signed and sealed.
												</p>
											)
										) : enpReadyToSign &&
										  (isQsignSigningProvider(project?.signingProvider) || enpSignUrl) ? (
											<>
												<div className={cn("space-y-1", isMobile && "hidden")}>
													<p className="text-sm font-medium">Ready to sign document</p>
													<p className="text-muted-foreground text-xs leading-relaxed">
														Review the document and sign it as the ENP to complete the session.
													</p>
												</div>
												<div className="flex flex-col gap-2 sm:flex-row">
													<Button
														type="button"
														size="sm"
														className={cn("aria-disabled:opacity-50", isMobile && "hidden")}
														disabled={enpCeremonyLoading || enpCeremonyError}
														onClick={openEnpSign}
													>
														{qsignSignTabOpen ? "Continue signing" : "Sign document"}
													</Button>
													{enpSignUrl && !isMobile ? (
														<Button
															type="button"
															size="sm"
															variant="outline"
															disabled={!enpLocationGateReady}
															onClick={() => {
																navigator.clipboard
																	.writeText(enpSignUrl)
																	.then(() => toast.success("ENP signing link copied."))
																	.catch(() => toast.error("Could not copy the ENP signing link."))
															}}
														>
															Copy link
														</Button>
													) : null}
												</div>
												{enpCeremonyError ? (
													<EnpCeremonyRetry
														onRetry={retryEnpCeremony}
														pending={enpCeremonyRetrying}
													/>
												) : null}
											</>
										) : isMobile ? null : (
											<p className="text-muted-foreground text-xs">
												Complete party signing before sealing this document.
											</p>
										)}
									</div>
								) : null}

								{activeStage === "parties" &&
								isPreSigned &&
								effectiveLinksSent &&
								!enpSigned &&
								partyAttestations.length > 0 ? (
									<div className="space-y-3 border-b pb-4">
										<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
											Signer attestation
										</p>
										<p className="text-muted-foreground text-[0.6875rem] leading-snug">
											Each principal and witness received an attestation link by email and Messages.
											They confirm today&apos;s liveness and their location near your signing
											location, check the attestation, then click Done. Sign &amp; seal unlocks once
											everyone has attested.
										</p>
										{partyAttestations.map(party => (
											<div
												key={`${party.role}:${party.userId}`}
												className="border-border/60 flex items-center justify-between gap-2 border-b py-2.5 last:border-0"
											>
												<p className="text-xs font-medium">
													{party.role === "principal" ? "Principal" : "Witness"}: {party.name}
												</p>
												{party.attested ? (
													<Badge className="gap-1 text-[0.625rem] font-normal">
														<HugeiconsIcon
															icon={CheckmarkCircle02Icon}
															className="size-3"
															strokeWidth={2}
														/>
														Attested
													</Badge>
												) : (
													<Badge variant="outline" className="text-[0.625rem] font-normal">
														Waiting
													</Badge>
												)}
											</div>
										))}
									</div>
								) : null}

								{activeStage === "parties" && showLiveSigningPanel ? (
									<div className="space-y-3 border-b pb-4">
										<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
											Signing links for this document
										</p>
										{signerLinks.map(link => (
											<div key={link.key} className="space-y-1.5">
												{(() => {
													const signed = isSignerLinkSigned(link)
													const isWitness = link.role === "witness"
													const waitingOnPrincipal = isWitness && !principalSigned && !signed
													const showWitnessHandoff = isWitness && principalSigned && !signed

													if (isMobile) {
														if (
															isWitness &&
															!showWitnessHandoff &&
															!signed &&
															!waitingOnPrincipal
														) {
															return null
														}
														return (
															<IenMobilePartyLinkRow
																roleLabel={link.role === "principal" ? "Principal" : "Witness"}
																name={link.name}
																status={
																	signed ? "signed" : waitingOnPrincipal ? "locked" : "waiting"
																}
																signUrl={link.signUrl}
																qrLabel={`QR code for ${link.name} to sign the document`}
															/>
														)
													}

													if (signed) {
														return (
															<div className="border-border/60 flex items-center justify-between gap-2 border-b py-2.5 last:border-0">
																<p className="text-xs font-medium">
																	{link.role === "principal" ? "Principal" : "Witness"}: {link.name}
																</p>
																<Badge className="gap-1 text-[0.625rem] font-normal">
																	<HugeiconsIcon
																		icon={CheckmarkCircle02Icon}
																		className="size-3"
																		strokeWidth={2}
																	/>
																	Signed
																</Badge>
															</div>
														)
													}

													if (waitingOnPrincipal) {
														return (
															<div className="border-l-2 border-dashed py-2 pl-3">
																<p className="text-xs font-medium">Witness: {link.name}</p>
																<p className="text-muted-foreground mt-1 text-[0.6875rem] leading-snug">
																	QR code, direct link, email, and Messages invite unlock after the
																	principal finishes signing.
																</p>
															</div>
														)
													}

													if (isWitness && !showWitnessHandoff) {
														return null
													}

													return (
														<>
															<p className="text-xs font-medium">
																{link.role === "principal" ? "Principal" : "Witness"}: {link.name}
															</p>
															<EnbPrincipalHandoffPanel
																signUrl={link.signUrl}
																principalLabel={link.name}
																qrLabel={`QR code for ${link.name} to sign the document`}
																showOpenButton={false}
															/>
														</>
													)
												})()}
											</div>
										))}
										{effectiveLinksSent && principalSigned && hasWitnesses && !witnessesSigned ? (
											<p className="text-muted-foreground text-[0.6875rem] leading-snug">
												Share the witness QR / link below (or from email &amp; Messages). Wait for
												witnesses to finish this document.
											</p>
										) : effectiveLinksSent && principalSigned && !partiesDocumentComplete ? (
											<p className="text-muted-foreground text-[0.6875rem] leading-snug">
												Waiting for all assigned parties to finish signing this document.
											</p>
										) : effectiveLinksSent && !isMobile ? (
											<p className="text-muted-foreground text-[0.6875rem] leading-snug">
												Party signing status updates here as each signer completes the document.
											</p>
										) : null}
										{!signingComplete && isMobile ? (
											<IenMobileHowSigningWorks>
												{effectiveLinksSent ? (
													<p className="text-muted-foreground text-xs leading-snug">
														Party signing status updates here as each signer completes the document.
													</p>
												) : null}
												<p className="text-muted-foreground text-xs leading-snug">
													Order: parties sign their assigned documents → you seal as ENP. Notarial
													book (ENB) confirmations run separately (any order once a party finished
													their documents). Witness document links unlock after the principal
													finishes every document.
												</p>
											</IenMobileHowSigningWorks>
										) : !signingComplete ? (
											<p className="text-muted-foreground text-[0.6875rem] leading-snug">
												Order: parties sign their assigned documents → you seal as ENP. Notarial
												book (ENB) confirmations run separately (any order once a party finished
												their documents). Witness document links unlock after the principal finishes
												every document.
											</p>
										) : null}
									</div>
								) : null}

								{activeStage === "enp" &&
								isPreSigned &&
								effectiveLinksSent &&
								enpSigned &&
								!isMobile ? (
									<div className="flex items-center justify-between gap-2 border-b pb-4">
										<p className="text-xs font-medium">ENP (notary): You</p>
										<Badge className="gap-1 text-[0.625rem] font-normal">
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												className="size-3"
												strokeWidth={2}
											/>
											Signed
										</Badge>
									</div>
								) : null}

								{activeStage === "enp" && isPreSigned && enbSigningActive && !enbSigningComplete ? (
									<div
										className="flex items-start gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5"
										role="status"
									>
										<HugeiconsIcon
											icon={Message01FreeIcons}
											className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-500"
											strokeWidth={2}
											aria-hidden
										/>
										<div className="min-w-0">
											<p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
												ENB signing sent
											</p>
											<p className="text-muted-foreground text-[0.6875rem] leading-snug">
												The principal{hasWitnesses ? " and witnesses" : ""} received the notarial
												book link by email and Messages to sign the notarial book.
											</p>
										</div>
									</div>
								) : null}

								{activeStage === "enp" &&
								canAccessNotarized &&
								appointmentId &&
								documentFileId &&
								!isMobile ? (
									<div className="space-y-2">
										<QuicksignNotarizedPdfActions
											quicksignProjectId={projectId}
											appointmentId={appointmentId}
											documentFileId={documentFileId}
											documentTitle={documentTitle}
											registrySynced={project?.registrySynced ?? false}
											registryActId={project?.registryActId ?? null}
											canAccessNotarized
											isPreSigned={isPreSigned && !presignedUsesEnpSeal}
											documentPassword={project?.documentPassword ?? null}
										/>
									</div>
								) : null}
								{isMobile ? null : activeStage === "witnesses" ? (
									<div className="space-y-2 pt-1">
										<Button
											type="button"
											className="w-full"
											disabled={documentSteps.steps[1]?.state === "locked"}
											onClick={() => handleStageChange("plot")}
										>
											Continue to plot fields <span aria-hidden>›</span>
										</Button>
										<p className="text-muted-foreground text-center text-[0.625rem]">
											You can review previous steps at any time.
										</p>
									</div>
								) : activeStage === "plot" ? (
									<div className="space-y-2 pt-1">
										<Button
											type="button"
											className="w-full"
											disabled={!plotDone || documentSteps.steps[2]?.state === "locked"}
											onClick={() => handleStageChange("parties")}
										>
											Continue to parties sign <span aria-hidden>›</span>
										</Button>
										<p className="text-muted-foreground text-center text-[0.625rem]">
											{plotDone
												? "You can review previous steps at any time."
												: "Place a signature field first."}
										</p>
									</div>
								) : activeStage === "parties" && effectiveLinksSent ? (
									<div className="space-y-2 pt-1">
										{partiesDocumentComplete ? (
											<Button
												type="button"
												className="w-full"
												disabled={documentSteps.steps[3]?.state === "locked"}
												onClick={() =>
													showEnpLocationAnchor
														? openEnpLocationDialog("continue-to-enp")
														: handleStageChange("enp")
												}
											>
												Continue to ENP seal <span aria-hidden>›</span>
											</Button>
										) : (
											<div className="text-primary border-primary/20 bg-primary/5 rounded-lg border px-3 py-2 text-center text-xs font-medium">
												Signing links sent
											</div>
										)}
										<p className="text-muted-foreground text-center text-[0.625rem]">
											{documentSteps.steps[3]?.state === "locked"
												? isPreSigned
													? "The ENP seal unlocks after required parties attest and any live signatures are complete."
													: "The ENP seal unlocks after the parties finish signing."
												: "You can review previous steps at any time."}
										</p>
									</div>
								) : null}
								{activeStage === "enp" && !enpSigned && enpReadyToSign && !isMobile ? (
									<p className="text-muted-foreground text-center text-[0.625rem]">
										This action will be recorded in your session.
									</p>
								) : null}
								{activeStage !== "enp" || isMobile ? null : (
									<p className="text-muted-foreground text-center text-[0.625rem]">
										You can review previous steps at any time.
									</p>
								)}
							</div>
						</section>
						{activeStage === "enp" && documentIndex === 1 && edstReviewRequestId && !isMobile ? (
							<EdstDetailsCard
								source="documentReviewRequest"
								id={edstReviewRequestId}
								collapseWhenSaved
							/>
						) : null}
					</div>
				</div>
				{mobileNotarizedSheet && appointmentId && documentFileId ? (
					<>
						{mobileFooterPlacement === "fixed" ? (
							<div aria-hidden className={ienPeekSheetSpacerClass(true)} />
						) : null}
						<IenNotarizedDocumentSheet
							quicksignProjectId={projectId}
							appointmentId={appointmentId}
							documentFileId={documentFileId}
							documentTitle={documentTitle}
							principalLabel={principalLabel}
							isPreSigned={isPreSigned && !presignedUsesEnpSeal}
							documentPassword={project?.documentPassword ?? null}
							placement={mobileFooterPlacement}
							footer={hideMobileFooter ? (mobileSheetFooter ?? undefined) : undefined}
							floatingAction={mobileFooterPlacement === "fixed" ? sessionChat.fab : undefined}
						/>
					</>
				) : mobileSealSheet ? (
					<>
						{mobileFooterPlacement === "fixed" ? (
							<div aria-hidden className={ienPeekSheetSpacerClass(Boolean(mobileFooter))} />
						) : null}
						<IenSealDocumentsSheet
							documentTitle={documentTitle}
							principalLabel={principalLabel}
							documentFileId={documentFileId ?? project?.documentFileId ?? null}
							placement={mobileFooterPlacement}
							floatingAction={mobileFooterPlacement === "fixed" ? sessionChat.fab : undefined}
							chips={
								<IenSealDocumentChips
									documentIndex={documentIndex}
									plotted={plotDone && !signingComplete}
									linksSent={effectiveLinksSent && !enpSigned}
									linksLabel={isPreSigned ? "Session ready" : "Links sent"}
								/>
							}
							footer={
								mobileFooter ? (
									<IenSessionMobileFooter
										footer={mobileFooter}
										placement="inline"
										onAction={handleMobileFooterAction}
									/>
								) : undefined
							}
						/>
					</>
				) : mobileWitnessesSheet ? (
					<>
						{mobileFooterPlacement === "fixed" ? (
							<div aria-hidden className={ienPeekSheetSpacerClass(Boolean(mobileFooter))} />
						) : null}
						<IenSealDocumentsSheet
							documentTitle={documentTitle}
							principalLabel={principalLabel}
							documentFileId={documentFileId ?? project?.documentFileId ?? null}
							placement={mobileFooterPlacement}
							floatingAction={mobileFooterPlacement === "fixed" ? sessionChat.fab : undefined}
							chips={
								<IenSealDocumentChips
									documentIndex={documentIndex}
									plotted={plotDone && !signingComplete}
									linksSent={effectiveLinksSent && !enpSigned}
									linksLabel={isPreSigned ? "Session ready" : "Links sent"}
								/>
							}
							footer={
								mobileFooter ? (
									<IenSessionMobileFooter
										footer={mobileFooter}
										placement="inline"
										onAction={handleMobileFooterAction}
									/>
								) : undefined
							}
						/>
					</>
				) : hideMobileFooter && mobileSheetFooter && mobileFooterPlacement === "fixed" ? (
					<>
						<div aria-hidden className="h-[calc(7rem+max(1rem,env(safe-area-inset-bottom)))]" />
						<div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 fixed inset-x-0 bottom-0 z-40 border-t px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md">
							{mobileSheetFooter}
						</div>
					</>
				) : mobileFooter ? (
					<>
						{mobileFooterPlacement === "fixed" ? (
							<div
								aria-hidden
								className={ienMobileFooterSpacerClass(mobileFooter, mobilePreviewInSheet)}
							/>
						) : null}
						<IenSessionMobileFooter
							footer={mobileFooter}
							placement={mobileFooterPlacement}
							onAction={handleMobileFooterAction}
							peek={
								mobilePreviewInSheet ? (
									<IenMobileDocumentsSheet documents={mobileSheetDocuments} activeKey={projectId} />
								) : undefined
							}
						/>
					</>
				) : null}
			</div>

			{mobileSealSheet || mobileWitnessesSheet ? sessionChat.sheet : null}

			{(showEnpLocationAnchor || enpLocationDialogOpen) && appointmentId && documentFileId ? (
				<EnpLocationAnchorCard
					appointmentId={appointmentId}
					documentFileId={documentFileId}
					requireEnpAttestation
					notarizationType={notarizationType}
					signerCount={attestationSignerCount}
					returnPath={anchorReturnPath}
					enabled
					open={enpLocationDialogOpen}
					onOpenChange={open => {
						setEnpLocationDialogOpen(open)
						if (!open) setEnpLocationDialogAction("setup")
					}}
					continueToEnpSeal={enpLocationDialogAction === "continue-to-enp"}
					onContinueToEnpSeal={() => {
						setEnpLocationDialogOpen(false)
						setEnpLocationDialogAction("setup")
						handleStageChange("enp")
					}}
					onReady={setEnpAnchorReady}
				/>
			) : null}

			<SignConfirmDialog
				open={enpSignCompletion.signConfirmOpen}
				onOpenChange={enpSignCompletion.setSignConfirmOpen}
				documentName={documentTitle}
				isConfirming={enpSignCompletion.isConfirmingSign}
				onConfirm={() => void enpSignCompletion.handleConfirmSignDone()}
				onCancel={() => void enpSignCompletion.handleCancelSign()}
			/>

			<PlotConfirmDialog
				open={Boolean(plotting.plotConfirmOpen)}
				onOpenChange={open => {
					if (!open) plotting.setPlotConfirmOpen(false)
				}}
				documentName={documentTitle}
				isConfirming={plotting.isConfirmingPlot}
				onConfirm={() => void handleConfirmPlotDone()}
			/>

			<AlertDialog
				open={Boolean(replotPrompt)}
				onOpenChange={open => {
					if (!open) settleReplotPrompt(false)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Change signers?</AlertDialogTitle>
						<AlertDialogDescription>
							Signature fields are already plotted for {documentTitle}. If you add or remove a
							signer, the plotted fields are cleared and you will need to plot them again before
							sending signing links.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel onClick={() => settleReplotPrompt(false)}>Cancel</AlertDialogCancel>
						<AlertDialogAction variant="destructive" onClick={() => settleReplotPrompt(true)}>
							Save signers
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}

/** The ENP ceremony target could not load (appointment or profile query failed). */
function EnpCeremonyRetry({ onRetry, pending }: { onRetry: () => void; pending: boolean }) {
	return (
		<p className="text-xs text-red-700 dark:text-red-300">
			Could not load the session document.{" "}
			<Button
				type="button"
				variant="link"
				size="sm"
				className="h-auto p-0 text-xs"
				disabled={pending}
				aria-busy={pending || undefined}
				onClick={onRetry}
			>
				{pending ? "Retrying…" : "Retry"}
			</Button>
		</p>
	)
}
