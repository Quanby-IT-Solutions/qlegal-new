"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	BubbleChatIcon,
	Calendar03Icon,
	EyeIcon,
	RepeatIcon,
	SquareLock02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, parseISO } from "date-fns"

import {
	documentNotarizationModeLabel,
	type Appointment,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import {
	ENP_QUOTE_CANCEL_BUTTON,
	ENP_QUOTE_FOOTER_BUTTON,
} from "@/features/document-review/components/mobile/enp-quote-sent-mobile"
import { ReplaceReviewFileVersionButton } from "@/features/document-review/components/replace-review-file-version-button"
import { MOBILE_REVIEW_REPLACE_ADVISORY } from "@/features/document-review/components/review-document-versions-card"
import { canUploadReviewFileVersion } from "@/features/document-review/components/upload-review-file-version-button"
import { UploadedDocumentsSheet } from "@/features/document-review/components/uploaded-documents-sheet"
import { formatBytes } from "@/features/document-review/lib/constants"
import { formatPhp } from "@/features/document-review/lib/enp-quote-sent-summary"
import { REQUESTER_ONLY_CLIENT_INSTRUCTION } from "@/features/document-review/lib/uploader-requester-only"
import { MEETING_START_LEAD_MINUTES } from "@/features/document-review/lib/ren-signer-meeting-schedules"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"

import { canClientCancelAppointment } from "../../lib/can-client-cancel-appointment"
import { NOTARIZATION_TYPE_LABELS, sessionModeDisplayLabel } from "../../lib/labels"
import { buildIenSignHref } from "../../lib/meeting-access"
import { AppointmentQuotePaymentHoldNotice } from "../appointment-quote-payment-hold-notice"
import { ClientCancelAppointmentButton } from "../client-cancel-appointment-button"

function formatScheduleLabel(iso: string): string {
	return format(parseISO(iso), "MMM d, yyyy · h:mm a")
}

function initials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return "?"
	return (
		(parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")
	).toUpperCase()
}

/**
 * When the client's Join session unlocks: the server's `canStart` (scheduled time minus
 * `APPOINTMENT_SESSION_LEAD_MINUTES`) decides; the hint spells out that time.
 */
export function clientJoinUnlockHint(
	appointment: Pick<Appointment, "scheduledAt" | "durationMinutes">,
	now: Date
): string {
	const scheduledMs = Date.parse(appointment.scheduledAt)
	if (HIDE_SCHEDULE_TIMES || !Number.isFinite(scheduledMs)) {
		return "Unlocks shortly before the scheduled time"
	}
	const unlockMs = scheduledMs - MEETING_START_LEAD_MINUTES * 60_000
	const endMs = scheduledMs + Math.max(0, appointment.durationMinutes) * 60_000
	if (now.getTime() < unlockMs) return `Unlocks at ${format(new Date(unlockMs), "h:mm a")}`
	if (now.getTime() >= endMs) return "The scheduled window has ended"
	return "Unlocking shortly"
}

/**
 * Mobile (< md) client /appointments/[id] view of a confirmed in-person IEN booking.
 * Desktop and every other status or viewer keep the existing page.
 */
export function ClientConfirmedAppointmentMobile({
	appointment,
	displayTitle,
	request,
	kycVerified,
	onOpenChat,
	onReschedule,
	onCancelled,
	hideJoinSession = false,
}: {
	appointment: Appointment
	displayTitle: string
	request: DocumentReviewRequest | null
	kycVerified: boolean
	onOpenChat: () => void
	onReschedule: () => void
	onCancelled: () => void
	/** Booking client ticked "I'm not a signer" on every document: no Join session for them. */
	hideJoinSession?: boolean
}) {
	const [sheetExpanded, setSheetExpanded] = React.useState(false)
	const [cancelOpen, setCancelOpen] = React.useState(false)
	const [now, setNow] = React.useState(() => new Date())
	// Re-read the clock so the unlock hint stays current between refetches.
	React.useEffect(() => {
		const intervalId = window.setInterval(() => setNow(new Date()), 30_000)
		return () => window.clearInterval(intervalId)
	}, [])
	const modeLabel = documentNotarizationModeLabel(appointment.sessionMode) ?? "IEN"
	const notarizationLabel = NOTARIZATION_TYPE_LABELS[appointment.notarizationType]
	const sessionLabel = sessionModeDisplayLabel(appointment, "client")
	const scheduleLabel =
		!HIDE_SCHEDULE_TIMES && appointment.scheduledAt
			? formatScheduleLabel(appointment.scheduledAt)
			: null
	const confirmedLabel = appointment.confirmedAt
		? formatScheduleLabel(appointment.confirmedAt)
		: null
	const activeFiles = request
		? request.files.filter(file => !file.removedReason?.trim() && !file.removedAt)
		: []
	const sheetDocuments = activeFiles.map(file => ({
		fileObjectId: file.fileObjectId,
		displayName: file.displayName ?? "Document",
		sizeBytes: file.sizeBytes,
		mimeType: file.mimeType,
	}))
	const feeById = new Map(activeFiles.map(file => [file.fileObjectId, file.feePhp] as const))
	const canUploadVersions = request ? canUploadReviewFileVersion(request, "client") : false
	const uploadClosedReason = request
		? request.notarizationComplete
			? "The session has finished"
			: request.files.some(file => file.signingLocked)
				? "The document was already sent for signing"
				: null
		: null
	const documentKeyFor = (fileObjectId: string) => {
		const file = request?.files.find(item => item.fileObjectId === fileObjectId)
		return file?.documentKey ?? fileObjectId
	}
	const showChat = Boolean(appointment.enpId)
	const showFab = showChat && !sheetExpanded
	const showDocuments = sheetDocuments.length > 0
	// Same rule as the existing client header Reschedule button.
	const canReschedule = !["ended", "cancelled", "declined"].includes(appointment.status)
	const canCancel = canClientCancelAppointment(appointment.status, appointment.sessionMode)
	const joinUnlocked = appointment.canStart === true && kycVerified
	const joinHint = !kycVerified
		? "Verify identity on Profile to join"
		: joinUnlocked
			? null
			: clientJoinUnlockHint(appointment, now)
	const joinHref = buildIenSignHref({ appointmentId: appointment.id, role: "principal" })
	const qchatFab = (className: string) => (
		<Button
			type="button"
			size="icon"
			aria-label="Open QChat"
			data-testid="client-qchat-fab"
			className={className}
			onClick={onOpenChat}
		>
			<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />
			{appointment.enpId ? <DmPeerUnreadBadge peerUserId={appointment.enpId} /> : null}
		</Button>
	)

	return (
		<div className="space-y-3" data-testid="client-confirmed-appointment-mobile">
			<Link
				href={"/appointments" as Route}
				className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 w-fit")}
			>
				Back to appointments
			</Link>
			<h1
				className="text-foreground text-xl leading-snug font-semibold text-pretty"
				title={appointment.title}
			>
				{displayTitle}
			</h1>
			<section
				aria-label="Appointment summary"
				className="bg-card min-w-0 overflow-hidden rounded-xl border text-sm shadow-xs"
			>
				<div className="space-y-2.5 px-4 pt-4 pb-3">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0">
							<div className="flex min-w-0 items-center gap-2">
								{scheduleLabel ? (
									<HugeiconsIcon
										icon={Calendar03Icon}
										strokeWidth={1.8}
										className="size-4 shrink-0"
										aria-hidden
									/>
								) : null}
								{scheduleLabel ? <p className="text-base font-semibold">{scheduleLabel}</p> : null}
							</div>
							{canReschedule ? (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="text-primary h-auto min-h-0 px-0 py-0.5 text-sm font-medium hover:bg-transparent"
									onClick={onReschedule}
									data-testid="client-confirmed-reschedule"
								>
									Reschedule
								</Button>
							) : null}
						</div>
						<div className="flex shrink-0 items-center gap-1.5">
							<AppointmentQuotePaymentHoldNotice
								appointmentId={appointment.id}
								status={appointment.status}
							/>
							<Badge className="shrink-0">Confirmed</Badge>
						</div>
					</div>
					<div className="flex items-start justify-between gap-3">
						<p className="min-w-0 font-semibold">
							{modeLabel} · {notarizationLabel}
						</p>
						<span className="bg-muted text-foreground inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap">
							{sessionLabel}
						</span>
					</div>
				</div>
				<div className="flex items-center gap-3 border-t px-4 py-3">
					<span
						aria-hidden
						className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
					>
						{initials(appointment.enpName)}
					</span>
					<div className="min-w-0">
						<p className="truncate font-semibold">{appointment.enpName}</p>
						<p className="text-muted-foreground truncate text-xs">Notary</p>
					</div>
				</div>
				{confirmedLabel ? (
					<p className="text-muted-foreground border-t px-4 py-3 text-xs">
						Confirmed on {confirmedLabel}.
					</p>
				) : null}
			</section>
			<div
				role="status"
				className="border-primary/25 bg-primary/5 min-w-0 rounded-xl border px-3.5 py-3 text-sm"
			>
				<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
					{hideJoinSession ? "Waiting" : "Next step"}
				</p>
				<p className="mt-0.5 leading-relaxed">
					{hideJoinSession ? (
						REQUESTER_ONLY_CLIENT_INSTRUCTION
					) : (
						<>
							<span className="font-semibold">Join session</span>
							{joinUnlocked
								? " — Your session window is open. Join the session now."
								: " — You're booked. Join the session here when the scheduled window opens."}
						</>
					)}
				</p>
			</div>
			{canCancel ? (
				<ClientCancelAppointmentButton
					appointment={appointment}
					open={cancelOpen}
					onOpenChange={setCancelOpen}
					onCancelled={onCancelled}
				/>
			) : null}
			{showDocuments ? (
				<>
					<div
						aria-hidden
						className={
							showChat
								? "h-[calc(15.5rem+max(1rem,env(safe-area-inset-bottom)))]"
								: "h-[calc(12rem+max(1rem,env(safe-area-inset-bottom)))]"
						}
					/>
					<UploadedDocumentsSheet
						documents={sheetDocuments}
						title="Documents"
						label="Documents"
						onExpandedChange={setSheetExpanded}
						hideRowPreview
						hint={MOBILE_REVIEW_REPLACE_ADVISORY}
						renderRowEnd={doc => {
							const fee = feeById.get(doc.fileObjectId)
							return typeof fee === "number" && fee > 0 ? (
								<span className="text-sm font-semibold tabular-nums">{formatPhp(fee)}</span>
							) : null
						}}
						renderRowMeta={doc => (
							<>
								<span className="text-muted-foreground block text-xs">
									{formatBytes(doc.sizeBytes)} · Latest version
								</span>
								<Badge className="bg-primary/10 text-primary mt-1 h-5 rounded-full px-2 text-[11px] font-semibold">
									Used for signing
								</Badge>
							</>
						)}
						floatingAction={
							showFab
								? qchatFab(
										"bg-primary text-primary-foreground relative size-14 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
									)
								: undefined
						}
						renderRowActions={(doc, _index, { openPreview }) => (
							<div className="grid grid-cols-2 gap-2">
								{request ? (
									<ReplaceReviewFileVersionButton
										request={request}
										documentKey={documentKeyFor(doc.fileObjectId)}
										displayName={doc.displayName}
										viewer="client"
										className="h-[42px] w-full rounded-[10px] px-3 text-[13.5px]"
										icon={<HugeiconsIcon icon={RepeatIcon} className="size-[18px]" aria-hidden />}
										disabled={!canUploadVersions}
										disabledReason={
											canUploadVersions
												? (uploadClosedReason ?? undefined)
												: "Available after the quote is paid"
										}
									/>
								) : null}
								<Button
									type="button"
									variant="outline"
									className="h-[42px] w-full rounded-[10px] px-3 text-[13.5px]"
									aria-label={`View ${doc.displayName}`}
									onClick={openPreview}
								>
									<HugeiconsIcon icon={EyeIcon} className="size-[18px]" aria-hidden />
									View
								</Button>
							</div>
						)}
					/>
				</>
			) : (
				<>
					<div aria-hidden className="h-[calc(5rem+max(1rem,env(safe-area-inset-bottom)))]" />
					{showFab
						? qchatFab(
								"bg-primary text-primary-foreground fixed right-3 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
							)
						: null}
				</>
			)}
			{hideJoinSession && !canCancel ? null : (
			<div
				data-testid="client-confirmed-footer"
				className={cn(
					"pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3",
					// With the unlock hint the bar stays inside the documents sheet's footer clearance.
					joinHint
						? "pb-[max(0.5rem,calc(env(safe-area-inset-bottom)-0.5rem))]"
						: "pb-[max(1rem,env(safe-area-inset-bottom))]"
				)}
			>
				<div className="grid grid-cols-2 gap-2.5">
					{canCancel ? (
						<Button
							type="button"
							variant="outline"
							className={cn(ENP_QUOTE_FOOTER_BUTTON, ENP_QUOTE_CANCEL_BUTTON)}
							onClick={() => setCancelOpen(true)}
						>
							Cancel
						</Button>
					) : (
						<span />
					)}
					{hideJoinSession ? (
						<span />
					) : joinUnlocked ? (
						<Link
							href={joinHref as Route}
							className={cn(buttonVariants(), ENP_QUOTE_FOOTER_BUTTON)}
						>
							Join session
						</Link>
					) : (
						<Button
							type="button"
							className={ENP_QUOTE_FOOTER_BUTTON}
							disabled
							title={joinHint ?? undefined}
						>
							<HugeiconsIcon icon={SquareLock02Icon} className="size-4" aria-hidden />
							Join session
						</Button>
					)}
				</div>
				{joinHint && !hideJoinSession ? (
					<p className="text-muted-foreground mt-1 text-right text-xs leading-4 font-medium">
						{joinHint}
					</p>
				) : null}
			</div>
			)}
		</div>
	)
}
