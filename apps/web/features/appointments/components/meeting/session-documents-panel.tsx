"use client"

import * as React from "react"
import { ArrowDown01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
	FEE_REMARKS_REQUIRED_MESSAGE,
	type Appointment,
	type AppointmentAttachment,
	type AppointmentBookedDocumentType,
	type IenAttestationRole,
	type ListMeetingDocumentSignerAssignmentsResult,
	type ListMeetingDocumentSignersResult,
	type MeetingPaymentStatus,
	type MeetingSignerParticipant,
	type UserProfile,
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
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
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
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { useQlegalSocketConnected } from "@/services/ws/ws-client"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import { FeeRemarksField } from "@/features/appointments/components/external-paid-quote-statement"
import { canUploadMeetingDocuments } from "@/features/appointments/lib/consultation-meeting-access"
import {
	canDownloadSessionChargesReceipt,
	lineItemsFromAttachments,
	meetingDocumentDisplayName,
	type SessionChargesExportInput,
} from "@/features/appointments/lib/export-session-charges"
import { formatMeetingDocumentType } from "@/features/appointments/lib/meeting-document-types"
import { resolveExtensionDisplayUnit } from "@/features/appointments/lib/meeting-extension-copy"
import {
	downloadNotarizedPdfFromApiUrl,
	fetchNotarizedPdfBlob,
	invalidateNotarizedPdfClientCache,
	notifyNotarizedPdfOpenFailure,
	viewNotarizedPdfFromApiUrl,
} from "@/features/appointments/lib/open-notarized-pdf"
import { uploadAppointmentAttachmentFile } from "@/features/appointments/lib/upload-appointment-file"
import { useNotarizedPdfPrefetch } from "@/features/appointments/lib/use-notarized-pdf-prefetch"
import { useNotarizedPdfViewCooldown } from "@/features/appointments/lib/use-notarized-pdf-view-cooldown"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpLocationAnchorCard } from "@/features/quicksign/components/enp-location-anchor-card"
import { env } from "@/env"

import {
	useAppointmentAttachmentsQuery,
	useAppointmentBookedDocumentTypesQuery,
	useCreateMeetingDocumentProjectMutation,
	useDeleteMeetingDocumentMutation,
	useLinkMeetingDocumentMutation,
	useListMeetingDocumentSignerAssignmentsQuery,
	useListMeetingDocumentSignersQuery,
	useMeetingClientKycIdQuery,
	useMeetingEnpKycIdQuery,
	useMeetingSignerParticipantsQuery,
	useMeetingSigningUpdatedSync,
	usePrincipalMeetingDocumentUploadMutation,
	useUpdateMeetingDocumentFeeMutation,
} from "../../api/meeting.hooks"
import type { useDocumentSigning } from "../../api/use-document-signing"
import type { useMeetingPlotting } from "../../api/use-meeting-plotting"
import {
	isMeetingDocumentUploadLocked,
	isMeetingNotarizedPdfLocked,
} from "../../lib/meeting-access"
import {
	DocumentPreviewWithKycDialog,
	meetingKycImageContentUrl,
} from "./document-preview-with-kyc-dialog"
import { DocumentActions } from "./document/document-actions"
import type { SignerParticipant } from "./document/meeting-signer-types"
import { MeetingFeeBreakdownView } from "./meeting-fee-breakdown"
import { MeetingPaymentStatusStrip } from "./meeting-payment-status-strip"
import { SessionChargesExportButtons } from "./session-charges-export-buttons"
import { UploadDocumentModal } from "./upload-document-modal"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

function noopAnchorReady(_ready: boolean) {}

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

/** Parse whole-peso fee input for meeting document fees. */
function parseFeePhpInput(raw: string): number | null {
	const trimmed = raw.trim().replace(/,/g, "")
	if (!trimmed) return null
	const n = Number.parseInt(trimmed, 10)
	if (!Number.isFinite(n) || n < 0) return null
	return n
}

function feeDraftFromFeePhp(feePhp: number | null | undefined): string {
	if (feePhp === null || feePhp === undefined || !Number.isFinite(feePhp) || feePhp < 0) return ""
	return String(Math.floor(feePhp))
}

function attachmentNeedsSigningProjectInitiation(att: AppointmentAttachment): boolean {
	// A qsign project needs no DocOnChain envelope — the ceremony runs in-app.
	if (att.signingProvider === "qsign" && att.quicksignProjectId?.trim()) return false
	return !att.doconchainProjectUuid?.trim()
}

function resolveInitiationFeePhp(
	att: AppointmentAttachment,
	bookedTypes: AppointmentBookedDocumentType[]
): number | null {
	// Explicit ₱0 (retainer / waived with remarks) is a saved fee — same as per-document initiate.
	if (typeof att.feePhp === "number" && Number.isFinite(att.feePhp) && att.feePhp >= 0) {
		return Math.floor(att.feePhp)
	}
	if (att.enpDocumentTypeId) {
		const booked = bookedTypes.find(type => type.id === att.enpDocumentTypeId)
		if (booked && booked.pricePhpSnapshot > 0) return booked.pricePhpSnapshot
	}
	return null
}

function InitiateAllSigningDialog({
	open,
	onOpenChange,
	documents,
	feeDrafts,
	remarksDrafts,
	feeErrors,
	onFeeChange,
	onRemarksChange,
	isSubmitting,
	progress,
	onConfirm,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	documents: { fileObjectId: string; displayName: string }[]
	feeDrafts: Record<string, string>
	remarksDrafts: Record<string, string>
	feeErrors: Record<string, string | undefined>
	onFeeChange: (fileObjectId: string, value: string) => void
	onRemarksChange: (fileObjectId: string, value: string) => void
	isSubmitting: boolean
	progress: { current: number; total: number; name: string } | null
	onConfirm: () => void
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Initiate all signing projects</DialogTitle>
					<DialogDescription>
						Create signing projects for every document attached to this booking before plotting or
						signing.
					</DialogDescription>
				</DialogHeader>
				{progress ? (
					<div className="flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs">
						<Spinner className="size-4 shrink-0" />
						<span>
							Creating project {progress.current} of {progress.total}: {progress.name}
						</span>
					</div>
				) : (
					<div className="max-h-[min(40vh,16rem)] space-y-3 overflow-y-auto pr-1">
						{documents.map(doc => (
							<div key={doc.fileObjectId} className="space-y-1.5">
								<Label htmlFor={`initiate-all-fee-${doc.fileObjectId}`} className="text-xs">
									{doc.displayName}
								</Label>
								<Input
									id={`initiate-all-fee-${doc.fileObjectId}`}
									type="number"
									min={0}
									step={1}
									value={feeDrafts[doc.fileObjectId] ?? ""}
									onChange={event => onFeeChange(doc.fileObjectId, event.target.value)}
									placeholder="Fee (PHP)"
									disabled={isSubmitting}
								/>
								<FeeRemarksField
									id={`initiate-all-remarks-${doc.fileObjectId}`}
									value={remarksDrafts[doc.fileObjectId] ?? ""}
									onChange={value => onRemarksChange(doc.fileObjectId, value)}
									required={parseFeePhpInput(feeDrafts[doc.fileObjectId] ?? "") === 0}
									disabled={isSubmitting}
								/>
								{feeErrors[doc.fileObjectId] ? (
									<p className="text-destructive text-xs" role="alert">
										{feeErrors[doc.fileObjectId]}
									</p>
								) : null}
							</div>
						))}
					</div>
				)}
				<DialogFooter className="gap-2 sm:gap-0">
					<Button
						type="button"
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={isSubmitting}
					>
						Cancel
					</Button>
					<Button type="button" disabled={isSubmitting} onClick={onConfirm}>
						{isSubmitting
							? "Initiating…"
							: `Initiate ${documents.length} document${documents.length === 1 ? "" : "s"}`}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

/** Explicit 0 is already paid. null means the fee was never set. */
function formatFeePhp(amountPhp: number): string {
	return `₱${amountPhp.toLocaleString("en-PH")}`
}

function summarizeDocumentFees(items: AppointmentAttachment[]): {
	totalFeePhp: number
	pricedCount: number
	unpricedCount: number
} {
	let totalFeePhp = 0
	let pricedCount = 0
	for (const item of items) {
		if (typeof item.feePhp === "number" && Number.isFinite(item.feePhp) && item.feePhp >= 0) {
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
	appointmentId,
	appointmentTitle,
	items,
	isEnp,
	isClient,
	paymentStatus,
	stickyFooter = false,
	isConsultation = false,
}: {
	appointmentId: string
	appointmentTitle?: string
	items: AppointmentAttachment[]
	isEnp: boolean
	isClient: boolean
	paymentStatus?: MeetingPaymentStatus
	stickyFooter?: boolean
	isConsultation?: boolean
}) {
	const feeSummary = summarizeDocumentFees(items)
	const showPaymentStatus = paymentStatus?.required === true && (paymentStatus.totalFeePhp ?? 0) > 0
	const headerTotalPhp = paymentStatus?.breakdown?.totalPhp ?? feeSummary.totalFeePhp

	const exportInput: SessionChargesExportInput = {
		appointmentId,
		appointmentTitle,
		isConsultation,
		lineItems: lineItemsFromAttachments(items, meetingDocumentDisplayName),
		breakdown: paymentStatus?.breakdown,
		paymentOption: paymentStatus?.selectedPaymentBrand ?? null,
	}

	return (
		<Collapsible
			defaultOpen={!stickyFooter}
			className={cn(
				"border-foreground/15 bg-card overflow-hidden rounded-lg border",
				stickyFooter ? "shadow-none" : "shadow-sm"
			)}
		>
			<div
				className={cn(
					"hover:bg-muted/40 flex w-full items-center gap-2 transition-colors",
					stickyFooter ? "px-3 py-2" : "px-4 py-2.5"
				)}
			>
				<CollapsibleTrigger
					className="group flex min-w-0 flex-1 items-center gap-2 text-left"
					aria-label="Toggle session charges"
				>
					<div className="min-w-0 flex-1">
						<p className="text-[0.625rem] font-semibold tracking-[0.2em] uppercase">
							Session charges
						</p>
						<p className="mt-0.5 text-sm font-semibold tabular-nums">
							{formatFeePhp(headerTotalPhp)}
							{paymentStatus?.paid ? (
								<span className="text-muted-foreground ml-2 text-xs font-normal">· Paid</span>
							) : null}
							{(paymentStatus?.extensionFeeOwedPhp ?? 0) > 0 ? (
								<span className="ml-2 text-xs font-normal text-amber-700 dark:text-amber-400">
									· {formatFeePhp(paymentStatus!.extensionFeeOwedPhp!)} extension due
								</span>
							) : null}
						</p>
					</div>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						strokeWidth={2}
						className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-data-panel-open:rotate-180"
					/>
				</CollapsibleTrigger>
				{canDownloadSessionChargesReceipt(paymentStatus) ? (
					<SessionChargesExportButtons
						exportInput={exportInput}
						paymentStatus={paymentStatus}
						size="xs"
					/>
				) : null}
			</div>
			<CollapsibleContent>
				<div
					className={cn(
						"border-foreground/10 space-y-0 border-t font-mono text-xs",
						stickyFooter ? "px-3 py-2" : "px-4 py-3"
					)}
					aria-label="Session fees total"
				>
					<ul
						className={cn(
							"space-y-2",
							stickyFooter &&
								items.length > 2 &&
								"max-h-20 overflow-y-auto overscroll-y-contain pr-1"
						)}
					>
						{items.map((att, idx) => {
							const name = meetingDocumentDisplayName(att, idx)
							const fee =
								typeof att.feePhp === "number" && Number.isFinite(att.feePhp) && att.feePhp >= 0
									? att.feePhp
									: null
							return (
								<li
									key={att.id}
									className="border-border/80 flex items-start justify-between gap-3 border-b border-dashed pb-2 last:border-0 last:pb-0"
								>
									<span className="text-foreground line-clamp-2 min-w-0 flex-1 font-sans leading-snug break-words">
										{name}
									</span>
									<span
										className={cn(
											"shrink-0 tabular-nums",
											fee !== null ? "text-foreground font-medium" : "text-muted-foreground"
										)}
									>
										{fee !== null ? formatFeePhp(fee) : isEnp ? "—" : "Pending"}
									</span>
								</li>
							)
						})}
					</ul>
					<div className="border-foreground/20 my-3 border-t border-double" />
					<div className="text-muted-foreground flex items-center justify-between gap-4 font-sans text-xs">
						<span>
							{items.length} item{items.length === 1 ? "" : "s"}
							{feeSummary.pricedCount < items.length ? ` · ${feeSummary.pricedCount} priced` : ""}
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
					{paymentStatus?.breakdown &&
					feeSummary.pricedCount === items.length &&
					items.length > 0 ? (
						<div className="border-foreground/15 mt-2 border-t pt-2.5">
							<MeetingFeeBreakdownView
								breakdown={paymentStatus.breakdown}
								isConsultation={isConsultation}
								compact
								indicateBillingArrangement={
									(paymentStatus.breakdown?.totalPhp ?? feeSummary.totalFeePhp) === 0
								}
							/>
						</div>
					) : (
						<div className="border-foreground/15 mt-2 flex items-baseline justify-between gap-3 border-t pt-2.5">
							<span className="text-muted-foreground font-sans text-xs font-semibold tracking-wide uppercase">
								{isConsultation ? "Consultation subtotal" : "Notarial subtotal"}
							</span>
							<span className="text-base font-semibold tabular-nums">
								{formatFeePhp(feeSummary.totalFeePhp)}
							</span>
						</div>
					)}
					{showPaymentStatus && paymentStatus ? (
						<div className="mt-2">
							<MeetingPaymentStatusStrip
								paymentStatus={paymentStatus}
								role={isClient ? "client" : "enp"}
							/>
						</div>
					) : null}
					{feeSummary.unpricedCount > 0 ? (
						<p className="text-muted-foreground mt-2 text-center font-sans text-[0.6875rem] leading-relaxed">
							{isEnp
								? "Total updates when every document has a notarization fee."
								: "Total will update after the ENP sets fees on all documents."}
						</p>
					) : (paymentStatus?.breakdown?.totalPhp ?? feeSummary.totalFeePhp) > 0 &&
					  !showPaymentStatus ? (
						<p className="text-muted-foreground mt-2 text-center font-sans text-[0.6875rem] leading-relaxed">
							{isClient
								? "Pay this total in the Payment tab via QRPH."
								: "The client pays this total in their Payment tab."}
						</p>
					) : feeSummary.pricedCount === items.length &&
					  items.length > 0 &&
					  (paymentStatus?.breakdown?.totalPhp ?? feeSummary.totalFeePhp) === 0 ? (
						<p className="text-muted-foreground mt-2 text-center font-sans text-[0.6875rem] leading-relaxed">
							Billing arrangement. Nothing is due.
						</p>
					) : null}
				</div>
			</CollapsibleContent>
		</Collapsible>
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
	documentPlotting,
	createProject,
	notarizedPdfLocked,
	extensionFeeDue = false,
	extensionFeeLabel = "₱50",
	isClientViewer,
	isInPersonQuickSign,
	sessionPollsDoconchain,
	isConsultationViewOnly = false,
	documentFeesEditable,
	sessionMode,
	clientUserId,
	clientAppearanceMode,
	expectedSessionSignerCount,
	signerAdmissionMode,
	sessionSignerSlots,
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
	documentSigning: Omit<ReturnType<typeof useDocumentSigning>, "handleSignClick"> & {
		handleSignClick: (email: string, documentId: string, role?: IenAttestationRole) => void
	}
	documentPlotting: ReturnType<typeof useMeetingPlotting>
	createProject: ReturnType<typeof useCreateMeetingDocumentProjectMutation>
	/** Clients/witnesses: hide notarized view/download until session payment succeeds. */
	notarizedPdfLocked: boolean
	/** Extra meeting-time fee still owed — clearer notarized-lock copy. */
	extensionFeeDue?: boolean
	/** Formatted extension fee (e.g. ₱50 or consultation quote fee). */
	extensionFeeLabel?: string
	isClientViewer: boolean
	/** In-person (IEN) QuickSign: signing goes through the acknowledge-before-sign page. */
	isInPersonQuickSign: boolean
	/** Only poll DocOnChain while the live session (or confirmed pre-start) is active. */
	sessionPollsDoconchain: boolean
	/** Consultation REN: documents are view-only; DocOnChain/signing is disabled. */
	isConsultationViewOnly?: boolean
	documentFeesEditable: boolean
	sessionMode?: "remote" | "in_person" | "hybrid"
	clientUserId?: string
	clientAppearanceMode?: "in_person" | "remote" | null
	expectedSessionSignerCount?: number
	signerAdmissionMode?: Appointment["signerAdmissionMode"]
	sessionSignerSlots?: Appointment["sessionSignerSlots"]
}) {
	const signersQ = useListMeetingDocumentSignersQuery(
		isConsultationViewOnly ? undefined : meetingId,
		isConsultationViewOnly ? undefined : attachment.fileObjectId,
		{
			pollWhileSigning: sessionPollsDoconchain && !isConsultationViewOnly,
		}
	)
	useMeetingSigningUpdatedSync(
		isConsultationViewOnly ? undefined : meetingId,
		isConsultationViewOnly ? undefined : attachment.fileObjectId
	)
	const assignmentsQ = useListMeetingDocumentSignerAssignmentsQuery(
		isConsultationViewOnly ? undefined : meetingId,
		isConsultationViewOnly ? undefined : attachment.fileObjectId
	)
	const updateFee = useUpdateMeetingDocumentFeeMutation(meetingId)
	const deleteDocument = useDeleteMeetingDocumentMutation(meetingId)
	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const assignments = assignmentsQ.data as ListMeetingDocumentSignerAssignmentsResult | undefined
	const signersStatusLoading = signersQ.isPending && signersResult === undefined
	const serverProjectUuid = attachment.doconchainProjectUuid?.trim() ?? null
	const signerProjectUuid = signersResult?.doconchainProjectUuid?.trim() ?? null
	const hasDoconchainProject = Boolean(serverProjectUuid || signerProjectUuid)
	const hasSigningProject = hasDoconchainProject || Boolean(attachment.quicksignProjectId?.trim())
	// Before any signer rows exist the signers listing cannot report a provider, so fall
	// back to the attachment's own qsign project (set when signing is initiated).
	const isQsignDocument =
		signersResult?.signingProvider === "qsign" ||
		(attachment.signingProvider === "qsign" && Boolean(attachment.quicksignProjectId?.trim()))
	const isPreSigned =
		attachment.signingMode === "pre_signed" || signersResult?.signingMode === "pre_signed"
	/** Pre-signed acknowledgment/oath: ENP plots and signs the notarial seal in DocOnChain. */
	const presignedEnpDoconchain = isPreSigned
	const needsDcProjectInitiation =
		attachmentNeedsSigningProjectInitiation(attachment) && !hasDoconchainProject && !isQsignDocument
	const showDocumentActions = hasDoconchainProject || isQsignDocument
	const signingComplete =
		signersResult?.doconchainDeclined !== true &&
		(signersResult?.completed === true ||
			(signersResult?.totalCount !== undefined &&
				signersResult.totalCount > 0 &&
				signersResult.signedCount === signersResult.totalCount))
	const documentPassword = signersResult?.documentPassword?.trim() || null
	const notarizedPdfExpected =
		signingComplete &&
		(!isPreSigned || hasDoconchainProject || isQsignDocument) &&
		!notarizedPdfLocked
	const sealedPdfStored = signersResult?.notarizedStoredInDb === true
	// qsign: sealed bytes live on the project row — fetch once stored (or status completed).
	const notarizedPdfFetchable =
		notarizedPdfExpected &&
		(isPreSigned || sealedPdfStored || (isQsignDocument && signersResult?.notarizedPdfReady === true))
	const notarizedPdfBase = `${apiBaseWithoutSlash}/v1/sessions/meetings/${meetingId}/documents/${attachment.fileObjectId}/notarized-pdf`
	const notarizedViewHref = notarizedPdfBase
	const notarizedDownloadHref = `${notarizedPdfBase}?download=1`
	const originalHref = `${apiBaseWithoutSlash}/v1/files/${attachment.fileObjectId}`
	const docName = meetingDocumentDisplayName(attachment, index)
	const downloadName = docName.toLowerCase().endsWith(".pdf") ? docName : `${docName}.pdf`
	const notarizedDownloadName = `${downloadName.replace(/\.pdf$/i, "")}-notarized.pdf`
	const typeLabel = formatMeetingDocumentType(attachment.documentType)
	const sizeText = formatBytes(attachment.sizeBytes)
	const showNotarizedPassword = signingComplete && !notarizedPdfLocked && Boolean(documentPassword)

	React.useEffect(() => {
		if (signingComplete && (!isPreSigned || hasDoconchainProject || isQsignDocument)) {
			invalidateNotarizedPdfClientCache(notarizedPdfBase)
		}
	}, [signingComplete, isPreSigned, hasDoconchainProject, isQsignDocument, notarizedPdfBase])

	const { isReady: notarizedPdfViewable, error: notarizedPdfPrefetchError } =
		useNotarizedPdfPrefetch(notarizedPdfBase, notarizedPdfFetchable, signersQ.dataUpdatedAt)
	const viewPreparing =
		(isPreSigned || sealedPdfStored) &&
		notarizedPdfExpected &&
		!notarizedPdfViewable &&
		!notarizedPdfPrefetchError
	const notarizedView = useNotarizedPdfViewCooldown()
	const [notarizedPdfDownloading, setNotarizedPdfDownloading] = React.useState(false)
	const notarizedActionsBusy = notarizedView.pending || notarizedPdfDownloading || viewPreparing
	const [feeDialogOpen, setFeeDialogOpen] = React.useState(false)
	const [feeInput, setFeeInput] = React.useState("")
	const [feeInputError, setFeeInputError] = React.useState<string | null>(null)
	const [feeDraft, setFeeDraft] = React.useState(() => feeDraftFromFeePhp(attachment.feePhp))
	const [feeRemarksDraft, setFeeRemarksDraft] = React.useState(attachment.feeRemarks ?? "")
	const [feeDraftError, setFeeDraftError] = React.useState<string | null>(null)
	const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
	const [originalPreviewOpen, setOriginalPreviewOpen] = React.useState(false)
	const [notarizedPreviewOpen, setNotarizedPreviewOpen] = React.useState(false)
	const useInAppOriginalPreview = sessionMode === "remote" || sessionMode === "hybrid"
	/** REN/hybrid: sealed PDF opens in-app (client sees ENP ID; ENP sees client ID). */
	const useInAppNotarizedPreview = useInAppOriginalPreview
	const documentPreviewOpen = originalPreviewOpen || notarizedPreviewOpen
	const showEnpKycInPreview = useInAppOriginalPreview && !isEnp
	const showClientKycInPreview = useInAppOriginalPreview && isEnp
	const enpKycQ = useMeetingEnpKycIdQuery(meetingId, {
		enabled: documentPreviewOpen && showEnpKycInPreview,
	})
	const clientKycQ = useMeetingClientKycIdQuery(meetingId, {
		enabled: documentPreviewOpen && showClientKycInPreview,
	})
	const enpDisplayName =
		enpKycQ.data?.enpName?.trim() ||
		participants.find(p => p.role === "enp")?.displayName?.trim() ||
		"Notary"
	const clientDisplayName =
		clientKycQ.data?.clientName?.trim() ||
		participants.find(p => p.role === "client")?.displayName?.trim() ||
		(clientUserId
			? participants.find(p => p.userId === clientUserId)?.displayName?.trim()
			: undefined) ||
		"Client"
	const enpKycPanel = showEnpKycInPreview
		? {
				name: enpDisplayName,
				governmentIdType: enpKycQ.data?.governmentIdType?.trim() || null,
				front: enpKycQ.data?.front
					? {
							url: meetingKycImageContentUrl(apiBaseWithoutSlash, meetingId, "enp", "front"),
							contentType: enpKycQ.data.front.contentType,
						}
					: null,
				back: enpKycQ.data?.back
					? {
							url: meetingKycImageContentUrl(apiBaseWithoutSlash, meetingId, "enp", "back"),
							contentType: enpKycQ.data.back.contentType,
						}
					: null,
				loading: enpKycQ.isLoading,
				error: enpKycQ.isError,
				emptyMessage: "No KYC ID image is on file for this notary yet.",
				errorMessage: "Could not load the notary’s KYC ID for this meeting.",
			}
		: null
	const clientKycPanel = showClientKycInPreview
		? {
				name: clientDisplayName,
				governmentIdType: clientKycQ.data?.governmentIdType?.trim() || null,
				front: clientKycQ.data?.front
					? {
							url: meetingKycImageContentUrl(apiBaseWithoutSlash, meetingId, "client", "front"),
							contentType: clientKycQ.data.front.contentType,
						}
					: null,
				back: clientKycQ.data?.back
					? {
							url: meetingKycImageContentUrl(apiBaseWithoutSlash, meetingId, "client", "back"),
							contentType: clientKycQ.data.back.contentType,
						}
					: null,
				loading: clientKycQ.isLoading,
				error: clientKycQ.isError,
				emptyMessage: "No KYC ID image is on file for this client yet.",
				errorMessage: "Could not load the client’s KYC ID for this meeting.",
			}
		: null
	const previewKycPanel = isEnp ? clientKycPanel : enpKycPanel
	const previewKycDescription = showClientKycInPreview
		? "Review the document alongside the client’s government ID."
		: showEnpKycInPreview
			? "Review the document alongside the notary’s government ID."
			: "Review the uploaded document."
	const notarizedPreviewDescription = showClientKycInPreview
		? "Review the notarized document alongside the client’s government ID."
		: "Review the notarized document alongside the notary’s government ID."
	const isCreatingProjectThis =
		createProject.isPending && createProject.variables?.fileObjectId === attachment.fileObjectId
	const assignedSignerCount = assignments?.signers.length ?? 0
	const canDeleteDocument =
		isEnp && assignmentsQ.isSuccess && assignedSignerCount === 0 && !signingComplete
	const isUpdatingFeeThis =
		updateFee.isPending && updateFee.variables?.fileObjectId === attachment.fileObjectId
	const isDeletingThis =
		deleteDocument.isPending && deleteDocument.variables?.fileObjectId === attachment.fileObjectId

	const savedFeePhp =
		typeof attachment.feePhp === "number" &&
		Number.isFinite(attachment.feePhp) &&
		attachment.feePhp >= 0
			? Math.floor(attachment.feePhp)
			: null
	const draftFeePhp = parseFeePhpInput(feeDraft)
	const remarksDirty = feeRemarksDraft.trim() !== (attachment.feeRemarks ?? "").trim()
	const feeIsDirty =
		(draftFeePhp !== null && draftFeePhp !== savedFeePhp) ||
		(remarksDirty && (draftFeePhp !== null || savedFeePhp !== null))

	React.useEffect(() => {
		setFeeDraft(feeDraftFromFeePhp(attachment.feePhp))
		setFeeRemarksDraft(attachment.feeRemarks ?? "")
		setFeeDraftError(null)
	}, [attachment.feePhp, attachment.feeRemarks])

	function openCreateProjectFlow() {
		if (attachment.feePhp !== null && attachment.feePhp !== undefined && attachment.feePhp >= 0) {
			void submitCreateProjectWithSavedFee()
			return
		}
		setFeeInput("")
		setFeeRemarksDraft(attachment.feeRemarks ?? "")
		setFeeInputError(null)
		setFeeDialogOpen(true)
	}

	async function submitCreateProjectWithSavedFee() {
		try {
			await createProject.mutateAsync({ fileObjectId: attachment.fileObjectId })
			toast.success("Signing project created. You can now add signers.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not create the signing project."))
		}
	}

	async function submitCreateProject(feePhp: number, feeRemarks?: string) {
		try {
			await createProject.mutateAsync({
				fileObjectId: attachment.fileObjectId,
				feePhp,
				...(feeRemarks ? { feeRemarks } : {}),
			})
			setFeeDialogOpen(false)
			toast.success("Signing project created. You can now add signers.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not create the signing project."))
		}
	}

	async function confirmFeeAndCreateProject() {
		const feePhp = parseFeePhpInput(feeInput)
		if (feePhp === null) {
			setFeeInputError("Enter a fee of zero or greater (PHP).")
			return
		}
		if (feePhp === 0 && feeRemarksDraft.trim().length === 0) {
			setFeeInputError(FEE_REMARKS_REQUIRED_MESSAGE)
			return
		}
		await submitCreateProject(feePhp, feeRemarksDraft.trim())
	}

	async function saveDocumentFee() {
		const feePhp = parseFeePhpInput(feeDraft)
		if (feePhp === null) {
			setFeeDraftError("Enter a fee of zero or greater (PHP).")
			return
		}
		if (feePhp === 0 && feeRemarksDraft.trim().length === 0) {
			setFeeDraftError(FEE_REMARKS_REQUIRED_MESSAGE)
			return
		}
		setFeeDraftError(null)
		try {
			await updateFee.mutateAsync({
				fileObjectId: attachment.fileObjectId,
				feePhp,
				feeRemarks: feeRemarksDraft.trim(),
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
		// REN/hybrid opens in-app; still go through runView so a not-ready sealed PDF
		// gets the same 10s Pending… cooldown as IEN View (new-tab open).
		await notarizedView.runView(async () => {
			if (useInAppNotarizedPreview) {
				if (!notarizedPdfViewable) {
					await fetchNotarizedPdfBlob(notarizedViewHref, {
						bypassCache: true,
						maxAttempts: 1,
						timeoutMs: 45_000,
					})
				}
				setNotarizedPreviewOpen(true)
				return
			}
			await viewNotarizedPdfFromApiUrl(notarizedViewHref, {
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		})
	}

	async function handleDownloadNotarizedPdf() {
		setNotarizedPdfDownloading(true)
		try {
			await downloadNotarizedPdfFromApiUrl(notarizedDownloadHref, notarizedDownloadName, {
				maxAttempts: 1,
				timeoutMs: 45_000,
			})
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setNotarizedPdfDownloading(false)
		}
	}

	const metaLine = [typeLabel, sizeText, mimeLabel(attachment.mimeType)].join(" · ")
	const showFeeEditor = !isConsultationViewOnly && isEnp && documentFeesEditable && !signingComplete
	// documentFeesEditable is false once session payment succeeds; hide the fee line then.
	const showFeeReadOnly =
		!showFeeEditor && !isConsultationViewOnly && documentFeesEditable && savedFeePhp !== null

	return (
		<>
			<Card data-size="sm" className="flex min-h-0 flex-col gap-3 py-3 shadow-sm">
				<CardHeader className="gap-1 px-3 pb-0">
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0 flex-1">
							<CardTitle
								className="min-w-0 text-sm leading-snug font-semibold break-all"
								title={docName}
							>
								{docName}
							</CardTitle>
							<CardDescription className="text-xs leading-relaxed">{metaLine}</CardDescription>
						</div>
						{isEnp && !isConsultationViewOnly ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="text-destructive hover:text-destructive h-8 shrink-0 px-2 text-xs"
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
					</div>
				</CardHeader>
				<CardContent className="flex flex-1 flex-col gap-3 px-3 pt-0 pb-4">
					{isConsultationViewOnly ? (
						<div className="flex flex-wrap items-center gap-2">
							{useInAppOriginalPreview ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="h-8 text-xs"
									title="View document"
									onClick={() => setOriginalPreviewOpen(true)}
								>
									View
								</Button>
							) : (
								<a
									href={originalHref}
									target="_blank"
									rel="noopener noreferrer"
									title="View document (requires sign-in)"
									className={cn(
										buttonVariants({ variant: "outline", size: "sm" }),
										"inline-flex h-8 text-xs"
									)}
								>
									View
								</a>
							)}
							<a
								href={originalHref}
								download={downloadName}
								title="Download document (requires sign-in)"
								className={cn(
									buttonVariants({ variant: "outline", size: "sm" }),
									"inline-flex h-8 text-xs"
								)}
							>
								Download
							</a>
						</div>
					) : null}
					{!isConsultationViewOnly && showFeeEditor ? (
						<div className="space-y-2 rounded-md border border-dashed p-2.5">
							<Label htmlFor={`fee-edit-${attachment.fileObjectId}`} className="text-xs">
								Notarization fee (PHP)
							</Label>
							<div className="flex flex-wrap items-center gap-2">
								<Input
									id={`fee-edit-${attachment.fileObjectId}`}
									type="number"
									min={0}
									step={1}
									inputMode="numeric"
									className="h-8 max-w-[7.5rem] text-xs"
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
									className="h-8 text-xs"
									disabled={!feeIsDirty || isUpdatingFeeThis}
									onClick={() => void saveDocumentFee()}
								>
									{isUpdatingFeeThis ? "Saving…" : "Save"}
								</Button>
							</div>
							<FeeRemarksField
								id={`fee-remarks-${attachment.fileObjectId}`}
								value={feeRemarksDraft}
								onChange={value => {
									setFeeRemarksDraft(value)
									setFeeDraftError(null)
								}}
								required={draftFeePhp === 0}
								disabled={isUpdatingFeeThis}
							/>
							{feeDraftError ? (
								<p className="text-destructive text-xs" role="alert">
									{feeDraftError}
								</p>
							) : savedFeePhp !== null ? (
								<p className="text-muted-foreground text-[0.6875rem]">
									Saved: {formatFeePhp(savedFeePhp)}
									{attachment.feeRemarks ? ` · ${attachment.feeRemarks}` : ""}
								</p>
							) : null}
						</div>
					) : showFeeReadOnly ? (
						<p className="text-muted-foreground text-xs">
							Fee: {savedFeePhp !== null ? formatFeePhp(savedFeePhp) : "—"}
							{savedFeePhp === 0
								? ` · Waived${attachment.feeRemarks ? `. ${attachment.feeRemarks}` : ""}`
								: ""}
						</p>
					) : null}
					{!isConsultationViewOnly && needsDcProjectInitiation ? (
						isEnp ? (
							<div className="flex flex-col gap-2 rounded-md border border-dashed p-3">
								<p className="text-xs leading-relaxed">
									{isPreSigned
										? "Pre-signed document — create the Blockchain project, then plot your notary signature fields and sign. Only the ENP signs in Blockchain."
										: "Unsigned document — create the Blockchain project, then assign signers and sign during the session."}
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
								{isPreSigned
									? "Waiting for the ENP to initiate the signing project for this pre-signed document."
									: "Waiting for the ENP to create the signing project for this document."}
							</p>
						)
					) : null}
					{/*
				) : isPreSigned && !hasSigningProject ? (
					<p className="text-muted-foreground rounded-md border border-dashed p-3 text-xs leading-relaxed">
						Pre-signed document — assign signers below to confirm this act. No Blockchain plotting or
						live signing is required.
					</p>
				) : null}
				*/}
					{!isConsultationViewOnly ? (
						<div className="space-y-2">
							{showNotarizedPassword ? <DocumentPasswordCopy password={documentPassword} /> : null}
							{notarizedPdfPrefetchError ? (
								<p className="text-destructive text-xs">{notarizedPdfPrefetchError}</p>
							) : null}
							<div className="flex flex-wrap items-center gap-2">
								{presignedEnpDoconchain && hasDoconchainProject && signingComplete ? (
									notarizedPdfLocked ? (
										<p className="text-muted-foreground text-xs leading-relaxed">
											{isClientViewer
												? extensionFeeDue
													? `Pay ${extensionFeeLabel} for extra meeting time in the Payment tab (upload proof) to unlock notarized documents.`
													: "Complete session fee payment in the Payment tab to view or download notarized documents."
												: extensionFeeDue
													? `Notarized PDF unlocks after the client pays the ${extensionFeeLabel} extension fee.`
													: "Notarized PDF is available after the client completes session fee payment."}
										</p>
									) : (
										<>
											<Button
												type="button"
												size="sm"
												className="h-8 text-xs"
												title="Sealed notarized PDF with electronic notarial certificate"
												disabled={notarizedActionsBusy}
												onClick={() => void handleViewNotarizedPdf()}
											>
												{notarizedView.pending ? (
													<>
														<Spinner className="mr-1.5 size-3.5" />
														{notarizedView.onCooldown ? "Pending…" : "Opening…"}
													</>
												) : viewPreparing ? (
													<>
														<Spinner className="mr-1.5 size-3.5" />
														Preparing seal…
													</>
												) : (
													"View"
												)}
											</Button>
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="h-8 text-xs"
												title="Download sealed notarized PDF with electronic notarial certificate"
												disabled={notarizedActionsBusy}
												onClick={() => void handleDownloadNotarizedPdf()}
											>
												{notarizedPdfDownloading ? (
													<>
														<Spinner className="mr-1.5 size-3.5" />
														Downloading…
													</>
												) : viewPreparing ? (
													"Preparing seal…"
												) : (
													"Download"
												)}
											</Button>
										</>
									)
								) : isPreSigned ? (
									<>
										{useInAppOriginalPreview ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="h-8 text-xs"
												title="Pre-signed document"
												onClick={() => setOriginalPreviewOpen(true)}
											>
												View
											</Button>
										) : (
											<a
												href={originalHref}
												target="_blank"
												rel="noopener noreferrer"
												title="Pre-signed document (requires sign-in)"
												className={cn(
													buttonVariants({ variant: "outline", size: "sm" }),
													"inline-flex h-8 text-xs"
												)}
											>
												View
											</a>
										)}
										<a
											href={originalHref}
											download={downloadName}
											title="Pre-signed document (requires sign-in)"
											className={cn(
												buttonVariants({ variant: "outline", size: "sm" }),
												"inline-flex h-8 text-xs"
											)}
										>
											Download
										</a>
									</>
								) : signersStatusLoading ? (
									<p className="text-muted-foreground text-xs">Loading…</p>
								) : signingComplete ? (
									notarizedPdfLocked ? (
										<p className="text-muted-foreground text-xs leading-relaxed">
											{isClientViewer
												? extensionFeeDue
													? `Pay ${extensionFeeLabel} for extra meeting time in the Payment tab (upload proof) to unlock notarized documents.`
													: "Complete session fee payment in the Payment tab to view or download notarized documents."
												: extensionFeeDue
													? `Notarized PDF unlocks after the client pays the ${extensionFeeLabel} extension fee.`
													: "Notarized PDF is available after the client completes session fee payment."}
										</p>
									) : (
										<>
											<Button
												type="button"
												size="sm"
												className="h-8 text-xs"
												title="Sealed notarized PDF with electronic notarial certificate"
												disabled={notarizedActionsBusy}
												onClick={() => void handleViewNotarizedPdf()}
											>
												{notarizedView.pending ? (
													<>
														<Spinner className="mr-1.5 size-3.5" />
														{notarizedView.onCooldown ? "Pending…" : "Opening…"}
													</>
												) : viewPreparing ? (
													<>
														<Spinner className="mr-1.5 size-3.5" />
														Preparing seal…
													</>
												) : (
													"View"
												)}
											</Button>
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="h-8 text-xs"
												title="Download sealed notarized PDF with electronic notarial certificate"
												disabled={notarizedActionsBusy}
												onClick={() => void handleDownloadNotarizedPdf()}
											>
												{notarizedPdfDownloading ? (
													<>
														<Spinner className="mr-1.5 size-3.5" />
														Downloading…
													</>
												) : viewPreparing ? (
													"Preparing seal…"
												) : (
													"Download"
												)}
											</Button>
										</>
									)
								) : (
									<>
										{useInAppOriginalPreview ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="h-8 text-xs"
												title="Original upload"
												onClick={() => setOriginalPreviewOpen(true)}
											>
												View
											</Button>
										) : (
											<a
												href={originalHref}
												target="_blank"
												rel="noopener noreferrer"
												title="Original upload (requires sign-in)"
												className={cn(
													buttonVariants({ variant: "outline", size: "sm" }),
													"inline-flex h-8 text-xs"
												)}
											>
												View
											</a>
										)}
										<a
											href={originalHref}
											download={downloadName}
											title="Original upload (requires sign-in)"
											className={cn(
												buttonVariants({ variant: "outline", size: "sm" }),
												"inline-flex h-8 text-xs"
											)}
										>
											Download
										</a>
									</>
								)}
							</div>
						</div>
					) : null}
					{!isConsultationViewOnly ? (
						<>
							<AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
								<AlertDialogContent size="sm">
									<AlertDialogHeader>
										<AlertDialogTitle>Delete document?</AlertDialogTitle>
										<AlertDialogDescription>
											Remove &quot;{docName}&quot; from this session. This cannot be undone. You can
											only delete documents that do not have signers assigned yet.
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

							<Dialog open={feeDialogOpen} onOpenChange={setFeeDialogOpen} disablePointerDismissal>
								<DialogContent className="max-w-sm">
									<DialogHeader>
										<DialogTitle>Notarization fee</DialogTitle>
										<DialogDescription>
											Set the fee for this instrument before creating the signing project. It is
											recorded for the notarial book.
										</DialogDescription>
									</DialogHeader>
									<div className="space-y-1.5">
										<Label htmlFor={`fee-php-${attachment.fileObjectId}`}>Fee (PHP)</Label>
										<Input
											id={`fee-php-${attachment.fileObjectId}`}
											type="number"
											min={0}
											step={1}
											inputMode="numeric"
											value={feeInput}
											onChange={e => {
												setFeeInput(e.target.value)
												setFeeInputError(null)
											}}
											placeholder="e.g. 500"
										/>
										{parseFeePhpInput(feeInput) === 0 ? (
											<FeeRemarksField
												id={`fee-remarks-dialog-${attachment.fileObjectId}`}
												value={feeRemarksDraft}
												onChange={value => {
													setFeeRemarksDraft(value)
													setFeeInputError(null)
												}}
												required
											/>
										) : null}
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

							{presignedEnpDoconchain && hasDoconchainProject && !signingComplete && isEnp ? (
								<p className="text-muted-foreground rounded-md border border-dashed p-3 text-xs leading-relaxed">
									Plot your notary signature fields on this pre-signed document, then sign in
									Blockchain. The principal&apos;s signature is already on the uploaded PDF.
								</p>
							) : null}

							{showDocumentActions ? (
								<DocumentActions
									meetingId={meetingId}
									documentId={attachment.fileObjectId}
									hasDoconchainProject={hasSigningProject || isQsignDocument}
									documentName={docName}
									participants={participants}
									participantsLoaded={participantsLoaded}
									isEnp={isEnp}
									enpUserId={enpUserId}
									currentUserId={currentUserId}
									currentUserEmail={currentUserEmail}
									signingComplete={signingComplete}
									onSignClick={documentSigning.handleSignClick}
									isLocallySigned={documentSigning.isLocallySigned}
									isSigningThisDocument={
										documentSigning.signingDocumentId === attachment.fileObjectId
									}
									isSigningPending={documentSigning.isSigningPending}
									onPlotClick={documentPlotting.handlePlotClick}
									isPlottingThisDocument={
										documentPlotting.plottingDocumentId === attachment.fileObjectId
									}
									isPlottingPending={documentPlotting.isPlottingPending}
									isInPersonQuickSign={isInPersonQuickSign}
									isPreSigned={isPreSigned}
									presignedEnpDoconchain={presignedEnpDoconchain && hasDoconchainProject}
									sessionMode={sessionMode}
									clientUserId={clientUserId}
									clientAppearanceMode={clientAppearanceMode}
									expectedSessionSignerCount={expectedSessionSignerCount}
									documentExpectedSessionSignerCount={attachment.expectedSessionSignerCount}
									signerAdmissionMode={signerAdmissionMode}
									sessionSignerSlots={
										attachment.sessionSignerSlots?.length
											? attachment.sessionSignerSlots
											: sessionSignerSlots
									}
								/>
							) : null}
						</>
					) : null}
				</CardContent>
			</Card>
			{useInAppOriginalPreview ? (
				<>
					<DocumentPreviewWithKycDialog
						open={originalPreviewOpen}
						onOpenChange={setOriginalPreviewOpen}
						fileObjectId={attachment.fileObjectId}
						displayName={docName}
						description={previewKycDescription}
						kyc={previewKycPanel}
					/>
					{useInAppNotarizedPreview ? (
						<DocumentPreviewWithKycDialog
							open={notarizedPreviewOpen}
							onOpenChange={setNotarizedPreviewOpen}
							pdfSourceUrl={notarizedViewHref}
							downloadPdfSourceUrl={notarizedDownloadHref}
							downloadFilename={notarizedDownloadName}
							documentPassword={documentPassword}
							displayName={docName}
							description={notarizedPreviewDescription}
							kyc={previewKycPanel}
						/>
					) : null}
				</>
			) : null}
		</>
	)
}

function groupAttachmentsByBookedType(
	items: AppointmentAttachment[],
	bookedTypes: AppointmentBookedDocumentType[]
): {
	sections: { type: AppointmentBookedDocumentType; items: AppointmentAttachment[] }[]
	uncategorized: AppointmentAttachment[]
} {
	const byId = new Map<string, AppointmentAttachment[]>()
	for (const t of bookedTypes) {
		byId.set(t.id, [])
	}
	const uncategorized: AppointmentAttachment[] = []
	for (const item of items) {
		const typeId = item.enpDocumentTypeId
		if (typeId && byId.has(typeId)) {
			byId.get(typeId)!.push(item)
		} else {
			uncategorized.push(item)
		}
	}
	return {
		sections: bookedTypes.map(type => ({
			type,
			items: byId.get(type.id) ?? [],
		})),
		uncategorized,
	}
}

export function SessionDocumentsPanel({
	appointmentId,
	isEnp,
	isClient,
	isGuestParticipant = false,
	paymentStatus,
	documentSigning,
	documentPlotting,
	onOpenPaymentTab,
}: {
	appointmentId: string
	isEnp: boolean
	isClient: boolean
	isGuestParticipant?: boolean
	paymentStatus?: MeetingPaymentStatus
	documentSigning: Omit<ReturnType<typeof useDocumentSigning>, "handleSignClick"> & {
		handleSignClick: (email: string, documentId: string, role?: IenAttestationRole) => void
	}
	documentPlotting: ReturnType<typeof useMeetingPlotting>
	/** Client: switch meeting sidebar to Payment when an extension fee is due. */
	onOpenPaymentTab?: () => void
}) {
	const [uploadOpen, setUploadOpen] = React.useState(false)
	const [uploadTarget, setUploadTarget] = React.useState<AppointmentBookedDocumentType | undefined>(
		undefined
	)
	const [initiateAllOpen, setInitiateAllOpen] = React.useState(false)
	const [initiateAllFees, setInitiateAllFees] = React.useState<Record<string, string>>({})
	const [initiateAllRemarks, setInitiateAllRemarks] = React.useState<Record<string, string>>({})
	const [initiateAllFeeErrors, setInitiateAllFeeErrors] = React.useState<
		Record<string, string | undefined>
	>({})
	const [isInitiatingAll, setIsInitiatingAll] = React.useState(false)
	const [initiateAllProgress, setInitiateAllProgress] = React.useState<{
		current: number
		total: number
		name: string
	} | null>(null)
	const aptQ = useAppointmentQuery(appointmentId)
	const appointment = aptQ.data as Appointment | undefined
	const isConsultationViewOnly =
		(appointment?.appointmentPurpose ?? "notarization") === "consultation"
	const isInPersonQuickSign =
		appointment?.sessionMode === "in_person" && appointment?.kind === "quicksign"

	const sessionPollsDoconchain =
		!isConsultationViewOnly &&
		(appointment?.status === "in_session" || appointment?.status === "confirmed")
	const socketConnected = useQlegalSocketConnected()
	const q = useAppointmentAttachmentsQuery(appointmentId, {
		refetchIntervalMs: !socketConnected && appointment?.status === "in_session" ? 5_000 : false,
	})
	const queryClient = useQueryClient()

	React.useEffect(() => {
		if (!q.isSuccess || !appointmentId) return
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
	}, [appointmentId, q.isSuccess, q.dataUpdatedAt, queryClient])

	const bookedTypesQ = useAppointmentBookedDocumentTypesQuery(appointmentId)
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
	const bookedTypes = React.useMemo(
		() => (bookedTypesQ.data as AppointmentBookedDocumentType[] | undefined) ?? [],
		[bookedTypesQ.data]
	)
	const hasBookedSections = bookedTypes.length > 0
	const grouped = React.useMemo(
		() => groupAttachmentsByBookedType(items, bookedTypes),
		[items, bookedTypes]
	)
	const participants = React.useMemo((): SignerParticipant[] => {
		const raw = (participantsQ.data as MeetingSignerParticipant[] | undefined) ?? []
		return raw.map(p => ({
			userId: p.userId,
			displayName: p.displayName,
			email: p.email,
			role: p.role,
			intendedSignerRole: p.intendedSignerRole,
			appearanceMode: p.appearanceMode,
			pendingJoin: p.pendingJoin,
		}))
	}, [participantsQ.data])
	const enpUserId = React.useMemo(
		() => participants.find(p => p.role === "enp")?.userId ?? appointment?.enpId,
		[appointment?.enpId, participants]
	)
	// In-person signers' presence check measures distance from this ENP anchor.
	const showHybridEnpAnchor =
		isEnp &&
		!isConsultationViewOnly &&
		appointment?.sessionMode === "hybrid" &&
		appointment.status === "in_session" &&
		(appointment.clientAppearanceMode === "in_person" ||
			participants.some(p => p.appearanceMode === "in_person"))
	const currentUserId = profile?.id
	const currentUserEmail = profile?.email
	const canUploadDocuments = canUploadMeetingDocuments({
		isConsultation: isConsultationViewOnly,
		isEnp,
		isClient,
		isGuestParticipant,
	})
	const participantsLoaded = participantsQ.isSuccess
	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const uploadsLocked = isMeetingDocumentUploadLocked(paymentStatus, {
		isConsultation: isConsultationViewOnly,
	})
	const documentFeesEditable = !uploadsLocked
	const notarizedPdfLocked = isMeetingNotarizedPdfLocked(paymentStatus, isEnp)
	const extensionFeeDue =
		(paymentStatus?.extensionFeeOwedPhp ?? 0) > 0 || paymentStatus?.extensionPaymentPending === true
	const extensionUnit = resolveExtensionDisplayUnit({
		extensionBlockMinutes: paymentStatus?.extensionBlockMinutes,
		extensionFeePerBlockPhp: paymentStatus?.extensionFeePerBlockPhp,
		extensionFeeOwedPhp: paymentStatus?.extensionFeeOwedPhp,
		durationMinutes: appointment?.durationMinutes,
		isConsultation: isConsultationViewOnly,
	})
	const extensionFeeLabel =
		(paymentStatus?.extensionFeeOwedPhp ?? 0) > 0
			? `₱${Math.floor(paymentStatus!.extensionFeeOwedPhp!).toLocaleString("en-PH")}`
			: extensionUnit.feeLabel

	const pendingInitiationDocs = React.useMemo(
		() =>
			isConsultationViewOnly
				? []
				: items.filter(
						att => attachmentNeedsSigningProjectInitiation(att) && att.signingMode !== "pre_signed"
					),
		[items, isConsultationViewOnly]
	)
	const showInitiateAllButton = !isConsultationViewOnly && isEnp && pendingInitiationDocs.length > 0
	const pendingInitiationDialogDocs = React.useMemo(
		() =>
			pendingInitiationDocs.map((att, idx) => ({
				fileObjectId: att.fileObjectId,
				displayName: meetingDocumentDisplayName(att, idx),
			})),
		[pendingInitiationDocs]
	)

	async function runInitiateAllSigning(
		docs: { fileObjectId: string; feePhp: number; feeRemarks?: string }[]
	): Promise<void> {
		if (docs.length === 0) return

		setIsInitiatingAll(true)
		let succeeded = 0
		try {
			for (let i = 0; i < docs.length; i++) {
				const { fileObjectId, feePhp, feeRemarks } = docs[i]!
				const att = items.find(a => a.fileObjectId === fileObjectId)
				const name = att ? meetingDocumentDisplayName(att, items.indexOf(att)) : `Document ${i + 1}`
				setInitiateAllProgress({ current: i + 1, total: docs.length, name })
				await createProject.mutateAsync({ fileObjectId, feePhp, feeRemarks })
				succeeded++
			}
			toast.success(
				`Signing projects created for ${succeeded} document${succeeded === 1 ? "" : "s"}. Add signers, then plot and sign.`
			)
			setInitiateAllOpen(false)
		} catch (e) {
			const base = getOrpcMutationErrorMessage(e, "Could not create signing projects.")
			if (succeeded > 0) {
				toast.error(`${succeeded} of ${docs.length} projects created. ${base}`)
			} else {
				toast.error(base)
			}
		} finally {
			setIsInitiatingAll(false)
			setInitiateAllProgress(null)
		}
	}

	function openInitiateAllFlow() {
		const fees: Record<string, string> = {}
		const remarks: Record<string, string> = {}
		for (const att of pendingInitiationDocs) {
			const resolved = resolveInitiationFeePhp(att, bookedTypes)
			fees[att.fileObjectId] = feeDraftFromFeePhp(resolved)
			if (att.feeRemarks) remarks[att.fileObjectId] = att.feeRemarks
		}
		setInitiateAllFees(fees)
		setInitiateAllRemarks(remarks)
		setInitiateAllFeeErrors({})

		const allReady = pendingInitiationDocs.every(att => {
			const fee = resolveInitiationFeePhp(att, bookedTypes)
			if (fee === null || fee < 0) return false
			if (fee === 0) return Boolean(att.feeRemarks?.trim())
			return true
		})
		if (allReady) {
			void runInitiateAllSigning(
				pendingInitiationDocs.map(att => {
					const feePhp = resolveInitiationFeePhp(att, bookedTypes)!
					return {
						fileObjectId: att.fileObjectId,
						feePhp,
						...(feePhp === 0 && att.feeRemarks ? { feeRemarks: att.feeRemarks } : {}),
					}
				})
			)
			return
		}

		setInitiateAllOpen(true)
	}

	function confirmInitiateAllFromDialog() {
		const errors: Record<string, string | undefined> = {}
		const docs: { fileObjectId: string; feePhp: number; feeRemarks?: string }[] = []

		for (const att of pendingInitiationDocs) {
			const raw = (initiateAllFees[att.fileObjectId] ?? "").trim()
			const feeRemarks = (initiateAllRemarks[att.fileObjectId] ?? "").trim()
			const feePhp = parseFeePhpInput(raw)
			if (feePhp === null) {
				errors[att.fileObjectId] = "Enter a fee of zero or greater (PHP)."
				continue
			}
			if (feePhp === 0) {
				if (!feeRemarks) {
					errors[att.fileObjectId] = FEE_REMARKS_REQUIRED_MESSAGE
					continue
				}
				docs.push({ fileObjectId: att.fileObjectId, feePhp, feeRemarks })
				continue
			}
			docs.push({ fileObjectId: att.fileObjectId, feePhp, ...(feeRemarks ? { feeRemarks } : {}) })
		}

		if (Object.keys(errors).length > 0) {
			setInitiateAllFeeErrors(errors)
			return
		}

		void runInitiateAllSigning(docs)
	}

	React.useEffect(() => {
		if (uploadsLocked && uploadOpen) {
			setUploadOpen(false)
			setUploadTarget(undefined)
		}
	}, [uploadsLocked, uploadOpen])

	async function handleUpload(payload: {
		file: File
		documentName: string
		documentType: string
		enpDocumentTypeId?: string
		feePhp?: number
		feeRemarks?: string
	}) {
		if (!canUploadDocuments) {
			toast.error(
				isConsultationViewOnly
					? "You cannot upload documents in this session."
					: "Documents cannot be uploaded during a notarization session."
			)
			return
		}
		if (uploadsLocked) {
			toast.error("Session payment is complete. No further documents can be uploaded.")
			return
		}
		try {
			if (isEnp) {
				if (!subOrgId) {
					toast.error(
						"Your profile is missing an organization context. Complete ENP setup and try again."
					)
					return
				}
				if (isConsultationViewOnly) {
					const { fileObjectId } = await uploadAppointmentAttachmentFile({
						file: payload.file,
						subOrgId,
					})
					await linkDoc.mutateAsync({
						fileObjectId,
						documentName: payload.documentName,
						documentType: payload.documentType,
						enpDocumentTypeId: payload.enpDocumentTypeId,
						feePhp: 0,
					})
				} else {
					if (payload.feePhp === null || payload.feePhp === undefined || payload.feePhp < 0) {
						toast.error("Enter a notarization fee of zero or greater (PHP).")
						return
					}
					if (payload.feePhp === 0 && !payload.feeRemarks?.trim()) {
						toast.error(FEE_REMARKS_REQUIRED_MESSAGE)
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
						enpDocumentTypeId: payload.enpDocumentTypeId,
						feePhp: payload.feePhp,
						...(payload.feeRemarks?.trim() ? { feeRemarks: payload.feeRemarks.trim() } : {}),
					})
				}
			} else {
				await principalUpload.mutateAsync({
					file: payload.file,
					documentName: payload.documentName,
					documentType: payload.documentType,
					enpDocumentTypeId: payload.enpDocumentTypeId,
				})
			}
			toast.success(`"${payload.documentName}" uploaded`)
			setUploadOpen(false)
			setUploadTarget(undefined)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not upload the document."))
		}
	}

	const isUploadSubmitting = isEnp ? linkDoc.isPending : principalUpload.isPending

	function renderInstrumentCards(sectionItems: AppointmentAttachment[], indexOffset = 0) {
		return sectionItems.map((att, idx) => (
			<DocumentInstrumentCard
				key={att.fileObjectId}
				attachment={att}
				index={indexOffset + idx}
				apiBaseWithoutSlash={base}
				meetingId={appointmentId}
				participants={participants}
				participantsLoaded={participantsLoaded}
				isEnp={isEnp}
				enpUserId={enpUserId}
				currentUserId={currentUserId}
				currentUserEmail={currentUserEmail}
				documentSigning={documentSigning}
				documentPlotting={documentPlotting}
				createProject={createProject}
				notarizedPdfLocked={notarizedPdfLocked}
				extensionFeeDue={extensionFeeDue}
				extensionFeeLabel={extensionFeeLabel}
				isClientViewer={isClient}
				isInPersonQuickSign={isInPersonQuickSign}
				sessionPollsDoconchain={sessionPollsDoconchain}
				isConsultationViewOnly={isConsultationViewOnly}
				documentFeesEditable={documentFeesEditable}
				sessionMode={appointment?.sessionMode}
				clientUserId={appointment?.clientId}
				clientAppearanceMode={appointment?.clientAppearanceMode}
				expectedSessionSignerCount={appointment?.expectedSessionSignerCount}
				signerAdmissionMode={appointment?.signerAdmissionMode}
				sessionSignerSlots={appointment?.sessionSignerSlots}
			/>
		))
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-y-contain pb-2 [scrollbar-gutter:stable]">
				<div className="space-y-2">
					<h3 className="text-sm font-semibold tracking-tight">Documents</h3>
					<p className="text-muted-foreground max-w-prose text-xs leading-relaxed">
						{isConsultationViewOnly
							? "Consultation session — you and the client can upload, view, and download documents here. Blockchain signing is not available."
							: uploadsLocked
								? "Session payment is complete. You can continue signing and reviewing session documents."
								: isEnp
									? "Documents attached when the booking was approved appear here. Create signing projects, assign signers, then plot and sign."
									: isGuestParticipant
										? "Documents for this session appear here. Sign when the notary assigns you as a witness."
										: "Documents attached when the booking was approved appear here. The ENP will create the signing project."}
					</p>
					{uploadsLocked ? (
						<p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
							Payment received — uploads are locked for this session.
						</p>
					) : null}
					{extensionFeeDue ? (
						<div className="flex flex-col gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
							<p className="text-xs leading-relaxed text-amber-950 dark:text-amber-100">
								{isClient
									? `Open the Payment tab to pay ${extensionFeeLabel} and upload proof so the extra ${extensionUnit.durationPhrase} can start.`
									: `Extra meeting time (${extensionFeeLabel}) is unpaid. Notarized documents stay locked until the client settles it.`}
							</p>
							{isClient && onOpenPaymentTab ? (
								<Button
									type="button"
									size="sm"
									variant="outline"
									className="bg-background h-8 shrink-0 border-amber-600/40 text-xs"
									onClick={onOpenPaymentTab}
								>
									Open Payment
								</Button>
							) : null}
						</div>
					) : null}
					{showHybridEnpAnchor ? (
						<EnpLocationAnchorCard
							appointmentId={appointmentId}
							returnPath={`/appointments/${appointmentId}/meeting`}
							enabled
							onReady={noopAnchorReady}
						/>
					) : null}
					{!isConsultationViewOnly ? (
						<details className="bg-muted/40 rounded-md border px-3 py-2">
							<summary className="cursor-pointer list-none text-xs font-medium">
								Signing flow (3 steps)
							</summary>
							<ol className="mt-2 space-y-1.5 pl-4 text-xs leading-relaxed">
								<li>
									<span className="font-medium">Initiate signing:</span> create the Blockchain
									project for each document using its Initiate Signing Process button. Pre-signed
									uploads still need this step before plotting.
								</li>
								<li>
									<span className="font-medium">Plot fields:</span> for pre-signed documents, only
									the ENP plots notary signature fields; for live documents, add signers first, then
									plot.
								</li>
								<li>
									<span className="font-medium">Sign and finalize:</span> complete signing in order,
									confirm all signers are done, then view/download the notarized PDF.
								</li>
							</ol>
						</details>
					) : null}
					{showInitiateAllButton ? (
						<div className="rounded-md border border-dashed px-3 py-2.5">
							<p className="text-muted-foreground mb-2 text-xs leading-relaxed">
								Create all signing projects before plotting or signing to avoid DocOnChain display
								issues.
							</p>
							<Button
								type="button"
								size="sm"
								disabled={isInitiatingAll || createProject.isPending}
								onClick={openInitiateAllFlow}
							>
								{isInitiatingAll
									? "Initiating…"
									: `Initiate All Signing (${pendingInitiationDocs.length})`}
							</Button>
						</div>
					) : null}
					{canUploadDocuments && !hasBookedSections && !uploadsLocked ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="w-full sm:w-auto"
							disabled={!appointment}
							onClick={() => {
								setUploadTarget(undefined)
								setUploadOpen(true)
							}}
						>
							+ Upload document
						</Button>
					) : null}
				</div>

				{bookedTypesQ.isError ? (
					<p className="text-destructive text-xs" role="alert">
						Could not load booked document types.
					</p>
				) : null}

				{q.isError ? (
					<p className="text-destructive text-xs leading-relaxed" role="alert">
						Could not load documents (
						{q.error instanceof Error ? q.error.message : "request failed"}
						).
					</p>
				) : null}
				{q.isLoading || bookedTypesQ.isLoading ? (
					<p className="text-muted-foreground text-xs">Loading documents…</p>
				) : null}

				{!q.isLoading && !bookedTypesQ.isLoading && items.length === 0 && !hasBookedSections ? (
					<Card className="shadow-sm">
						<CardContent className="text-muted-foreground px-3 py-6 text-xs leading-relaxed">
							{uploadsLocked
								? "No documents in this session. Uploads are closed after payment."
								: isConsultationViewOnly && canUploadDocuments
									? "No documents yet. Use Upload document to add one."
									: isGuestParticipant
										? "No documents in this session yet. The notary will add instruments for signing."
										: "No documents are attached for this session. Documents must be included when the booking is approved."}
						</CardContent>
					</Card>
				) : null}

				<div className="flex flex-col gap-6 pb-2">
					{hasBookedSections
						? grouped.sections.map(section => (
								<section key={section.type.id} className="space-y-3">
									<div className="flex flex-wrap items-start justify-between gap-2">
										<div className="min-w-0">
											<h4 className="text-sm font-semibold">{section.type.name}</h4>
											<p className="text-muted-foreground text-xs">
												Booked at {formatFeePhp(section.type.pricePhpSnapshot)}
												{section.items.length > 0
													? " — attached from the approved booking."
													: " — document from the approved booking will appear here."}
											</p>
										</div>
										{canUploadDocuments && !uploadsLocked ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="shrink-0"
												disabled={!appointment}
												onClick={() => {
													setUploadTarget(section.type)
													setUploadOpen(true)
												}}
											>
												+ Upload
											</Button>
										) : null}
									</div>
									{section.items.length === 0 ? (
										<p className="text-muted-foreground border-border rounded-md border border-dashed px-3 py-4 text-xs">
											No document attached for this type yet.
										</p>
									) : (
										<div className="flex flex-col gap-4">
											{renderInstrumentCards(section.items)}
										</div>
									)}
								</section>
							))
						: renderInstrumentCards(items)}

					{hasBookedSections && grouped.uncategorized.length > 0 ? (
						<section className="space-y-3">
							<div>
								<h4 className="text-sm font-semibold">Other documents</h4>
								<p className="text-muted-foreground text-xs">
									Uploaded before document types were assigned to sections.
								</p>
							</div>
							<div className="flex flex-col gap-4">
								{renderInstrumentCards(grouped.uncategorized)}
							</div>
						</section>
					) : null}
				</div>
			</div>

			{!q.isLoading && items.length > 0 ? (
				<div className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/85 z-10 shrink-0 border-t pt-2 shadow-[0_-6px_16px_-6px_rgba(0,0,0,0.25)] backdrop-blur-sm">
					<MeetingDocumentsPosTotal
						appointmentId={appointmentId}
						appointmentTitle={appointment?.title}
						isConsultation={isConsultationViewOnly}
						items={items}
						isEnp={isEnp}
						isClient={isClient}
						paymentStatus={paymentStatus}
						stickyFooter
					/>
				</div>
			) : null}

			{appointment && canUploadDocuments && !uploadsLocked ? (
				<UploadDocumentModal
					open={uploadOpen}
					onOpenChange={open => {
						setUploadOpen(open)
						if (!open) setUploadTarget(undefined)
					}}
					isSubmitting={isUploadSubmitting}
					isEnp={isEnp}
					consultationMode={isConsultationViewOnly}
					bookedDocumentType={uploadTarget}
					defaultFeePhp={uploadTarget?.pricePhpSnapshot}
					notarizationType={appointment.notarizationType}
					onSubmit={handleUpload}
				/>
			) : null}

			<InitiateAllSigningDialog
				open={initiateAllOpen}
				onOpenChange={open => {
					if (!isInitiatingAll) setInitiateAllOpen(open)
				}}
				documents={pendingInitiationDialogDocs}
				feeDrafts={initiateAllFees}
				remarksDrafts={initiateAllRemarks}
				feeErrors={initiateAllFeeErrors}
				onFeeChange={(fileObjectId, value) => {
					setInitiateAllFees(prev => ({ ...prev, [fileObjectId]: value }))
					setInitiateAllFeeErrors(prev => ({ ...prev, [fileObjectId]: undefined }))
				}}
				onRemarksChange={(fileObjectId, value) => {
					setInitiateAllRemarks(prev => ({ ...prev, [fileObjectId]: value }))
					setInitiateAllFeeErrors(prev => ({ ...prev, [fileObjectId]: undefined }))
				}}
				isSubmitting={isInitiatingAll}
				progress={initiateAllProgress}
				onConfirm={confirmInitiateAllFromDialog}
			/>
		</div>
	)
}
