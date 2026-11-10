"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { Download04FreeIcons, Pdf01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import {
	signerUsesIenSigningPath,
	type Appointment,
	type AppointmentAttachment,
} from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useAppointmentQuery } from "@/features/appointments/api/appointments.hooks"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import { AppointmentPaymentReceiptDisclosure } from "@/features/appointments/components/appointment-payment-receipt-disclosure"
import {
	NOTARIZATION_TYPE_LABELS,
	SESSION_MODE_LABELS,
	STATUS_LABELS,
} from "@/features/appointments/lib/labels"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"
import { NextStepBanner } from "@/features/session-flow/components/next-step-banner"
import { clientAppointmentNextStep } from "@/features/session-flow/lib/next-step-guidance"

import { clientStatusFromAppointment, guestInviteJoinHref } from "../lib/client-transaction-rows"
import { transactionStart, transactionStatus } from "../lib/transaction-calendar"
import { STATUS_PILL, StatusPill } from "./client-status-pill"
import { TransactionStatusBadge } from "./transaction-status-badge"

function formatDateTime(iso: string | null | undefined): string | null {
	if (!iso) return null
	const date = parseISO(iso)
	return Number.isNaN(date.getTime()) ? null : format(date, "MMM d, yyyy · h:mm a")
}

function formatSize(bytes: number | undefined): string | null {
	if (bytes === undefined) return null
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Everything about one transaction, without leaving Transactions.
 *
 * The full appointment page is the notary's workbench — start the session, invite signers,
 * cancel. This is the ledger view: who, when, how it was paid, and the documents, each one
 * openable and downloadable.
 */
export function TransactionDetailsSheet({
	appointment,
	onOpenChange,
	viewerIsClient = false,
	notarizationComplete = null,
}: {
	appointment: Appointment | null
	onOpenChange: (open: boolean) => void
	/** SE-4: true when the viewer is the booking client; shows their next-step banner. */
	viewerIsClient?: boolean
	/** Linked upload finished notarization — same signal the transactions list uses for Completed. */
	notarizationComplete?: boolean | null
}) {
	const appointmentId = appointment?.id
	const detailQ = useAppointmentQuery(appointmentId)
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const current = detailQ.data ?? appointment

	return (
		<Sheet open={appointment !== null} onOpenChange={onOpenChange}>
			<SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:sm:max-w-xl">
				{current ? (
					<TransactionDetailsBody
						appointment={current}
						attachments={(attachmentsQ.data ?? []) as AppointmentAttachment[]}
						attachmentsLoading={attachmentsQ.isLoading}
						attachmentsError={attachmentsQ.isError}
						viewerIsClient={viewerIsClient}
						notarizationComplete={notarizationComplete}
					/>
				) : null}
			</SheetContent>
		</Sheet>
	)
}

function TransactionDetailsBody({
	appointment,
	attachments,
	attachmentsLoading,
	attachmentsError,
	viewerIsClient,
	notarizationComplete,
}: {
	appointment: Appointment
	attachments: AppointmentAttachment[]
	attachmentsLoading: boolean
	attachmentsError: boolean
	viewerIsClient: boolean
	notarizationComplete: boolean | null
}) {
	const calendarStatus = transactionStatus(appointment)
	const clientStatus = clientStatusFromAppointment(appointment, { notarizationComplete })
	const start = transactionStart(appointment)
	const end = start ? new Date(start.getTime() + appointment.durationMinutes * 60_000) : null
	const consultation = isConsultationOnlyPurpose(appointment.appointmentPurpose)
	const cancelled = appointment.status === "cancelled" || appointment.status === "declined"

	const details: { label: string; value: string | null }[] = [
		{ label: consultation ? "Lawyer" : "Notary", value: appointment.enpName },
		{ label: "Client", value: appointment.clientName },
		{ label: "Service", value: consultation ? "Consultation" : "Notarization" },
		{ label: "Session", value: SESSION_MODE_LABELS[appointment.sessionMode] },
		{
			label: "Notarial act",
			value: consultation ? null : NOTARIZATION_TYPE_LABELS[appointment.notarizationType],
		},
		{
			label: "Booking status",
			// Client table maps ended → Completed or Session ended. Match that label
			// so the drawer does not print raw "Ended" against a Completed row.
			value:
				viewerIsClient && appointment.status === "ended"
					? STATUS_PILL[clientStatus].label
					: STATUS_LABELS[appointment.status],
		},
		{
			label: "Payment",
			value:
				appointment.bookingPaymentMethod === "online"
					? "Online"
					: appointment.bookingPaymentMethod === "cash"
						? "Cash at the session"
						: null,
		},
		{
			label: "Quoted total",
			value:
				typeof appointment.quoteTotalPhp === "number"
					? `₱${appointment.quoteTotalPhp.toLocaleString("en-PH")}${appointment.quoteVatApplied ? " (VAT incl.)" : ""}`
					: null,
		},
		{ label: "Confirmed", value: formatDateTime(appointment.confirmedAt) },
		{ label: "Rescheduled", value: formatDateTime(appointment.rescheduledAt) },
		{ label: "Location", value: appointment.location },
		{
			label: "Cancelled by",
			value:
				cancelled && appointment.cancelledBy
					? appointment.cancelledBy === "enp"
						? "Notary"
						: "Client"
					: null,
		},
		{ label: "Reason", value: cancelled ? (appointment.declineReason ?? null) : null },
	]

	return (
		<>
			<SheetHeader className="space-y-3 border-b p-5 pr-12">
				<div className="flex flex-wrap items-center gap-2">
					{viewerIsClient ? (
						<StatusPill status={clientStatus} />
					) : calendarStatus ? (
						<TransactionStatusBadge status={calendarStatus} />
					) : null}
					{appointment.viewerIsGuestInvitee ? (
						<span className="bg-primary/10 text-primary inline-flex rounded-md px-2 py-0.5 text-xs font-medium">
							Invited to sign
							{appointment.viewerInviteRole === "principal"
								? " · Principal"
								: appointment.viewerInviteRole === "witness"
									? " · Witness"
									: ""}
						</span>
					) : null}
					{start && end ? (
						<span className="text-muted-foreground text-sm tabular-nums">
							{format(start, "EEE, MMM d, yyyy")} · {format(start, "h:mm a")} –{" "}
							{format(end, "h:mm a")}
						</span>
					) : null}
				</div>
				<SheetTitle className="text-xl leading-snug">{appointment.title}</SheetTitle>
				{appointment.description ? (
					<SheetDescription>{appointment.description}</SheetDescription>
				) : (
					<SheetDescription className="sr-only">Transaction details</SheetDescription>
				)}
			</SheetHeader>

			<div className="flex-1 space-y-6 overflow-y-auto p-5">
				{viewerIsClient ? (
					<NextStepBanner
						step={clientAppointmentNextStep(appointment.status, {
							...appointment,
							notarizationComplete,
						})}
					/>
				) : null}
				{appointment.viewerIsGuestInvitee
					? (() => {
							const joinHref = guestInviteJoinHref(appointment)
							if (!joinHref) return null
							const ien = signerUsesIenSigningPath(
								appointment.sessionMode,
								appointment.viewerAppearanceMode
							)
							return (
								<div className="bg-primary/5 border-primary/15 rounded-xl border p-4">
									<p className="text-sm font-medium">
										You were invited to sign on this notarization.
									</p>
									<p className="text-muted-foreground mt-1 text-xs">
										{ien
											? "Open the signing page when it is your turn."
											: "Join the session lobby when the meeting is open."}
									</p>
									<Link
										href={joinHref as Route}
										className={cn(buttonVariants({ size: "sm" }), "mt-3")}
									>
										{ien ? "Open signing" : "Join session"}
									</Link>
								</div>
							)
						})()
					: null}
				<section aria-labelledby="transaction-details-heading" className="space-y-3">
					<h3 id="transaction-details-heading" className="text-sm font-semibold">
						Details
					</h3>
					<dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
						{details
							.filter(d => d.value)
							.map(d => (
								<div key={d.label} className="min-w-0">
									<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
										{d.label}
									</dt>
									<dd className="mt-0.5 text-sm break-words">{d.value}</dd>
								</div>
							))}
					</dl>
				</section>

				<section aria-labelledby="transaction-documents-heading" className="space-y-3">
					<h3 id="transaction-documents-heading" className="text-sm font-semibold">
						Documents
						{attachments.length > 0 ? (
							<span className="text-muted-foreground font-normal"> · {attachments.length}</span>
						) : null}
					</h3>
					{attachmentsLoading ? (
						<div className="space-y-2">
							<Skeleton className="h-16 w-full rounded-xl" />
							<Skeleton className="h-16 w-full rounded-xl" />
						</div>
					) : attachmentsError ? (
						<p className="text-destructive text-sm">Could not load the documents. Try again.</p>
					) : attachments.length === 0 ? (
						<p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
							No documents attached.
						</p>
					) : (
						<ul className="space-y-2">
							{attachments.map(file => (
								<li key={file.id}>
									<TransactionDocumentRow file={file} />
								</li>
							))}
						</ul>
					)}
				</section>

				{appointment.status === "ended" && !appointment.viewerIsGuestInvitee ? (
					<section className="space-y-3">
						<h3 className="text-sm font-semibold">Receipt</h3>
						<AppointmentPaymentReceiptDisclosure
							isConsultation={appointment.appointmentPurpose === "consultation"}
							appointmentId={appointment.id}
							appointmentTitle={appointment.title}
							status={appointment.status}
							presentation="inline"
							billingArrangementFeePhp={appointment.quoteExternalPaidFeePhp}
						/>
					</section>
				) : null}

				<p className="text-muted-foreground text-xs">
					Reference ID <span className="font-mono">{appointment.id}</span>
				</p>
			</div>
		</>
	)
}

function TransactionDocumentRow({ file }: { file: AppointmentAttachment }) {
	const [busy, setBusy] = React.useState<"view" | "download" | null>(null)
	const name = file.documentName ?? file.documentType ?? "Document"
	const meta = [
		file.documentType && file.documentType !== name ? file.documentType : null,
		formatSize(file.sizeBytes),
	]
		.filter(Boolean)
		.join(" · ")

	async function run(action: "view" | "download") {
		setBusy(action)
		try {
			if (action === "view") await openReviewFile(file.fileObjectId)
			else await downloadReviewFile(file.fileObjectId, name)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open the document")
		} finally {
			setBusy(null)
		}
	}

	return (
		<div className="border-border flex items-center gap-3 rounded-xl border p-3">
			<span
				className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
				aria-hidden
			>
				<HugeiconsIcon icon={Pdf01Icon} className="size-5" />
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-medium" title={name}>
					{name}
				</p>
				{meta ? <p className="text-muted-foreground truncate text-xs">{meta}</p> : null}
			</div>
			<Button
				variant="outline"
				size="sm"
				className="gap-1.5"
				disabled={busy !== null}
				onClick={() => void run("view")}
			>
				<HugeiconsIcon icon={ViewIcon} className="size-4" aria-hidden />
				{busy === "view" ? "Opening…" : "View"}
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label={`Download ${name}`}
				disabled={busy !== null}
				onClick={() => void run("download")}
			>
				<HugeiconsIcon icon={Download04FreeIcons} className="size-4" />
			</Button>
		</div>
	)
}
