"use client"

import { ExternalLink } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { NotarioBillingInvoice } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"

import {
	useNotarioBillingInvoicesQuery,
	useNotarioBillingRealtimeSync,
} from "../api/notario-billing.hooks"
import { formatPhpAmount, formatPostpaidDate } from "../lib/postpaid-display"

function statusBadge(status: NotarioBillingInvoice["status"]): {
	label: string
	variant: "default" | "secondary" | "destructive" | "outline"
} {
	switch (status) {
		case "paid":
			return { label: "Paid", variant: "secondary" }
		case "overdue":
			return { label: "Overdue", variant: "destructive" }
		case "void":
			return { label: "Void", variant: "outline" }
		default:
			return { label: "Issued", variant: "default" }
	}
}

/** Invoices pushed from billing.notario.ph (pay link / QR / public page). */
export function NotarioBillingInvoicesCard({ compact = false }: { compact?: boolean }) {
	const invoicesQ = useNotarioBillingInvoicesQuery(true, compact ? 3 : 12)
	useNotarioBillingRealtimeSync(true)

	const items = invoicesQ.data?.items ?? []

	return (
		<section
			className={cn(
				"space-y-4 rounded-lg border p-4",
				compact && "border-border/80 bg-card shadow-sm"
			)}
			aria-labelledby="notario-billing-invoices-heading"
		>
			<div>
				<h2 id="notario-billing-invoices-heading" className="text-sm font-semibold">
					Notario Billing invoices
				</h2>
				<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
					Invoices from Notario Billing. Open the pay link or public page to settle them.
				</p>
			</div>

			{invoicesQ.isLoading ? (
				<p className="text-muted-foreground text-xs">Loading invoices…</p>
			) : invoicesQ.isError ? (
				<p className="text-destructive text-xs">
					Could not load Notario Billing invoices.{" "}
					<Button
						type="button"
						variant="link"
						className="h-auto p-0 text-xs"
						onClick={() => void invoicesQ.refetch()}
					>
						Retry
					</Button>
				</p>
			) : items.length === 0 ? (
				<p className="text-muted-foreground text-xs">No Notario Billing invoices yet.</p>
			) : (
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Invoice</TableHead>
								<TableHead className="text-right">Amount</TableHead>
								<TableHead>Due</TableHead>
								<TableHead>Status</TableHead>
								<TableHead className="text-right">Pay</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(invoice => {
								const badge = statusBadge(invoice.status)
								const href = invoice.payUrl || invoice.publicUrl
								return (
									<TableRow key={invoice.id}>
										<TableCell className="font-medium tabular-nums">
											{invoice.publicUrl ? (
												<a
													href={invoice.publicUrl}
													target="_blank"
													rel="noopener noreferrer"
													className="hover:underline"
												>
													{invoice.invoiceNumber}
												</a>
											) : (
												invoice.invoiceNumber
											)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatPhpAmount(invoice.totalPhp)}
											{invoice.vatPhp > 0 ? (
												<span className="text-muted-foreground block text-[11px]">
													incl. VAT {formatPhpAmount(invoice.vatPhp)}
												</span>
											) : null}
										</TableCell>
										<TableCell className="text-muted-foreground text-xs">
											{invoice.dueAt ? formatPostpaidDate(invoice.dueAt) : "—"}
										</TableCell>
										<TableCell>
											<Badge variant={badge.variant}>{badge.label}</Badge>
										</TableCell>
										<TableCell className="text-right">
											{href && invoice.status !== "paid" && invoice.status !== "void" ? (
												<a
													href={href}
													target="_blank"
													rel="noopener noreferrer"
													className={cn(
														buttonVariants({ variant: "outline", size: "sm" }),
														"inline-flex gap-1.5"
													)}
												>
													Pay
													<HugeiconsIcon
														icon={ExternalLink}
														strokeWidth={2}
														className="size-3.5"
													/>
												</a>
											) : invoice.qrCodeUrl && invoice.status === "issued" ? (
												<a
													href={invoice.qrCodeUrl}
													target="_blank"
													rel="noopener noreferrer"
													className="text-muted-foreground text-xs underline"
												>
													QR
												</a>
											) : (
												<span className="text-muted-foreground text-xs">—</span>
											)}
										</TableCell>
									</TableRow>
								)
							})}
						</TableBody>
					</Table>
				</div>
			)}

			{!compact && items.some(i => i.lines.length > 0) ? (
				<details className="text-xs">
					<summary className="text-muted-foreground cursor-pointer">Line items</summary>
					<ul className="mt-2 space-y-2">
						{items.flatMap(invoice =>
							invoice.lines.map((line, idx) => (
								<li key={`${invoice.id}-${idx}`} className="flex justify-between gap-4">
									<span>
										<span className="text-muted-foreground mr-2">{invoice.invoiceNumber}</span>
										{line.description}
										{line.quantity > 1 ? ` × ${line.quantity}` : ""}
									</span>
									<span className="tabular-nums">{formatPhpAmount(line.amountPhp)}</span>
								</li>
							))
						)}
					</ul>
				</details>
			) : null}
		</section>
	)
}
