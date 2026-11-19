"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon, Loading03Icon, MapsIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { AppointmentAttachment, ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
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
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import {
	useAppointmentAttachmentsQuery,
	useCreateMeetingDocumentProjectMutation,
	useListMeetingDocumentSignersQuery,
	useMeetingSignerParticipantsQuery,
} from "@/features/appointments/api/meeting.hooks"
import { useMeetingPlotting } from "@/features/appointments/api/use-meeting-plotting"
import { placedFieldsText } from "@/features/appointments/components/meeting/document/add-signers-visibility"
import { DocumentActions } from "@/features/appointments/components/meeting/document/document-actions"
import type { SignerParticipant } from "@/features/appointments/components/meeting/document/meeting-signer-types"
import { DynamicPlotConfirmDialog } from "@/features/appointments/components/meeting/meeting-dynamic-panels"
import {
	attachmentNeedsSigningProjectInitiation,
	isInitiatedQsignAttachment,
} from "@/features/appointments/lib/attachment-signing-project-gate"
import { meetingDocumentDisplayName } from "@/features/appointments/lib/export-session-charges"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EdstDetailsCard } from "@/features/edst/components/edst-details-card"
import { useFieldPlacementStatusQuery } from "@/features/qsign-signing/api/field-placement.hooks"
import { appointmentStatusLabel } from "@/features/secretary/lib/secretary-requests-view"

/** True until a DocOnChain UUID or a qsign-stamped project exists. */
function needsSigningProject(att: AppointmentAttachment): boolean {
	return attachmentNeedsSigningProjectInitiation(att)
}

function SecretarySigningDocumentCard({
	appointmentId,
	attachment,
	index,
	participants,
	participantsLoaded,
	enpUserId,
	clientUserId,
	sessionMode,
	expectedSessionSignerCount,
	currentUserId,
	currentUserEmail,
	documentPlotting,
	onCreateProject,
	creatingProject,
}: {
	appointmentId: string
	attachment: AppointmentAttachment
	index: number
	participants: SignerParticipant[]
	participantsLoaded: boolean
	enpUserId: string
	clientUserId: string
	sessionMode: "remote" | "in_person" | "hybrid"
	expectedSessionSignerCount?: number
	currentUserId: string | undefined
	currentUserEmail: string | undefined
	documentPlotting: ReturnType<typeof useMeetingPlotting>
	onCreateProject: (fileObjectId: string) => Promise<void>
	creatingProject: boolean
}) {
	const docName = meetingDocumentDisplayName(attachment, index)
	const hasDcProject = Boolean(attachment.doconchainProjectUuid?.trim())
	const signersQ = useListMeetingDocumentSignersQuery(appointmentId, attachment.fileObjectId, {
		pollWhileSigning: false,
	})
	const isQsignDocument = isInitiatedQsignAttachment(attachment)
	const isPreSigned = attachment.signingMode === "pre_signed"
	const showCreateProject = needsSigningProject(attachment)
	const feeSet =
		attachment.feePhp !== null && attachment.feePhp !== undefined && attachment.feePhp >= 0
	const placementScope = React.useMemo(
		() => ({
			kind: "meeting" as const,
			appointmentId,
			documentFileObjectId: attachment.fileObjectId,
		}),
		[appointmentId, attachment.fileObjectId]
	)
	// Refetches on window focus, so a Save and close in the plot tab updates the count.
	const placementQ = useFieldPlacementStatusQuery(placementScope, { enabled: isQsignDocument })
	const placement = isQsignDocument ? placementQ.data : undefined

	return (
		<Card>
			<CardHeader className="pb-3">
				<div className="flex flex-wrap items-start justify-between gap-2">
					<div className="min-w-0 space-y-1">
						<CardTitle className="text-base">{docName}</CardTitle>
						<CardDescription>
							{attachment.documentType?.trim() || "Session document"}
							{attachment.signingMode ? ` · ${attachment.signingMode}` : null}
						</CardDescription>
					</div>
					<div className="flex flex-wrap items-center gap-1.5">
						{hasDcProject || isQsignDocument ? (
							<Badge variant="secondary">Signing project ready</Badge>
						) : (
							<Badge variant="outline">Needs signing project</Badge>
						)}
						{placement ? (
							placement.locked ? (
								<Badge variant="secondary">Signing started</Badge>
							) : placement.fieldCount > 0 ? (
								<Badge variant="secondary">{placedFieldsText(placement.fieldCount)}</Badge>
							) : (
								<Badge variant="outline">No fields yet</Badge>
							)
						) : null}
					</div>
				</div>
			</CardHeader>
			<CardContent className="space-y-3">
				{showCreateProject ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Create the Blockchain signing project before adding signers and plotting fields. This
							uses the assigned ENP&apos;s Blockchain credentials.
							{attachment.quicksignProjectId?.trim() && !hasDcProject
								? " A draft exists locally — create the Blockchain project to continue."
								: null}
						</p>
						<Button
							type="button"
							size="sm"
							disabled={creatingProject || !feeSet}
							onClick={() => void onCreateProject(attachment.fileObjectId)}
						>
							{creatingProject ? (
								<HugeiconsIcon icon={Loading03Icon} className="mr-1.5 size-3.5 animate-spin" />
							) : (
								<HugeiconsIcon icon={MapsIcon} className="mr-1.5 size-3.5" />
							)}
							{feeSet
								? creatingProject
									? "Creating…"
									: "Create signing project"
								: "Set fee on document first"}
						</Button>
						{!feeSet ? (
							<p className="text-xs text-amber-600 dark:text-amber-500">
								A notarization fee must already be set on this document (usually from the quote)
								before a signing project can be created.
							</p>
						) : null}
					</div>
				) : (
					<DocumentActions
						meetingId={appointmentId}
						documentId={attachment.fileObjectId}
						hasDoconchainProject={hasDcProject || isQsignDocument}
						documentName={docName}
						participants={participants}
						participantsLoaded={participantsLoaded}
						isEnp={false}
						canManageSigning
						enpUserId={enpUserId}
						currentUserId={currentUserId}
						currentUserEmail={currentUserEmail}
						onSignClick={() => {
							toast.message("The ENP signs the notarial seal in the live meeting.")
						}}
						isLocallySigned={() => false}
						isSigningThisDocument={false}
						isSigningPending={false}
						onPlotClick={documentPlotting.handlePlotClick}
						isPlottingThisDocument={documentPlotting.plottingDocumentId === attachment.fileObjectId}
						isPlottingPending={Boolean(documentPlotting.plottingDocumentId)}
						isPreSigned={isPreSigned}
						presignedEnpDoconchain={isPreSigned && (hasDcProject || isQsignDocument)}
						treatAsQsign={isQsignDocument}
						sessionMode={sessionMode}
						clientUserId={clientUserId}
						expectedSessionSignerCount={expectedSessionSignerCount}
						documentExpectedSessionSignerCount={attachment.expectedSessionSignerCount}
						plotReturnTo="secretary"
					/>
				)}
			</CardContent>
		</Card>
	)
}

export function SecretaryAppointmentSigningContent({ appointmentId }: { appointmentId: string }) {
	const profileQ = useAuthProfileMeQuery()
	const appointmentQ = useAppointmentQuery(appointmentId)
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const participantsQ = useMeetingSignerParticipantsQuery(appointmentId)
	const createProject = useCreateMeetingDocumentProjectMutation(appointmentId)
	const documentPlotting = useMeetingPlotting(appointmentId)

	const apt = appointmentQ.data
	const attachments = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
	const participants = (participantsQ.data as SignerParticipant[] | undefined) ?? []
	const plotDialogOpen = Boolean(documentPlotting.plotConfirmDocumentId)

	async function handleCreateProject(fileObjectId: string) {
		try {
			await createProject.mutateAsync({ fileObjectId })
			toast.success("Signing project created. You can add signers and plot fields.")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not create signing project."))
		}
	}

	if (appointmentQ.isPending || attachmentsQ.isPending) {
		return (
			<div className="space-y-4 p-4 md:p-6">
				<Skeleton className="h-8 w-64" />
				<Skeleton className="h-40 w-full" />
				<Skeleton className="h-40 w-full" />
			</div>
		)
	}

	if (appointmentQ.isError || !apt) {
		return (
			<div className="space-y-4 p-4 md:p-6">
				<p className="text-destructive text-sm">
					{getOrpcMutationErrorMessage(appointmentQ.error, "Could not load this appointment.")}
				</p>
				<Link
					href={"/secretary/requests?when=in_session" as Route}
					className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
				>
					Back to requests
				</Link>
			</div>
		)
	}

	const inSession = apt.status === "in_session"
	const canPrepSigning = inSession || apt.status === "confirmed"
	const canViewEdst = canPrepSigning || apt.status === "ended"
	const requestsBackHref = (
		inSession ? "/secretary/requests?when=in_session" : "/secretary/requests?when=upcoming"
	) as Route

	return (
		<div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-2">
					<Link
						href={requestsBackHref}
						className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 h-8 px-2")}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="mr-1 size-3.5" />
						Requests
					</Link>
					<div className="space-y-1">
						<h1 className="text-xl font-semibold tracking-tight">{apt.title}</h1>
						<p className="text-muted-foreground text-sm">
							{canPrepSigning && !inSession
								? "Enter eDST receipt details first when stamps are attached, then add Blockchain signers and plot signature fields before the meeting. Once the session starts, parties only need to Sign Document. The ENP still signs the notarial seal."
								: "Enter eDST receipt details when stamps are attached, then add Blockchain signers and plot signature fields. The ENP still signs the notarial seal."}
						</p>
					</div>
				</div>
				<Badge variant={inSession ? "default" : "secondary"}>
					{appointmentStatusLabel(apt.status)}
				</Badge>
			</div>

			{!canPrepSigning && apt.status !== "ended" ? (
				<Card>
					<CardContent className="pt-6">
						<p className="text-muted-foreground text-sm leading-relaxed">
							eDST setup, signer assignment, and plotting are available after the booking is{" "}
							<span className="font-medium">confirmed</span> (pre-meeting prep) or while it is{" "}
							<span className="font-medium">in session</span>.
						</p>
					</CardContent>
				</Card>
			) : null}

			{canViewEdst ? <EdstDetailsCard source="appointment" id={appointmentId} /> : null}

			{canPrepSigning && attachments.length === 0 ? (
				<Card>
					<CardContent className="pt-6">
						<p className="text-muted-foreground text-sm">
							{apt.sessionMode === "in_person"
								? "This is an in-person session. The ENP handles the documents with QuickSign at the office, so there are no online signers or fields to prepare here."
								: "No session documents are linked yet. Documents appear here after they are attached to the appointment."}
						</p>
					</CardContent>
				</Card>
			) : null}

			{canPrepSigning
				? attachments.map((attachment, index) => (
						<SecretarySigningDocumentCard
							key={attachment.fileObjectId}
							appointmentId={appointmentId}
							attachment={attachment}
							index={index}
							participants={participants}
							participantsLoaded={participantsQ.isSuccess}
							enpUserId={apt.enpId}
							clientUserId={apt.clientId}
							sessionMode={apt.sessionMode}
							expectedSessionSignerCount={apt.expectedSessionSignerCount}
							currentUserId={profileQ.data?.id}
							currentUserEmail={profileQ.data?.email}
							documentPlotting={documentPlotting}
							onCreateProject={handleCreateProject}
							creatingProject={
								createProject.isPending &&
								createProject.variables?.fileObjectId === attachment.fileObjectId
							}
						/>
					))
				: null}

			<DynamicPlotConfirmDialog
				open={plotDialogOpen}
				onOpenChange={open => {
					if (!open && !documentPlotting.isConfirmingPlot) {
						documentPlotting.setPlotConfirmDocumentId(null)
					}
				}}
				documentName={documentPlotting.plotConfirmDocumentName}
				isConfirming={documentPlotting.isConfirmingPlot}
				onConfirm={() => void documentPlotting.handleConfirmPlotDone()}
				onDecline={() => void documentPlotting.handleDeclinePlotDone()}
			/>
		</div>
	)
}
