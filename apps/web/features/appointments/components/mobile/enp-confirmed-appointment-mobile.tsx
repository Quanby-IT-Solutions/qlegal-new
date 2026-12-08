"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowRight01Icon,
	BubbleChatIcon,
	Calendar03Icon,
	EyeIcon,
	RepeatIcon,
	SquareLock02Icon,
	Tick02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	documentNotarizationModeLabel,
	type Appointment,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import { MOBILE_REVIEW_REPLACE_ADVISORY } from "@/features/document-review/components/review-document-versions-card"
import { UploadedDocumentsSheet } from "@/features/document-review/components/uploaded-documents-sheet"
import {
	ENP_QUOTE_CANCEL_BUTTON,
	ENP_QUOTE_FOOTER_BUTTON,
} from "@/features/document-review/components/mobile/enp-quote-sent-mobile"
import { ReplaceReviewFileVersionButton } from "@/features/document-review/components/replace-review-file-version-button"
import {
	canUploadReviewFileVersion,
} from "@/features/document-review/components/upload-review-file-version-button"
import { formatBytes } from "@/features/document-review/lib/constants"
import { formatPhp } from "@/features/document-review/lib/enp-quote-sent-summary"
import { useEdstDocumentsQuery } from "@/features/edst/api/edst.hooks"
import { EnpConfirmedEdstSheet } from "@/features/edst/components/enp-confirmed-edst-sheet"
import { EdstStatusChip } from "@/features/edst/components/edst-details-card"
import { edstReceiptIsSaved } from "@/features/edst/lib/edst-session-start-gate"
import { IenSessionRescheduleDialog } from "@/features/quicksign/components/ien-session-reschedule-dialog"

import { NOTARIZATION_TYPE_LABELS, sessionModeDisplayLabel } from "../../lib/labels"
import {
	enpCanCancelAppointment,
	EnpCancelAppointmentButton,
} from "../enp-cancel-appointment-button"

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
 * Mobile (< md) ENP /appointments/[id] view after payment is confirmed, for in-person IEN
 * bookings. Desktop and every other status or viewer keep the existing page.
 */
export function EnpConfirmedAppointmentMobile({
	appointment,
	request,
	showChat,
	onOpenChat,
	onCancelled,
	onOpenIen,
	ienDisabled,
	ienDisabledReason,
	ienLaunching,
}: {
	appointment: Appointment
	request: DocumentReviewRequest | null
	showChat: boolean
	onOpenChat: () => void
	onCancelled: () => void
	onOpenIen: () => void
	ienDisabled: boolean
	ienDisabledReason?: string
	ienLaunching: boolean
}) {
	const [edstOpen, setEdstOpen] = React.useState(false)
	const [sheetExpanded, setSheetExpanded] = React.useState(false)
	const [rescheduleOpen, setRescheduleOpen] = React.useState(false)
	const edstQ = useEdstDocumentsQuery("appointment", appointment.id)
	const edstDocuments = edstQ.data?.documents ?? []
	const edstSaved = edstDocuments.length > 0 && edstDocuments.every(edstReceiptIsSaved)
	const modeLabel = documentNotarizationModeLabel(appointment.sessionMode) ?? "IEN"
	const notarizationLabel = NOTARIZATION_TYPE_LABELS[appointment.notarizationType]
	const sessionLabel = sessionModeDisplayLabel(appointment, "enp")
	const scheduleLabel =
		!HIDE_SCHEDULE_TIMES && appointment.scheduledAt
			? formatScheduleLabel(appointment.scheduledAt)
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
	const feeById = new Map(
		activeFiles.map(file => [file.fileObjectId, file.feePhp] as const)
	)
	const canUploadVersions = request
		? canUploadReviewFileVersion(request, "assigned-enp")
		: false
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
	const documentCountLabel = `${sheetDocuments.length || appointment.documentsCount} ${
		(sheetDocuments.length || appointment.documentsCount) === 1 ? "document" : "documents"
	}`
	const showFab = showChat && !sheetExpanded
	const showDocuments = sheetDocuments.length > 0
	// Same visibility rule as IenSessionCancelActions: ENP can reschedule while any
	// signer slot is still unsigned. The appointment page's REN helper never applies
	// to in-person IEN, so this reuses the existing IEN session Reschedule UI.
	const hasPendingSchedules = Boolean(
		appointment.sessionSignerSlots?.some(
			(_, index) => !appointment.sessionSignerSlotSigned?.[index]
		)
	)
	const canReschedule =
		!HIDE_SCHEDULE_TIMES &&
		hasPendingSchedules &&
		!["ended", "cancelled", "declined"].includes(appointment.status)

	return (
		<div className="space-y-3" data-testid="enp-confirmed-appointment-mobile">
			<Link
				href={"/appointments" as Route}
				className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2 w-fit")}
			>
				Back to appointments
			</Link>
			<h1 className="sr-only">{appointment.title}</h1>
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
								{scheduleLabel ? (
									<p className="text-base font-semibold">{scheduleLabel}</p>
								) : null}
							</div>
							{canReschedule ? (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="text-primary h-auto min-h-0 px-0 py-0.5 text-sm font-medium hover:bg-transparent"
									onClick={() => setRescheduleOpen(true)}
									data-testid="enp-confirmed-reschedule"
								>
									Reschedule
								</Button>
							) : null}
						</div>
						<Badge className="shrink-0">Confirmed</Badge>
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
						{initials(appointment.clientName)}
					</span>
					<div className="min-w-0">
						<p className="truncate font-semibold">{appointment.clientName}</p>
						<p className="text-muted-foreground truncate text-xs">
							Client{appointment.clientPhone ? ` · ${appointment.clientPhone}` : ""}
						</p>
					</div>
				</div>
			</section>
			<button
				type="button"
				aria-haspopup="dialog"
				aria-expanded={edstOpen}
				aria-label={
					edstSaved
						? "BIR eDST receipt details, saved"
						: "BIR eDST receipt details, needs details"
				}
				className="bg-card focus-visible:ring-ring flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-3 text-left shadow-xs outline-none focus-visible:ring-2"
				onClick={() => setEdstOpen(true)}
				data-testid="enp-confirmed-edst-row"
			>
				<span
					aria-hidden
					className={cn(
						"flex size-5 shrink-0 items-center justify-center rounded-full border-2",
						edstSaved ? "border-emerald-600 bg-emerald-600 text-white" : "border-amber-500"
					)}
				>
					{edstSaved ? (
						<HugeiconsIcon icon={Tick02Icon} strokeWidth={2.5} className="size-3" />
					) : null}
				</span>
				<span className="min-w-0 flex-1 text-[15px] font-semibold">BIR eDST receipt details</span>
				<EdstStatusChip saved={edstSaved} />
				<HugeiconsIcon
					icon={ArrowRight01Icon}
					strokeWidth={2}
					aria-hidden
					className="text-muted-foreground size-4 shrink-0"
				/>
			</button>
			<div
				role="status"
				className="border-primary/25 bg-primary/5 min-w-0 rounded-xl border px-3.5 py-3 text-sm"
			>
				<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
					Next step
				</p>
				<p className="mt-0.5 leading-relaxed">
					{edstSaved ? (
						"eDST details are saved. You can open the IEN session."
					) : (
						<>
							<span className="font-semibold">Save eDST details</span>
							{" — the IEN session unlocks after that."}
						</>
					)}
				</p>
			</div>
			<EnpConfirmedEdstSheet
				source="appointment"
				id={appointment.id}
				open={edstOpen}
				onOpenChange={setEdstOpen}
			/>
			{canReschedule ? (
				<IenSessionRescheduleDialog
					appointment={appointment}
					open={rescheduleOpen}
					onOpenChange={setRescheduleOpen}
				/>
			) : null}
			{showDocuments ? (
				<>
					<div
						aria-hidden
						className={
							showChat
								? "h-[calc(14.5rem+max(1rem,env(safe-area-inset-bottom)))]"
								: "h-[calc(11rem+max(1rem,env(safe-area-inset-bottom)))]"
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
							showFab ? (
								<Button
									type="button"
									size="icon"
									aria-label="Open QChat"
									data-testid="enp-qchat-fab"
									className="bg-primary text-primary-foreground relative size-14 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
									onClick={onOpenChat}
								>
									<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />
									<DmPeerUnreadBadge peerUserId={appointment.clientId} />
								</Button>
							) : undefined
						}
						renderRowActions={(doc, _index, { openPreview }) => (
							<div className="grid grid-cols-2 gap-2">
								{request ? (
									<ReplaceReviewFileVersionButton
										request={request}
										documentKey={documentKeyFor(doc.fileObjectId)}
										displayName={doc.displayName}
										viewer="assigned-enp"
										className="h-[42px] w-full rounded-[10px] px-3 text-[13.5px]"
										icon={<HugeiconsIcon icon={RepeatIcon} className="size-[18px]" aria-hidden />}
										disabled={!canUploadVersions}
										disabledReason={
											canUploadVersions
												? (uploadClosedReason ?? undefined)
												: "Available after the client has paid the quote"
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
			) : showFab ? (
				<Button
					type="button"
					size="icon"
					aria-label="Open QChat"
					data-testid="enp-qchat-fab"
					className="bg-primary text-primary-foreground fixed right-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full shadow-[0_4px_14px_rgb(0_0_0/0.25)]"
					onClick={onOpenChat}
				>
					<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />
					<DmPeerUnreadBadge peerUserId={appointment.clientId} />
				</Button>
			) : null}
			<div
				data-testid="enp-confirmed-footer"
				className="pointer-events-none fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-2.5 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
			>
				{enpCanCancelAppointment(appointment) ? (
					<EnpCancelAppointmentButton
						appointment={appointment}
						label="Cancel"
						variant="outline"
						size="default"
						className={cn(ENP_QUOTE_FOOTER_BUTTON, ENP_QUOTE_CANCEL_BUTTON)}
						onCancelled={onCancelled}
					/>
				) : (
					<span />
				)}
				<Button
					type="button"
					className={ENP_QUOTE_FOOTER_BUTTON}
					disabled={ienDisabled || ienLaunching}
					title={ienDisabledReason}
					onClick={onOpenIen}
				>
					{ienDisabled || ienLaunching ? (
						<HugeiconsIcon icon={SquareLock02Icon} className="size-4" aria-hidden />
					) : null}
					{ienLaunching ? "Opening..." : "Open IEN session"}
				</Button>
			</div>
			{showDocuments ? null : <p className="sr-only">{documentCountLabel}</p>}
		</div>
	)
}
