"use client"

import * as React from "react"
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	EXTERNAL_PAYMENT_METHOD_LABELS,
	type AppointmentAttachment,
	type ExternalQuotePaymentSummary,
	type MeetingPaymentStatus,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { PaymentSettlementHint } from "@/core/components/payment-settlement-hint"
import { Button } from "@/core/components/ui/button"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { cn } from "@/core/lib/utils"
import {
	useAppointmentAttachmentsQuery,
	useMeetingPaymentStatusQuery,
} from "@/features/appointments/api/meeting.hooks"
import { ExternalPaymentProofDialog } from "@/features/appointments/components/external-payment-proof-dialog"
import { MeetingFeeBreakdownView } from "@/features/appointments/components/meeting/meeting-fee-breakdown"
import { SessionChargesExportButtons } from "@/features/appointments/components/meeting/session-charges-export-buttons"
import {
	buildSessionChargesExportInput,
	canDownloadSessionChargesReceipt,
} from "@/features/appointments/lib/export-session-charges"

import type { AppointmentStatus } from "../lib/labels"

function formatFeePhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function receiptMethodNote(cashPayment: boolean, billingArrangement: boolean): string {
	if (billingArrangement) return " (billing arrangement)"
	if (cashPayment) return " (cash)"
	return ""
}

/** Flat page row (IEN mobile): Payment receipt / View breakdown, the total and a chevron. */
function ReceiptRowTrigger({
	totalPhp,
	cashPayment,
	billingArrangement,
}: {
	totalPhp: number
	cashPayment: boolean
	billingArrangement: boolean
}) {
	const methodNote = receiptMethodNote(cashPayment, billingArrangement)
	return (
		<>
			<span className="min-w-0 flex-1">
				<span className="block text-base leading-snug font-semibold">Payment receipt</span>
				<span className="text-primary block text-sm leading-snug font-semibold">
					View breakdown{methodNote}
				</span>
			</span>
			<span className="shrink-0 text-lg font-bold tabular-nums">{formatFeePhp(totalPhp)}</span>
			<HugeiconsIcon
				icon={ArrowRight01Icon}
				strokeWidth={2}
				className="text-muted-foreground size-5 shrink-0"
			/>
		</>
	)
}

function ReceiptTrigger({
	compact,
	totalPhp,
	cashPayment,
	billingArrangement,
	className,
	chevronClassName,
}: {
	compact: boolean
	totalPhp: number
	cashPayment: boolean
	billingArrangement: boolean
	className?: string
	chevronClassName?: string
}) {
	const methodNote = receiptMethodNote(cashPayment, billingArrangement)
	return (
		<>
			<div className="min-w-0 flex-1">
				<p className={cn("font-medium", compact ? "text-xs" : "text-xs")}>Payment receipt</p>
				{!compact ? (
					<p className="text-muted-foreground mt-0.5 text-[0.6875rem]">
						View breakdown and download PDF or CSV
						{methodNote}
					</p>
				) : (
					<p className="text-muted-foreground mt-0.5 text-[0.6875rem]">
						View breakdown{methodNote}
					</p>
				)}
			</div>
			<span
				className={cn(
					"shrink-0 font-semibold tabular-nums",
					compact ? "text-[0.6875rem]" : "text-xs"
				)}
			>
				{formatFeePhp(totalPhp)}
			</span>
			<HugeiconsIcon
				icon={ArrowDown01Icon}
				strokeWidth={2}
				className={cn(
					"text-muted-foreground size-3.5 shrink-0 transition-transform duration-200",
					chevronClassName
				)}
			/>
		</>
	)
}

function ExternalPaymentReceiptSection({
	appointmentId,
	summary,
}: {
	appointmentId: string
	summary: ExternalQuotePaymentSummary
}) {
	const [proofOpen, setProofOpen] = React.useState(false)
	return (
		<div className="space-y-2 rounded-md border px-3 py-2.5 text-xs">
			<p className="font-medium">
				Paid directly to notary via {EXTERNAL_PAYMENT_METHOD_LABELS[summary.details.method]}
			</p>
			{summary.referenceNo ? (
				<p className="text-muted-foreground">
					Reference no. <span className="text-foreground tabular-nums">{summary.referenceNo}</span>
				</p>
			) : null}
			{summary.hasProof ? (
				<>
					<Button type="button" variant="outline" size="sm" onClick={() => setProofOpen(true)}>
						View proof of payment
					</Button>
					<ExternalPaymentProofDialog
						appointmentId={appointmentId}
						open={proofOpen}
						onOpenChange={setProofOpen}
						referenceNo={summary.referenceNo}
					/>
				</>
			) : null}
		</div>
	)
}

function ReceiptDetails({
	paymentStatus,
	exportInput,
	billingArrangementFeePhp,
	compact,
	horizontal = false,
}: {
	paymentStatus: MeetingPaymentStatus
	exportInput: NonNullable<ReturnType<typeof buildSessionChargesExportInput>>
	billingArrangementFeePhp: number | null
	compact: boolean
	horizontal?: boolean
}) {
	if (!paymentStatus.breakdown) return null

	return (
		<div
			className={cn(
				horizontal
					? "grid gap-6 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:items-start"
					: "space-y-3"
			)}
		>
			<MeetingFeeBreakdownView
				breakdown={paymentStatus.breakdown}
				isConsultation={exportInput.isConsultation}
				compact
				indicateBillingArrangement={(paymentStatus.totalFeePhp ?? 0) === 0}
				billingArrangementFeePhp={billingArrangementFeePhp}
				className="w-full"
			/>
			<div className={cn("space-y-3", horizontal && "md:pt-0.5")}>
				{(paymentStatus.totalFeePhp ?? 0) === 0 ? (
					<div className="space-y-1 rounded-md border px-3 py-2.5 text-xs">
						<p className="font-medium">Billing arrangement</p>
						{billingArrangementFeePhp !== null ? (
							<p className="text-sm font-semibold tabular-nums">
								{formatFeePhp(billingArrangementFeePhp)}
							</p>
						) : null}
						<p className="text-muted-foreground">Nothing due on {brand.shortName}.</p>
					</div>
				) : null}
				{paymentStatus.externalPayment ? (
					<ExternalPaymentReceiptSection
						appointmentId={paymentStatus.appointmentId}
						summary={paymentStatus.externalPayment}
					/>
				) : null}
				<PaymentSettlementHint
					settlementStatus={paymentStatus.settlementStatus}
					settlementDueAt={paymentStatus.settlementDueAt}
					settledAt={paymentStatus.settledAt}
				/>
				<div className="flex justify-start md:justify-end">
					<SessionChargesExportButtons
						exportInput={exportInput}
						paymentStatus={paymentStatus}
						size="sm"
						allowZeroTotal
					/>
				</div>
			</div>
		</div>
	)
}

export function AppointmentPaymentReceiptDisclosure({
	isConsultation = false,
	appointmentId,
	appointmentTitle,
	status,
	variant = "default",
	presentation = "dialog",
	className,
	billingArrangementFeePhp = null,
	open,
	onOpenChange,
	onAvailableChange,
}: {
	appointmentId: string
	appointmentTitle: string
	isConsultation?: boolean
	status: AppointmentStatus
	/** `row`: a flat separated row that opens the receipt dialog (IEN mobile pages). */
	variant?: "default" | "compact" | "row"
	presentation?: "inline" | "dialog"
	className?: string
	/** Fee already paid outside QLegal for a ₱0 platform quote. */
	billingArrangementFeePhp?: number | null
	/** Controlled dialog open state — hides the bordered trigger when provided with onOpenChange. */
	open?: boolean
	onOpenChange?: (open: boolean) => void
	/** Lets a parent (e.g. Actions menu) show a Payment receipt item only when data is ready. */
	onAvailableChange?: (available: boolean) => void
}) {
	const enabled = status === "ended"
	const paymentQ = useMeetingPaymentStatusQuery(appointmentId, { enabled })
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId, { enabled })
	const controlled = open !== undefined && onOpenChange !== undefined

	const paymentStatus = paymentQ.data as MeetingPaymentStatus | undefined
	const loading = enabled && (paymentQ.isLoading || attachmentsQ.isLoading)
	const receiptOptions = {
		allowZeroTotal: true,
		isConsultation,
		billingArrangementFeePhp,
	}
	const attachments = (attachmentsQ.data ?? []) as AppointmentAttachment[]
	const exportInput =
		enabled && !loading && canDownloadSessionChargesReceipt(paymentStatus, receiptOptions)
			? buildSessionChargesExportInput(
					appointmentId,
					appointmentTitle,
					attachments,
					paymentStatus,
					receiptOptions
				)
			: null
	const available = Boolean(exportInput && paymentStatus?.breakdown)

	React.useEffect(() => {
		onAvailableChange?.(available)
	}, [available, onAvailableChange])

	if (!enabled || loading || !available || !exportInput || !paymentStatus?.breakdown) {
		return null
	}

	const compact = variant === "compact"
	const arrangedFeePhp =
		typeof billingArrangementFeePhp === "number" && billingArrangementFeePhp > 0
			? billingArrangementFeePhp
			: null
	const billingArrangement = (paymentStatus.totalFeePhp ?? 0) === 0
	const cashPayment = !billingArrangement && paymentStatus.bookingPaymentMethod === "cash"
	const receiptTotalPhp = arrangedFeePhp ?? paymentStatus.breakdown.totalPhp
	const triggerClassName = cn(
		"hover:bg-muted/40 group flex w-full items-center gap-2 text-left transition-colors",
		compact ? "px-3 py-2.5" : "px-4 py-3"
	)
	const shellClassName = cn(
		"border-border/80 overflow-hidden border",
		compact ? "rounded-md" : "rounded-lg"
	)

	if (variant === "row") {
		return (
			<Dialog>
				<div className={cn("border-y", className)} data-testid="payment-receipt-row">
					<DialogTrigger
						className="flex min-h-15 w-full items-center gap-3 py-3 text-left"
						aria-label="Open payment receipt"
					>
						<ReceiptRowTrigger
							totalPhp={receiptTotalPhp}
							cashPayment={cashPayment}
							billingArrangement={billingArrangement}
						/>
					</DialogTrigger>
				</div>
				<DialogContent className="gap-5 sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Payment receipt</DialogTitle>
						<DialogDescription className="line-clamp-2">{appointmentTitle}</DialogDescription>
					</DialogHeader>
					<ReceiptDetails
						paymentStatus={paymentStatus}
						exportInput={exportInput}
						billingArrangementFeePhp={arrangedFeePhp}
						compact
					/>
				</DialogContent>
			</Dialog>
		)
	}

	if (presentation === "dialog") {
		return (
			<Dialog open={controlled ? open : undefined} onOpenChange={controlled ? onOpenChange : undefined}>
				{controlled ? null : (
					<div className={cn(shellClassName, className)}>
						<DialogTrigger className={triggerClassName} aria-label="Open payment receipt">
							<ReceiptTrigger
								compact={compact}
								totalPhp={receiptTotalPhp}
								cashPayment={cashPayment}
								billingArrangement={billingArrangement}
							/>
						</DialogTrigger>
					</div>
				)}
				<DialogContent className="gap-5 sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Payment receipt</DialogTitle>
						<DialogDescription className="line-clamp-2">{appointmentTitle}</DialogDescription>
					</DialogHeader>
					<ReceiptDetails
						paymentStatus={paymentStatus}
						exportInput={exportInput}
						billingArrangementFeePhp={arrangedFeePhp}
						compact={compact}
					/>
				</DialogContent>
			</Dialog>
		)
	}

	return (
		<Collapsible className={cn(shellClassName, className)}>
			<CollapsibleTrigger className={triggerClassName} aria-label="Toggle payment receipt">
				<ReceiptTrigger
					compact={compact}
					totalPhp={receiptTotalPhp}
					cashPayment={cashPayment}
					billingArrangement={billingArrangement}
					chevronClassName="group-data-panel-open:rotate-180"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className={cn("border-border/80 border-t", compact ? "px-3 py-3" : "px-4 py-3")}>
					<ReceiptDetails
						paymentStatus={paymentStatus}
						exportInput={exportInput}
						billingArrangementFeePhp={arrangedFeePhp}
						compact={compact}
						horizontal
					/>
				</div>
			</CollapsibleContent>
		</Collapsible>
	)
}
