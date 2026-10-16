"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import { CLIENT_BILLING_PAYMENT_METHOD_LABELS } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"

import {
	useClientBillingRealtimeSync,
	useClientBillingStatementQuery,
} from "../api/client-billing.hooks"
import {
	formatBillingDate,
	formatBillingPhp,
	paymentStatusBadge,
	statementAcceptsPayment,
	statementStatusBadge,
} from "../lib/client-billing-display"
import { downloadStatementPdf } from "../lib/export-statement-pdf"
import { ReviewPaymentButtons, ViewPaymentProofButton } from "./billing-payment-actions"
import { SubmitStatementPaymentDialog } from "./submit-statement-payment-dialog"

/** Statement of account: line items, payments, PDF download, and (client) submit payment. */
export function StatementDetailContent({
	statementId,
	viewer,
}: {
	statementId: string
	viewer: "client" | "enp"
}) {
	const statementQ = useClientBillingStatementQuery(statementId)
	useClientBillingRealtimeSync()
	const [payOpen, setPayOpen] = React.useState(false)
	const [downloading, setDownloading] = React.useState(false)

	if (statementQ.isLoading) {
		return <p className="text-muted-foreground text-sm">Loading statement…</p>
	}
	if (statementQ.isError || !statementQ.data) {
		return <p className="text-destructive text-sm">Could not load this statement.</p>
	}

	const detail = statementQ.data
	const { account, statement, charges, payments } = detail
	const badge = statementStatusBadge(statement.status)
	const hasPendingPayment = payments.some(payment => payment.status === "submitted")
	const canPay = viewer === "client" && statementAcceptsPayment(statement) && statement.balancePhp > 0

	async function handleDownload() {
		setDownloading(true)
		try {
			await downloadStatementPdf(detail)
		} catch {
			toast.error("Could not build the statement PDF")
		} finally {
			setDownloading(false)
		}
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-1">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="text-lg font-semibold">{statement.periodLabel}</h2>
						<Badge variant={badge.variant}>{badge.label}</Badge>
					</div>
					<p className="text-muted-foreground text-sm">
						{viewer === "client" ? account.enpName : account.clientName} · issued{" "}
						{formatBillingDate(statement.issuedAt)} · due {formatBillingDate(statement.dueAt)}
					</p>
					{viewer === "enp" ? (
						<Link
							href={`/billing-accounts/${account.id}` as Route}
							className="text-primary text-sm hover:underline"
						>
							View billing account
						</Link>
					) : null}
				</div>
				<div className="flex flex-wrap gap-2">
					<Button type="button" variant="outline" onClick={handleDownload} disabled={downloading}>
						{downloading ? "Preparing…" : "Download SOA (PDF)"}
					</Button>
					{canPay ? (
						<Button type="button" onClick={() => setPayOpen(true)}>
							Submit payment
						</Button>
					) : null}
				</div>
			</div>

			{viewer === "client" && hasPendingPayment ? (
				<p className="bg-muted/50 rounded-lg p-3 text-sm">
					Your payment is waiting for {account.enpName} to confirm it.
				</p>
			) : null}

			<div className="grid grid-cols-2 gap-3 md:grid-cols-4">
				<div className="rounded-lg border p-3">
					<p className="text-muted-foreground text-xs">Charges</p>
					<p className="text-lg font-semibold tabular-nums">
						{formatBillingPhp(statement.newChargesPhp)}
					</p>
				</div>
				<div className="rounded-lg border p-3">
					<p className="text-muted-foreground text-xs">Paid</p>
					<p className="text-lg font-semibold tabular-nums">
						{formatBillingPhp(statement.paymentsPhp)}
					</p>
				</div>
				<div className="rounded-lg border p-3">
					<p className="text-muted-foreground text-xs">Balance due</p>
					<p className="text-lg font-semibold tabular-nums">
						{formatBillingPhp(statement.balancePhp)}
					</p>
				</div>
				{statement.previousBalancePhp > 0 ? (
					<div className="rounded-lg border p-3">
						<p className="text-muted-foreground text-xs">Unpaid on earlier statements</p>
						<p className="text-lg font-semibold tabular-nums">
							{formatBillingPhp(statement.previousBalancePhp)}
						</p>
					</div>
				) : null}
			</div>

			<section className="space-y-2" aria-labelledby="statement-charges-heading">
				<h3 id="statement-charges-heading" className="text-sm font-semibold">
					Charges
				</h3>
				<div className="rounded-lg border">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Date</TableHead>
								<TableHead>Description</TableHead>
								<TableHead className="text-right">Amount</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{charges.length === 0 ? (
								<TableRow>
									<TableCell colSpan={3} className="text-muted-foreground text-sm">
										No charges on this statement.
									</TableCell>
								</TableRow>
							) : (
								charges.map(charge => (
									<TableRow key={charge.id}>
										<TableCell>{formatBillingDate(charge.chargedAt)}</TableCell>
										<TableCell>
											{charge.kind === "adjustment" ? (
												<Badge variant="secondary" className="mr-2">
													Adjustment
												</Badge>
											) : null}
											{charge.description}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatBillingPhp(charge.amountPhp)}
										</TableCell>
									</TableRow>
								))
							)}
						</TableBody>
					</Table>
				</div>
			</section>

			<section className="space-y-2" aria-labelledby="statement-payments-heading">
				<h3 id="statement-payments-heading" className="text-sm font-semibold">
					Payments
				</h3>
				{payments.length === 0 ? (
					<p className="text-muted-foreground text-sm">No payments yet.</p>
				) : (
					<div className="rounded-lg border">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead>Method</TableHead>
									<TableHead className="text-right">Amount</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{payments.map(payment => {
									const paymentBadge = paymentStatusBadge(payment.status)
									return (
										<TableRow key={payment.id}>
											<TableCell>{formatBillingDate(payment.createdAt)}</TableCell>
											<TableCell>
												{CLIENT_BILLING_PAYMENT_METHOD_LABELS[payment.method]}
												{payment.referenceNo ? (
													<span className="text-muted-foreground block text-xs">
														Ref. {payment.referenceNo}
													</span>
												) : null}
											</TableCell>
											<TableCell className="text-right tabular-nums">
												{formatBillingPhp(payment.amountPhp)}
											</TableCell>
											<TableCell>
												<Badge variant={paymentBadge.variant}>{paymentBadge.label}</Badge>
												{payment.rejectReason ? (
													<span className="text-muted-foreground block text-xs">
														{payment.rejectReason}
													</span>
												) : null}
											</TableCell>
											<TableCell>
												<div className="flex justify-end gap-2">
													<ViewPaymentProofButton payment={payment} />
													{viewer === "enp" ? <ReviewPaymentButtons payment={payment} /> : null}
												</div>
											</TableCell>
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					</div>
				)}
			</section>

			{canPay ? (
				<SubmitStatementPaymentDialog detail={detail} open={payOpen} onOpenChange={setPayOpen} />
			) : null}
		</div>
	)
}
