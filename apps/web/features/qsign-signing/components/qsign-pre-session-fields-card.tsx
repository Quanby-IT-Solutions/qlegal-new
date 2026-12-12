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
import { cn } from "@/core/lib/utils"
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
import {
	qsignPreSessionDocumentStage,
	type QsignPreSessionDocumentStage,
} from "../lib/field-placement-access"
import { subscribeQsignWorkDone } from "../lib/qsign-work-tab"
import { isQsignSigningProvider } from "../lib/signing-ui-data-source"

/** Page-level summary of the pre-session prep: every document ready, or something to set up. */
export type QsignPreSessionReadiness = "ready" | "needs_setup"

/** Stages that need nothing more from the ENP before the session. */
const READY_STAGES: readonly QsignPreSessionDocumentStage[] = ["ready", "locked", "other_provider"]

/**
 * Rolls the per-document stages up for the page checklist. `null` while no document has
 * reported a stage yet (still loading).
 */
export function qsignPreSessionReadiness(
	stages: readonly QsignPreSessionDocumentStage[]
): QsignPreSessionReadiness | null {
	if (stages.length === 0) return null
	return stages.every(stage => READY_STAGES.includes(stage)) ? "ready" : "needs_setup"
}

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
	layout = "default",
	id,
	onReadinessChange,
}: {
	appointment: Appointment
	currentUserId: string | undefined
	currentUserEmail: string | undefined
	/** `mobile`: the ENP phone layout (full-width setup button, amber "Needs setup" chip). */
	layout?: "default" | "mobile"
	/** Anchor id, so the page checklist can scroll to this card. */
	id?: string
	/** Reports the rolled-up readiness (see {@link qsignPreSessionReadiness}) as rows load. */
	onReadinessChange?: (readiness: QsignPreSessionReadiness | null) => void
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
	const [stages, setStages] = React.useState<Record<string, QsignPreSessionDocumentStage>>({})
	const handleStageChange = React.useCallback(
		(documentId: string, stage: QsignPreSessionDocumentStage | null) => {
			setStages(previous => {
				if (stage === null) {
					if (!(documentId in previous)) return previous
					const next = { ...previous }
					delete next[documentId]
					return next
				}
				return previous[documentId] === stage ? previous : { ...previous, [documentId]: stage }
			})
		},
		[]
	)
	const docIdsKey = prepDocs.map(doc => doc.fileObjectId).join("|")
	const readiness = qsignPreSessionReadiness(
		prepDocs.flatMap(doc => (stages[doc.fileObjectId] ? [stages[doc.fileObjectId]!] : []))
	)
	// Only report once every listed document has a stage, so "ready" never shows early.
	const allReported = prepDocs.length > 0 && prepDocs.every(doc => stages[doc.fileObjectId])
	const reported = allReported ? readiness : null
	React.useEffect(() => {
		onReadinessChange?.(reported)
	}, [onReadinessChange, reported, docIdsKey])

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
		<Card id={id} className={cn("min-w-0", layout === "mobile" && "scroll-mt-4")}>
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
						layout={layout}
						onStageChange={handleStageChange}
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
	layout,
	onStageChange,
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
	layout: "default" | "mobile"
	onStageChange: (documentId: string, stage: QsignPreSessionDocumentStage | null) => void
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

	const signerCount = signers?.signers.filter(row => row.role !== "notary").length ?? 0
	const stage = signersQ.isPending
		? null
		: qsignPreSessionDocumentStage({
				isQsign,
				hasDoconchainProject: hasDcProject,
				signerCount,
				status,
			})

	React.useEffect(() => {
		onStageChange(documentId, stage)
	}, [documentId, onStageChange, stage])
	React.useEffect(() => () => onStageChange(documentId, null), [documentId, onStageChange])

	if (stage === null) {
		return <Skeleton className="h-16 w-full rounded-lg" />
	}
	const mobile = layout === "mobile"

	return (
		<div className="bg-muted/30 space-y-3 rounded-lg border p-3">
			<div className="flex flex-wrap items-center gap-2">
				{mobile ? (
					<span
						aria-hidden
						className="bg-background text-primary flex size-8 shrink-0 items-center justify-center rounded-md border text-[0.625rem] font-bold"
					>
						PDF
					</span>
				) : null}
				<p className={cn("min-w-0 truncate text-sm font-medium", mobile && "flex-1 font-semibold")}>
					{docName}
				</p>
				{isPreSigned ? <Badge variant="outline">Pre-signed</Badge> : null}
				<StageBadge stage={stage} fieldCount={status?.fieldCount ?? 0} mobile={mobile} />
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
						size={mobile ? "default" : "sm"}
						variant={mobile ? "outline" : "default"}
						className={cn(
							mobile &&
								"border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 h-11 w-full text-sm"
						)}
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
	mobile = false,
}: {
	stage: ReturnType<typeof qsignPreSessionDocumentStage>
	fieldCount: number
	mobile?: boolean
}) {
	switch (stage) {
		case "needs_setup":
			return (
				<Badge
					variant="outline"
					className={cn(
						mobile &&
							"border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
					)}
				>
					Needs setup
				</Badge>
			)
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
