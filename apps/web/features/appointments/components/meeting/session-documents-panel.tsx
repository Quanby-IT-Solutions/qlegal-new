"use client"

import * as React from "react"
import { toast } from "sonner"

import type {
	AppointmentAttachment,
	ListMeetingDocumentSignerAssignmentsResult,
	ListMeetingDocumentSignersResult,
	MeetingSignerParticipant,
	UserProfile,
} from "@repo/contracts"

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
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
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
	useDeleteMeetingDocumentMutation,
	useLinkMeetingDocumentMutation,
	useListMeetingDocumentSignerAssignmentsQuery,
	useListMeetingDocumentSignersQuery,
	useMeetingSignerParticipantsQuery,
	usePrincipalMeetingDocumentUploadMutation,
	useUpdateMeetingDocumentFeeMutation,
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

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function documentDisplayName(att: AppointmentAttachment, index: number): string {
	return att.documentName?.trim() || fallbackFileLabel(att, index)
}

function summarizeDocumentFees(items: AppointmentAttachment[]): {
	totalFeePhp: number
	pricedCount: number
	unpricedCount: number
} {
	let totalFeePhp = 0
	let pricedCount = 0
	for (const item of items) {
		if (typeof item.feePhp === "number" && item.feePhp > 0) {
			totalFeePhp += item.feePhp
			pricedCount += 1
		}
	}
	return {
		totalFeePhp,
		pricedCount,
		unpricedCount: items.length - pricedCount,
	}
}

function MeetingDocumentsPosTotal({
	items,
	isEnp,
	isClient,
	stickyFooter = false,
}: {
	items: AppointmentAttachment[]
	isEnp: boolean
	isClient: boolean
	stickyFooter?: boolean
}) {
	const feeSummary = summarizeDocumentFees(items)

	return (
		<div
			className={cn(
				"border-foreground/15 bg-card overflow-hidden rounded-lg border",
				stickyFooter ? "shadow-none" : "shadow-sm"
			)}
			aria-label="Session fees total"
		>
			<div
				className={cn(
					"border-foreground/10 bg-muted/50 border-b px-3",
					stickyFooter ? "py-1.5" : "px-4 py-2"
				)}
			>
				<p className="text-center text-[10px] font-semibold tracking-[0.2em] uppercase">
					Session charges
				</p>
			</div>
			<div
				className={cn(
					"space-y-0 font-mono text-xs",
					stickyFooter ? "px-3 py-2" : "px-4 py-3"
				)}
			>
				<ul
					className={cn(
						"space-y-2",
						stickyFooter && items.length > 2 && "max-h-20 overflow-y-auto overscroll-y-contain pr-1"
					)}
				>
					{items.map((att, idx) => {
						const name = documentDisplayName(att, idx)
						const fee =
							typeof att.feePhp === "number" && att.feePhp > 0 ? att.feePhp : null
						return (
							<li
								key={att.id}
								className="flex items-start justify-between gap-3 border-b border-dashed border-border/80 pb-2 last:border-0 last:pb-0"
							>
								<span className="line-clamp-2 min-w-0 flex-1 break-words leading-snug font-sans text-foreground">
									{name}
								</span>
								<span
									className={cn(
										"shrink-0 tabular-nums",
										fee !== null ? "font-medium text-foreground" : "text-muted-foreground"
									)}
								>
									{fee !== null ? formatFeePhp(fee) : isEnp ? "—" : "Pending"}
								</span>
							</li>
						)
					})}
				</ul>
				<div className="border-foreground/20 my-3 border-t border-double" />
				<div className="flex items-center justify-between gap-4 font-sans text-xs text-muted-foreground">
					<span>
						{items.length} item{items.length === 1 ? "" : "s"}
						{feeSummary.pricedCount < items.length
							? ` · ${feeSummary.pricedCount} priced`
							: ""}
					</span>
					<span className="tabular-nums">
						{feeSummary.pricedCount === items.length && items.length > 0
							? "All priced"
							: feeSummary.pricedCount > 0
								? `${feeSummary.unpricedCount} awaiting fee`
								: isEnp
									? "Set fees above"
									: "Awaiting ENP"}
					</span>
				</div>
				<div className="border-foreground/15 mt-2 flex items-baseline justify-between gap-3 border-t pt-2.5">
					<span className="font-sans text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Total
					</span>
					<span className="text-base font-semibold tabular-nums">
						{formatFeePhp(feeSummary.totalFeePhp)}
					</span>
				</div>
				{feeSummary.unpricedCount > 0 ? (
					<p className="text-muted-foreground mt-2 text-center font-sans text-[11px] leading-relaxed">
						{isEnp
							? "Total updates when every document has a notarization fee."
							: "Total will update after the ENP sets fees on all documents."}
					</p>
				) : feeSummary.totalFeePhp > 0 ? (
					<p className="text-muted-foreground mt-2 text-center font-sans text-[11px] leading-relaxed">
						{isClient
							? "Pay this total in the Payment tab via QRPH."
							: "The client pays this total in their Payment tab."}
					</p>
				) : null}
			</div>
		</div>
	)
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
	const assignmentsQ = useListMeetingDocumentSignerAssignmentsQuery(
		meetingId,
		attachment.fileObjectId
	)
	const updateFee = useUpdateMeetingDocumentFeeMutation(meetingId)
	const deleteDocument = useDeleteMeetingDocumentMutation(meetingId)
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const assignments = assignmentsQ.data as ListMeetingDocumentSignerAssignmentsResult | undefined
	const signersStatusLoading = signersQ.isPending && signersResult === undefined
	const plotCompletedAt = signersResult?.plotCompletedAt
	const isPlotted = documentSigning.isDocumentPlotted(attachment.fileObjectId, plotCompletedAt)
	const signingComplete = signersResult?.completed ?? false
	const notarizedPdfBase = `${apiBaseWithoutSlash}/v1/sessions/meetings/${meetingId}/documents/${attachment.fileObjectId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const originalHref = `${apiBaseWithoutSlash}/v1/files/${attachment.fileObjectId}`
	const docName = documentDisplayName(attachment, index)
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`
	const typeLabel = formatMeetingDocumentType(attachment.documentType)
	const sizeText = formatBytes(attachment.sizeBytes)

	const [notarizedPdfOpening, setNotarizedPdfOpening] = React.useState(false)
	const [feeDialogOpen, setFeeDialogOpen] = React.useState(false)
	const [feeInput, setFeeInput] = React.useState("")
	const [feeInputError, setFeeInputError] = React.useState<string | null>(null)
	const [feeDraft, setFeeDraft] = React.useState(
		attachment.feePhp !== null && attachment.feePhp !== undefined ? String(attachment.feePhp) : ""
	)
	const [feeDraftError, setFeeDraftError] = React.useState<string | null>(null)
	const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
	const hasDoconchainProject = Boolean(attachment.doconchainProjectUuid?.trim())
	const isPrincipalUpload = attachment.uploadedByPrincipal === true
	const isCreatingProjectThis =
		createProject.isPending && createProject.variables?.fileObjectId === attachment.fileObjectId
	const assignedSignerCount = assignments?.signers.length ?? 0
	const canDeleteDocument =
		isEnp && assignmentsQ.isSuccess && assignedSignerCount === 0 && !signingComplete
	const isUpdatingFeeThis =
		updateFee.isPending && updateFee.variables?.fileObjectId === attachment.fileObjectId
	const isDeletingThis =
		deleteDocument.isPending && deleteDocument.variables?.fileObjectId === attachment.fileObjectId

	function parseFeePhp(raw: string): number | null {
		const trimmed = raw.trim().replace(/,/g, "")
		if (!trimmed) return null
		const n = Number.parseFloat(trimmed)
		if (!Number.isFinite(n) || n <= 0) return null
		return Math.round(n)
	}

	const savedFeePhp = attachment.feePhp ?? null
	const draftFeePhp = parseFeePhp(feeDraft)
	const feeIsDirty = draftFeePhp !== null && draftFeePhp !== savedFeePhp

	React.useEffect(() => {
		setFeeDraft(
			attachment.feePhp !== null && attachment.feePhp !== undefined ? String(attachment.feePhp) : ""
		)
		setFeeDraftError(null)
	}, [attachment.feePhp])

	function openCreateProjectFlow() {
		if (attachment.feePhp !== null && attachment.feePhp !== undefined && attachment.feePhp > 0) {
			void submitCreateProject(attachment.feePhp)
			return
		}
		setFeeInput("")
		setFeeInputError(null)
		setFeeDialogOpen(true)
	}

	async function submitCreateProject(feePhp: number) {
		try {
			await createProject.mutateAsync({
				fileObjectId: attachment.fileObjectId,
				feePhp,
			})
			setFeeDialogOpen(false)
			toast.success("Signing project created. You can now add signers.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not create the signing project."))
		}
	}

	async function confirmFeeAndCreateProject() {
		const feePhp = parseFeePhp(feeInput)
		if (feePhp === null) {
			setFeeInputError("Enter a fee greater than zero (PHP).")
			return
		}
		await submitCreateProject(feePhp)
	}

	async function saveDocumentFee() {
		const feePhp = parseFeePhp(feeDraft)
		if (feePhp === null) {
			setFeeDraftError("Enter a fee greater than zero (PHP).")
			return
		}
		setFeeDraftError(null)
		try {
			await updateFee.mutateAsync({
				fileObjectId: attachment.fileObjectId,
				feePhp,
			})
			toast.success("Notarization fee updated.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not update the fee."))
		}
	}

	async function handleDeleteDocument() {
		try {
			await deleteDocument.mutateAsync({ fileObjectId: attachment.fileObjectId })
			setDeleteDialogOpen(false)
			toast.success("Document removed from this session.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not delete the document."))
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
					{isEnp ? (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="text-destructive hover:text-destructive ms-auto shrink-0"
							disabled={!canDeleteDocument || isDeletingThis}
							onClick={() => setDeleteDialogOpen(true)}
							title={
								canDeleteDocument
									? "Remove this document from the session"
									: "Delete is only available before signers are assigned"
							}
						>
							{isDeletingThis ? "Deleting…" : "Delete"}
						</Button>
					) : null}
				</CardTitle>
				<CardDescription className="text-muted-foreground text-xs leading-relaxed">
					{isPrincipalUpload
						? "Uploaded by the principal during this session."
						: "Uploaded for this session."}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-1 flex-col gap-3 px-3 pt-0 pb-4">
				{isEnp ? (
					<div className="space-y-1.5 rounded-md border border-dashed p-3">
						<Label htmlFor={`fee-edit-${attachment.fileObjectId}`}>Notarization fee (PHP)</Label>
						<div className="flex flex-wrap items-end gap-2">
							<Input
								id={`fee-edit-${attachment.fileObjectId}`}
								type="number"
								min={1}
								step={1}
								inputMode="numeric"
								className="max-w-[10rem]"
								value={feeDraft}
								onChange={e => {
									setFeeDraft(e.target.value)
									setFeeDraftError(null)
								}}
								disabled={isUpdatingFeeThis}
							/>
							<Button
								type="button"
								size="sm"
								variant="secondary"
								disabled={!feeIsDirty || isUpdatingFeeThis}
								onClick={() => void saveDocumentFee()}
							>
								{isUpdatingFeeThis ? "Saving…" : "Save fee"}
							</Button>
						</div>
						{feeDraftError ? (
							<p className="text-destructive text-xs" role="alert">
								{feeDraftError}
							</p>
						) : (
							<p className="text-muted-foreground text-xs">
								{savedFeePhp !== null && savedFeePhp !== undefined && savedFeePhp > 0
									? `Saved: ₱${savedFeePhp.toLocaleString()}. You can change this until signing is underway.`
									: "Set the fee for this instrument (required before creating the signing project)."}
							</p>
						)}
					</div>
				) : savedFeePhp !== null && savedFeePhp !== undefined && savedFeePhp > 0 ? (
					<p className="text-muted-foreground text-xs">
						<span className="font-medium">Fee:</span> ₱{savedFeePhp.toLocaleString()}
					</p>
				) : null}
				<p className="text-muted-foreground text-xs">
					{sizeText} • {mimeLabel(attachment.mimeType)}
				</p>
				{isEnp && !canDeleteDocument && assignmentsQ.isSuccess && assignedSignerCount > 0 ? (
					<p className="text-muted-foreground text-xs">
						This document cannot be deleted after signers have been assigned.
					</p>
				) : null}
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
								onClick={() => openCreateProjectFlow()}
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
				<AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
					<AlertDialogContent size="sm">
						<AlertDialogHeader>
							<AlertDialogTitle>Delete document?</AlertDialogTitle>
							<AlertDialogDescription>
								Remove &quot;{docName}&quot; from this session. This cannot be undone. You can only
								delete documents that do not have signers assigned yet.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={isDeletingThis}>Cancel</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={isDeletingThis}
								onClick={() => void handleDeleteDocument()}
							>
								{isDeletingThis ? "Deleting…" : "Delete document"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>

				<Dialog open={feeDialogOpen} onOpenChange={setFeeDialogOpen}>
					<DialogContent className="max-w-sm">
						<DialogHeader>
							<DialogTitle>Notarization fee</DialogTitle>
							<DialogDescription>
								Set the fee for this instrument before creating the signing project. It is recorded
								for the notarial book.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-1.5">
							<Label htmlFor={`fee-php-${attachment.fileObjectId}`}>Fee (PHP)</Label>
							<Input
								id={`fee-php-${attachment.fileObjectId}`}
								type="number"
								min={1}
								step={1}
								inputMode="numeric"
								value={feeInput}
								onChange={e => {
									setFeeInput(e.target.value)
									setFeeInputError(null)
								}}
								placeholder="e.g. 500"
							/>
							{feeInputError ? (
								<p className="text-destructive text-xs" role="alert">
									{feeInputError}
								</p>
							) : null}
						</div>
						<DialogFooter className="gap-2 sm:gap-0">
							<Button
								type="button"
								variant="outline"
								onClick={() => setFeeDialogOpen(false)}
								disabled={isCreatingProjectThis}
							>
								Cancel
							</Button>
							<Button
								type="button"
								disabled={isCreatingProjectThis}
								onClick={() => void confirmFeeAndCreateProject()}
							>
								{isCreatingProjectThis ? "Creating…" : "Continue"}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>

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
	isClient,
	documentSigning,
}: {
	appointmentId: string
	isEnp: boolean
	isClient: boolean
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

	async function handleUpload(payload: {
		file: File
		documentName: string
		documentType: string
		feePhp?: number
	}) {
		try {
			if (isEnp) {
				if (!subOrgId) {
					toast.error(
						"Your profile is missing an organization context. Complete ENP setup and try again."
					)
					return
				}
				if (payload.feePhp === null || payload.feePhp === undefined || payload.feePhp <= 0) {
					toast.error("Enter a notarization fee greater than zero (PHP).")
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
					feePhp: payload.feePhp,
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
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-y-contain pb-2">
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
							<span className="font-medium">Upload document:</span> add the exact PDF/DOCX to be
							signed and set the correct document type.
						</li>
						<li>
							<span className="font-medium">Add signers:</span> assign each signer to the document
							and verify the participant identity/email before proceeding.
						</li>
						<li>
							<span className="font-medium">Plot signatures:</span> place each signature/initial
							field on the right page and map it to the correct signer.
						</li>
						<li>
							<span className="font-medium">Sign and finalize:</span> complete signing in order,
							confirm all signers are done, then view/download the notarized PDF.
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
			</div>

			{!q.isLoading && items.length > 0 ? (
				<div className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/85 z-10 shrink-0 border-t pt-2 shadow-[0_-6px_16px_-6px_rgba(0,0,0,0.25)] backdrop-blur-sm">
					<MeetingDocumentsPosTotal
						items={items}
						isEnp={isEnp}
						isClient={isClient}
						stickyFooter
					/>
				</div>
			) : null}

			<UploadDocumentModal
				open={uploadOpen}
				onOpenChange={setUploadOpen}
				isSubmitting={isUploadSubmitting}
				isEnp={isEnp}
				onSubmit={handleUpload}
			/>
		</div>
	)
}
