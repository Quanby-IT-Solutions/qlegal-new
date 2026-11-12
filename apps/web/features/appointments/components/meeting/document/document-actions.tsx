"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import {
	Edit02Icon,
	Loading03Icon,
	MapsIcon,
	RefreshIcon,
	UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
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
import { orpc } from "@/services/orpc/client"
import { QsignPlacementDialog } from "@/features/qsign-signing/components/qsign-field-placement"
import { QsignCeremonyDialog } from "@/features/qsign-signing/components/qsign-signer-ceremony"
import {
	isQsignSigningProvider,
	placementSignersFromMeeting,
} from "@/features/qsign-signing/lib/signing-ui-data-source"

import {
	useListMeetingDocumentSignerAssignmentsQuery,
	useListMeetingDocumentSignersQuery,
	useRestartMeetingDocumentSigningMutation,
	useSetMeetingDocumentSignersMutation,
} from "../../../api/meeting.hooks"
import { AssignedSignerList } from "./assigned-signer-list"
import type { SignerAppearance, SignerParticipant, SignerRole } from "./meeting-signer-types"
import { SignerManagementModal } from "./signer-management-modal"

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
	sessionMode,
	clientUserId,
	clientAppearanceMode,
	expectedSessionSignerCount,
	documentExpectedSessionSignerCount,
	signerAdmissionMode,
	sessionSignerSlots,
	documentName,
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
	documentName?: string
}) {
	const canManageSigning = canManageSigningProp ?? isEnp
	const router = useRouter()
	const queryClient = useQueryClient()
	const [isSignerModalOpen, setIsSignerModalOpen] = React.useState(false)
	const [qsignPlacementOpen, setQsignPlacementOpen] = React.useState(false)
	const [qsignCeremonyOpen, setQsignCeremonyOpen] = React.useState(false)
	const refreshMeetingSigners = React.useCallback(() => {
		void queryClient.invalidateQueries({
			queryKey: api.session.listMeetingDocumentSigners.key({
				input: { meetingId, documentId },
			}),
		})
	}, [documentId, meetingId, queryClient])

	const assignmentsQ = useListMeetingDocumentSignerAssignmentsQuery(meetingId, documentId)
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId, {
		// Parent meeting document card already polls; avoid duplicate DocOnChain sync.
		pollWhileSigning: false,
	})
	const setSigners = useSetMeetingDocumentSignersMutation(meetingId, documentId)
	const restartSigning = useRestartMeetingDocumentSigningMutation(meetingId, documentId)

	const assignments = assignmentsQ.data as ListMeetingDocumentSignerAssignmentsResult | undefined
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const signersStatusLoading = signersQ.isPending && signersResult === undefined
	const isQsignPlacement = isQsignSigningProvider(signersResult?.signingProvider)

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

	const currentUserIndex = React.useMemo(() => {
		if (!currentUserId) return -1
		return signerUserIds.indexOf(currentUserId)
	}, [currentUserId, signerUserIds])

	const isCurrentUserSigner = currentUserIndex >= 0

	const currentUserSigned = React.useMemo(() => {
		if (declined) return false
		if (isLocallySigned(documentId)) return true
		if (!currentUserId) return false
		const row = rosterSigners.find(s => s.userId === currentUserId)
		return row?.status === "signed"
	}, [currentUserId, declined, documentId, isLocallySigned, rosterSigners])

	React.useEffect(() => {
		if (currentUserSigned) setQsignCeremonyOpen(false)
	}, [currentUserSigned])

	const internalPreviousSignersHaveSigned = React.useMemo(() => {
		if (currentUserIndex <= 0) return true
		const priorIds = signerUserIds.slice(0, currentUserIndex)
		return priorIds.every(id => {
			const row = rosterSigners.find(s => s.userId === id)
			return row?.status === "signed"
		})
	}, [currentUserIndex, rosterSigners, signerUserIds])

	const isUsersTurnToSign =
		isCurrentUserSigner &&
		!currentUserSigned &&
		internalPreviousSignersHaveSigned &&
		!allSignersDone

	const userNotInSignerList = Boolean(currentUserId) && !isCurrentUserSigner
	const hasNoSignersSelected = signerUserIds.length === 0

	const qsignEnpCanOpen =
		isQsignPlacement && isEnp && isCurrentUserSigner && !currentUserSigned && !allSignersDone
	const otherSignersPending = rosterSigners.some(
		signer => signer.role !== "notary" && signer.status !== "signed"
	)
	const showSignDocument =
		!declined &&
		(presignedEnpDoconchain
			? isEnp && hasDoconchainProject && plotCompleted && isUsersTurnToSign && !allSignersDone
			: !isPreSigned &&
				hasDoconchainProject &&
				signerUserIds.length > 0 &&
				plotCompleted &&
				(isUsersTurnToSign || qsignEnpCanOpen) &&
				!allSignersDone)

	const showPlotFields =
		!declined &&
		canManageSigning &&
		(hasDoconchainProject || isQsignPlacement) &&
		(presignedEnpDoconchain ||
			signerUserIds.length > 0 ||
			(isQsignPlacement && (signersResult?.signers.length ?? 0) > 0)) &&
		!plotCompleted &&
		!allSignersDone &&
		(isQsignPlacement || Boolean(onPlotClick))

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
			const signers = uniqueOrdered.map(userId => {
				if (userId === enpUserId) {
					return { userId, role: "notary" as const }
				}
				return {
					userId,
					role: (roles[userId] === "witness" ? "witness" : "principal") as "principal" | "witness",
					...(appearances[userId] ? { appearanceMode: appearances[userId] } : {}),
				}
			})
			try {
				await setSigners.mutateAsync({ signers })
			} catch (e) {
				throw new Error(getOrpcMutationErrorMessage(e, "Could not save signers."))
			}
		},
		[enpUserId, setSigners]
	)

	const showAddSigners =
		canManageSigning &&
		hasDoconchainProject &&
		!presignedEnpDoconchain &&
		signerUserIds.length === 0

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
				return "Waiting for signature fields to be plotted."
			}
			return "Waiting for the ENP to sign the notarial seal in Blockchain."
		}
		if (presignedEnpDoconchain && canManageSigning && !plotCompleted) {
			return "Plot notary signature fields on this pre-signed document."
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
		isEnp,
		isUsersTurnToSign,
		plotCompleted,
		presignedEnpDoconchain,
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
				<AssignedSignerList signers={rosterSigners} compact={allSignersDone} />
			) : null}

			{statusMessage ? (
				<p className={cn("text-xs leading-relaxed font-medium", statusTone)}>{statusMessage}</p>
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
							setQsignPlacementOpen(true)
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

			{showSignDocument ? (
				<Button
					type="button"
					variant="default"
					size="sm"
					className="h-9 w-full text-xs"
					disabled={
						isQsignPlacement ? signLoading || currentUserSigned : !isUsersTurnToSign || signLoading
					}
					onClick={() => {
						const role: IenAttestationRole = isEnp
							? "enp"
							: currentUserId && signerRoles[currentUserId] === "witness"
								? "witness"
								: "principal"
						if (isQsignPlacement) {
							setQsignCeremonyOpen(true)
							return
						}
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
					{signLoading
						? "Signing…"
						: isQsignPlacement && qsignCeremonyOpen
							? "Continue signing"
							: isQsignPlacement && qsignEnpCanOpen && !isUsersTurnToSign
								? "Prepare signing"
								: "Sign Document"}
				</Button>
			) : null}

			{showAddSigners ? (
				<SignerManagementModal
					appointmentId={meetingId}
					participants={participants}
					signerUserIds={signerUserIds}
					signerRoles={signerRoles}
					signerAppearances={signerAppearances}
					sessionMode={sessionMode}
					clientUserId={clientUserId}
					clientAppearanceMode={clientAppearanceMode}
					maxSignerCount={documentExpectedSessionSignerCount ?? expectedSessionSignerCount ?? 99}
					sessionSignerCap={expectedSessionSignerCount ?? 99}
					signerAdmissionMode={signerAdmissionMode}
					sessionSignerSlots={sessionSignerSlots}
					isOpen={isSignerModalOpen}
					onOpenChange={setIsSignerModalOpen}
					isEnp={canManageSigning}
					onSignersChange={handleSignersChange}
				/>
			) : null}

			{isQsignPlacement && currentUserId ? (
				<QsignCeremonyDialog
					open={qsignCeremonyOpen}
					onOpenChange={setQsignCeremonyOpen}
					scope={{
						kind: "meeting",
						appointmentId: meetingId,
						documentFileObjectId: documentId,
					}}
					signer={{
						id: currentUserId,
						name:
							participants
								.find(participant => participant.userId === currentUserId)
								?.displayName?.trim() || "Signer",
						role: isEnp
							? "enp"
							: signerRoles[currentUserId] === "witness"
								? "witness"
								: "principal",
					}}
					fieldOwnerId={currentUserId}
					otherSignersPending={isEnp && otherSignersPending}
					onPoll={() => {
						void signersQ.refetch()
					}}
					onCompleted={() => {
						refreshMeetingSigners()
					}}
				/>
			) : null}

			{isQsignPlacement ? (
				<QsignPlacementDialog
					open={qsignPlacementOpen}
					onOpenChange={open => {
						setQsignPlacementOpen(open)
						if (!open) refreshMeetingSigners()
					}}
					scope={{
						kind: "meeting",
						appointmentId: meetingId,
						documentFileObjectId: documentId,
					}}
					signers={placementSignersFromMeeting(signersResult?.signers)}
					documentName={documentName?.trim() || "Document"}
					onSaved={refreshMeetingSigners}
				/>
			) : null}
		</div>
	)
})
