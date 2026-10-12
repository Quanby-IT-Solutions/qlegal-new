"use client"

import { Invoice01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { EsnappedInvoiceSummary } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

function formatPhp(amount: number): string {
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatDueDate(value: string | null): string | null {
	if (!value) return null
	const d = new Date(`${value.slice(0, 10)}T00:00:00+08:00`)
	if (Number.isNaN(d.getTime())) return value
	return d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" })
}

function statusLabel(status: string | null): string {
	switch ((status ?? "").toUpperCase()) {
		case "PAID":
			return "Paid"
		case "OVERDUE":
			return "Overdue"
		case "CANCELLED":
			return "Cancelled"
		case "GENERATED":
			return "Preparing"
		case "SENT":
		case "EMAIL_SENT":
			return "Awaiting payment"
		default:
			return "Awaiting payment"
	}
}

interface EinvoicePaymentStatusProps {
	einvoice: EsnappedInvoiceSummary | null | undefined
	/** Amount shown while the invoice is still being issued. */
	amountDuePhp: number
	checking?: boolean
	onCheckStatus?: () => void
	className?: string
}

/** Client view of a quote billed through an e-Snapped e-invoice (paid outside QLegal). */
export function EinvoicePaymentStatus({
	einvoice,
	amountDuePhp,
	checking = false,
	onCheckStatus,
	className,
}: EinvoicePaymentStatusProps) {
	const amountPhp = einvoice?.amountPhp ?? amountDuePhp
	const issuing = !einvoice || einvoice.issuing
	const dueDate = formatDueDate(einvoice?.dueDate ?? null)
	const overdue = (einvoice?.status ?? "").toUpperCase() === "OVERDUE"

	return (
		<div className={cn("space-y-3", className)}>
			<Alert
				className={overdue ? "border-amber-300 bg-amber-50/80 dark:bg-amber-950/30" : undefined}
			>
				<HugeiconsIcon icon={Invoice01Icon} strokeWidth={2} />
				<AlertTitle>
					{issuing ? (
						<>Preparing your e-invoice · {formatPhp(amountPhp)}</>
					) : (
						<>
							Invoice {einvoice?.referenceNo ?? ""} · {formatPhp(amountPhp)}
						</>
					)}
				</AlertTitle>
				<AlertDescription className="space-y-1 text-left text-xs leading-relaxed">
					{issuing ? (
						<p className="text-muted-foreground">
							We are sending the e-invoice for this quote to your email. This usually takes a moment
							— check back shortly.
						</p>
					) : (
						<>
							<p className="text-muted-foreground">
								Sent to your email
								{einvoice?.issuerName ? ` on behalf of ${einvoice.issuerName}` : ""}. Pay it with
								GCash, Maya, card, or QR Ph — your booking confirms automatically once payment is
								approved.
							</p>
							<p className="text-muted-foreground">
								Status:{" "}
								<span className="text-foreground font-medium">
									{statusLabel(einvoice?.status ?? null)}
								</span>
								{dueDate ? <> · Due {dueDate}</> : null}
							</p>
						</>
					)}
				</AlertDescription>
			</Alert>
			{!issuing && einvoice?.paymentUrl ? (
				<Button
					className="w-full"
					nativeButton={false}
					render={<a href={einvoice.paymentUrl} target="_blank" rel="noopener noreferrer" />}
				>
					Pay now · {formatPhp(amountPhp)}
				</Button>
			) : (
				<Button type="button" className="w-full" disabled aria-busy="true">
					<Spinner />
					Pay now · {formatPhp(amountPhp)}
				</Button>
			)}
			{onCheckStatus ? (
				<Button
					type="button"
					variant="outline"
					className="w-full"
					disabled={checking}
					onClick={onCheckStatus}
				>
					{checking ? "Checking…" : "Check payment status"}
				</Button>
			) : null}
		</div>
	)
}
