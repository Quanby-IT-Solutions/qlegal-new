"use client"

import * as React from "react"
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
	quoteRequiresClientPayment,
	sessionUsesVideoMeeting,
	type BookingQuotePaymentStatus,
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
import { useSessionStartBlockedByEdst } from "@/features/edst/api/edst.hooks"
import { EDST_SESSION_START_BLOCKED_TITLE } from "@/features/edst/lib/edst-session-start-gate"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import { useDocumentReviewQreditPreview } from "@/features/tokens/components/enp-session-qredit-estimate"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"
import { env } from "@/env"

import {
	usePauseDeckOfferMutation,
	useResumeDeckOfferMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import { assignedEnpRoleLabel, clientMustDecideAssignedEnp } from "../lib/client-enp-decision"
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
import {
	consumePrincipalReviewApprovedGlow,
	subscribePrincipalReviewAttention,
} from "../lib/principal-review-approved-signal"
import { downloadReviewFile } from "../lib/review-file-actions"
import { ConsultationScheduleSummary } from "./consultation-schedule-summary"
import { DocumentReviewClaimShare } from "./document-review-claim-share"
import { EnpReviewDocumentDialog, type EnpReviewDocumentTarget } from "./enp-review-document-dialog"
import { IenSessionLaunchDialog } from "./ien-session-launch-dialog"
import { clientCanReplaceReviewFiles, ReplaceReviewFileButton } from "./replace-review-file-button"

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
	onAcceptEnp?: (id: string) => void
	acceptEnpPending?: boolean
	onDenyEnp?: (request: DocumentReviewRequest) => void
	onPassDeckOffer?: (id: string) => void
	passPending?: boolean
	/** Fired once when the viewer's deck window hits 0:00; refetch the list. */
	onDeckOfferExpired?: () => void
	onReviewQuote?: (request: DocumentReviewRequest) => void
	onSendQuote?: (request: DocumentReviewRequest) => void
	onReject?: (request: DocumentReviewRequest) => void
	onMessageClient?: (request: DocumentReviewRequest) => void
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
	"The ENP and client have a waiting time of 10 minutes after their scheduled session before the session automatically closes. A No show fee will be charged if either ENP or client does not show up during their scheduled session. You may reschedule at least one hour before your session to avoid any inconvenience for both parties."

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
	onDownload: (fileObjectId: string, name: string | null) => void
	signingMode?: DocumentReviewRequest["signingMode"]
	/** Set when the client may still swap files (before a quote is sent). */
	replaceRequest?: Pick<DocumentReviewRequest, "id" | "enpId" | "uploadLimitMb">
	className?: string
	compact?: boolean
	/** One file per row, for the narrow grid card. */
	stacked?: boolean
}) {
	if (files.length === 0) return null

	const groups = groupReviewFilesByDocumentType(files)
	/** Only label groups when this request has more than one document type. */
	const showGroupHeaders = groups.length > 1
	const isPreSigned = signingMode === "pre_signed"

	return (
		<div className={cn("space-y-3", compact && "max-h-56 overflow-y-auto pr-0.5", className)}>
			{groups.map(group => (
				<section key={group.documentType ?? "__untyped__"} className="space-y-2">
					{showGroupHeaders ? (
						<div className="flex items-baseline justify-between gap-2">
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								{group.documentType ?? "Documents"}
							</p>
							<span className="text-muted-foreground text-xs">
								{group.files.length} file{group.files.length === 1 ? "" : "s"}
							</span>
						</div>
					) : null}
					<ul className={cn("grid gap-2", reviewFilesGridClass(group.files.length, stacked))}>
						{group.files.map(f => {
							const removedReason = f.removedReason?.trim() || ""
							const isViewBusy = fileBusy?.id === f.fileObjectId && fileBusy.action === "view"
							const isDownloadBusy =
								fileBusy?.id === f.fileObjectId && fileBusy.action === "download"
							const anyBusy = fileBusy !== null
							const showQuote =
								!removedReason && isQuoted && typeof f.feePhp === "number" && f.feePhp > 0
							return (
								<li
									key={f.fileObjectId}
									className={cn(
										"border-border flex items-center gap-2.5 rounded-lg border px-2.5 text-sm",
										removedReason
											? "bg-muted/40 text-muted-foreground opacity-70"
											: "bg-background",
										compact ? "py-2" : "py-2.5"
									)}
								>
									<span
										className="flex size-9 shrink-0 items-center justify-center rounded-md bg-red-500/10 text-red-600 dark:text-red-400"
										aria-hidden
									>
										<HugeiconsIcon icon={Pdf01Icon} className="size-5" strokeWidth={1.8} />
									</span>
									<div className="min-w-0 flex-1">
										<p
											className={cn("truncate font-medium", removedReason && "line-through")}
											title={f.displayName ?? "Document"}
										>
											{f.displayName ?? "Document"}
										</p>
										{removedReason ? (
											<p className="text-muted-foreground text-xs">Removed — {removedReason}</p>
										) : null}
										<div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
											<span>{formatBytes(f.sizeBytes)}</span>
											{isPreSigned ? (
												<>
													<span aria-hidden>·</span>
													<Badge
														variant="secondary"
														className="h-5 px-1.5 text-[0.625rem] font-normal"
													>
														Pre-signed
													</Badge>
												</>
											) : null}
											{showQuote && f.notarizationType ? (
												<>
													<span aria-hidden>·</span>
													<Badge
														variant="outline"
														className="h-5 px-1.5 text-[0.625rem] font-normal"
													>
														{notarizationLabel(f.notarizationType)}
													</Badge>
													<span aria-hidden>·</span>
													<span className="text-foreground font-medium">
														{formatPhp(f.feePhp!)}
													</span>
												</>
											) : null}
										</div>
									</div>
									{removedReason ? null : (
										<div className="flex shrink-0 items-center gap-1">
											{onView ? (
												<Button
													type="button"
													size="default"
													variant="outline"
													className="h-8 px-3.5 text-sm"
													onClick={() => onView(f.fileObjectId, f.displayName)}
													disabled={anyBusy}
													aria-label={`Review ${f.displayName ?? "document"}`}
												>
													{isViewBusy ? "Opening…" : "Review"}
												</Button>
											) : null}
											{replaceRequest ? (
												<ReplaceReviewFileButton
													request={replaceRequest}
													fileObjectId={f.fileObjectId}
													displayName={f.displayName}
													disabled={anyBusy}
												/>
											) : null}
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
											<span className="sr-only">{isDownloadBusy ? "Saving…" : ""}</span>
										</div>
									)}
								</li>
							)
						})}
					</ul>
				</section>
			))}
		</div>
	)
}

function formatDeckRemaining(remainingMs: number): string {
	const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000))
	const minutes = Math.floor(totalSeconds / 60)
	const seconds = totalSeconds % 60
	return `${minutes}:${String(seconds).padStart(2, "0")}`
}

/**
 * Live "mm:ss left" for the viewer's exclusive deck window.
 *
 * `expired` flips the instant the window lapses so the "Your turn" affordances
 * leave the screen at 0:00 instead of lingering until the next poll, and
 * `onExpired` fires once so the caller can refetch the row's real state.
 * A frozen remaining time (document open) holds the label and does not expire.
 */
function useDeckCountdown(
	expiresAtIso: string | null | undefined,
	onExpired?: () => void,
	frozenRemainingMs?: number | null
): { label: string | null; expired: boolean } {
	const [label, setLabel] = React.useState<string | null>(null)
	const [expired, setExpired] = React.useState(false)
	const onExpiredRef = React.useRef(onExpired)

	React.useEffect(() => {
		onExpiredRef.current = onExpired
	}, [onExpired])

	React.useEffect(() => {
		if (typeof frozenRemainingMs === "number") {
			setLabel(formatDeckRemaining(frozenRemainingMs))
			setExpired(false)
			return
		}
		if (!expiresAtIso) {
			setLabel(null)
			setExpired(false)
			return
		}
		const expiresAt = new Date(expiresAtIso).getTime()
		if (Number.isNaN(expiresAt)) {
			setLabel(null)
			setExpired(false)
			return
		}
		let fired = false
		const tick = () => {
			const remainingMs = expiresAt - Date.now()
			if (remainingMs <= 0) {
				setLabel(null)
				setExpired(true)
				if (!fired) {
					fired = true
					onExpiredRef.current?.()
				}
				return
			}
			setExpired(false)
			setLabel(formatDeckRemaining(remainingMs))
		}
		tick()
		const timer = window.setInterval(tick, 1_000)
		return () => window.clearInterval(timer)
	}, [expiresAtIso, frozenRemainingMs])

	return { label, expired }
}

function resumeDeckOfferKeepalive(reviewRequestId: string) {
	void fetch(
		`${env.NEXT_PUBLIC_API_BASE_URL}/v1/document-review-requests/${reviewRequestId}/resume-deck-offer`,
		{
			method: "POST",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: "{}",
			keepalive: true,
		}
	).catch(() => undefined)
}

/** Pauses the decision clock only while this ENP has a document open on their turn. */
function DeckOfferClock({
	reviewRequestId,
	reviewing,
}: {
	reviewRequestId: string
	reviewing: boolean
}) {
	const { mutateAsync: pauseOffer } = usePauseDeckOfferMutation()
	const { mutateAsync: resumeOffer } = useResumeDeckOfferMutation()
	const chainRef = React.useRef<Promise<unknown>>(Promise.resolve())

	React.useEffect(() => {
		if (!reviewing) return
		const enqueue = (task: () => Promise<unknown>) => {
			chainRef.current = chainRef.current.then(task, task)
		}
		enqueue(() => pauseOffer(reviewRequestId).catch(() => undefined))
		const heartbeat = window.setInterval(() => {
			enqueue(() => pauseOffer(reviewRequestId).catch(() => undefined))
		}, 20_000)
		const onPageHide = () => resumeDeckOfferKeepalive(reviewRequestId)
		window.addEventListener("pagehide", onPageHide)
		return () => {
			window.clearInterval(heartbeat)
			window.removeEventListener("pagehide", onPageHide)
			enqueue(() => resumeOffer(reviewRequestId).catch(() => undefined))
		}
	}, [pauseOffer, resumeOffer, reviewing, reviewRequestId])

	return null
}

export function DocumentReviewCard({
	request: r,
	isEnp,
	layout = "list",
	onCancel,
	cancelPending,
	onApprove,
	approvePending,
	onAcceptEnp,
	acceptEnpPending,
	onDenyEnp,
	onPassDeckOffer,
	passPending,
	onDeckOfferExpired,
	onReviewQuote,
	onSendQuote,
	onReject,
	onMessageClient,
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
	const [frozenRemainingMs, setFrozenRemainingMs] = React.useState<number | null>(null)
	const [optimisticExpiresAt, setOptimisticExpiresAt] = React.useState<string | null>(null)
	const isNotarizationComplete = r.notarizationComplete === true
	const canReviewDocuments =
		isEnp && (r.status === "open" || r.status === "pending" || r.status === "quote_sent")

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

	const isApprovedIenQuicksign =
		!isNotarizationComplete &&
		r.status === "approved" &&
		r.approvedPath === "quicksign" &&
		Boolean(r.activeQuicksignProjectId)
	const edstBlocksOpenIen = useSessionStartBlockedByEdst(
		"documentReviewRequest",
		r.id,
		isEnp &&
			isApprovedIenQuicksign &&
			(r.appointmentPurpose ?? "notarization") !== "consultation"
	)

	const isQuoted = r.status === "quote_sent" || (r.status === "approved" && hasQuotedFees(r))
	const showEnpQreditEstimate = isEnp && enpCanMessageClient(r.status)
	const qreditGateQ = useDocumentReviewQreditPreview(r.id, null, {
		enabled: showEnpQreditEstimate && (r.status === "open" || r.status === "pending"),
	})
	const qreditGateTitle =
		qreditGateQ.insufficientQredits && qreditGateQ.shortfall > 0
			? `You need ${formatQreditsLabel(qreditGateQ.shortfall)} more before you can proceed. Buy Qredits on Profile.`
			: undefined
	const quotedTotal =
		typeof r.quoteTotalPhp === "number" && r.quoteTotalPhp > 0 ? r.quoteTotalPhp : null
	const isConsultation = (r.appointmentPurpose ?? "notarization") === "consultation"
	const quotePaymentStatusQ = useBookingQuotePaymentStatusQuery(r.quoteAppointmentId ?? undefined, {
		enabled:
			!isEnp &&
			r.status === "quote_sent" &&
			r.quotePaymentChannel === "external" &&
			Boolean(r.quoteAppointmentId),
		pollWhileUnpaid: false,
	})
	const quotePaymentStatus = quotePaymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const externalPaymentProofStatus = quotePaymentStatus?.externalPayment?.proofStatus
	const externalPaymentPending = externalPaymentProofStatus === "submitted"
	const externalPaymentRejected = externalPaymentProofStatus === "rejected"
	// The client sees it too. Their consultations and notarizations sat in one list looking
	// identical — same card, same statuses — and the word for which service this was appeared
	// only on the notary's side of the same component.
	const showConsultationBadge = isConsultation
	const detailHref = resolveDocumentReviewDetailHref(r)
	const awaitingClientDecision = clientMustDecideAssignedEnp(r)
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
		const onDeckTurn = isEnp && r.status === "open" && Boolean(r.deckOfferedToViewer)
		if (onDeckTurn) {
			const fromClock = r.deckOfferExpiresAt
				? new Date(r.deckOfferExpiresAt).getTime() - Date.now()
				: null
			const fromServer =
				typeof r.deckOfferPausedRemainingMs === "number" ? r.deckOfferPausedRemainingMs : null
			const remaining = (fromClock !== null && fromClock !== undefined) && fromClock > 0 ? fromClock : fromServer
			if ((remaining !== null && remaining !== undefined) && remaining > 0) setFrozenRemainingMs(remaining)
			setOptimisticExpiresAt(null)
		}
		setReviewTarget({ fileObjectId, displayName })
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

	const hasCardActions =
		awaitingClientDecision ||
		(!isEnp &&
			(r.status === "pending" ||
				r.status === "open" ||
				(r.status === "quote_sent" && !externalPaymentPending))) ||
		(isEnp && (r.status === "open" || r.status === "pending" || r.status === "quote_sent")) ||
		Boolean(isEnp && isApprovedIenQuicksign) ||
		Boolean(detailHref)

	const serverPausedMs =
		typeof r.deckOfferPausedRemainingMs === "number" ? r.deckOfferPausedRemainingMs : null
	const reviewingThisTurn =
		reviewDialogOpen && isEnp && r.status === "open" && Boolean(r.deckOfferedToViewer)
	const clockPausedMs = reviewingThisTurn
		? (frozenRemainingMs ?? serverPausedMs)
		: optimisticExpiresAt
			? null
			: serverPausedMs
	const countdownExpiresAt =
		(clockPausedMs !== null && clockPausedMs !== undefined) ? null : (optimisticExpiresAt ?? (isEnp ? r.deckOfferExpiresAt : null))
	const deck = useDeckCountdown(
		countdownExpiresAt,
		(clockPausedMs !== null && clockPausedMs !== undefined) ? undefined : onDeckOfferExpired,
		clockPausedMs
	)
	const deckCountdown = deck.label
	React.useEffect(() => {
		if (!optimisticExpiresAt) return
		if ((serverPausedMs === null || serverPausedMs === undefined) && r.deckOfferExpiresAt) setOptimisticExpiresAt(null)
	}, [optimisticExpiresAt, r.deckOfferExpiresAt, serverPausedMs])
	// Client-side expiry gate: the server flag is only as fresh as the last
	// fetch, so without this the badge and Pass button outlived the window.
	const showDeckReservedBanner =
		isEnp && r.status === "open" && Boolean(r.deckOfferedToViewer) && !deck.expired

	const viewDetailsLink = detailHref ? (
		<Link href={detailHref} className={cn(buttonVariants({ size: "default", variant: "outline" }))}>
			<ActionIcon icon={ViewIcon} />
			View details
		</Link>
	) : null

	const actionButtons = (
		<>
			{showDeckReservedBanner && (
				<span
					className="text-primary inline-flex items-center gap-1 self-center text-xs font-medium"
					title="This upload is reserved for you — no other notary can approve it until your window ends"
				>
					{(clockPausedMs !== null && clockPausedMs !== undefined)
						? `Your turn — paused at ${deckCountdown ?? formatDeckRemaining(clockPausedMs)}`
						: `Your turn${deckCountdown ? ` — ${deckCountdown} left` : ""}`}
				</span>
			)}
			{!isEnp && awaitingClientDecision ? (
				<>
					<Button size="default" onClick={() => onAcceptEnp?.(r.id)} disabled={acceptEnpPending}>
						{acceptEnpPending ? "Accepting…" : `Accept ${assignedRoleLabel}`}
					</Button>
					<Button size="default" variant="outline" onClick={() => onDenyEnp?.(r)}>
						Deny {assignedRoleLabel}
					</Button>
				</>
			) : null}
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
			{!isEnp && r.status === "quote_sent" && !externalPaymentPending && onReviewQuote && (
				<Button size="default" onClick={() => onReviewQuote(r)}>
					Review quote
				</Button>
			)}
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
			{isEnp && r.status === "open" && (
				<>
					{viewDetailsLink}
					{showDeckReservedBanner && onPassDeckOffer ? (
						<Button
							size="default"
							variant="outline"
							disabled={passPending}
							title="Decline your turn; the upload moves to the next notary in rotation"
							onClick={() => onPassDeckOffer(r.id)}
						>
							{passPending ? "Passing…" : "Pass"}
						</Button>
					) : null}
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
			)}
			{isEnp && (r.status === "pending" || r.status === "quote_sent") && (
				<>
					<Button size="default" variant="outline" onClick={() => onReject?.(r)}>
						{r.status === "quote_sent" ? "Cancel quote" : "Decline"}
					</Button>
					{r.status === "pending" && awaitingClientDecision ? (
						<span className="text-muted-foreground self-center text-xs">
							Waiting for the client to accept you
						</span>
					) : null}
					{r.status === "pending" && !awaitingClientDecision ? (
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
					title={edstBlocksOpenIen ? EDST_SESSION_START_BLOCKED_TITLE : undefined}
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
										: "Approve this upload to claim it exclusively. The client accepts or denies you before you send a quote."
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

					{awaitingClientDecision ? (
						<ReviewCallout>
							<p className="font-medium">
								{r.enpName ?? `A ${assignedRoleLabel}`} approved this{" "}
								{isConsultation ? "booking" : "upload"}
							</p>
							<p className="text-muted-foreground mt-0.5">
								Accept or deny this {assignedRoleLabel} before they can send a quote.
							</p>
						</ReviewCallout>
					) : null}
					{!isEnp && r.status === "pending" && r.clientAcceptedEnpAt ? (
						<ReviewCallout>
							<p className="font-medium">
								Waiting for {r.enpName ?? `the ${assignedRoleLabel}`} to send a quote.
							</p>
						</ReviewCallout>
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

					{r.status === "quote_sent" && (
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
											? "Awaiting client payment"
											: "Quote ready for your review"}
								</p>
								{isEnp &&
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

					{!isEnp && r.status === "quote_sent" && externalPaymentPending ? (
						<ReviewCallout className="border-primary/30 bg-primary/5">
							<p className="font-medium">Waiting for the ENP&apos;s approval</p>
							<p className="text-muted-foreground mt-0.5">
								Your proof of payment was submitted. The Review quote button will return if the ENP
								rejects the payment.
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

					{isEnp && r.status === "quote_sent" && r.quoteAppointmentId ? (
						<ExternalPaymentReviewCard appointmentId={r.quoteAppointmentId} />
					) : null}

					{r.status === "approved" &&
						!isNotarizationComplete &&
						r.approvedPath === "meeting" &&
						r.approvedAppointmentId && (
							<ReviewCallout className="border-primary/20 bg-primary/5">
								<p className="font-medium">
									{r.sessionMode === "hybrid"
										? isEnp
											? "Hybrid meeting ready"
											: "Your hybrid meeting is ready"
										: isEnp
											? "REN meeting ready"
											: "Your REN meeting is ready"}
								</p>
								{isEnp ? (
									<SessionReadyDetails
										appointmentLabel={r.sessionMode === "hybrid" ? "a hybrid" : "a REN"}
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
								Notarization complete
							</p>
							<p className="text-muted-foreground mt-0.5">
								{r.approvedPath === "meeting"
									? isEnp
										? "This remote notarization session is finished. Notarized documents are available in Signed."
										: "Your remote notarization is finished. Your notarized documents have been sent to your email."
									: isEnp
										? "All documents in this request have been notarized and recorded."
										: "Your in-person notarization is finished. Your notarized documents have been sent to your email."}
							</p>
							{r.quicksignQueue && r.quicksignQueue.totalDocuments > 1 ? (
								<p className="text-muted-foreground mt-1.5 text-xs">
									{r.quicksignQueue.totalDocuments} documents notarized.
								</p>
							) : null}
						</ReviewCallout>
					) : null}

					{/*
					 * Why this upload stopped, in one place.
					 *
					 * `rejected` (the ENP turned it down) and `declined` (the client turned the
					 * quote down) were separate callouts for separate statuses. Neither status is
					 * written since uploads started returning to the open pool, so what remains is
					 * legacy rows — and whichever of the two reason fields that row happens to
					 * carry.
					 */}
					{(r.status === "rejected" || r.status === "declined") &&
						(r.rejectionReason ?? r.declineReason) && (
							<ReviewCallout className="border-destructive/30 bg-destructive/5 text-destructive">
								{/* The badge above already names the status; repeating it here only
								    crowds the card. */}
								<p className="font-medium">Reason</p>
								<p className="mt-0.5">{r.rejectionReason ?? r.declineReason}</p>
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

					{showDeckReservedBanner && canReviewDocuments ? (
						<p className="text-muted-foreground text-xs">
							Review pauses your turn clock until you close the document.
						</p>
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
							onDownload={(fileObjectId, name) => void downloadFile(fileObjectId, name)}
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
			{isEnp && r.status === "open" && r.deckOfferedToViewer ? (
				<DeckOfferClock reviewRequestId={r.id} reviewing={reviewDialogOpen} />
			) : null}
			<EnpReviewDocumentDialog
				open={reviewDialogOpen}
				onOpenChange={open => {
					setReviewDialogOpen(open)
					if (open) return
					setReviewTarget(null)
					if ((frozenRemainingMs !== null && frozenRemainingMs !== undefined)) {
						setOptimisticExpiresAt(new Date(Date.now() + frozenRemainingMs).toISOString())
					}
					setFrozenRemainingMs(null)
				}}
				reviewRequestId={r.id}
				clientName={r.clientName}
				target={reviewTarget}
				showClientKyc={isEnp}
			/>
		</>
	)
}
