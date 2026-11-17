"use client"

import * as React from "react"
import { Loading03Icon, MapsIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	Appointment,
	AppointmentAttachment,
	ListMeetingDocumentSignersResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAppointmentAttachmentsQuery,
	useCreateMeetingDocumentProjectMutation,
	useListMeetingDocumentSignersQuery,
	useMeetingSignerParticipantsQuery,
} from "@/features/appointments/api/meeting.hooks"
import { DocumentActions } from "@/features/appointments/components/meeting/document/document-actions"
import type { SignerParticipant } from "@/features/appointments/components/meeting/document/meeting-signer-types"
import { isInitiatedQsignAttachment } from "@/features/appointments/lib/attachment-signing-project-gate"
import { meetingDocumentDisplayName } from "@/features/appointments/lib/export-session-charges"

import { fieldPlacementStatusKey, useFieldPlacementStatusQuery } from "../api/field-placement.hooks"
import { qsignPreSessionDocumentStage } from "../lib/field-placement-access"
import { subscribeQsignWorkDone } from "../lib/qsign-work-tab"
import { isQsignSigningProvider } from "../lib/signing-ui-data-source"

/**
 * ENP appointment details, before the session (pending or confirmed): set up each
 * in-house (qsign) document, assign its signers, place their fields, and confirm
 * fields the secretary placed. Uses the same signer dialog and placement editor as
 * the live meeting, and never opens the meeting page, so nothing here starts the session.
 */
export function QsignPreSessionFieldsCard({
	appointment,
	currentUserId,
	currentUserEmail,
}: {
	appointment: Appointment
	currentUserId: string | undefined
	currentUserEmail: string | undefined
}) {
	const appointmentId = appointment.id
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const participantsQ = useMeetingSignerParticipantsQuery(appointmentId)
	const createProject = useCreateMeetingDocumentProjectMutation(appointmentId)
	const attachments = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
	// Live and pre-signed both prep before the session: unsigned live parties plot their
	// marks; pre-signed needs Add Signers then ENP seal/notary field placement.
	const prepDocs = attachments
	const participants = (participantsQ.data as SignerParticipant[] | undefined) ?? []

	async function handleCreateProject(fileObjectId: string) {
		try {
			await createProject.mutateAsync({ fileObjectId })
			toast.success("Signing is set up. Add signers, then place their fields.")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not set up signing for this document."))
		}
	}

	if (attachmentsQ.isPending) {
		return <Skeleton className="h-28 w-full rounded-xl" />
	}
	if (prepDocs.length === 0) return null

	return (
		<Card className="min-w-0">
			<CardHeader>
				<CardTitle>Signers and signature fields</CardTitle>
				<CardDescription>
					Assign signers and plot signature fields before the session (live and pre-signed). Nothing
					here starts the session. The notary certificate field is placed for you.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{prepDocs.map((attachment, index) => (
					<PreSessionDocumentRow
						key={attachment.fileObjectId}
						appointment={appointment}
						attachment={attachment}
						index={index}
						participants={participants}
						participantsLoaded={participantsQ.isSuccess}
						currentUserId={currentUserId}
						currentUserEmail={currentUserEmail}
						onCreateProject={handleCreateProject}
						creatingProject={
							createProject.isPending &&
							createProject.variables?.fileObjectId === attachment.fileObjectId
						}
					/>
				))}
			</CardContent>
		</Card>
	)
}

function PreSessionDocumentRow({
	appointment,
	attachment,
	index,
	participants,
	participantsLoaded,
	currentUserId,
	currentUserEmail,
	onCreateProject,
	creatingProject,
}: {
	appointment: Appointment
	attachment: AppointmentAttachment
	index: number
	participants: SignerParticipant[]
	participantsLoaded: boolean
	currentUserId: string | undefined
	currentUserEmail: string | undefined
	onCreateProject: (fileObjectId: string) => Promise<void>
	creatingProject: boolean
}) {
	const queryClient = useQueryClient()
	const appointmentId = appointment.id
	const documentId = attachment.fileObjectId
	const docName = meetingDocumentDisplayName(attachment, index)
	const scope = React.useMemo(
		() => ({ kind: "meeting" as const, appointmentId, documentFileObjectId: documentId }),
		[appointmentId, documentId]
	)
	const signersQ = useListMeetingDocumentSignersQuery(appointmentId, documentId, {
		pollWhileSigning: false,
	})
	const signers = signersQ.data as ListMeetingDocumentSignersResult | undefined
	// Usable qsign = project id + signingProvider. Incomplete drafts (id, null provider)
	// stay on "Set up signing" until createMeetingDocumentProject stamps qsign.
	// Also accept the signers listing provider once rows exist (same fallback as Docs panel).
	const isQsign =
		isInitiatedQsignAttachment(attachment) || isQsignSigningProvider(signers?.signingProvider)
	const hasDcProject = Boolean(attachment.doconchainProjectUuid?.trim())
	const isPreSigned = attachment.signingMode === "pre_signed"
	const statusQ = useFieldPlacementStatusQuery(scope, { enabled: isQsign })
	const status = statusQ.data
	const feeSet =
		attachment.feePhp !== null && attachment.feePhp !== undefined && attachment.feePhp >= 0

	React.useEffect(() => {
		return subscribeQsignWorkDone(appointmentId, message => {
			if (message.documentId !== documentId) return
			void queryClient.invalidateQueries({ queryKey: fieldPlacementStatusKey(scope) })
		})
	}, [appointmentId, documentId, queryClient, scope])

	if (signersQ.isPending) {
		return <Skeleton className="h-16 w-full rounded-lg" />
	}

	const signerCount = signers?.signers.filter(row => row.role !== "notary").length ?? 0
	const stage = qsignPreSessionDocumentStage({
		isQsign,
		hasDoconchainProject: hasDcProject,
		signerCount,
		status,
	})

	return (
		<div className="bg-muted/30 space-y-3 rounded-lg border p-3">
			<div className="flex flex-wrap items-center gap-2">
				<p className="min-w-0 truncate text-sm font-medium">{docName}</p>
				{isPreSigned ? <Badge variant="outline">Pre-signed</Badge> : null}
				<StageBadge stage={stage} fieldCount={status?.fieldCount ?? 0} />
			</div>

			{stage === "needs_setup" ? (
				<div className="space-y-2">
					<p className="text-muted-foreground text-xs">
						{isPreSigned
							? "Set up in-house signing, then add signers and plot the notary seal fields before the session."
							: "Set up in-house signing for this document before adding signers."}
					</p>
					<Button
						type="button"
						size="sm"
						disabled={creatingProject || !feeSet}
						onClick={() => void onCreateProject(documentId)}
					>
						{creatingProject ? (
							<HugeiconsIcon icon={Loading03Icon} className="mr-1.5 size-3.5 animate-spin" />
						) : (
							<HugeiconsIcon icon={MapsIcon} className="mr-1.5 size-3.5" />
						)}
						{feeSet ? (creatingProject ? "Setting up…" : "Set up signing") : "Set a fee first"}
					</Button>
					{!feeSet ? (
						<p className="text-xs text-amber-600 dark:text-amber-500">
							A notarization fee must be set on this document (usually from the quote) first.
						</p>
					) : null}
				</div>
			) : stage === "other_provider" ? (
				<p className="text-muted-foreground text-xs">
					This document uses Blockchain signing. Prepare it in the session.
				</p>
			) : (
				<DocumentActions
					meetingId={appointmentId}
					documentId={documentId}
					hasDoconchainProject
					documentName={docName}
					participants={participants}
					participantsLoaded={participantsLoaded}
					isEnp
					canManageSigning
					enpUserId={appointment.enpId}
					currentUserId={currentUserId}
					currentUserEmail={currentUserEmail}
					onSignClick={() => {
						// Sign Document is hidden while plotReturnTo=appointment; keep a safe fallback.
						toast.message("Join the session to sign the notarial seal.")
					}}
					isLocallySigned={() => false}
					isSigningThisDocument={false}
					isSigningPending={false}
					isPreSigned={isPreSigned}
					presignedEnpDoconchain={isPreSigned && (hasDcProject || isQsign)}
					treatAsQsign={isQsign}
					sessionMode={appointment.sessionMode}
					clientUserId={appointment.clientId}
					clientAppearanceMode={appointment.clientAppearanceMode}
					expectedSessionSignerCount={appointment.expectedSessionSignerCount}
					documentExpectedSessionSignerCount={attachment.expectedSessionSignerCount}
					signerAdmissionMode={appointment.signerAdmissionMode}
					sessionSignerSlots={
						attachment.sessionSignerSlots?.length
							? attachment.sessionSignerSlots
							: appointment.sessionSignerSlots
					}
					plotReturnTo="appointment"
				/>
			)}
		</div>
	)
}

function StageBadge({
	stage,
	fieldCount,
}: {
	stage: ReturnType<typeof qsignPreSessionDocumentStage>
	fieldCount: number
}) {
	switch (stage) {
		case "needs_setup":
			return <Badge variant="outline">Needs setup</Badge>
		case "other_provider":
			return <Badge variant="secondary">Blockchain signing</Badge>
		case "needs_signers":
			return <Badge variant="outline">Add signers</Badge>
		case "needs_fields":
			return <Badge variant="outline">No fields yet</Badge>
		case "needs_confirmation":
			return (
				<Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400">
					Needs your confirmation
				</Badge>
			)
		case "locked":
			return <Badge variant="secondary">Signing started</Badge>
		case "ready":
			return (
				<Badge variant="secondary">
					{fieldCount} {fieldCount === 1 ? "field" : "fields"} placed
				</Badge>
			)
	}
}
