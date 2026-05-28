"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	AppointmentAttachment,
	ListMeetingDocumentSignersResult,
	MeetingSignerParticipant,
	UserProfile,
} from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { formatMeetingDocumentType } from "@/features/appointments/lib/meeting-document-types"
import {
	downloadNotarizedPdfFromApiUrl,
	notarizedPdfOpenErrorMessage,
	openNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { uploadAppointmentAttachmentFile } from "@/features/appointments/lib/upload-appointment-file"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { env } from "@/env"

import {
	useAppointmentAttachmentsQuery,
	useCreateMeetingDocumentProjectMutation,
	useLinkMeetingDocumentMutation,
	useListMeetingDocumentSignersQuery,
	useMeetingSignerParticipantsQuery,
	usePrincipalMeetingDocumentUploadMutation,
} from "../../api/meeting.hooks"
import type { useDocumentSigning } from "../../api/use-document-signing"
import { DocumentActions } from "./document/document-actions"
import type { SignerParticipant } from "./document/meeting-signer-types"
import { UploadDocumentModal } from "./upload-document-modal"

function fallbackFileLabel(att: AppointmentAttachment, index: number): string {
	if (att.mimeType.includes("pdf")) return `Document ${index + 1}.pdf`
	if (att.mimeType.startsWith("image/")) return `Image ${index + 1}`
	return `Attachment ${index + 1}`
}

function formatBytes(bytes: number | undefined): string {
	if (!bytes || bytes <= 0) return "Unknown size"
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function mimeLabel(mime: string): string {
	if (mime.includes("pdf")) return "PDF"
	if (mime.includes("wordprocessingml")) return "DOCX"
	if (mime.startsWith("image/")) return "Image"
	return mime.split("/").pop()?.toUpperCase() ?? "File"
}

function DocumentInstrumentCard({
	attachment,
	index,
	apiBaseWithoutSlash,
	meetingId,
	participants,
	participantsLoaded,
	isEnp,
	enpUserId,
	currentUserId,
	currentUserEmail,
	documentSigning,
	createProject,
}: {
	attachment: AppointmentAttachment
	index: number
	apiBaseWithoutSlash: string
	meetingId: string
	participants: SignerParticipant[]
	participantsLoaded: boolean
	isEnp: boolean
	enpUserId: string | undefined
	currentUserId: string | undefined
	currentUserEmail: string | undefined
	documentSigning: ReturnType<typeof useDocumentSigning>
	createProject: ReturnType<typeof useCreateMeetingDocumentProjectMutation>
}) {
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, attachment.fileObjectId, {
		pollWhileSigning: true,
	})
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const signersStatusLoading = signersQ.isPending && signersResult === undefined
	const plotCompletedAt = signersResult?.plotCompletedAt
	const isPlotted = documentSigning.isDocumentPlotted(attachment.fileObjectId, plotCompletedAt)
	const signingComplete = signersResult?.completed ?? false
	const notarizedPdfBase = `${apiBaseWithoutSlash}/v1/sessions/meetings/${meetingId}/documents/${attachment.fileObjectId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const originalHref = `${apiBaseWithoutSlash}/v1/files/${attachment.fileObjectId}`
	const docName = attachment.documentName?.trim() || fallbackFileLabel(attachment, index)
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`
	const typeLabel = formatMeetingDocumentType(attachment.documentType)
	const sizeText = formatBytes(attachment.sizeBytes)

	const [notarizedPdfOpening, setNotarizedPdfOpening] = React.useState(false)
	const hasDoconchainProject = Boolean(attachment.doconchainProjectUuid?.trim())
	const isPrincipalUpload = attachment.uploadedByPrincipal === true
	const isCreatingProjectThis =
		createProject.isPending && createProject.variables?.fileObjectId === attachment.fileObjectId

	async function handleCreateProject() {
		try {
			await createProject.mutateAsync({ fileObjectId: attachment.fileObjectId })
			toast.success("Signing project created. You can now add signers.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not create the signing project."))
		}
	}

	async function handleViewNotarizedPdf() {
		setNotarizedPdfOpening(true)
		try {
			await openNotarizedPdfFromApiUrl(notarizedViewHref)
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setNotarizedPdfOpening(false)
		}
	}

	async function handleDownloadNotarizedPdf() {
		setNotarizedPdfOpening(true)
		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName)
		} catch (e) {
			toast.error(notarizedPdfOpenErrorMessage(e))
		} finally {
			setNotarizedPdfOpening(false)
		}
	}

	return (
		<Card className="flex min-h-0 flex-col overflow-visible shadow-sm">
			<CardHeader className="space-y-2 px-3 pt-4 pb-3">
				<CardTitle className="flex flex-col gap-2 text-sm leading-snug font-semibold sm:flex-row sm:items-start">
					<div className="flex shrink-0 items-start gap-2">
						<span className="text-muted-foreground mt-0.5 text-xs">≡</span>
						<span className="bg-muted inline-flex size-7 shrink-0 items-center justify-center rounded-md text-sm">
							📄
						</span>
					</div>
					<div className="min-w-0 flex-1 space-y-1.5">
						<p className="text-sm leading-snug font-medium break-words">{docName}</p>
						<p className="text-muted-foreground text-xs">
							<span className="font-medium">Type:</span> {typeLabel}
						</p>
					</div>
				</CardTitle>
				<CardDescription className="text-muted-foreground text-xs leading-relaxed">
					{isPrincipalUpload
						? "Uploaded by the principal during this session."
						: "Uploaded for this session."}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-3 px-3 pt-0 pb-4">
				<p className="text-muted-foreground text-xs">
					{sizeText} • {mimeLabel(attachment.mimeType)}
				</p>
				{!hasDoconchainProject ? (
					isEnp ? (
						<div className="flex flex-col gap-2 rounded-md border border-dashed p-3">
							<p className="text-xs leading-relaxed">
								{isPrincipalUpload
									? "The principal added this document. Create the signing project to plot signatures and assign signers."
									: "Create the signing project to plot signatures and assign signers."}
							</p>
							<Button
								type="button"
								size="sm"
								className="w-full sm:w-auto"
								disabled={isCreatingProjectThis}
								onClick={() => void handleCreateProject()}
							>
								{isCreatingProjectThis ? "Creating project…" : "Initiate Signing Process"}
							</Button>
						</div>
					) : (
						<p className="text-muted-foreground text-xs leading-relaxed">
							Waiting for the ENP to create the signing project for this document.
						</p>
					)
				) : null}
				<div className="flex flex-col gap-2">
					{signersStatusLoading ? (
						<p className="text-muted-foreground text-xs">Loading document status…</p>
					) : signingComplete ? (
						<>
							<p className="text-xs font-medium text-green-600 dark:text-green-500">
								{notarizedPdfOpening
									? "Loading notarized PDF…"
									: "All signers signed — use View or Download for the notarized PDF"}
							</p>
							<div className="flex flex-wrap gap-2">
								<Button
									type="button"
									size="sm"
									title="Sealed notarized PDF from DocOnChain"
									disabled={notarizedPdfOpening}
									onClick={() => void handleViewNotarizedPdf()}
								>
									{notarizedPdfOpening ? "Loading PDF…" : "View"}
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									title="Sealed notarized PDF from DocOnChain"
									disabled={notarizedPdfOpening}
									onClick={() => void handleDownloadNotarizedPdf()}
								>
									Download
								</Button>
							</div>
						</>
					) : (
						<div className="flex flex-wrap gap-2">
							<a
								href={originalHref}
								target="_blank"
								rel="noopener noreferrer"
								title="Original upload (requires sign-in)"
								className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
							>
								View
							</a>
							<a
								href={originalHref}
								download={downloadName}
								title="Original upload (requires sign-in)"
								className={cn(buttonVariants({ variant: "outline", size: "sm" }), "inline-flex")}
							>
								Download
							</a>
						</div>
					)}
				</div>
				<DocumentActions
					meetingId={meetingId}
					documentId={attachment.fileObjectId}
					projectUuid={attachment.doconchainProjectUuid?.trim() || null}
					hasDoconchainProject={Boolean(attachment.doconchainProjectUuid?.trim())}
					participants={participants}
					participantsLoaded={participantsLoaded}
					isEnp={isEnp}
					enpUserId={enpUserId}
					currentUserId={currentUserId}
					currentUserEmail={currentUserEmail}
					onPlotSignature={documentId => {
						const uuid = attachment.doconchainProjectUuid?.trim() ?? ""
						const email = currentUserEmail ?? ""
						void documentSigning.handleSignClick(uuid, email, documentId, true)
					}}
					onSignClick={documentSigning.handleSignClick}
					onPreGenerateSignLink={documentSigning.preGenerateSignLink}
					isLocallySigned={documentSigning.isLocallySigned}
					isPlottingThisDocument={documentSigning.plottingDocumentId === attachment.fileObjectId}
					isSigningThisDocument={documentSigning.signingDocumentId === attachment.fileObjectId}
					isSigningPending={documentSigning.isSigningPending}
					isPlottingAction={documentSigning.isPlottingAction}
					isDocumentPlotted={isPlotted}
				/>
			</CardContent>
		</Card>
	)
}

export function SessionDocumentsPanel({
	appointmentId,
	isEnp,
	documentSigning,
}: {
	appointmentId: string
	isEnp: boolean
	documentSigning: ReturnType<typeof useDocumentSigning>
}) {
	const [uploadOpen, setUploadOpen] = React.useState(false)
	const q = useAppointmentAttachmentsQuery(appointmentId)
	const linkDoc = useLinkMeetingDocumentMutation(appointmentId)
	const principalUpload = usePrincipalMeetingDocumentUploadMutation(appointmentId)
	const createProject = useCreateMeetingDocumentProjectMutation(appointmentId)
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const subOrgId = profile?.subOrgId ?? null
	const participantsQ = useMeetingSignerParticipantsQuery(appointmentId)
	const items = React.useMemo(() => {
		const raw = (q.data as AppointmentAttachment[] | undefined) ?? []
		return [...raw].sort((a, b) => new Date(b.linkedAt).getTime() - new Date(a.linkedAt).getTime())
	}, [q.data])
	const participants = React.useMemo((): SignerParticipant[] => {
		const raw = (participantsQ.data as MeetingSignerParticipant[] | undefined) ?? []
		return raw.map(p => ({
			userId: p.userId,
			displayName: p.displayName,
			email: p.email,
			role: p.role,
		}))
	}, [participantsQ.data])
	const enpUserId = React.useMemo(
		() => participants.find(p => p.role === "enp")?.userId,
		[participants]
	)
	const currentUserId = profile?.id
	const currentUserEmail = profile?.email
	const participantsLoaded = participantsQ.isSuccess
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")

	async function handleUpload(payload: { file: File; documentName: string; documentType: string }) {
		try {
			if (isEnp) {
				if (!subOrgId) {
					toast.error(
						"Your profile is missing an organization context. Complete ENP setup and try again."
					)
					return
				}
				const { fileObjectId } = await uploadAppointmentAttachmentFile({
					file: payload.file,
					subOrgId,
				})
				await linkDoc.mutateAsync({
					fileObjectId,
					documentName: payload.documentName,
					documentType: payload.documentType,
				})
			} else {
				await principalUpload.mutateAsync({
					file: payload.file,
					documentName: payload.documentName,
					documentType: payload.documentType,
				})
			}
			toast.success(`"${payload.documentName}" uploaded`)
			setUploadOpen(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not upload the document."))
		}
	}

	const isUploadSubmitting = isEnp ? linkDoc.isPending : principalUpload.isPending

	return (
		<div className="space-y-4 pb-1">
			<div className="space-y-2">
				<h3 className="text-sm font-semibold tracking-tight">Documents</h3>
				<p className="text-muted-foreground max-w-prose text-xs leading-relaxed">
					{isEnp
						? "Upload instruments for this live session. Everyone in the meeting can view them here."
						: "Upload documents for this session. The ENP will create the signing project."}
				</p>
				<details className="bg-muted/40 rounded-md border px-3 py-2">
					<summary className="cursor-pointer list-none text-xs font-medium">
						Signing flow (4 steps)
					</summary>
					<ol className="mt-2 space-y-1.5 pl-4 text-xs leading-relaxed">
						<li>
							<span className="font-medium">Upload document:</span> add the exact PDF/DOCX to be signed
							and set the correct document type.
						</li>
						<li>
							<span className="font-medium">Add signers:</span> assign each signer to the document and
							verify the participant identity/email before proceeding.
						</li>
						<li>
							<span className="font-medium">Plot signatures:</span> place each signature/initial field on
							the right page and map it to the correct signer.
						</li>
						<li>
							<span className="font-medium">Sign and finalize:</span> complete signing in order, confirm
							all signers are done, then view/download the notarized PDF.
						</li>
					</ol>
				</details>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="w-full sm:w-auto"
					onClick={() => setUploadOpen(true)}
				>
					+ Upload document
				</Button>
			</div>

			{q.isError ? (
				<p className="text-destructive text-xs leading-relaxed" role="alert">
					Could not load documents ({q.error instanceof Error ? q.error.message : "request failed"}
					).
				</p>
			) : null}
			{q.isLoading ? <p className="text-muted-foreground text-xs">Loading documents…</p> : null}
			{!q.isLoading && items.length === 0 ? (
				<Card className="shadow-sm">
					<CardContent className="text-muted-foreground px-3 py-6 text-xs leading-relaxed">
						No documents uploaded yet. Use Upload document to add one.
					</CardContent>
				</Card>
			) : null}
			<div className="flex flex-col gap-4">
				{items.map((att, idx) => (
					<DocumentInstrumentCard
						key={att.id}
						attachment={att}
						index={idx}
						apiBaseWithoutSlash={base}
						meetingId={appointmentId}
						participants={participants}
						participantsLoaded={participantsLoaded}
						isEnp={isEnp}
						enpUserId={enpUserId}
						currentUserId={currentUserId}
						currentUserEmail={currentUserEmail}
						documentSigning={documentSigning}
						createProject={createProject}
					/>
				))}
			</div>

			<UploadDocumentModal
				open={uploadOpen}
				onOpenChange={setUploadOpen}
				isSubmitting={isUploadSubmitting}
				onSubmit={handleUpload}
			/>
		</div>
	)
}
