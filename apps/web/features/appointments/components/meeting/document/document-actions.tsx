"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import {
	ArrowUp01Icon,
	Edit02Icon,
	Loading03Icon,
	MapsIcon,
	RefreshIcon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	NOTARY_NOT_PRESENT_MESSAGE,
	type IenAttestationRole,
	type ListMeetingDocumentSignerAssignmentsResult,
	type ListMeetingDocumentSignersResult,
	type SessionSignerSlot,
	type SignerAdmissionMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { showPopupBlockedBanner } from "@/core/lib/mobile-banner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import {
	useConfirmSigningFieldsMutation,
	useFieldPlacementStatusQuery,
} from "@/features/qsign-signing/api/field-placement.hooks"
import {
	canEditQsignFields,
	qsignFieldReviewMessage,
	qsignSigningOpenForSigners,
	type QsignPlotReturnTo,
} from "@/features/qsign-signing/lib/field-placement-access"
import {
	notifyQsignWorkDone,
	notifyQsignWorkOpened,
	openQsignWorkTab,
	QSIGN_WORK_POPUP_BLOCKED,
	qsignPlotHref,
	qsignSignHref,
	subscribeQsignWorkDone,
	watchQsignWorkTab,
	type QsignWorkTabKind,
} from "@/features/qsign-signing/lib/qsign-work-tab"
import { isQsignSigningProvider } from "@/features/qsign-signing/lib/signing-ui-data-source"

import {
	useListMeetingDocumentSignerAssignmentsQuery,
	useListMeetingDocumentSignersQuery,
	useMeetingSignerParticipantsQuery,
	useReorderMeetingDocumentSignersMutation,
	useRestartMeetingDocumentSigningMutation,
	useSetMeetingDocumentSignersMutation,
	useSessionNotaryPresence,
	useUpdateInSessionSignerAppearanceMutation,
} from "../../../api/meeting.hooks"
import {
	placedFieldsText,
	shouldShowAddSigners,
	shouldShowChangeSigningOrder,
	shouldShowEditSignatureFields,
	shouldShowPlotSignatureFields,
} from "./add-signers-visibility"
import { AssignedSignerList } from "./assigned-signer-list"
import { useRegisterDocumentSignTurn } from "./document-sign-turn"
import type { SignerAppearance, SignerParticipant, SignerRole } from "./meeting-signer-types"
import { buildMeetingDocumentSignerEntries, effectiveAddSignerCap } from "./presigned-party"
import { ReorderSigningOrderDialog } from "./reorder-signing-order-dialog"
import { SignerManagementModal } from "./signer-management-modal"
import { waitingForSignersText } from "./signing-turn"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

function assignmentAppearancesFromApi(
	assignments: {
		userId: string
		role: "notary" | "principal" | "witness"
		appearanceMode?: "in_person" | "remote" | null
	}[]
): Record<string, SignerAppearance> {
	const out: Record<string, SignerAppearance> = {}
	for (const a of assignments) {
		if (a.appearanceMode === "in_person" || a.appearanceMode === "remote") {
			out[a.userId] = a.appearanceMode
		}
	}
	return out
}

function assignmentRolesFromApi(
	assignments: { userId: string; role: "notary" | "principal" | "witness" }[]
): Record<string, SignerRole> {
	const out: Record<string, SignerRole> = {}
	for (const a of assignments) {
		if (a.role === "witness") out[a.userId] = "witness"
		else if (a.role === "principal") out[a.userId] = "principal"
	}
	return out
}

export const DocumentActions = React.memo(function DocumentActions({
	meetingId,
	documentId,
	hasDoconchainProject,
	participants,
	participantsLoaded: _participantsLoaded,
	isEnp,
	canManageSigning: canManageSigningProp,
	enpUserId,
	currentUserId,
	currentUserEmail,
	signingComplete = false,
	onSignClick,
	isLocallySigned,
	isSigningThisDocument,
	isSigningPending,
	onPlotClick,
	isPlottingThisDocument = false,
	isPlottingPending = false,
	isInPersonQuickSign = false,
	isPreSigned = false,
	presignedEnpDoconchain = false,
	treatAsQsign = false,
	sessionMode,
	clientUserId,
	clientAppearanceMode,
	expectedSessionSignerCount,
	documentExpectedSessionSignerCount,
	signerAdmissionMode,
	sessionSignerSlots,
	documentName,
	plotReturnTo = "meeting",
	pollNotaryPresence,
}: {
	meetingId: string
	documentId: string
	hasDoconchainProject: boolean
	participants: SignerParticipant[]
	participantsLoaded: boolean
	isEnp: boolean
	/** Add signers / plot fields. Defaults to `isEnp`. Secretaries pass true without signing as notary. */
	canManageSigning?: boolean
	enpUserId: string | undefined
	currentUserId: string | undefined
	currentUserEmail: string | undefined
	signingComplete?: boolean
	onSignClick: (email: string, documentId: string, role: IenAttestationRole) => void
	isLocallySigned: (documentId: string) => boolean
	isSigningThisDocument: boolean
	isSigningPending: boolean
	onPlotClick?: (documentId: string) => void
	isPlottingThisDocument?: boolean
	isPlottingPending?: boolean
	/** In-person (IEN) QuickSign: route signing through the acknowledge-before-sign page. */
	isInPersonQuickSign?: boolean
	/**
	 * Pre-signed upload without an ENP seal project: confirm signers only; skip live plot/sign.
	 * QSign pre-signed documents still get notary fields and the QSign seal via `presignedEnpDoconchain`.
	 */
	isPreSigned?: boolean
	/** Pre-signed with qsign (or legacy DocOnChain) project: ENP plots and signs the notarial seal. */
	presignedEnpDoconchain?: boolean
	/**
	 * Parent already knows this is an in-app qsign project (e.g. quicksignProjectId on the
	 * attachment) even when listMeetingDocumentSigners has not stamped signingProvider yet.
	 */
	treatAsQsign?: boolean
	sessionMode?: "remote" | "in_person" | "hybrid"
	clientUserId?: string
	clientAppearanceMode?: "in_person" | "remote" | null
	/** Session-level signer cap from the quote. */
	expectedSessionSignerCount?: number
	/** Per-document signer cap from the quote. */
	documentExpectedSessionSignerCount?: number
	signerAdmissionMode?: SignerAdmissionMode
	sessionSignerSlots?: SessionSignerSlot[]
	documentName?: string
	/** Where the qsign plot tab returns when it cannot close (the secretary page passes `secretary`). */
	plotReturnTo?: QsignPlotReturnTo
	/**
	 * Non-notary signers re-read notary presence while the ENP is absent. Defaults to !isEnp.
	 * The live session passes false: it runs one shared presence poll for all documents
	 * (useSharedNotaryPresencePoll).
	 */
	pollNotaryPresence?: boolean
}) {
	const canManageSigning = canManageSigningProp ?? isEnp
	// Appointment details / secretary prep keep Plot + Edit fields; Sign Document
	// is only for the live meeting (plotReturnTo defaults to "meeting").
	const allowSignDocument = plotReturnTo === "meeting"
	const router = useRouter()
	const queryClient = useQueryClient()
	const [isSignerModalOpen, setIsSignerModalOpen] = React.useState(false)
	const [isReorderOpen, setIsReorderOpen] = React.useState(false)
	const [qsignWorkTabOpen, setQsignWorkTabOpen] = React.useState(false)
	const refreshMeetingSigners = React.useCallback(() => {
		void queryClient.invalidateQueries({
			queryKey: api.session.listMeetingDocumentSigners.key({
				input: { meetingId, documentId },
			}),
		})
	}, [documentId, meetingId, queryClient])

	const refreshPlacementStatus = React.useCallback(() => {
		void queryClient.invalidateQueries({
			queryKey: api.qsignSigning.getFieldPlacementStatus.key({
				input: { kind: "meeting", appointmentId: meetingId, documentFileObjectId: documentId },
			}),
		})
	}, [documentId, meetingId, queryClient])

	React.useEffect(() => {
		return subscribeQsignWorkDone(meetingId, message => {
			if (message.documentId !== documentId) return
			setQsignWorkTabOpen(false)
			refreshMeetingSigners()
			refreshPlacementStatus()
		})
	}, [documentId, meetingId, refreshMeetingSigners, refreshPlacementStatus])

	React.useEffect(() => {
		if (!qsignWorkTabOpen) return
		const onFocus = () => refreshMeetingSigners()
		const onVisibility = () => {
			if (document.visibilityState === "visible") refreshMeetingSigners()
		}
		window.addEventListener("focus", onFocus)
		document.addEventListener("visibilitychange", onVisibility)
		return () => {
			window.removeEventListener("focus", onFocus)
			document.removeEventListener("visibilitychange", onVisibility)
		}
	}, [qsignWorkTabOpen, refreshMeetingSigners])

	const qsignWorkTabWatchStopRef = React.useRef<(() => void) | null>(null)

	React.useEffect(() => {
		return () => {
			qsignWorkTabWatchStopRef.current?.()
			qsignWorkTabWatchStopRef.current = null
		}
	}, [])

	const trackOpenedQsignWorkTab = React.useCallback(
		(tab: Window, kind: QsignWorkTabKind) => {
			qsignWorkTabWatchStopRef.current?.()
			notifyQsignWorkOpened({ meetingId, documentId, kind })
			setQsignWorkTabOpen(true)
			qsignWorkTabWatchStopRef.current = watchQsignWorkTab(tab, () => {
				qsignWorkTabWatchStopRef.current = null
				notifyQsignWorkDone({ meetingId, documentId, kind })
				setQsignWorkTabOpen(false)
			})
			tab.focus()
		},
		[documentId, meetingId]
	)

	const openQsignPlotTab = React.useCallback(() => {
		const href = qsignPlotHref({
			meetingId,
			documentId,
			documentName,
			returnTo: plotReturnTo,
		})
		const tab = openQsignWorkTab(href, `qsign-plot-${meetingId}-${documentId}`)
		if (!tab) {
			toast.error(QSIGN_WORK_POPUP_BLOCKED)
			// Phones hide the toast: "Open" retries from a tap.
			showPopupBlockedBanner(() => {
				const retryTab = openQsignWorkTab(href, `qsign-plot-${meetingId}-${documentId}`)
				if (!retryTab) return false
				trackOpenedQsignWorkTab(retryTab, "plot")
			})
			return
		}
		trackOpenedQsignWorkTab(tab, "plot")
	}, [documentId, documentName, meetingId, plotReturnTo, trackOpenedQsignWorkTab])

	const openQsignSignTab = React.useCallback(
		(role: "enp" | "principal" | "witness") => {
			const href = qsignSignHref({
				meetingId,
				documentId,
				role,
			})
			const tab = openQsignWorkTab(href, `qsign-sign-${meetingId}-${documentId}`)
			if (!tab) {
				toast.error(QSIGN_WORK_POPUP_BLOCKED)
				showPopupBlockedBanner(() => {
					const retryTab = openQsignWorkTab(href, `qsign-sign-${meetingId}-${documentId}`)
					if (!retryTab) return false
					trackOpenedQsignWorkTab(retryTab, "sign")
				})
				return
			}
			trackOpenedQsignWorkTab(tab, "sign")
		},
		[documentId, meetingId, trackOpenedQsignWorkTab]
	)

	const assignmentsQ = useListMeetingDocumentSignerAssignmentsQuery(meetingId, documentId)
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId, {
		// Parent meeting document card already polls; avoid duplicate DocOnChain sync.
		pollWhileSigning: false,
		// Other signers re-read presence so signing unlocks when the ENP joins.
		pollNotaryPresence: pollNotaryPresence ?? !isEnp,
	})
	const setSigners = useSetMeetingDocumentSignersMutation(meetingId, documentId)
	const updateInSessionAppearance = useUpdateInSessionSignerAppearanceMutation(meetingId)
	const reorderSigners = useReorderMeetingDocumentSignersMutation(meetingId, documentId)
	const restartSigning = useRestartMeetingDocumentSigningMutation(meetingId, documentId)
	// Per-document roster: pre-signed annotations, and the upload list that prefills Add Signers.
	const loadDocumentRoster = presignedEnpDoconchain || sessionMode !== "hybrid"
	const annotatedParticipantsQ = useMeetingSignerParticipantsQuery(
		loadDocumentRoster ? meetingId : undefined,
		loadDocumentRoster ? documentId : undefined
	)
	// Prefer the document-scoped roster so a requester-only uploader stays unselectable.
	// While that query loads, strip any booking-client row already marked requester-only on
	// the panel roster rather than flashing them as a live-signer checkbox.
	const participantsForAssignment = React.useMemo(() => {
		if (Array.isArray(annotatedParticipantsQ.data)) return annotatedParticipantsQ.data
		if (!loadDocumentRoster) return participants
		return participants.filter(p => !p.documentUploaderRequesterOnly)
	}, [annotatedParticipantsQ.data, loadDocumentRoster, participants])

	const assignments = assignmentsQ.data as ListMeetingDocumentSignerAssignmentsResult | undefined
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const signersStatusLoading = signersQ.isPending && signersResult === undefined
	const isQsignPlacement =
		isQsignSigningProvider(signersResult?.signingProvider) || treatAsQsign === true
	const placementScope = React.useMemo(
		() => ({
			kind: "meeting" as const,
			appointmentId: meetingId,
			documentFileObjectId: documentId,
		}),
		[documentId, meetingId]
	)
	const placementStatusQ = useFieldPlacementStatusQuery(placementScope, {
		enabled: isQsignPlacement,
	})
	const placementStatus = isQsignPlacement ? placementStatusQ.data : undefined
	const confirmFields = useConfirmSigningFieldsMutation(placementScope)
	const fieldsConfirmationRequired = Boolean(placementStatus?.confirmationRequired)
	// Hand-placed signer fields; the notary certificate slot is not counted by the server.
	const placedFieldCount = placementStatus?.fieldCount ?? 0

	// Fields saved from the plot tab (Save and close) leave plotCompletedAt null, so
	// refetch the placement status whenever this window regains focus.
	React.useEffect(() => {
		if (!isQsignPlacement) return
		const onFocus = () => refreshPlacementStatus()
		const onVisibility = () => {
			if (document.visibilityState === "visible") refreshPlacementStatus()
		}
		window.addEventListener("focus", onFocus)
		document.addEventListener("visibilitychange", onVisibility)
		return () => {
			window.removeEventListener("focus", onFocus)
			document.removeEventListener("visibilitychange", onVisibility)
		}
	}, [isQsignPlacement, refreshPlacementStatus])

	const signerUserIds = React.useMemo(() => {
		const rows = assignments?.signers ?? []
		return [...rows].sort((a, b) => a.signingOrder - b.signingOrder).map(s => s.userId)
	}, [assignments])

	const signerRoles = React.useMemo(
		() => assignmentRolesFromApi(assignments?.signers ?? []),
		[assignments]
	)
	const signerAppearances = React.useMemo(
		() => assignmentAppearancesFromApi(assignments?.signers ?? []),
		[assignments]
	)

	const rosterSigners = React.useMemo(() => {
		const rows = signersResult?.signers ?? []
		if (signersResult?.doconchainDeclined || !isLocallySigned(documentId) || !currentUserId) {
			return rows
		}
		return rows.map(s => (s.userId === currentUserId ? { ...s, status: "signed" as const } : s))
	}, [
		currentUserId,
		documentId,
		isLocallySigned,
		signersResult?.doconchainDeclined,
		signersResult?.signers,
	])
	const declined = signersResult?.doconchainDeclined === true
	const allRosterSigned =
		rosterSigners.length > 0 && rosterSigners.every(s => s.status === "signed")
	const allSignersDone =
		!declined &&
		(signingComplete ||
			(signersResult?.completed ?? false) ||
			(presignedEnpDoconchain && allRosterSigned))
	const plotCompleted = Boolean(signersResult?.plotCompletedAt)
	const signersConfirmed = Boolean(signersResult?.signersConfirmedAt)

	/** Prefer roster sequence (reconciled + Current badge) over assignments cache for turn order. */
	const turnOrderUserIds = React.useMemo(() => {
		if (rosterSigners.length > 0) {
			return [...rosterSigners].sort((a, b) => a.sequence - b.sequence).map(s => s.userId)
		}
		return signerUserIds
	}, [rosterSigners, signerUserIds])

	const currentUserIndex = React.useMemo(() => {
		if (!currentUserId) return -1
		return turnOrderUserIds.indexOf(currentUserId)
	}, [currentUserId, turnOrderUserIds])

	const isCurrentUserSigner = currentUserIndex >= 0

	const currentUserSigned = React.useMemo(() => {
		if (declined) return false
		if (isLocallySigned(documentId)) return true
		if (!currentUserId) return false
		const row = rosterSigners.find(s => s.userId === currentUserId)
		return row?.status === "signed"
	}, [currentUserId, declined, documentId, isLocallySigned, rosterSigners])

	// Same turn rule as the server: only signers with a lower signing order block you, so signers
	// who share an order take their turn together.
	const internalPreviousSignersHaveSigned = React.useMemo(() => {
		if (currentUserIndex < 0) return true
		const orderByUserId = new Map((assignments?.signers ?? []).map(s => [s.userId, s.signingOrder]))
		const myOrder = orderByUserId.get(currentUserId ?? "")
		if (myOrder === undefined) return true
		return signerUserIds
			.filter(id => (orderByUserId.get(id) ?? Number.POSITIVE_INFINITY) < myOrder)
			.every(id => rosterSigners.find(s => s.userId === id)?.status === "signed")
	}, [assignments, currentUserId, currentUserIndex, rosterSigners, signerUserIds])

	// Remote qsign meeting: signers other than the ENP wait until the ENP is connected.
	// The server refuses the same actions, so this only explains the disabled button.
	// Live session: the shared session-level presence (one poll) instead of this document's own
	// cached value; elsewhere the card's own signers list value.
	const notaryPresent = useSessionNotaryPresence(signersResult?.notaryPresent)
	const waitingForNotary = isQsignPlacement && !isEnp && notaryPresent === false

	const isUsersTurnToSign =
		isCurrentUserSigner &&
		!currentUserSigned &&
		internalPreviousSignersHaveSigned &&
		!allSignersDone

	const userNotInSignerList = Boolean(currentUserId) && !isCurrentUserSigner
	const hasNoSignersSelected = signerUserIds.length === 0

	/** "Waiting for Maria Santos to sign." Names the current signers other than the viewer. */
	const waitingOnText = React.useMemo(
		() => waitingForSignersText(rosterSigners, currentUserId),
		[currentUserId, rosterSigners]
	)

	const liveToSignCount = signersResult?.liveToSignCount ?? 0
	const pendingLiveSigners = rosterSigners.filter(s => s.role !== "notary" && s.status !== "signed")
	const mixedNeedsLiveSigners = presignedEnpDoconchain && liveToSignCount > 0

	// Mixed pre_signed: live to-sign parties and the ENP both get Sign on their turn.
	// Live qsign still waits for field confirmation before anyone but the plotter can sign.
	// Pre-session cards never offer Sign — join the session first.
	const showSignDocument =
		allowSignDocument &&
		!declined &&
		isUsersTurnToSign &&
		!allSignersDone &&
		hasDoconchainProject &&
		(presignedEnpDoconchain
			? plotCompleted
			: !isPreSigned &&
				signerUserIds.length > 0 &&
				qsignSigningOpenForSigners({
					plotCompleted,
					confirmationRequired: isQsignPlacement && fieldsConfirmationRequired,
				}))

	const showPlotFields = shouldShowPlotSignatureFields({
		declined,
		canManageSigning,
		hasDoconchainProject: hasDoconchainProject || isQsignPlacement,
		presignedEnpDoconchain,
		// Assignments only — do not treat an empty Add Signers save as ready via roster rows.
		signerUserIdsLength: signerUserIds.length,
		plotCompleted,
		allSignersDone,
		hasPlotHandler: Boolean(onPlotClick) || isQsignPlacement,
		mixedNeedsLiveSigners,
		pendingLiveSignersLength: pendingLiveSigners.length,
		// Require an explicit Add Signers save for qsign and DocOnChain alike.
		signersConfirmed,
		// Once qsign fields exist, Plot gives way to Edit signature fields.
		placedFieldCount: isQsignPlacement ? placedFieldCount : 0,
	})

	// Fields are immutable once the ENP sends them for signing.
	const showEditQsignFields = shouldShowEditSignatureFields({
		declined,
		isQsignPlacement,
		canManageSigning,
		plotCompleted,
		allSignersDone,
		showPlotFields,
		canEditFields: canEditQsignFields(placementStatus),
		placedFieldCount: isQsignPlacement ? placedFieldCount : 0,
	})
	const qsignFieldsPlaced = isQsignPlacement && placedFieldCount > 0
	const showConfirmFields =
		!declined && isQsignPlacement && isEnp && fieldsConfirmationRequired && !allSignersDone
	const fieldReviewMessage =
		isQsignPlacement && !allSignersDone
			? qsignFieldReviewMessage(
					placementStatus,
					isEnp ? "enp" : canManageSigning ? "secretary" : "signer"
				)
			: null

	const handleConfirmFields = React.useCallback(async () => {
		try {
			await confirmFields.mutateAsync()
			refreshMeetingSigners()
			toast.success("Signature fields confirmed. Signers can now sign in order.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not confirm the signature fields."))
		}
	}, [confirmFields, refreshMeetingSigners])

	const showRestartSigning = declined && canManageSigning && hasDoconchainProject

	const handleRestartSigning = React.useCallback(async () => {
		try {
			await restartSigning.mutateAsync()
			toast.success("Signing project restarted. Plot signature fields again to send new links.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not restart signing."))
		}
	}, [restartSigning])

	const handleSignersChange = React.useCallback(
		async (
			userIds: string[],
			roles: Record<string, SignerRole>,
			appearances: Record<string, SignerAppearance>
		) => {
			const orderedIds = enpUserId
				? [...userIds.filter(id => id !== enpUserId), enpUserId]
				: userIds
			const uniqueOrdered = [...new Set(orderedIds)]
			const signers = buildMeetingDocumentSignerEntries({
				userIds: uniqueOrdered,
				roles,
				appearances,
				enpUserId,
				participants: participantsForAssignment,
			})
			try {
				if (
					isEnp &&
					(sessionMode === "hybrid" || sessionMode === "in_person")
				) {
					for (const [userId, mode] of Object.entries(appearances)) {
						if (userId === enpUserId) continue
						const prior = signerAppearances[userId]
						if (prior === mode) continue
						await updateInSessionAppearance.mutateAsync({
							signerUserId: userId,
							appearanceMode: mode,
						})
					}
				}
				await setSigners.mutateAsync({ signers })
			} catch (e) {
				throw new Error(getOrpcMutationErrorMessage(e, "Could not save signers."))
			}
		},
		[
			enpUserId,
			isEnp,
			participantsForAssignment,
			sessionMode,
			setSigners,
			signerAppearances,
			updateInSessionAppearance,
		]
	)

	const showAddSigners = shouldShowAddSigners({
		canManageSigning,
		hasDoconchainProject: hasDoconchainProject || isQsignPlacement,
		plotCompleted,
		presignedEnpDoconchain,
		signerUserIdsLength: signerUserIds.length,
		signersConfirmed,
	})

	// Pending invites count toward showing the list: a document whose only
	// invited address was mistyped has no roster rows at all, and that is
	// precisely when the ENP needs to reach the correction control.
	const pendingInvites = signersResult?.unlinkedSigners ?? []
	const showAssignedList =
		(signerUserIds.length > 0 && rosterSigners.length > 0) || pendingInvites.length > 0
	const invitedGuestParticipants = React.useMemo(
		() => participantsForAssignment.filter(p => p.role === "guest_signer"),
		[participantsForAssignment]
	)

	const pendingNonNotaryCount = React.useMemo(
		() =>
			rosterSigners.filter(s => s.status !== "signed" && s.role !== "notary" && !s.isViewer).length,
		[rosterSigners]
	)

	const showChangeSigningOrder = shouldShowChangeSigningOrder({
		canManageSigning,
		hasDoconchainProject,
		signerUserIdsLength: signerUserIds.length,
		pendingNonNotaryCount,
		allSignersDone,
		declined,
		signerAdmissionMode,
	})

	const handleReorderSave = React.useCallback(
		async (pendingSignerUserIds: string[]) => {
			await reorderSigners.mutateAsync({ pendingSignerUserIds })
			toast.success("Signing order updated")
		},
		[reorderSigners]
	)

	const signLoading = isSigningThisDocument
	const plotLoading = isPlottingThisDocument

	const signDocumentDisabled = isQsignPlacement
		? signLoading || currentUserSigned || waitingForNotary
		: !isUsersTurnToSign || signLoading

	/** Sign Document: also run by the compact Sign tab / "Sign now" strip (see document-sign-turn). */
	function startSigning() {
		if (waitingForNotary) {
			toast.message(NOTARY_NOT_PRESENT_MESSAGE)
			return
		}
		const role: IenAttestationRole = isEnp
			? "enp"
			: currentUserId && signerRoles[currentUserId] === "witness"
				? "witness"
				: "principal"
		const ownAppearance = currentUserId ? signerAppearances[currentUserId] : undefined
		const useIenSign =
			isInPersonQuickSign || (sessionMode === "hybrid" && ownAppearance === "in_person")
		if (useIenSign) {
			router.push(
				`/appointments/${meetingId}/ien-sign?documentFileId=${encodeURIComponent(documentId)}&role=${role}` as Route
			)
			return
		}
		if (isQsignPlacement) {
			openQsignSignTab(role === "enp" ? "enp" : role)
			return
		}
		if (!currentUserEmail) return
		onSignClick(currentUserEmail, documentId, role)
	}

	// The compact Sign tab follows this exact button: shown and enabled means "your turn".
	useRegisterDocumentSignTurn(
		showSignDocument && !signDocumentDisabled,
		documentId,
		documentName,
		startSigning
	)

	const statusMessage = React.useMemo(() => {
		if (declined) {
			return "A recipient declined this document. It is not signed. Restart signing to create a new project, then plot fields again — new signing links are sent after plotting."
		}
		if (allSignersDone || signersStatusLoading) return null
		// Pre-session: after fields are placed, point ENP/secretary at the live session to sign.
		if (
			!allowSignDocument &&
			plotCompleted &&
			canManageSigning &&
			!allSignersDone &&
			hasDoconchainProject
		) {
			return "Fields are ready. Sign the notarial seal after you join the session."
		}
		if (presignedEnpDoconchain && !canManageSigning && !allSignersDone) {
			if (!plotCompleted) {
				return mixedNeedsLiveSigners
					? "Waiting for live signers and signature fields to be plotted."
					: "Waiting for signature fields to be plotted."
			}
			if (currentUserSigned) {
				return "You signed — waiting for the ENP to finish signing."
			}
			// Live Unsigned party on a mixed file — do not bury their turn behind ENP-only copy.
			if (isUsersTurnToSign) return "Your turn to sign."
			if (isCurrentUserSigner && !currentUserSigned) {
				return "Wait for earlier signers to finish."
			}
			return mixedNeedsLiveSigners
				? "Waiting for live signers, then the ENP, to finish signing."
				: "Waiting for the ENP to sign the notarial seal."
		}
		if (presignedEnpDoconchain && canManageSigning && !plotCompleted) {
			if (!signersConfirmed) {
				return "Add or confirm signers first, then plot signature fields."
			}
			if (mixedNeedsLiveSigners && pendingLiveSigners.length === 0) {
				return "Add the Unsigned principals/witnesses as signers first (already-signed parties are viewers automatically)."
			}
			if (qsignFieldsPlaced) return placedFieldsText(placedFieldCount)
			return mixedNeedsLiveSigners
				? "Plot signature fields for live signers and the notary. Pre-signed parties are viewers only."
				: "Plot notary signature fields on this pre-signed document."
		}
		if (presignedEnpDoconchain && isEnp && allRosterSigned && !signingComplete) {
			return "All signatures recorded — preparing the notarized document."
		}
		if (canManageSigning && signerUserIds.length > 0 && !plotCompleted) {
			return qsignFieldsPlaced
				? placedFieldsText(placedFieldCount)
				: "Plot signature fields before signers can sign."
		}
		if (!canManageSigning && signerUserIds.length > 0 && !plotCompleted) {
			return "Waiting for signature fields to be plotted."
		}
		if (userNotInSignerList && hasDoconchainProject && signerUserIds.length > 0) {
			return "Add yourself as a signer to sign this document."
		}
		if (isUsersTurnToSign && waitingForNotary) return NOTARY_NOT_PRESENT_MESSAGE
		if (isUsersTurnToSign) return "Your turn to sign."
		if (currentUserSigned && !(presignedEnpDoconchain && !isEnp)) {
			return waitingOnText ? `You signed. ${waitingOnText}` : "You signed — waiting on others."
		}
		if (isCurrentUserSigner && !internalPreviousSignersHaveSigned) {
			return waitingOnText ?? "Wait for earlier signers to finish."
		}
		if (hasNoSignersSelected && hasDoconchainProject && canManageSigning) {
			return "Add signers to begin signing."
		}
		if (signerUserIds.length > 0) {
			return waitingOnText ?? "Waiting for signers in order."
		}
		return null
	}, [
		allSignersDone,
		allRosterSigned,
		allowSignDocument,
		canManageSigning,
		currentUserSigned,
		declined,
		hasDoconchainProject,
		hasNoSignersSelected,
		internalPreviousSignersHaveSigned,
		isCurrentUserSigner,
		isEnp,
		isQsignPlacement,
		isUsersTurnToSign,
		plotCompleted,
		signersConfirmed,
		presignedEnpDoconchain,
		mixedNeedsLiveSigners,
		pendingLiveSigners.length,
		placedFieldCount,
		qsignFieldsPlaced,
		signingComplete,
		signerUserIds.length,
		signersStatusLoading,
		userNotInSignerList,
		waitingForNotary,
		waitingOnText,
	])

	const statusTone = React.useMemo(() => {
		if (declined) return "text-destructive"
		if (isUsersTurnToSign && waitingForNotary) return "text-amber-600 dark:text-amber-500"
		if (isUsersTurnToSign) return "text-blue-600 dark:text-blue-500"
		if (currentUserSigned) return "text-green-600 dark:text-green-500"
		return "text-amber-600 dark:text-amber-500"
	}, [currentUserSigned, declined, isUsersTurnToSign, waitingForNotary])

	if (isPreSigned && !presignedEnpDoconchain) {
		return null
	}

	if (!hasDoconchainProject && !isQsignPlacement && !showAddSigners) return null

	return (
		<div className="space-y-2.5">
			{signersStatusLoading ? (
				<p className="text-muted-foreground text-xs">Loading signing status…</p>
			) : null}

			{showAddSigners ? (
				<div className="space-y-1.5">
					{canManageSigning ? (
						<p className="text-muted-foreground text-[0.6875rem] leading-snug">
							Select who must sign from participants already in this session. Signer count was set
							when the quote was sent.
						</p>
					) : null}
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="h-9 w-full text-xs"
						onClick={() => setIsSignerModalOpen(true)}
					>
						<HugeiconsIcon icon={UserMultiple02Icon} className="mr-1.5 size-3.5" strokeWidth={2} />
						Add Signers
					</Button>
				</div>
			) : null}

			{showAssignedList ? (
				<AssignedSignerList
					signers={rosterSigners}
					compact={allSignersDone}
					// Only the ENP or a secretary acting for them may correct an address
					// (QUA-716); the server enforces the same rule.
					correction={{
						canCorrect: canManageSigning,
						quicksignProjectId: signersResult?.quicksignProjectId ?? null,
						notarizationStatus: signersResult?.notarizationStatus ?? null,
					}}
					meeting={{ meetingId, documentId }}
					pendingInvites={pendingInvites}
					bookingClientUserId={clientUserId}
					invitedGuestUserIds={invitedGuestParticipants.map(p => p.userId)}
					invitedGuestEmails={invitedGuestParticipants.map(p => p.email)}
				/>
			) : null}

			{showChangeSigningOrder ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="h-9 w-full text-xs"
					onClick={() => setIsReorderOpen(true)}
				>
					<HugeiconsIcon icon={ArrowUp01Icon} className="mr-1.5 size-3.5" strokeWidth={2} />
					Change signing order
				</Button>
			) : null}

			{fieldReviewMessage ? (
				<p className="text-xs leading-relaxed font-medium text-amber-600 dark:text-amber-500">
					{fieldReviewMessage}
				</p>
			) : statusMessage ? (
				<p className={cn("text-xs leading-relaxed font-medium", statusTone)}>{statusMessage}</p>
			) : null}

			{showConfirmFields ? (
				<Button
					type="button"
					variant="default"
					size="sm"
					className="h-9 w-full text-xs"
					disabled={confirmFields.isPending}
					onClick={() => void handleConfirmFields()}
				>
					{confirmFields.isPending ? (
						<HugeiconsIcon
							icon={Loading03Icon}
							className={cn("mr-1.5 size-3.5 animate-spin")}
							strokeWidth={2}
						/>
					) : (
						<HugeiconsIcon icon={MapsIcon} className="mr-1.5 size-3.5" strokeWidth={2} />
					)}
					{confirmFields.isPending ? "Confirming…" : "Confirm fields"}
				</Button>
			) : null}

			{showRestartSigning ? (
				<Button
					type="button"
					variant="default"
					size="sm"
					className="h-9 w-full text-xs"
					disabled={restartSigning.isPending}
					onClick={() => void handleRestartSigning()}
				>
					{restartSigning.isPending ? (
						<HugeiconsIcon
							icon={Loading03Icon}
							className={cn("mr-1.5 size-3.5 animate-spin")}
							strokeWidth={2}
						/>
					) : (
						<HugeiconsIcon icon={RefreshIcon} className="mr-1.5 size-3.5" strokeWidth={2} />
					)}
					{restartSigning.isPending ? "Restarting…" : "Restart signing"}
				</Button>
			) : null}

			{showPlotFields ? (
				<Button
					type="button"
					variant="default"
					size="sm"
					className="h-9 w-full text-xs"
					disabled={plotLoading || isPlottingPending}
					onClick={() => {
						if (isQsignPlacement) {
							openQsignPlotTab()
							return
						}
						onPlotClick?.(documentId)
					}}
				>
					{plotLoading ? (
						<HugeiconsIcon
							icon={Loading03Icon}
							className={cn("mr-1.5 size-3.5 animate-spin")}
							strokeWidth={2}
						/>
					) : (
						<HugeiconsIcon icon={MapsIcon} className="mr-1.5 size-3.5" strokeWidth={2} />
					)}
					{plotLoading ? "Preparing plotter…" : "Plot Signature Fields"}
				</Button>
			) : null}

			{showEditQsignFields ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="h-9 w-full text-xs"
					onClick={() => openQsignPlotTab()}
				>
					<HugeiconsIcon icon={MapsIcon} className="mr-1.5 size-3.5" strokeWidth={2} />
					{showConfirmFields ? "Review fields" : "Edit signature fields"}
				</Button>
			) : null}

			{showSignDocument ? (
				<Button
					type="button"
					variant="default"
					size="sm"
					className="h-9 w-full text-xs"
					disabled={signDocumentDisabled}
					onClick={startSigning}
				>
					{signLoading ? (
						<HugeiconsIcon
							icon={Loading03Icon}
							className={cn("mr-1.5 size-3.5 animate-spin")}
							strokeWidth={2}
						/>
					) : (
						<HugeiconsIcon icon={Edit02Icon} className="mr-1.5 size-3.5" strokeWidth={2} />
					)}
					{signLoading
						? "Signing…"
						: isQsignPlacement && qsignWorkTabOpen
							? "Continue signing"
							: "Sign Document"}
				</Button>
			) : null}

			{showAddSigners ? (
				<SignerManagementModal
					appointmentId={meetingId}
					participants={participantsForAssignment}
					signerUserIds={signerUserIds}
					signerRoles={signerRoles}
					signerAppearances={signerAppearances}
					sessionMode={sessionMode}
					clientUserId={clientUserId}
					clientAppearanceMode={clientAppearanceMode}
					maxSignerCount={effectiveAddSignerCap({
						storedCap: documentExpectedSessionSignerCount ?? expectedSessionSignerCount ?? 99,
						presignedDocument: presignedEnpDoconchain,
						participants: participantsForAssignment,
						enpUserId,
					})}
					sessionSignerCap={expectedSessionSignerCount ?? 99}
					allowEnpOnly={presignedEnpDoconchain}
					signerAdmissionMode={signerAdmissionMode}
					sessionSignerSlots={sessionSignerSlots}
					isOpen={isSignerModalOpen}
					onOpenChange={setIsSignerModalOpen}
					isEnp={canManageSigning}
					onSignersChange={handleSignersChange}
				/>
			) : null}

			{showChangeSigningOrder ? (
				<ReorderSigningOrderDialog
					open={isReorderOpen}
					onOpenChange={setIsReorderOpen}
					signers={rosterSigners}
					enpUserId={enpUserId}
					sessionMode={sessionMode}
					clientUserId={clientUserId}
					isSaving={reorderSigners.isPending}
					onSave={handleReorderSave}
				/>
			) : null}
		</div>
	)
})
