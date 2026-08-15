"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { Edit02Icon, Loading03Icon, MapsIcon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	IenAttestationRole,
	ListMeetingDocumentSignerAssignmentsResult,
	ListMeetingDocumentSignersResult,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	useListMeetingDocumentSignerAssignmentsQuery,
	useListMeetingDocumentSignersQuery,
	useSetMeetingDocumentSignersMutation,
} from "../../../api/meeting.hooks"
import { AssignedSignerList } from "./assigned-signer-list"
import type { SignerParticipant, SignerPresenceMode, SignerRole } from "./meeting-signer-types"
import { SignerManagementModal } from "./signer-management-modal"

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

function assignmentPresenceFromApi(
	assignments: { userId: string; presenceMode?: string }[]
): Record<string, SignerPresenceMode> {
	const out: Record<string, SignerPresenceMode> = {}
	for (const a of assignments) {
		if (a.presenceMode === "in_person" || a.presenceMode === "remote") {
			out[a.userId] = a.presenceMode
		}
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
	isHybridSession = false,
	isPreSigned = false,
	presignedEnpDoconchain = false,
}: {
	meetingId: string
	documentId: string
	hasDoconchainProject: boolean
	participants: SignerParticipant[]
	participantsLoaded: boolean
	isEnp: boolean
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
	/** In-person (IEN) QuickSign or hybrid office party: route signing through ien-sign. */
	isInPersonQuickSign?: boolean
	/** Hybrid appointment: prefer ien-sign when this user's MSR presenceMode is in_person. */
	isHybridSession?: boolean
	/** Pre-signed upload without DocOnChain: confirm signers only; skip live plot/sign. */
	isPreSigned?: boolean
	/** Pre-signed with DocOnChain project: ENP plots and signs the notarial seal. */
	presignedEnpDoconchain?: boolean
}) {
	const router = useRouter()
	const [isSignerModalOpen, setIsSignerModalOpen] = React.useState(false)

	const assignmentsQ = useListMeetingDocumentSignerAssignmentsQuery(meetingId, documentId)
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId, {
		// Parent meeting document card already polls; avoid duplicate DocOnChain sync.
		pollWhileSigning: false,
	})
	const setSigners = useSetMeetingDocumentSignersMutation(meetingId, documentId)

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

	const signerPresenceModes = React.useMemo(
		() => assignmentPresenceFromApi(assignments?.signers ?? []),
		[assignments]
	)

	const rosterSigners = React.useMemo(() => {
		const rows = signersResult?.signers ?? []
		if (!isLocallySigned(documentId) || !currentUserId) return rows
		return rows.map(s => (s.userId === currentUserId ? { ...s, status: "signed" as const } : s))
	}, [currentUserId, documentId, isLocallySigned, signersResult?.signers])
	const allRosterSigned =
		rosterSigners.length > 0 && rosterSigners.every(s => s.status === "signed")
	const allSignersDone =
		signingComplete ||
		(signersResult?.completed ?? false) ||
		(presignedEnpDoconchain && allRosterSigned)
	const plotCompleted = Boolean(signersResult?.plotCompletedAt)

	const currentUserIndex = React.useMemo(() => {
		if (!currentUserId) return -1
		return signerUserIds.indexOf(currentUserId)
	}, [currentUserId, signerUserIds])

	const isCurrentUserSigner = currentUserIndex >= 0

	const currentUserSigned = React.useMemo(() => {
		if (isLocallySigned(documentId)) return true
		if (!currentUserId) return false
		const row = rosterSigners.find(s => s.userId === currentUserId)
		return row?.status === "signed"
	}, [currentUserId, documentId, isLocallySigned, rosterSigners])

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

	const showSignDocument = presignedEnpDoconchain
		? isEnp && hasDoconchainProject && plotCompleted && isUsersTurnToSign && !allSignersDone
		: !isPreSigned &&
			hasDoconchainProject &&
			signerUserIds.length > 0 &&
			plotCompleted &&
			isUsersTurnToSign &&
			!allSignersDone

	const showPlotFields =
		isEnp &&
		hasDoconchainProject &&
		(presignedEnpDoconchain || signerUserIds.length > 0) &&
		!plotCompleted &&
		!allSignersDone &&
		Boolean(onPlotClick)

	const handleSignersChange = React.useCallback(
		async (
			userIds: string[],
			roles: Record<string, SignerRole>,
			presenceModes?: Record<string, SignerPresenceMode>
		) => {
			const orderedIds = enpUserId
				? [...userIds.filter(id => id !== enpUserId), enpUserId]
				: userIds
			const uniqueOrdered = [...new Set(orderedIds)]
			const signers = uniqueOrdered.map(userId => {
				if (userId === enpUserId) {
					return {
						userId,
						role: "notary" as const,
						...(presenceModes?.[userId]
							? { presenceMode: presenceModes[userId] }
							: {}),
					}
				}
				return {
					userId,
					role: (roles[userId] === "witness" ? "witness" : "principal") as "principal" | "witness",
					...(presenceModes?.[userId] ? { presenceMode: presenceModes[userId] } : {}),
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
		isEnp && hasDoconchainProject && !presignedEnpDoconchain && signerUserIds.length === 0

	const showAssignedList = signerUserIds.length > 0 && rosterSigners.length > 0

	const signLoading = isSigningThisDocument
	const plotLoading = isPlottingThisDocument

	const statusMessage = React.useMemo(() => {
		if (allSignersDone || signersStatusLoading) return null
		if (presignedEnpDoconchain && !isEnp && !allSignersDone) {
			if (!plotCompleted) {
				return "Waiting for the ENP to plot notary signature fields."
			}
			return "Waiting for the ENP to sign the notarial seal in DocOnChain."
		}
		if (presignedEnpDoconchain && isEnp && !plotCompleted) {
			return "Plot your notary signature fields on this pre-signed document."
		}
		if (presignedEnpDoconchain && isEnp && allRosterSigned && !signingComplete) {
			return "All signatures recorded — preparing the notarized document."
		}
		if (isEnp && signerUserIds.length > 0 && !plotCompleted) {
			return "Plot signature fields before signers can sign."
		}
		if (!isEnp && signerUserIds.length > 0 && !plotCompleted) {
			return "Waiting for the ENP to plot signature fields."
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
		if (hasNoSignersSelected && hasDoconchainProject && isEnp) {
			return "Add signers to begin signing."
		}
		if (signerUserIds.length > 0) {
			return "Waiting for signers in order."
		}
		return null
	}, [
		allSignersDone,
		allRosterSigned,
		currentUserIndex,
		currentUserSigned,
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
		if (isUsersTurnToSign) return "text-blue-600 dark:text-blue-500"
		if (currentUserSigned) return "text-green-600 dark:text-green-500"
		return "text-amber-600 dark:text-amber-500"
	}, [currentUserSigned, isUsersTurnToSign])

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
					{isEnp ? (
						<p className="text-muted-foreground text-[11px] leading-snug">
							Invite Witness or Principal first (Add Signers walks you through this), then select
							who must sign this document.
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
						if (isInPersonQuickSign) {
							router.push(
								`/appointments/${meetingId}/ien-sign?documentFileId=${encodeURIComponent(documentId)}&role=${role}` as Route
							)
							return
						}
						if (isHybridSession && currentUserId) {
							const assignment = (
								assignmentsQ.data as
									| { signers?: { userId: string; presenceMode?: string }[] }
									| undefined
							)?.signers?.find(s => s.userId === currentUserId)
							if (assignment?.presenceMode === "in_person") {
								router.push(
									`/appointments/${meetingId}/ien-sign?documentFileId=${encodeURIComponent(documentId)}&role=${role}` as Route
								)
								return
							}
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
					participants={participants}
					signerUserIds={signerUserIds}
					signerRoles={signerRoles}
					signerPresenceModes={signerPresenceModes}
					isOpen={isSignerModalOpen}
					onOpenChange={setIsSignerModalOpen}
					isEnp={isEnp}
					isHybridSession={isHybridSession}
					onSignersChange={handleSignersChange}
				/>
			) : null}
		</div>
	)
})
