"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	BubbleChatIcon,
	Calendar03Icon,
	CheckmarkCircle02Icon,
	Download04Icon,
	EyeIcon,
	SquareLock02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, parseISO } from "date-fns"

import {
	documentNotarizationModeLabel,
	type Appointment,
	type AppointmentAttachment,
	type MeetingPaymentStatus,
} from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { cn } from "@/core/lib/utils"
import {
	useAppointmentAttachmentsQuery,
	useMeetingPaymentStatusQuery,
} from "@/features/appointments/api/meeting.hooks"
import { DocumentPasswordCopy } from "@/features/appointments/components/document-password-copy"
import { DocumentPreviewWithKycDialog } from "@/features/appointments/components/meeting/document-preview-with-kyc-dialog"
import { MobileFullscreenDocumentViewer } from "@/features/document-review/components/mobile/mobile-fullscreen-document-viewer"
import { DmPeerUnreadBadge } from "@/features/messages/components/dm-peer-unread-badge"
import {
	IEN_SHEET_BUTTON,
	IenPeekSheet,
	ienPeekSheetSpacerClass,
	IenSheetChip,
	IenSheetDocumentRow,
	IenSheetFab,
} from "@/features/quicksign/components/mobile/ien-peek-sheet"
import type { NextStep } from "@/features/session-flow/lib/next-step-guidance"

import { NOTARIZATION_TYPE_LABELS, sessionModeDisplayLabel } from "../../lib/labels"
import {
	downloadNotarizedPdfFromApiUrl,
	notifyNotarizedPdfOpenFailure,
} from "../../lib/open-notarized-pdf"
import { useAppointmentIenDocumentState } from "../appointment-ien-document-preview-card"
import { AppointmentPaymentReceiptDisclosure } from "../appointment-payment-receipt-disclosure"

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

/** The completed next step no longer points "below" at a documents card. */
export const CLIENT_IEN_COMPLETED_INSTRUCTION =
	"Your session is complete. Your notarized document is ready."

/**
 * Mobile (< md) client /appointments/[id] for an in-person IEN booking that is in session or
 * has ended: schedule card (status chip, IEN · act, Notary and Client rows), one Waiting / Next
 * step message, the join or reschedule action, the payment receipt row once ended, and the
 * document (then the notarized copy) in a peeking sheet. Desktop keeps the existing page.
 */
export function ClientIenSessionAppointmentMobile({
	appointment,
	displayTitle,
	statusLabel,
	completed,
	nextStep,
	canReschedule,
	onReschedule,
	join,
	confirmNotarialBookHref,
	showChat,
	onOpenChat,
}: {
	appointment: Appointment
	displayTitle: string
	/** "In Session", "Completed" or "Ended". */
	statusLabel: string
	/** Ended and the notarized document is published. */
	completed: boolean
	nextStep: NextStep
	canReschedule: boolean
	onReschedule: () => void
	/** Join session (IEN signing) for the booking client; `locked` until identity is verified. */
	join: { href: string; label: string; locked: boolean } | null
	confirmNotarialBookHref: string | null
	showChat: boolean
	onOpenChat: () => void
}) {
	const inSession = appointment.status === "in_session"
	const ended = appointment.status === "ended"
	const modeLabel = documentNotarizationModeLabel(appointment.sessionMode) ?? "IEN"
	const notarizationLabel = NOTARIZATION_TYPE_LABELS[appointment.notarizationType]
	const sessionLabel = sessionModeDisplayLabel(appointment, "client")
	const scheduleLabel =
		!HIDE_SCHEDULE_TIMES && appointment.scheduledAt
			? formatScheduleLabel(appointment.scheduledAt)
			: null
	const showCompletedStep = completed && !nextStep.action
	const instruction = showCompletedStep ? CLIENT_IEN_COMPLETED_INSTRUCTION : nextStep.instruction
	const waiting = showCompletedStep ? false : nextStep.waitingOnOthers

	const attachmentsQ = useAppointmentAttachmentsQuery(appointment.id, {
		refetchIntervalMs: inSession ? 5_000 : false,
	})
	const paymentStatusQ = useMeetingPaymentStatusQuery(appointment.id)
	const attachments = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []

	const chatFab =
		showChat && appointment.enpId ? (
			<IenSheetFab
				label="Open QChat"
				data-testid="client-qchat-fab"
				icon={<HugeiconsIcon icon={BubbleChatIcon} strokeWidth={2} className="size-6" />}
				onClick={onOpenChat}
			>
				<DmPeerUnreadBadge peerUserId={appointment.enpId} />
			</IenSheetFab>
		) : null

	return (
		<div className="space-y-3" data-testid="client-ien-session-appointment-mobile">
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
				className="bg-card min-w-0 overflow-hidden rounded-xl border px-4 pt-4 pb-1 text-sm shadow-xs"
			>
				<div className="space-y-2.5">
					<div className="flex items-center justify-between gap-3">
						<div className="flex min-w-0 items-center gap-2">
							{scheduleLabel ? (
								<>
									<HugeiconsIcon
										icon={Calendar03Icon}
										strokeWidth={1.8}
										className="size-4 shrink-0"
										aria-hidden
									/>
									<p className="truncate text-base font-semibold">{scheduleLabel}</p>
								</>
							) : null}
						</div>
						<span
							data-testid="client-ien-status-chip"
							className={cn(
								"inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold whitespace-nowrap",
								inSession
									? "bg-primary text-primary-foreground"
									: completed
										? "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
										: "bg-muted text-foreground border"
							)}
						>
							{inSession ? (
								<span aria-hidden className="mr-1.5 size-1.5 rounded-full bg-current" />
							) : null}
							{statusLabel}
						</span>
					</div>
					<div className="flex items-center justify-between gap-3">
						<p className="min-w-0 font-semibold">
							{modeLabel} · {notarizationLabel}
						</p>
						<span className="bg-muted text-foreground inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap">
							{sessionLabel}
						</span>
					</div>
				</div>
				<div className="mt-3 flex flex-col">
					<PartyRow name={appointment.enpName} role="Notary" />
					<PartyRow
						name={appointment.clientName}
						role="Client"
						phone={appointment.clientPhone ?? null}
					/>
				</div>
			</section>
			<div
				role="status"
				data-testid="client-ien-next-step"
				className="border-primary/25 bg-primary/5 min-w-0 rounded-xl border px-3.5 py-3 text-sm"
			>
				<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
					{waiting ? "Waiting" : "Next step"}
				</p>
				<p className="mt-0.5 leading-relaxed">{instruction}</p>
			</div>
			{join ? (
				join.locked ? (
					<div className="space-y-1">
						<Button type="button" className={IEN_SHEET_BUTTON} disabled>
							<HugeiconsIcon icon={SquareLock02Icon} className="size-4" aria-hidden />
							{join.label}
						</Button>
						<p className="text-muted-foreground text-right text-xs font-medium">
							Verify identity on Profile to join
						</p>
					</div>
				) : (
					<Link href={join.href as Route} className={cn(buttonVariants(), IEN_SHEET_BUTTON)}>
						{join.label}
					</Link>
				)
			) : null}
			{confirmNotarialBookHref ? (
				<Link
					href={confirmNotarialBookHref as Route}
					className={cn(buttonVariants(), IEN_SHEET_BUTTON)}
				>
					{nextStep.action ?? "Confirm notarial book"}
				</Link>
			) : null}
			{canReschedule ? (
				<Button
					type="button"
					variant="outline"
					className={cn(IEN_SHEET_BUTTON, "border-primary/45 text-primary bg-card")}
					onClick={onReschedule}
					data-testid="client-ien-reschedule"
				>
					Reschedule
				</Button>
			) : null}
			{ended ? (
				<AppointmentPaymentReceiptDisclosure
					isConsultation={appointment.appointmentPurpose === "consultation"}
					appointmentId={appointment.id}
					appointmentTitle={appointment.title}
					status={appointment.status}
					variant="row"
					billingArrangementFeePhp={appointment.quoteExternalPaidFeePhp}
					className="mt-1"
				/>
			) : null}
			{attachments.length === 1 && attachments[0] ? (
				<ClientIenSingleDocumentSheet
					appointmentId={appointment.id}
					attachment={attachments[0]}
					notarizedView={ended}
					paymentStatus={paymentStatusQ.data as MeetingPaymentStatus | undefined}
					paymentStatusReady={paymentStatusQ.isSuccess}
					paymentStatusError={paymentStatusQ.isError}
					floatingAction={chatFab}
				/>
			) : attachments.length > 1 ? (
				<ClientIenDocumentsListSheet
					appointmentId={appointment.id}
					attachments={attachments}
					notarizedView={ended}
					paymentStatus={paymentStatusQ.data as MeetingPaymentStatus | undefined}
					paymentStatusReady={paymentStatusQ.isSuccess}
					paymentStatusError={paymentStatusQ.isError}
					floatingAction={chatFab}
				/>
			) : chatFab ? (
				<div className="fixed right-3 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40">
					{chatFab}
				</div>
			) : null}
		</div>
	)
}

function PartyRow({
	name,
	role,
	phone = null,
}: {
	name: string
	role: string
	phone?: string | null
}) {
	return (
		<div data-testid="client-ien-party-row" className="flex items-center gap-2.5 border-t py-2.5">
			<span
				aria-hidden
				className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
			>
				{initials(name)}
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-semibold">{name}</p>
				<p className="text-muted-foreground text-xs">{role}</p>
			</div>
			{phone ? <p className="text-muted-foreground shrink-0 text-xs">{phone}</p> : null}
		</div>
	)
}

type SheetDocumentProps = {
	appointmentId: string
	paymentStatus: MeetingPaymentStatus | undefined
	paymentStatusReady: boolean
	paymentStatusError: boolean
	/** Ended: the sheet is the notarized document (Download + View, password inside). */
	notarizedView: boolean
}

/** View / Download for one session document; the notarized copy once it is ready. */
function useClientIenDocumentActions(state: ReturnType<typeof useAppointmentIenDocumentState>) {
	const [viewerOpen, setViewerOpen] = React.useState(false)
	const [notarizedOpen, setNotarizedOpen] = React.useState(false)
	const [downloading, setDownloading] = React.useState(false)

	function view() {
		if (state.showNotarizedDocument) setNotarizedOpen(true)
		else setViewerOpen(true)
	}

	async function download() {
		if (!state.showNotarizedDocument) return
		setDownloading(true)
		try {
			await downloadNotarizedPdfFromApiUrl(
				`${state.notarizedPdfUrl}?download=1`,
				state.notarizedPdfName,
				{ bypassCache: true, maxAttempts: 1, timeoutMs: 45_000 }
			)
		} catch (e) {
			notifyNotarizedPdfOpenFailure(e)
		} finally {
			setDownloading(false)
		}
	}

	return { view, download, downloading, viewerOpen, setViewerOpen, notarizedOpen, setNotarizedOpen }
}

function ClientIenDocumentViewers({
	attachment,
	state,
	actions,
}: {
	attachment: AppointmentAttachment
	state: ReturnType<typeof useAppointmentIenDocumentState>
	actions: ReturnType<typeof useClientIenDocumentActions>
}) {
	return (
		<>
			<MobileFullscreenDocumentViewer
				open={actions.viewerOpen}
				onOpenChange={actions.setViewerOpen}
				fileObjectId={attachment.fileObjectId}
				displayName={state.documentName}
			/>
			<DocumentPreviewWithKycDialog
				open={actions.notarizedOpen}
				onOpenChange={actions.setNotarizedOpen}
				pdfSourceUrl={state.notarizedPdfUrl}
				downloadPdfSourceUrl={`${state.notarizedPdfUrl}?download=1`}
				downloadFilename={state.notarizedPdfName}
				displayName={state.notarizedPdfName}
				description="Review the password-protected notarized document."
				documentPassword={state.password}
			/>
		</>
	)
}

function documentChip(state: ReturnType<typeof useAppointmentIenDocumentState>) {
	return state.showNotarizedDocument ? (
		<IenSheetChip
			tone="ok"
			icon={<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} className="size-3" />}
		>
			Notarized
		</IenSheetChip>
	) : state.signingComplete ? (
		<IenSheetChip>Final document preparing</IenSheetChip>
	) : (
		<IenSheetChip>Session document</IenSheetChip>
	)
}

function StatusNote({ state }: { state: ReturnType<typeof useAppointmentIenDocumentState> }) {
	if (!state.statusNote) return null
	return (
		<p
			className={cn(
				"pb-2 text-xs leading-snug",
				state.statusNote.tone === "error" ? "text-destructive" : "text-muted-foreground"
			)}
		>
			{state.statusNote.text}
		</p>
	)
}

/** One document: peek header, row (+ password once notarized), and the sticky actions. */
function ClientIenSingleDocumentSheet({
	attachment,
	floatingAction,
	notarizedView,
	...rest
}: SheetDocumentProps & {
	attachment: AppointmentAttachment
	floatingAction: React.ReactNode
}) {
	const [expanded, setExpanded] = React.useState(false)
	const state = useAppointmentIenDocumentState({ ...rest, attachment, index: 0 })
	const actions = useClientIenDocumentActions(state)
	const notarized = notarizedView || state.showNotarizedDocument
	const busy = state.signersQ.isPending && !state.signersResult
	const viewButton = (
		<Button type="button" className={IEN_SHEET_BUTTON} disabled={busy} onClick={actions.view}>
			{busy ? (
				<Spinner className="size-4" />
			) : (
				<HugeiconsIcon icon={EyeIcon} strokeWidth={2} className="size-5" aria-hidden />
			)}
			{notarized ? "View" : "View document"}
		</Button>
	)
	// In session the sheet has no footer while it peeks; View document appears once it is open.
	const footer = notarized ? (
		<div className="grid grid-cols-2 gap-2.5">
			<Button
				type="button"
				variant="outline"
				className={cn(IEN_SHEET_BUTTON, "bg-card")}
				disabled={!state.showNotarizedDocument || actions.downloading}
				onClick={() => void actions.download()}
			>
				{actions.downloading ? (
					<Spinner className="size-4" />
				) : (
					<HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" aria-hidden />
				)}
				Download
			</Button>
			{viewButton}
		</div>
	) : expanded ? (
		viewButton
	) : null

	return (
		<>
			<div aria-hidden className={ienPeekSheetSpacerClass(Boolean(notarized))} />
			<IenPeekSheet
				title={notarized ? "Notarized document" : "Documents"}
				meta={notarized ? state.documentName : `1 document · ${state.documentName}`}
				tone={notarized ? "notarized" : "document"}
				expanded={expanded}
				onExpandedChange={setExpanded}
				floatingAction={floatingAction}
				footer={footer}
				data-testid="client-ien-documents-sheet"
			>
				<IenSheetDocumentRow
					title={state.documentName}
					tone={state.showNotarizedDocument ? "notarized" : "document"}
					chips={documentChip(state)}
				/>
				<StatusNote state={state} />
				{state.showNotarizedDocument ? (
					<DocumentPasswordCopy password={state.password} variant="row" />
				) : null}
			</IenPeekSheet>
			<ClientIenDocumentViewers attachment={attachment} state={state} actions={actions} />
		</>
	)
}

/** Several documents: each row carries its own View (and Download once notarized). */
function ClientIenDocumentsListSheet({
	attachments,
	floatingAction,
	notarizedView,
	...rest
}: SheetDocumentProps & {
	attachments: AppointmentAttachment[]
	floatingAction: React.ReactNode
}) {
	const count = attachments.length
	return (
		<>
			<div aria-hidden className={ienPeekSheetSpacerClass(false)} />
			<IenPeekSheet
				title={notarizedView ? "Notarized documents" : "Documents"}
				meta={`${count} documents`}
				tone={notarizedView ? "notarized" : "document"}
				floatingAction={floatingAction}
				data-testid="client-ien-documents-sheet"
			>
				{attachments.map((attachment, index) => (
					<ClientIenDocumentListRow
						key={attachment.fileObjectId}
						attachment={attachment}
						index={index}
						{...rest}
					/>
				))}
			</IenPeekSheet>
		</>
	)
}

function ClientIenDocumentListRow({
	attachment,
	index,
	...rest
}: Omit<SheetDocumentProps, "notarizedView"> & {
	attachment: AppointmentAttachment
	index: number
}) {
	const state = useAppointmentIenDocumentState({ ...rest, attachment, index })
	const actions = useClientIenDocumentActions(state)
	return (
		<div className="pb-2">
			<IenSheetDocumentRow
				title={state.documentName}
				tone={state.showNotarizedDocument ? "notarized" : "document"}
				chips={documentChip(state)}
			/>
			<StatusNote state={state} />
			{state.showNotarizedDocument ? (
				<DocumentPasswordCopy password={state.password} variant="row" />
			) : null}
			<div className={cn("grid gap-2.5", state.showNotarizedDocument && "grid-cols-2")}>
				{state.showNotarizedDocument ? (
					<Button
						type="button"
						variant="outline"
						className="h-12 rounded-xl text-[15px] font-semibold"
						disabled={actions.downloading}
						onClick={() => void actions.download()}
					>
						<HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" aria-hidden />
						Download
					</Button>
				) : null}
				<Button
					type="button"
					variant="outline"
					className="h-12 rounded-xl text-[15px] font-semibold"
					onClick={actions.view}
				>
					<HugeiconsIcon icon={EyeIcon} strokeWidth={2} className="size-5" aria-hidden />
					View
				</Button>
			</div>
			<ClientIenDocumentViewers attachment={attachment} state={state} actions={actions} />
		</div>
	)
}
