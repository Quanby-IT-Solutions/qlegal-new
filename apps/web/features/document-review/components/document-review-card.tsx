"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
	BubbleChatIcon,
	CheckmarkCircle02Icon,
	ComputerIcon,
	Download04FreeIcons,
	File01Icon,
	Note01Icon,
	Pdf01Icon,
	UserIcon,
	ViewIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { toast } from "sonner"

import {
	documentNotarizationModeLabel,
	quoteRequiresClientPayment,
	sessionUsesVideoMeeting,
	type BookingQuotePaymentStatus,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card } from "@/core/components/ui/card"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { useBookingQuotePaymentStatusQuery } from "@/features/appointments/api/appointments.hooks"
import { ExternalPaymentReviewCard } from "@/features/appointments/components/external-payment-review-card"
import { QuotePaymentDeadlineControl } from "@/features/appointments/components/quote-payment-deadline-control"
import { formatAppointmentTitleDisplay } from "@/features/appointments/lib/format-appointment-title"
import { formatQuoteDeadline } from "@/features/appointments/lib/quote-payment-deadline"
import { availableDocumentsHref } from "@/features/available-documents/lib/available-documents-route"
import { useSessionStartBlockedByUnreviewedDetails } from "@/features/edst/api/edst.hooks"
import { VIEW_DETAILS_REVIEW_REQUIRED_TITLE } from "@/features/edst/lib/edst-session-start-gate"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import { useDocumentReviewQreditPreview } from "@/features/tokens/components/enp-session-qredit-estimate"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

import { assignedEnpRoleLabel } from "../lib/client-enp-decision"
import {
	CLIENT_REQUESTED_TIME_LABEL,
	formatClientRequestedTime,
} from "../lib/client-requested-time"
import {
	formatBytes,
	formatSlotIso,
	notarizationLabel,
	REVIEW_STATUS_VARIANT,
	reviewStatusBadgeClass,
	reviewStatusLabel,
	sessionModeLabel,
} from "../lib/constants"
import { resolveDocumentReviewDetailHref } from "../lib/document-review-detail-route"
import type { DocumentReviewLayout } from "../lib/document-review-layout"
import { prepareReviewQuicksignSession } from "../lib/launch-review-quicksign"
import { reviewIsReadyForEnpIenSession } from "../lib/review-is-ready-for-enp-ien-session"
import {
	consumePrincipalReviewApprovedGlow,
	subscribePrincipalReviewAttention,
} from "../lib/principal-review-approved-signal"
import { downloadReviewFile } from "../lib/review-file-actions"
import { enpReviewSigningFields } from "../lib/signing-party-status"
import { cancelledReuploadCreateHref } from "./cancelled-reupload-dialog"
import { ConsultationScheduleSummary } from "./consultation-schedule-summary"
import { DocumentReviewClaimShare } from "./document-review-claim-share"
import { EnpReviewDocumentDialog, type EnpReviewDocumentTarget } from "./enp-review-document-dialog"
import { IenSessionLaunchDialog } from "./ien-session-launch-dialog"
import { MarketplaceOfferCountdown } from "./marketplace-offer-countdown"
import { RemoveReviewFileButton } from "./remove-review-file-button"
import { clientCanReplaceReviewFiles, ReplaceReviewFileButton } from "./replace-review-file-button"
import { shouldShowSessionRecord } from "../lib/session-record"
import { deriveCtcPaymentUi } from "../lib/ctc-payment-ui-status"
import { CtcDecisionPanel } from "./ctc-decision-panel"
import { ReviewFileSignerSummary } from "./review-file-signer-summary"
import { SessionRecord } from "./session-record"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

interface DocumentReviewCardProps {
	request: DocumentReviewRequest
	isEnp: boolean
	layout?: DocumentReviewLayout
	onCancel?: (id: string) => void
	cancelPending?: boolean
	onApprove?: (id: string) => void
	approvePending?: boolean
	onReviewQuote?: (request: DocumentReviewRequest) => void
	onSendQuote?: (request: DocumentReviewRequest) => void
	onReject?: (request: DocumentReviewRequest) => void
	onMessageClient?: (request: DocumentReviewRequest) => void
	/** RON-154: only the originating ENP (enpId === viewer) may decide a Certified True Copy. */
	viewerUserId?: string | null
}

function enpCanMessageClient(status: DocumentReviewRequest["status"]): boolean {
	return status === "open" || status === "pending" || status === "quote_sent"
}

function formatTimestamp(iso: string | Date): string {
	const d = typeof iso === "string" ? new Date(iso) : iso
	if (Number.isNaN(d.getTime())) return ""
	return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

function meetingReadyScheduleLine(quoteScheduledAt: string): string {
	const scheduledMs = new Date(quoteScheduledAt).getTime()
	const label = formatSlotIso(quoteScheduledAt)
	if (Number.isNaN(scheduledMs) || !label) return "The appointment session is ready."
	return scheduledMs > Date.now() ? `Scheduled for ${label}` : `Ready since ${label}`
}

const SESSION_POLICY_TEXT =
	"The ENP and client have a waiting time of 10 minutes after their scheduled session before the session automatically closes. A no-show fee will be charged if either ENP or client does not show up during their scheduled session. You may reschedule at least one hour before your session to avoid any inconvenience for both parties."

function SessionReadyDetails({
	appointmentLabel,
	scheduledAt,
	address,
}: {
	/** e.g. "an IEN", "a REN" */
	appointmentLabel: string
	scheduledAt: string | null
	address?: string | null
}) {
	const when = scheduledAt && !HIDE_SCHEDULE_TIMES ? formatSlotIso(scheduledAt) : ""
	const where = address?.trim()
	return (
		<>
			<p className="mt-0.5">
				You have {appointmentLabel} appointment on{" "}
				<span className="font-semibold text-red-600 dark:text-red-400">
					{when || "a date and time to be confirmed"}
				</span>
				{where ? (
					<>
						{" "}
						at <span className="font-medium">{where}</span>
					</>
				) : null}
				.
			</p>
			<p className="text-muted-foreground mt-1.5">{SESSION_POLICY_TEXT}</p>
		</>
	)
}

function hasQuotedFees(request: DocumentReviewRequest): boolean {
	return request.files.some(f => typeof f.feePhp === "number" && f.feePhp > 0)
}

function ReviewCallout({
	children,
	className,
	icon,
	iconClassName,
}: {
	children: React.ReactNode
	className?: string
	icon?: IconSvgElement
	iconClassName?: string
}) {
	return (
		<div
			className={cn(
				"border-foreground/15 flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm leading-relaxed",
				className
			)}
		>
			{icon ? (
				<HugeiconsIcon
					icon={icon}
					className={cn("mt-0.5 size-5 shrink-0", iconClassName)}
					strokeWidth={2}
				/>
			) : null}
			<div className="min-w-0 flex-1">{children}</div>
		</div>
	)
}

function CardMetaItem({ icon, children }: { icon: IconSvgElement; children: React.ReactNode }) {
	return (
		<span className="inline-flex items-center gap-1.5">
			<HugeiconsIcon icon={icon} className="size-4 shrink-0" strokeWidth={1.8} />
			{children}
		</span>
	)
}

function ActionIcon({ icon }: { icon: IconSvgElement }) {
	return <HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
}

function groupReviewFilesByDocumentType(
	files: DocumentReviewRequest["files"]
): { documentType: string | null; files: DocumentReviewRequest["files"] }[] {
	const order: (string | null)[] = []
	const byType = new Map<string | null, DocumentReviewRequest["files"]>()

	for (const file of files) {
		const key = file.documentType?.trim() || null
		if (!byType.has(key)) {
			order.push(key)
			byType.set(key, [])
		}
		byType.get(key)!.push(file)
	}

	return order.map(documentType => ({
		documentType,
		files: byType.get(documentType) ?? [],
	}))
}

function reviewFilesGridClass(count: number, stacked: boolean): string {
	if (stacked || count <= 1) return "grid-cols-1"
	if (count === 2) return "grid-cols-1 sm:grid-cols-2"
	return "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
}

/** Each document group shows this many files until its own View more control is used. */
const COLLAPSED_REVIEW_FILE_COUNT = 2

function fileSigningStatusLabel(
	file: DocumentReviewRequest["files"][number],
	requestSigningMode?: DocumentReviewRequest["signingMode"]
): "Pre-signed" | "Unsigned" | "Mixed" {
	const statuses = (file.clientSigningDetails?.parties ?? [])
		.map(party => party.signingStatus)
		.filter(
			(status): status is "pre_signed" | "to_sign" =>
				status === "pre_signed" || status === "to_sign"
		)
	const uniqueStatuses = new Set(statuses)
	if (uniqueStatuses.size > 1) return "Mixed"
	if (statuses[0] === "pre_signed") return "Pre-signed"
	if (statuses[0] === "to_sign") return "Unsigned"

	const mode = file.clientSigningMode ?? file.signingMode ?? requestSigningMode ?? "live"
	return mode === "pre_signed" ? "Pre-signed" : "Unsigned"
}

function ReviewFileGroup({
	group,
	showHeader,
	isQuoted,
	fileBusy,
	onView,
	onDownload,
	signingMode,
	replaceRequest,
	compact,
	stacked,
}: {
	group: { documentType: string | null; files: DocumentReviewRequest["files"] }
	showHeader: boolean
	isQuoted: boolean
	fileBusy: { id: string; action: "view" | "download" } | null
	onView?: (fileObjectId: string, displayName: string | null) => void
	onDownload?: (fileObjectId: string, name: string | null) => void
	signingMode?: DocumentReviewRequest["signingMode"]
	replaceRequest?: Pick<DocumentReviewRequest, "id" | "enpId" | "uploadLimitMb" | "files">
	compact: boolean
	stacked: boolean
}) {
	const listId = React.useId()
	const [expanded, setExpanded] = React.useState(false)
	const canToggle = group.files.length > COLLAPSED_REVIEW_FILE_COUNT
	const visibleFiles =
		canToggle && !expanded ? group.files.slice(0, COLLAPSED_REVIEW_FILE_COUNT) : group.files
	const hiddenCount = group.files.length - COLLAPSED_REVIEW_FILE_COUNT

	return (
		<section className="space-y-2">
			{showHeader ? (
				<div className="flex items-baseline justify-between gap-2">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						{group.documentType ?? "Documents"}
					</p>
					<span className="text-muted-foreground text-xs">
						{group.files.length} file{group.files.length === 1 ? "" : "s"}
					</span>
				</div>
			) : null}
			<ul
				id={listId}
				className={cn("grid items-start gap-2", reviewFilesGridClass(group.files.length, stacked))}
			>
				{visibleFiles.map(f => {
					const removedReason = f.removedReason?.trim() || ""
					const isViewBusy = fileBusy?.id === f.fileObjectId && fileBusy.action === "view"
					const isDownloadBusy = fileBusy?.id === f.fileObjectId && fileBusy.action === "download"
					const anyBusy = fileBusy !== null
					const fileParties = removedReason ? [] : (f.clientSigningDetails?.parties ?? [])
					const fileNotarizationMode = removedReason
						? null
						: (f.clientSigningDetails?.notarizationMode ?? null)
					const signingStatusLabel = fileSigningStatusLabel(f, signingMode)
					const showQuote =
						!removedReason && isQuoted && typeof f.feePhp === "number" && f.feePhp > 0
					const modeLabel = documentNotarizationModeLabel(fileNotarizationMode)
					return (
						<li
							key={f.fileObjectId}
							className={cn(
								"border-border flex min-w-0 flex-col overflow-hidden rounded-lg border text-sm",
								removedReason ? "bg-muted/40 text-muted-foreground opacity-70" : "bg-background"
							)}
						>
							<div className={cn("min-w-0", compact ? "p-2" : "p-2.5")}>
								<div className="flex min-w-0 items-start gap-2.5">
									<span
										className="flex size-9 shrink-0 items-center justify-center rounded-md bg-red-500/10 text-red-600 dark:text-red-400"
										aria-hidden
									>
										<HugeiconsIcon icon={Pdf01Icon} className="size-5" strokeWidth={1.8} />
									</span>
									<div className="min-w-0 flex-1">
										<div className="flex min-w-0 items-center gap-1.5">
											<p
												className={cn(
													"min-w-0 flex-1 truncate font-medium",
													removedReason && "line-through"
												)}
												title={f.displayName ?? "Document"}
											>
												{f.displayName ?? "Document"}
											</p>
											{!removedReason ? (
												<Badge
													variant={signingStatusLabel === "Unsigned" ? "secondary" : "outline"}
													className="h-5 shrink-0 px-1.5 text-[0.625rem] font-normal"
												>
													{signingStatusLabel}
												</Badge>
											) : null}
											{!removedReason && replaceRequest ? (
												<ReplaceReviewFileButton
													request={replaceRequest}
													fileObjectId={f.fileObjectId}
													displayName={f.displayName}
													disabled={anyBusy}
												/>
											) : null}
											{!removedReason && replaceRequest ? (
												<RemoveReviewFileButton
													request={replaceRequest}
													fileObjectId={f.fileObjectId}
													displayName={f.displayName}
													disabled={anyBusy}
												/>
											) : null}
											{!removedReason && onDownload ? (
												<Button
													type="button"
													size="icon"
													variant="ghost"
													onClick={() => onDownload(f.fileObjectId, f.displayName)}
													disabled={anyBusy}
													aria-label={`Download ${f.displayName ?? "document"}`}
													title="Download"
												>
													<HugeiconsIcon
														icon={Download04FreeIcons}
														className="size-4"
														strokeWidth={2}
													/>
												</Button>
											) : null}
											<span className="sr-only">{isDownloadBusy ? "Saving…" : ""}</span>
										</div>
										{removedReason ? (
											<p className="text-muted-foreground text-xs">Removed — {removedReason}</p>
										) : (
											<div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
												{f.notarizationType ? (
													<Badge
														variant="outline"
														className="h-5 px-1.5 text-[0.625rem] font-normal"
													>
														{notarizationLabel(f.notarizationType)}
													</Badge>
												) : null}
												{modeLabel ? (
													<Badge
														variant="secondary"
														className="h-5 px-1.5 text-[0.625rem] font-normal"
													>
														{modeLabel}
													</Badge>
												) : null}
												{showQuote ? (
													<span className="text-foreground text-xs font-medium">
														{formatPhp(f.feePhp!)}
													</span>
												) : null}
												<span className="text-muted-foreground text-xs">
													{formatBytes(f.sizeBytes)}
												</span>
											</div>
										)}
									</div>
								</div>
								{!removedReason && fileParties.length > 0 ? (
									<ReviewFileSignerSummary
										className="mt-2.5"
										parties={fileParties}
										signingMode={f.clientSigningMode ?? f.signingMode ?? signingMode ?? "live"}
									/>
								) : null}
							</div>
							{!removedReason && onView ? (
								<div className={cn("border-border border-t", compact ? "p-2" : "px-2.5 py-2.5")}>
									<Button
										type="button"
										size="default"
										variant="outline"
										className="h-8 w-full px-3.5 text-sm"
										onClick={() => onView(f.fileObjectId, f.displayName)}
										disabled={anyBusy}
										aria-label={`Review ${f.displayName ?? "document"}`}
									>
										{isViewBusy ? "Opening…" : "Review"}
									</Button>
								</div>
							) : null}
						</li>
					)
				})}
			</ul>
			{canToggle ? (
				<Button
					type="button"
					variant="ghost"
					size="sm"
					aria-expanded={expanded}
					aria-controls={listId}
					onClick={() => setExpanded(current => !current)}
				>
					{expanded ? "View less" : `View ${hiddenCount} more`}
				</Button>
			) : null}
		</section>
	)
}

function ReviewRequestFilesList({
	files,
	isQuoted,
	fileBusy,
	onView,
	onDownload,
	signingMode,
	replaceRequest,
	className,
	compact = false,
	stacked = false,
}: {
	files: DocumentReviewRequest["files"]
	isQuoted: boolean
	fileBusy: { id: string; action: "view" | "download" } | null
	onView?: (fileObjectId: string, displayName: string | null) => void
	onDownload?: (fileObjectId: string, name: string | null) => void
	signingMode?: DocumentReviewRequest["signingMode"]
	/** Set when the client may still swap files (before a quote is sent). */
	replaceRequest?: Pick<DocumentReviewRequest, "id" | "enpId" | "uploadLimitMb" | "files">
	className?: string
	compact?: boolean
	/** One file per row, for the narrow grid card. */
	stacked?: boolean
}) {
	if (files.length === 0) return null

	const groups = groupReviewFilesByDocumentType(files)
	/** Only label groups when this request has more than one document type. */
	const showGroupHeaders = groups.length > 1
	return (
		<div className={cn("space-y-3", compact && "max-h-56 overflow-y-auto pr-0.5", className)}>
			{groups.map(group => (
				<ReviewFileGroup
					key={group.documentType ?? "__untyped__"}
					group={group}
					showHeader={showGroupHeaders}
					isQuoted={isQuoted}
					fileBusy={fileBusy}
					onView={onView}
					onDownload={onDownload}
					signingMode={signingMode}
					replaceRequest={replaceRequest}
					compact={compact}
					stacked={stacked}
				/>
			))}
		</div>
	)
}

export function DocumentReviewCard({
	request: r,
	isEnp,
	layout = "list",
	onCancel,
	cancelPending,
	onApprove,
	approvePending,
	onReviewQuote,
	onSendQuote,
	onReject,
	onMessageClient,
	viewerUserId = null,
}: DocumentReviewCardProps) {
	const router = useRouter()
	const [fileBusy, setFileBusy] = React.useState<{
		id: string
		action: "view" | "download"
	} | null>(null)
	const [quicksignLaunchBusy, setQuicksignLaunchBusy] = React.useState(false)
	const [approvalGlow, setApprovalGlow] = React.useState(false)
	const [reviewTarget, setReviewTarget] = React.useState<EnpReviewDocumentTarget | null>(null)
	const [reviewDialogOpen, setReviewDialogOpen] = React.useState(false)
	const isNotarizationComplete = r.notarizationComplete === true
	const isUnclaimedPoolUpload = r.status === "open" && !r.enpId
	const canReviewDocuments =
		isEnp &&
		!isUnclaimedPoolUpload &&
		(r.status === "open" || r.status === "pending" || r.status === "quote_sent")

	React.useEffect(() => {
		if (isEnp) return

		let timeoutId: number | undefined
		const startGlow = () => {
			setApprovalGlow(true)
			window.clearTimeout(timeoutId)
			timeoutId = window.setTimeout(() => setApprovalGlow(false), 2300)
		}

		// Remount after tab switch: event may have already fired while this card was unmounted.
		if (consumePrincipalReviewApprovedGlow(r.id)) {
			startGlow()
		}

		const unsubscribe = subscribePrincipalReviewAttention(reviewRequestId => {
			if (reviewRequestId !== r.id) return
			startGlow()
		})

		return () => {
			unsubscribe()
			window.clearTimeout(timeoutId)
		}
	}, [isEnp, r.id])

	const isApprovedIenQuicksign = reviewIsReadyForEnpIenSession(r)
	const edstBlocksOpenIen = useSessionStartBlockedByUnreviewedDetails(
		"documentReviewRequest",
		r.id,
		isEnp && isApprovedIenQuicksign && (r.appointmentPurpose ?? "notarization") !== "consultation",
		r.detailsReviewedAt
	)

	const isQuoted = r.status === "quote_sent" || (r.status === "approved" && hasQuotedFees(r))
	const showEnpQreditEstimate = isEnp && enpCanMessageClient(r.status)
	const qreditGateQ = useDocumentReviewQreditPreview(r.id, null, {
		enabled: showEnpQreditEstimate && (r.status === "open" || r.status === "pending"),
	})
	const qreditGateTitle =
		qreditGateQ.insufficientQredits && qreditGateQ.shortfall > 0
			? `You need ${formatQreditsLabel(qreditGateQ.shortfall)} more before you can proceed. Check your Qredits on Profile.`
			: undefined
	// Gate on quoteSentAt: a pending consultation already carries its duration-based estimate
	// in quoteTotalPhp, and "₱50 quoted" before the ENP quoted anything reads as a sent quote.
	const quotedTotal =
		r.quoteSentAt && typeof r.quoteTotalPhp === "number" && r.quoteTotalPhp > 0
			? r.quoteTotalPhp
			: null
	const isConsultation = (r.appointmentPurpose ?? "notarization") === "consultation"
	const quotePaymentStatusQ = useBookingQuotePaymentStatusQuery(r.quoteAppointmentId ?? undefined, {
		enabled:
			r.status === "quote_sent" &&
			Boolean(r.quoteAppointmentId) &&
			(r.quotePaymentChannel === "external" || Boolean(r.ctc)),
		pollWhileUnpaid: false,
	})
	const quotePaymentStatus = quotePaymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const externalPaymentProofStatus = quotePaymentStatus?.externalPayment?.proofStatus
	const externalPaymentPending = externalPaymentProofStatus === "submitted"
	const externalPaymentRejected = externalPaymentProofStatus === "rejected"
	const ctcPaymentUi = deriveCtcPaymentUi({
		ctcStage: r.ctc?.stage,
		proofStatus: externalPaymentProofStatus,
		quoteSent: r.status === "quote_sent",
	})
	const isCtc = Boolean(r.ctc)
	// The client sees it too. Their consultations and notarizations sat in one list looking
	// identical — same card, same statuses — and the word for which service this was appeared
	// only on the notary's side of the same component.
	const showConsultationBadge = isConsultation
	const detailHref = resolveDocumentReviewDetailHref(r)
	const assignedRoleLabel = assignedEnpRoleLabel(r)
	const enpQuoteNotYetSent = isEnp && r.status === "pending"
	const reclaimAt = r.reclaimAvailableAt ? new Date(r.reclaimAvailableAt) : null
	const reclaimMinutes =
		reclaimAt && reclaimAt.getTime() > Date.now()
			? Math.max(1, Math.ceil((reclaimAt.getTime() - Date.now()) / 60_000))
			: null
	const approveBlockedTitle = reclaimMinutes
		? `You can approve this upload again in ${reclaimMinutes} minute${reclaimMinutes === 1 ? "" : "s"}`
		: r.alreadyApprovedByViewer
			? "You already approved this upload once"
			: r.viewerBusyWithExclusiveUpload
				? "You already have 3 active approvals. Finish or release one before approving another"
				: qreditGateTitle
	const replaceRequest = clientCanReplaceReviewFiles(r, isEnp) ? r : undefined
	const displayTitle = formatAppointmentTitleDisplay(r.title)
	const partyLine = isEnp
		? r.status === "open"
			? `From ${r.clientName} · shared pool`
			: `From ${r.clientName}`
		: r.enpName
			? `To ${r.enpName}`
			: isConsultation
				? "Waiting for a lawyer"
				: "Waiting for a notary"

	function viewFile(fileObjectId: string, displayName: string | null) {
		const file = r.files.find(f => f.fileObjectId === fileObjectId)
		setReviewTarget({ fileObjectId, displayName, ...enpReviewSigningFields(file, r.signingMode) })
		setReviewDialogOpen(true)
	}

	async function downloadFile(fileObjectId: string, name: string | null) {
		setFileBusy({ id: fileObjectId, action: "download" })
		try {
			await downloadReviewFile(fileObjectId, name ?? "document.pdf")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not download document")
		} finally {
			setFileBusy(null)
		}
	}

	async function handleOpenQuicksign() {
		if (!isApprovedIenQuicksign || quicksignLaunchBusy || edstBlocksOpenIen) return
		setQuicksignLaunchBusy(true)
		try {
			await Promise.all([
				prepareReviewQuicksignSession(r),
				new Promise(resolve => window.setTimeout(resolve, 1200)),
			])
			router.push("/ien-session")
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open IEN session")
		} finally {
			setQuicksignLaunchBusy(false)
		}
	}

	const showClientReviewQuote =
		!isEnp &&
		r.status === "quote_sent" &&
		(isCtc ? ctcPaymentUi.showClientPaySection : !externalPaymentPending)
	const hasCardActions =
		(!isEnp && (r.status === "pending" || r.status === "open" || showClientReviewQuote)) ||
		(isEnp && (r.status === "open" || r.status === "pending" || r.status === "quote_sent")) ||
		Boolean(isEnp && isApprovedIenQuicksign) ||
		Boolean(detailHref)

	const viewDetailsLink = detailHref ? (
		<Link href={detailHref} className={cn(buttonVariants({ size: "default", variant: "outline" }))}>
			<ActionIcon icon={ViewIcon} />
			View details
		</Link>
	) : null

	const openPoolLink = (
		<Link
			href={availableDocumentsHref(r.id) as Route}
			className={cn(buttonVariants({ size: "default", variant: "outline" }))}
		>
			<ActionIcon icon={ViewIcon} />
			Available Documents
		</Link>
	)

	const actionButtons = (
		<>
			{!isEnp && (r.status === "pending" || r.status === "open") && onCancel && (
				<Button
					size="default"
					variant="outline"
					onClick={() => onCancel(r.id)}
					disabled={cancelPending}
				>
					Cancel
				</Button>
			)}
			{showClientReviewQuote && onReviewQuote ? (
				<Button size="default" onClick={() => onReviewQuote(r)}>
					Review quote
				</Button>
			) : null}
			{!isEnp && r.status === "quote_sent" && onCancel && (
				<Button
					size="default"
					variant="outline"
					onClick={() => onCancel(r.id)}
					disabled={cancelPending}
				>
					Cancel
				</Button>
			)}
			{isEnp && enpCanMessageClient(r.status) && onMessageClient && (
				<Button
					size="default"
					variant="outline"
					className="relative"
					onClick={() => onMessageClient(r)}
				>
					{/* The sheet this opens is QChat; the sidebar calls it that and so does the app. */}
					<ActionIcon icon={BubbleChatIcon} />
					QChat
					{/* Same peer the sheet opens (document-reviews-content passes clientId). */}
					<DmPeerUnreadBadge peerUserId={r.clientId} />
				</Button>
			)}
			{isEnp && isUnclaimedPoolUpload ? openPoolLink : null}
			{isEnp && r.status === "open" && r.enpId ? (
				<>
					{viewDetailsLink}
					<Button
						size="default"
						onClick={() => onApprove?.(r.id)}
						disabled={
							approvePending ||
							Boolean(reclaimMinutes) ||
							Boolean(r.alreadyApprovedByViewer) ||
							Boolean(r.viewerBusyWithExclusiveUpload) ||
							Boolean(qreditGateQ.preview && qreditGateQ.insufficientQredits)
						}
						title={approveBlockedTitle}
					>
						<ActionIcon icon={CheckmarkCircle02Icon} />
						{approvePending ? "Approving…" : "Approve"}
					</Button>
				</>
			) : null}
			{/* RON-149: a CTC is decided with Approve / Deny on its page, never Decline here. */}
			{isEnp && (r.status === "pending" || r.status === "quote_sent") && !r.ctc && (
				<>
					<Button size="default" variant="outline" onClick={() => onReject?.(r)}>
						{r.status === "quote_sent" ? "Cancel quote" : "Decline"}
					</Button>
					{r.status === "pending" ? (
						<Button
							size="default"
							onClick={() => onSendQuote?.(r)}
							disabled={Boolean(qreditGateQ.preview && qreditGateQ.insufficientQredits)}
							title={qreditGateTitle}
						>
							Send quote
						</Button>
					) : null}
				</>
			)}
			{!enpQuoteNotYetSent && (!isEnp || r.status !== "open") ? viewDetailsLink : null}
			{isEnp && isApprovedIenQuicksign && (
				<Button
					size="default"
					onClick={() => void handleOpenQuicksign()}
					disabled={quicksignLaunchBusy || edstBlocksOpenIen}
					title={edstBlocksOpenIen ? VIEW_DETAILS_REVIEW_REQUIRED_TITLE : undefined}
				>
					{quicksignLaunchBusy ? "Opening…" : "Open IEN session"}
				</Button>
			)}
		</>
	)

	const isGrid = layout === "grid"
	const isInPerson =
		r.sessionMode === "in_person" ||
		(r.sessionMode === "hybrid" && r.clientAppearanceMode === "in_person")
	const isEnpNotarizationPoolUpload = isEnp && !isConsultation

	const statusBadge = (
		<Badge
			variant={REVIEW_STATUS_VARIANT[r.status]}
			className={cn(
				"shrink-0 text-xs",
				reviewStatusBadgeClass(r.status, r.approvedPath, r.notarizationComplete)
			)}
		>
			{reviewStatusLabel(r.status, r.approvedPath, r.notarizationComplete, r.appointmentPurpose)}
		</Badge>
	)

	return (
		<>
			<IenSessionLaunchDialog open={quicksignLaunchBusy} />
			<Card
				size="sm"
				className={cn(
					"border-border bg-card gap-0 border py-0 shadow-xs ring-0 data-[size=sm]:gap-0 data-[size=sm]:py-0",
					isGrid ? "flex h-full flex-col" : "w-full",
					approvalGlow && "animate-document-approved-glow z-10 transition-[box-shadow] duration-300"
				)}
			>
				<div className="flex flex-1 flex-col gap-3 p-4">
					<div className="space-y-1">
						<div className="flex min-w-0 items-start justify-between gap-2">
							<h3
								className="min-w-0 flex-1 text-base leading-snug font-semibold break-words"
								title={r.title}
							>
								{displayTitle}
							</h3>
							{statusBadge}
						</div>
						<p className="text-muted-foreground text-sm leading-snug break-words">{partyLine}</p>
					</div>

					<div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
						<CardMetaItem icon={isInPerson ? UserIcon : ComputerIcon}>
							{sessionModeLabel(r.sessionMode, r.clientAppearanceMode)}
						</CardMetaItem>
						{/* The client sees it too: consultations and notarizations share one list, and
						    this is the line that tells the two apart. */}
						<CardMetaItem icon={File01Icon}>
							{showConsultationBadge ? "Consultation" : "Document review"}
						</CardMetaItem>
						{HIDE_SCHEDULE_TIMES ? null : <span>{formatTimestamp(r.createdAt)}</span>}
						{quotedTotal !== null ? (
							<span className="text-foreground font-medium">
								{formatPhp(quotedTotal)}
								{r.status === "approved" ? " accepted" : " quoted"}
							</span>
						) : null}
					</div>

					{r.ctc ? (
						<CtcDecisionPanel
							request={r}
							viewerIsAssignedEnp={Boolean(isEnp && viewerUserId && r.enpId === viewerUserId)}
						/>
					) : null}

					{r.status === "open" && (
						<ReviewCallout
							className={
								isEnpNotarizationPoolUpload ? "border-green-500/30 bg-green-500/5" : "bg-muted/50"
							}
							icon={isEnpNotarizationPoolUpload ? CheckmarkCircle02Icon : undefined}
							iconClassName="text-green-600 dark:text-green-400"
						>
							<p
								className={cn(
									"font-medium",
									isEnpNotarizationPoolUpload && "font-semibold text-green-700 dark:text-green-400"
								)}
							>
								{isEnp
									? isConsultation
										? "New consultation request"
										: "Client document for approval"
									: isConsultation
										? "Waiting for a lawyer"
										: "Waiting for a notary"}
							</p>
							<p className="text-muted-foreground mt-0.5">
								{isEnp
									? isConsultation
										? "Accept this consultation to take it exclusively, then send a quote."
										: "Approve this upload to claim it exclusively, then send a quote."
									: isConsultation
										? "Shared with certified lawyers until one accepts it. If a quote is cancelled, it returns to the pool for other lawyers."
										: "Shared with certified notaries until one approves it. If a quote is cancelled, it returns to the pool for other notaries."}
							</p>
							{!isEnp ? (
								<DocumentReviewClaimShare
									reviewRequestId={r.id}
									claimToken={r.claimToken}
									variant="compact"
								/>
							) : null}
						</ReviewCallout>
					)}

					{!isEnp && r.status === "pending" && r.enpId ? (
						<ReviewCallout>
							<p className="font-medium">
								Waiting for {r.enpName ?? `the ${assignedRoleLabel}`} to send a quote.
							</p>
						</ReviewCallout>
					) : null}

					{(r.status === "pending" || r.status === "open") && r.offersOpenUntil ? (
						<MarketplaceOfferCountdown
							offersOpenUntil={r.offersOpenUntil}
							isEnp={isEnp}
							mode={r.status === "pending" ? "send-quote" : "offer"}
						/>
					) : null}

					{/*
					 * The note that came with the release back to the pool.
					 *
					 * A notary who turns an upload down writes a reason, and so does a client who
					 * turns down a quote; both are saved on the request and both were invisible
					 * here, because the only callouts that read them were keyed to statuses the
					 * request no longer reaches. The client got an email and nothing in the app.
					 */}
					{r.status === "open" && (r.rejectionReason ?? r.declineReason) && (
						<ReviewCallout className="border-amber-500/30 bg-amber-500/5">
							<p className="font-medium">Returned to the notary pool</p>
							<p className="text-muted-foreground mt-0.5">{r.rejectionReason ?? r.declineReason}</p>
						</ReviewCallout>
					)}

					{r.status === "quote_sent" &&
					(!isCtc || ctcPaymentUi.showAwaitingClientPaymentBanner) && (
						<ReviewCallout className="bg-muted/50">
							<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
								<p className="font-medium">
									{(typeof r.quoteExternalPaidFeePhp === "number" &&
										r.quoteExternalPaidFeePhp > 0) ||
									r.quotePaymentChannel === "waived" ||
									r.quotePaymentChannel === "billing_arrangement" ||
									(r.quotePaymentChannel === "altpaynet" && (r.quoteTotalPhp ?? 0) === 0)
										? isEnp
											? "Awaiting client acceptance"
											: "Quote ready for your review"
										: isEnp
											? ctcPaymentUi.phase === "proof_submitted" || externalPaymentPending
												? "Client submitted proof of payment"
												: "Awaiting client payment"
											: "Quote ready for your review"}
								</p>
								{isEnp &&
								(!isCtc || ctcPaymentUi.showSendPaymentNotice) &&
								quoteRequiresClientPayment({
									quotePaymentChannel: r.quotePaymentChannel,
									quoteExternalPaidFeePhp: r.quoteExternalPaidFeePhp,
									quoteTotalPhp: r.quoteTotalPhp ?? 0,
								}) &&
								r.quoteAppointmentId ? (
									<QuotePaymentDeadlineControl
										inline
										appointmentId={r.quoteAppointmentId}
										quoteExpiresAt={r.quoteExpiresAt}
									/>
								) : null}
							</div>
							<p className="text-muted-foreground mt-0.5">
								{typeof r.quoteExternalPaidFeePhp === "number" && r.quoteExternalPaidFeePhp > 0
									? "This quote is on a billing arrangement. Nothing is due on the platform."
									: r.quotePaymentChannel === "billing_arrangement"
										? isEnp
											? "This quote is on a monthly retainer. Nothing is due on the platform — waiting for the client to accept."
											: "This quote is on a monthly retainer. Nothing is due on the platform — accept to continue."
										: r.quotePaymentChannel === "waived"
											? "The notarial fee is waived. Nothing is due on the platform."
											: r.quotePaymentChannel === "altpaynet" && (r.quoteTotalPhp ?? 0) === 0
												? "Nothing is due on the platform, and this quote is not added to a monthly statement."
												: sessionUsesVideoMeeting(r.sessionMode)
													? isEnp
														? "The encrypted meeting is created as soon as the client pays."
														: "Pay to start your encrypted meeting immediately — no scheduling step."
													: isEnp
														? "The visit is confirmed as soon as the client pays."
														: "Pay to confirm your visit immediately — no scheduling step."}
							</p>
							{!isEnp &&
							quoteRequiresClientPayment({
								quotePaymentChannel: r.quotePaymentChannel,
								quoteExternalPaidFeePhp: r.quoteExternalPaidFeePhp,
								quoteTotalPhp: r.quoteTotalPhp ?? 0,
							}) &&
							r.quoteAppointmentId &&
							r.quoteExpiresAt ? (
								<p className="mt-1.5">
									Pay by {formatQuoteDeadline(r.quoteExpiresAt)}. The quote can be cancelled if it
									is still unpaid.
								</p>
							) : null}
							{r.quoteMeetingAddress ? (
								<p className="mt-1.5">
									Meeting address: <span className="font-medium">{r.quoteMeetingAddress}</span>
								</p>
							) : null}
							{r.quoteNotes ? (
								<p className="text-muted-foreground mt-1.5 whitespace-pre-wrap">{r.quoteNotes}</p>
							) : null}
						</ReviewCallout>
					)}

					{!isEnp &&
					r.status === "quote_sent" &&
					(isCtc
						? ctcPaymentUi.showClientProofSubmittedCallout
						: externalPaymentPending) ? (
						<ReviewCallout className="border-primary/30 bg-primary/5">
							<p className="font-medium">
								{isCtc
									? "Waiting for the ENP's confirmation of your payment"
									: "Waiting for the ENP's approval"}
							</p>
							<p className="text-muted-foreground mt-0.5">
								Your proof of payment was submitted
								{isCtc
									? ". Your notary will confirm it before certifying the copy."
									: ". The Review quote button will return if the ENP rejects the payment."}
							</p>
						</ReviewCallout>
					) : null}
					{!isEnp && r.status === "quote_sent" && externalPaymentRejected ? (
						<ReviewCallout className="border-destructive/30 bg-destructive/5">
							<p className="font-medium">Payment rejected by the ENP</p>
							<p className="text-muted-foreground mt-0.5">
								{quotePaymentStatus?.externalPayment?.rejectionReason ??
									"Please review the payment details and submit a new proof."}
							</p>
						</ReviewCallout>
					) : null}

					{isEnp &&
					r.quoteAppointmentId &&
					(isCtc
						? ctcPaymentUi.showProofReviewCard
						: r.status === "quote_sent") ? (
						<ExternalPaymentReviewCard appointmentId={r.quoteAppointmentId} />
					) : null}
					{isEnp &&
					r.quoteAppointmentId &&
					ctcPaymentUi.showPaymentConfirmedReadonly ? (
						<ExternalPaymentReviewCard
							appointmentId={r.quoteAppointmentId}
							variant="confirmed-readonly"
						/>
					) : null}

					{r.status === "approved" &&
						!isNotarizationComplete &&
						r.approvedPath === "meeting" &&
						r.approvedAppointmentId && (
							<ReviewCallout className="border-primary/20 bg-primary/5">
								<p className="font-medium">
									{/* REN names remote notarization — a consultation meeting is not one. */}
									{r.sessionMode === "hybrid"
										? isEnp
											? "Hybrid meeting ready"
											: "Your hybrid meeting is ready"
										: isConsultation
											? isEnp
												? "Consultation meeting ready"
												: "Your consultation meeting is ready"
											: isEnp
												? "REN meeting ready"
												: "Your REN meeting is ready"}
								</p>
								{isEnp ? (
									<SessionReadyDetails
										appointmentLabel={
											r.sessionMode === "hybrid"
												? "a hybrid"
												: isConsultation
													? "a consultation"
													: "a REN"
										}
										scheduledAt={r.quoteScheduledAt}
									/>
								) : (
									<p className="text-muted-foreground mt-0.5">
										{r.quoteScheduledAt && !HIDE_SCHEDULE_TIMES
											? meetingReadyScheduleLine(r.quoteScheduledAt)
											: "The appointment session is ready."}
									</p>
								)}
							</ReviewCallout>
						)}

					{isNotarizationComplete ? (
						<ReviewCallout
							className="border-green-500/30 bg-green-500/5"
							icon={CheckmarkCircle02Icon}
							iconClassName="text-green-600 dark:text-green-400"
						>
							<p className="font-medium text-green-700 dark:text-green-400">
								{isConsultation ? "Consultation complete" : "Notarization complete"}
							</p>
							<p className="text-muted-foreground mt-0.5">
								{isConsultation
									? isEnp
										? "This consultation session is finished."
										: "Your consultation is finished."
									: r.approvedPath === "meeting"
										? isEnp
											? "This remote notarization session is finished. Notarized documents are available in Signed."
											: "Your remote notarization is finished. Your notarized documents have been sent to your email."
										: isEnp
											? "All documents in this request have been notarized and published to your notarial book."
											: "Your in-person notarization is finished. Your notarized documents have been sent to your email."}
							</p>
							{!isConsultation && r.quicksignQueue && r.quicksignQueue.totalDocuments > 1 ? (
								<p className="text-muted-foreground mt-1.5 text-xs">
									{r.quicksignQueue.totalDocuments} documents notarized.
								</p>
							) : null}
							{shouldShowSessionRecord({
								notarizationComplete: isNotarizationComplete,
								appointmentPurpose: r.appointmentPurpose,
								entries: r.participantsTimeline,
							}) ? (
								<SessionRecord
									entries={r.participantsTimeline ?? []}
									className="mt-2.5"
								/>
							) : null}
						</ReviewCallout>
					) : null}

					{/* Why this upload closed — ENP reject, client decline, or open-pool cancel. */}
					{(r.status === "rejected" ||
						r.status === "declined" ||
						r.status === "cancelled") &&
						(r.rejectionReason ?? r.declineReason) && (
							<ReviewCallout className="border-destructive/30 bg-destructive/5 text-destructive">
								{/* The badge above already names the status; repeating it here only
								    crowds the card. */}
								<p className="font-medium">
									{r.status === "cancelled" ? "Please upload again" : "Reason"}
								</p>
								<p className="mt-0.5">{r.rejectionReason ?? r.declineReason}</p>
								{!isEnp && r.status === "cancelled" ? (
									<Button
										type="button"
										size="sm"
										className="mt-2"
										onClick={() =>
											router.push(cancelledReuploadCreateHref(r.id) as Route)
										}
									>
										Reupload
									</Button>
								) : null}
							</ReviewCallout>
						)}

					{!isNotarizationComplete && r.status === "approved" && r.approvedPath === "quicksign" ? (
						<ReviewCallout className="border-primary/20 bg-primary/5">
							<p className="font-medium">
								{isEnp ? "IEN quote paid — session ready" : "Approved for in-person notarization"}
							</p>
							{isEnp ? (
								<SessionReadyDetails
									appointmentLabel="an IEN"
									scheduledAt={r.quoteScheduledAt}
									address={r.quoteMeetingAddress}
								/>
							) : (
								<>
									<p className="text-muted-foreground mt-0.5">
										Visit your notary at the agreed time. They will complete notarization in the IEN
										session.
									</p>
									{r.quoteMeetingAddress ? (
										<p className="mt-1.5">
											Meeting address: <span className="font-medium">{r.quoteMeetingAddress}</span>
										</p>
									) : null}
								</>
							)}
							{isEnp && r.quicksignQueue ? (
								<p className="text-muted-foreground mt-1.5 text-xs">
									Document {r.quicksignQueue.currentIndex} of {r.quicksignQueue.totalDocuments}
									{r.quicksignQueue.hasMore ? " — more documents after this one is signed." : "."}
								</p>
							) : null}
						</ReviewCallout>
					) : null}

					{isConsultation ? (
						<ConsultationScheduleSummary request={r} viewer={isEnp ? "enp" : "client"} />
					) : null}

					{/*
					 * The fields of law the client chose.
					 *
					 * This is what a lawyer scanning the open pool decides on — whether the request
					 * is theirs to take — so it sits with the schedule rather than inside the
					 * description, where it would be one sentence among several.
					 */}
					{/* `?? []` — a client whose cached list predates this field must not crash on it. */}
					{isConsultation && (r.legalSpecializations ?? []).length > 0 ? (
						<div className="flex flex-wrap items-center gap-1.5">
							<span className="text-muted-foreground text-xs">Fields of law:</span>
							{(r.legalSpecializations ?? []).map(field => (
								<Badge key={field} variant="secondary" className="text-[0.625rem] font-normal">
									{field}
								</Badge>
							))}
						</div>
					) : null}

					{!HIDE_SCHEDULE_TIMES && !isConsultation && r.proposedSlots.length > 0 ? (
						<div className="flex flex-wrap items-center gap-1.5">
							<span className="text-muted-foreground text-sm">{CLIENT_REQUESTED_TIME_LABEL}</span>
							{r.proposedSlots.map(s => (
								<Badge key={s} variant="secondary" className="text-[0.625rem] font-normal">
									{formatClientRequestedTime(s)}
								</Badge>
							))}
						</div>
					) : null}

					{!isNotarizationComplete && r.files.length > 0 ? (
						<ReviewRequestFilesList
							files={r.files}
							isQuoted={isQuoted}
							fileBusy={fileBusy}
							signingMode={r.signingMode}
							replaceRequest={replaceRequest}
							onView={
								canReviewDocuments
									? (fileObjectId, displayName) => viewFile(fileObjectId, displayName)
									: undefined
							}
							onDownload={
								isUnclaimedPoolUpload
									? undefined
									: (fileObjectId, name) => void downloadFile(fileObjectId, name)
							}
							compact={isGrid && r.files.length > 3}
							stacked={isGrid}
						/>
					) : null}

					{r.note ? (
						<div className="flex items-start gap-2 rounded-md bg-blue-500/10 px-3 py-2 text-sm text-blue-800 dark:bg-blue-400/10 dark:text-blue-200">
							<HugeiconsIcon
								icon={Note01Icon}
								className="mt-0.5 size-4 shrink-0"
								strokeWidth={1.8}
							/>
							<p className={cn("min-w-0 leading-relaxed", isGrid && "line-clamp-3")}>
								<span className="font-medium">{isEnp ? "Client note: " : "Your note: "}</span>
								<span className="whitespace-pre-wrap">{r.note}</span>
							</p>
						</div>
					) : null}
				</div>

				{hasCardActions ? (
					<div
						className={cn(
							"flex flex-wrap gap-2 px-4 pb-4 [&>*]:min-w-0 [&>*]:flex-1",
							!isGrid && "sm:justify-end sm:[&>*]:flex-none"
						)}
					>
						{actionButtons}
					</div>
				) : null}
			</Card>
			<EnpReviewDocumentDialog
				open={reviewDialogOpen}
				onOpenChange={open => {
					setReviewDialogOpen(open)
					if (open) return
					setReviewTarget(null)
				}}
				reviewRequestId={r.id}
				clientName={r.clientName}
				target={reviewTarget}
				showClientKyc={isEnp}
			/>
		</>
	)
}
