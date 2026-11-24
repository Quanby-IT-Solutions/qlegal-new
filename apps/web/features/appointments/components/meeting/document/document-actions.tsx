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
import { toast } from "sonner"

import type {
	IenAttestationRole,
	ListMeetingDocumentSignerAssignmentsResult,
	ListMeetingDocumentSignersResult,
	SessionSignerSlot,
	SignerAdmissionMode,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	useListMeetingDocumentSignerAssignmentsQuery,
	useListMeetingDocumentSignersQuery,
	useMeetingSignerParticipantsQuery,
	useReorderMeetingDocumentSignersMutation,
	useRestartMeetingDocumentSigningMutation,
	useSetMeetingDocumentSignersMutation,
} from "../../../api/meeting.hooks"
import {
	shouldShowAddSigners,
	shouldShowChangeSigningOrder,
	shouldShowPlotSignatureFields,
} from "./add-signers-visibility"
import { AssignedSignerList } from "./assigned-signer-list"
import type { SignerAppearance, SignerParticipant, SignerRole } from "./meeting-signer-types"
import { buildMeetingDocumentSignerEntries, effectiveAddSignerCap } from "./presigned-party"
import { ReorderSigningOrderDialog } from "./reorder-signing-order-dialog"
import { SignerManagementModal } from "./signer-management-modal"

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
	sessionMode,
	clientUserId,
	clientAppearanceMode,
	expectedSessionSignerCount,
	documentExpectedSessionSignerCount,
	signerAdmissionMode,
	sessionSignerSlots,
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
	/** Pre-signed upload without DocOnChain: confirm signers only; skip live plot/sign. */
	isPreSigned?: boolean
	/** Pre-signed with DocOnChain project: ENP plots and signs the notarial seal. */
	presignedEnpDoconchain?: boolean
	sessionMode?: "remote" | "in_person" | "hybrid"
	clientUserId?: string
	clientAppearanceMode?: "in_person" | "remote" | null
	/** Session-level signer cap from the quote. */
	expectedSessionSignerCount?: number
	/** Per-document signer cap from the quote. */
	documentExpectedSessionSignerCount?: number
	signerAdmissionMode?: SignerAdmissionMode
	sessionSignerSlots?: SessionSignerSlot[]
}) {
	const canManageSigning = canManageSigningProp ?? isEnp
	const router = useRouter()
	const [isSignerModalOpen, setIsSignerModalOpen] = React.useState(false)
	const [isReorderOpen, setIsReorderOpen] = React.useState(false)

	const assignmentsQ = useListMeetingDocumentSignerAssignmentsQuery(meetingId, documentId)
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId, {
		// Parent meeting document card already polls; avoid duplicate DocOnChain sync.
		pollWhileSigning: false,
	})
	const setSigners = useSetMeetingDocumentSignersMutation(meetingId, documentId)
	const reorderSigners = useReorderMeetingDocumentSignersMutation(meetingId, documentId)
	const restartSigning = useRestartMeetingDocumentSigningMutation(meetingId, documentId)
	const annotatedParticipantsQ = useMeetingSignerParticipantsQuery(
		presignedEnpDoconchain ? meetingId : undefined,
		presignedEnpDoconchain ? documentId : undefined
	)
	const participantsForAssignment = Array.isArray(annotatedParticipantsQ.data)
		? annotatedParticipantsQ.data
		: participants

	const assignments = assignmentsQ.data as ListMeetingDocumentSignerAssignmentsResult | undefined
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const signersStatusLoading = signersQ.isPending && signersResult === undefined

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

	const internalPreviousSignersHaveSigned = React.useMemo(() => {
		if (currentUserIndex <= 0) return true
		const priorIds = turnOrderUserIds.slice(0, currentUserIndex)
		return priorIds.every(id => {
			const row = rosterSigners.find(s => s.userId === id)
			return row?.status === "signed"
		})
	}, [currentUserIndex, rosterSigners, turnOrderUserIds])

	const isUsersTurnToSign =
		isCurrentUserSigner &&
		!currentUserSigned &&
		internalPreviousSignersHaveSigned &&
		!allSignersDone

	const userNotInSignerList = Boolean(currentUserId) && !isCurrentUserSigner
	const hasNoSignersSelected = signerUserIds.length === 0

	// Mixed pre_signed: live to_sign parties (and ENP last) must get Sign Document on their turn.
	// Pure pre_signed still works — only the ENP is pending, so only the ENP's turn unlocks Sign.
	const showSignDocument =
		!declined &&
		hasDoconchainProject &&
		plotCompleted &&
		isUsersTurnToSign &&
		!allSignersDone &&
		(presignedEnpDoconchain || (!isPreSigned && signerUserIds.length > 0))

	const liveToSignCount = signersResult?.liveToSignCount ?? 0
	const pendingLiveSigners = rosterSigners.filter(s => s.role !== "notary" && s.status !== "signed")
	const mixedNeedsLiveSigners = presignedEnpDoconchain && liveToSignCount > 0

	const showPlotFields = shouldShowPlotSignatureFields({
		declined,
		canManageSigning,
		hasDoconchainProject,
		presignedEnpDoconchain,
		signerUserIdsLength: signerUserIds.length,
		plotCompleted,
		allSignersDone,
		hasPlotHandler: Boolean(onPlotClick),
		mixedNeedsLiveSigners,
		pendingLiveSignersLength: pendingLiveSigners.length,
		signersConfirmed,
	})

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
				await setSigners.mutateAsync({ signers })
			} catch (e) {
				throw new Error(getOrpcMutationErrorMessage(e, "Could not save signers."))
			}
		},
		[enpUserId, participantsForAssignment, setSigners]
	)

	const showAddSigners = shouldShowAddSigners({
		canManageSigning,
		hasDoconchainProject,
		plotCompleted,
		presignedEnpDoconchain,
		signerUserIdsLength: signerUserIds.length,
		signersConfirmed,
	})

	const pendingNonNotaryCount = React.useMemo(
		() =>
			rosterSigners.filter(
				s => s.status !== "signed" && s.role !== "notary" && !s.isViewer
			).length,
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

	const showAssignedList = signerUserIds.length > 0 && rosterSigners.length > 0

	const signLoading = isSigningThisDocument
	const plotLoading = isPlottingThisDocument

	const statusMessage = React.useMemo(() => {
		if (declined) {
			return "A recipient declined this document in Blockchain. It is not signed. Restart signing to create a new project, then plot fields again — new signing links are sent after plotting."
		}
		if (allSignersDone || signersStatusLoading) return null
		if (presignedEnpDoconchain && !canManageSigning && !allSignersDone) {
			if (!plotCompleted) {
				return mixedNeedsLiveSigners
					? "Waiting for live signers and signature fields to be plotted."
					: "Waiting for signature fields to be plotted."
			}
			if (currentUserSigned) {
				return "You signed — waiting for the ENP to finish in Blockchain."
			}
			// Live Unsigned party on a mixed file — do not bury their turn behind ENP-only copy.
			if (isUsersTurnToSign) return "Your turn to sign."
			if (isCurrentUserSigner && !currentUserSigned) {
				return "Wait for earlier signers to finish."
			}
			return mixedNeedsLiveSigners
				? "Waiting for live signers, then the ENP, to finish in Blockchain."
				: "Waiting for the ENP to sign the notarial seal in Blockchain."
		}
		if (presignedEnpDoconchain && canManageSigning && !plotCompleted) {
			if (!signersConfirmed) {
				return "Add or confirm signers first, then plot signature fields."
			}
			if (mixedNeedsLiveSigners && pendingLiveSigners.length === 0) {
				return "Add the Unsigned principals/witnesses as signers first (Pre-signed parties stay viewers)."
			}
			return mixedNeedsLiveSigners
				? "Plot signature fields for live signers and the notary. Pre-signed parties are viewers only."
				: "Plot notary signature fields on this pre-signed document."
		}
		if (presignedEnpDoconchain && isEnp && allRosterSigned && !signingComplete) {
			return "All signatures recorded — preparing the notarized document."
		}
		if (canManageSigning && signerUserIds.length > 0 && !plotCompleted) {
			return "Plot signature fields before signers can sign."
		}
		if (!canManageSigning && signerUserIds.length > 0 && !plotCompleted) {
			return "Waiting for signature fields to be plotted."
		}
		if (userNotInSignerList && hasDoconchainProject && signerUserIds.length > 0) {
			return "Add yourself as a signer to sign this document."
		}
		if (isUsersTurnToSign) return "Your turn to sign."
		if (currentUserSigned && !(presignedEnpDoconchain && !isEnp)) {
			return "You signed — waiting on others."
		}
		if (currentUserIndex > 0 && !internalPreviousSignersHaveSigned) {
			return "Wait for earlier signers to finish."
		}
		if (hasNoSignersSelected && hasDoconchainProject && canManageSigning) {
			return "Add signers to begin signing."
		}
		if (signerUserIds.length > 0) {
			return "Waiting for signers in order."
		}
		return null
	}, [
		allSignersDone,
		allRosterSigned,
		canManageSigning,
		currentUserIndex,
		currentUserSigned,
		declined,
		hasDoconchainProject,
		hasNoSignersSelected,
		internalPreviousSignersHaveSigned,
		isCurrentUserSigner,
		isEnp,
		isUsersTurnToSign,
		plotCompleted,
		signersConfirmed,
		presignedEnpDoconchain,
		mixedNeedsLiveSigners,
		pendingLiveSigners.length,
		signingComplete,
		signerUserIds.length,
		signersStatusLoading,
		userNotInSignerList,
	])

	const statusTone = React.useMemo(() => {
		if (declined) return "text-destructive"
		if (isUsersTurnToSign) return "text-blue-600 dark:text-blue-500"
		if (currentUserSigned) return "text-green-600 dark:text-green-500"
		return "text-amber-600 dark:text-amber-500"
	}, [currentUserSigned, declined, isUsersTurnToSign])

	if (isPreSigned && !presignedEnpDoconchain) {
		return null
	}

	if (!hasDoconchainProject && !showAddSigners) return null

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
				<AssignedSignerList signers={rosterSigners} compact={allSignersDone} />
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

			{statusMessage ? (
				<p className={cn("text-xs font-medium leading-relaxed", statusTone)}>{statusMessage}</p>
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
					onClick={() => onPlotClick?.(documentId)}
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

			{showSignDocument ? (
				<Button
					type="button"
					variant="default"
					size="sm"
					className="h-9 w-full text-xs"
					disabled={!isUsersTurnToSign || signLoading}
					onClick={() => {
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
						if (!currentUserEmail) return
						onSignClick(currentUserEmail, documentId, role)
					}}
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
					{signLoading ? "Signing…" : "Sign Document"}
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
