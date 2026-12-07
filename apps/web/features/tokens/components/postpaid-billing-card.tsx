"use client"

import type { Route } from "next"
import Link from "next/link"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { PostpaidStatement, TokenPurchaseStatus } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	usePostpaidRealtimeSync,
	usePostpaidStatementsQuery,
	usePostpaidSummaryQuery,
	useStartPostpaidBankTransferMutation,
} from "../api/tokens.hooks"
import {
	formatDueDayOfMonth,
	formatPhpAmount,
	formatPostpaidDate,
	postpaidLimitUsage,
	postpaidStatusBadge,
	postpaidUsageHref,
} from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"
import { ExternalTokenPurchasePanel } from "./external-token-purchase-panel"
import { PostpaidReloadAction } from "./postpaid-reload-request"

/** Profile / firm-admin Qredits: this month's unbilled postpaid usage plus statement history. */
export function PostpaidBillingCard({
	compact = false,
	usageBasePath = "/tokens/usage",
}: {
	compact?: boolean
	/** Firm admin usage lives under `/admin/tokens/usage`. */
	usageBasePath?: "/tokens/usage" | "/admin/tokens/usage"
}) {
	const summaryQ = usePostpaidSummaryQuery()
	const summary = summaryQ.data
	const enabled = summary?.enabled === true
	const statementsQ = usePostpaidStatementsQuery(enabled, compact ? 3 : 12)
	usePostpaidRealtimeSync(enabled)

	const shellClassName = cn(
		"space-y-4 rounded-lg border p-4",
		compact && "border-border/80 bg-card shadow-sm"
	)
	const usageHref = (statementId?: string | null, periodKey?: string | null) =>
		postpaidUsageHref(statementId, periodKey, usageBasePath)

	if (summaryQ.isPending && !summary) {
		return (
			<section className={shellClassName} aria-labelledby="postpaid-billing-heading">
				<h2 id="postpaid-billing-heading" className="text-sm font-semibold">
					Postpaid
				</h2>
				<p className="text-muted-foreground text-xs">Loading postpaid…</p>
			</section>
		)
	}

	if (summaryQ.isError && !summary) {
		return (
			<section className={shellClassName} aria-labelledby="postpaid-billing-heading">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0">
						<h2 id="postpaid-billing-heading" className="text-sm font-semibold">
							Postpaid
						</h2>
						<p className="text-destructive mt-1 text-xs" role="alert">
							Could not load postpaid usage.{" "}
							<Button
								type="button"
								variant="link"
								className="h-auto p-0 text-xs"
								onClick={() => void summaryQ.refetch()}
							>
								Retry
							</Button>
						</p>
					</div>
					<Link
						href={usageHref() as Route}
						className={cn(
							buttonVariants({ size: "sm", variant: "outline" }),
							"shrink-0 self-start"
						)}
					>
						View usage
					</Link>
				</div>
			</section>
		)
	}

	if (!summary || !enabled) return null

	const statements = statementsQ.data?.items ?? []
	const open = summary.openStatement
	const limit = postpaidLimitUsage(summary)
	const isFirmBill = summary.billingScope === "firm"
	const canPay = summary.canPayOpenStatement !== false

	return (
		<section className={shellClassName} aria-labelledby="postpaid-billing-heading">
			{summary.suspended ? (
				<Alert variant="destructive">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Postpaid billing paused</AlertTitle>
					<AlertDescription>
						{isFirmBill && canPay
							? "A firm statement is past due, so firm ENP spends need Qredits in balance until it is paid."
							: isFirmBill
								? "A firm statement is past due. Your firm admin must pay it to restore postpaid billing."
								: "A statement is past due, so new spends need Qredits in your balance. Paying the open statement restores postpaid billing."}
					</AlertDescription>
				</Alert>
			) : summary.active && limit.level === "reached" ? (
				<Alert variant="destructive">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Postpaid limit reached</AlertTitle>
					<AlertDescription className="space-y-2">
						<p>Request a reload or wait until your statement is paid to start new sessions.</p>
						{canPay ? (
							<PostpaidReloadAction
								creditLimitTokens={summary.creditLimitTokens}
								pendingRequest={summary.pendingReloadRequest}
							/>
						) : (
							<p>Ask your firm admin to request a higher firm postpaid limit.</p>
						)}
					</AlertDescription>
				</Alert>
			) : summary.active && limit.level === "near" ? (
				<Alert>
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Close to your postpaid limit</AlertTitle>
					<AlertDescription className="space-y-2">
						<p>
							{formatQreditsLabel(summary.remainingTokens)} left before new sessions are blocked.
							{canPay
								? " Request a reload to keep working without interruption."
								: " Your firm admin can request a higher firm limit."}
						</p>
						{canPay ? (
							<PostpaidReloadAction
								creditLimitTokens={summary.creditLimitTokens}
								pendingRequest={summary.pendingReloadRequest}
							/>
						) : null}
					</AlertDescription>
				</Alert>
			) : summary.active && summary.pendingReloadRequest && canPay ? (
				<Alert>
					<AlertDescription>
						<PostpaidReloadAction
							creditLimitTokens={summary.creditLimitTokens}
							pendingRequest={summary.pendingReloadRequest}
						/>
					</AlertDescription>
				</Alert>
			) : null}

			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="min-w-0">
					<div className="flex items-center gap-2">
						<h2 id="postpaid-billing-heading" className="text-sm font-semibold">
							{isFirmBill ? "Firm postpaid" : "Postpaid"}
						</h2>
						<Badge variant={summary.active ? "default" : "destructive"}>
							{summary.active ? "Active" : "Paused"}
						</Badge>
						{isFirmBill && !canPay ? (
							<Badge variant="outline">Billed to your firm</Badge>
						) : null}
					</div>
					<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
						{isFirmBill && canPay
							? "Firm ENP spends beyond balance are billed to you on the 1st of each month. Invoices are due on the "
							: isFirmBill
								? "Your firm-workspace usage is billed to your firm admin on the 1st of each month. Invoices are due on the "
								: "Spends beyond your balance are billed on the 1st of each month. Invoices are due on the "}
						{formatDueDayOfMonth(summary.dueDayOfMonth)} of each month.
					</p>
				</div>
				<Link
					href={usageHref() as Route}
					className={cn(buttonVariants({ size: "sm", variant: "outline" }), "shrink-0 self-start")}
				>
					View usage
				</Link>
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<div className="bg-muted/40 rounded-md p-3">
					<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
						Unbilled · {summary.currentPeriodLabel}
					</p>
					<p className="font-poppins mt-1 text-xl font-bold tabular-nums">
						{formatQreditsLabel(summary.unbilledTokens)}
					</p>
					<p className="text-muted-foreground text-xs tabular-nums">
						{formatPhpAmount(summary.unbilledTotalPhp)}
					</p>
					{summary.unbilledVatPhp > 0 ? (
						<p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
							{formatPhpAmount(summary.unbilledPhp)} + {formatPhpAmount(summary.unbilledVatPhp)} VAT
						</p>
					) : null}
				</div>
				{open ? (
					<div className="bg-muted/40 rounded-md p-3">
						<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
							Open statement · {open.periodLabel}
						</p>
						<p className="font-poppins mt-1 text-xl font-bold tabular-nums">
							{formatPhpAmount(
								open.amountRemainingPhp > 0 && open.amountRemainingPhp < open.amountPhp
									? open.amountRemainingPhp
									: open.amountPhp
							)}
						</p>
						{open.vatPhp > 0 &&
						!(open.amountPaidPhp > 0 && open.amountRemainingPhp < open.amountPhp) ? (
							<p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
								{formatPhpAmount(open.subtotalPhp)} + {formatPhpAmount(open.vatPhp)} VAT
							</p>
						) : null}
						<p className="text-muted-foreground text-xs">
							{postpaidStatusBadge(open.status).label}
							{open.dueAt ? ` · due ${formatPostpaidDate(open.dueAt)}` : ""}
						</p>
						{open.amountPaidPhp > 0 && open.amountRemainingPhp > 0 ? (
							<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
								{formatPhpAmount(open.amountPaidPhp)} of {formatPhpAmount(open.amountPhp)} paid —{" "}
								{formatPhpAmount(open.amountRemainingPhp)} still due.
							</p>
						) : null}
						{open.priorPeriodCarryover ? (
							<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
								Includes {formatPhpAmount(open.priorPeriodCarryover.amountPhp)} carried from a
								prior statement
								{open.priorPeriodCarryover.period
									? ` (${open.priorPeriodCarryover.period})`
									: ""}
								.
							</p>
						) : null}
					</div>
				) : null}
			</div>

			{open && canPay ? (
				<PostpaidStatementPayment
					statement={open}
					statementPaymentsEnabled={summary.statementPaymentsEnabled === true}
				/>
			) : open && !canPay ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					This statement is billed to your firm admin. You can still view your usage below.
				</p>
			) : null}

			<div className="space-y-1.5">
				<div className="flex items-baseline justify-between gap-2 text-xs">
					<span className="text-muted-foreground font-medium">Postpaid limit</span>
					<span className="tabular-nums">
						{formatQreditsLabel(summary.outstandingTokens)} of{" "}
						{formatQreditsLabel(summary.creditLimitTokens)} used
					</span>
				</div>
				<Progress
					value={limit.percent}
					aria-label="Postpaid limit used"
					className={cn(
						limit.level === "reached" && "[&_[data-slot=progress-indicator]]:bg-destructive",
						limit.level === "near" && "[&_[data-slot=progress-indicator]]:bg-amber-500"
					)}
				/>
				<p className="text-muted-foreground text-xs">
					Includes this month&apos;s usage and unpaid statements.{" "}
					{formatQreditsLabel(summary.remainingTokens)} left.
				</p>
			</div>

			{statements.length > 0 ? (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Period</TableHead>
							<TableHead className="text-right">Amount</TableHead>
							<TableHead>Status</TableHead>
							{compact ? null : <TableHead>Invoice</TableHead>}
						</TableRow>
					</TableHeader>
					<TableBody>
						{statements.map(statement => {
							const badge = postpaidStatusBadge(statement.status)
							return (
								<TableRow key={statement.id}>
									<TableCell>
										<Link
											href={usageHref(statement.id) as Route}
											className="font-medium underline-offset-4 hover:underline"
										>
											{statement.periodLabel}
										</Link>
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{formatPhpAmount(statement.amountPhp)}
									</TableCell>
									<TableCell>
										<Badge variant={badge.variant}>{badge.label}</Badge>
									</TableCell>
									{compact ? null : (
										<TableCell>
											<Link
												href={usageHref(statement.id) as Route}
												className="text-muted-foreground font-mono text-xs underline-offset-4 hover:underline"
											>
												{statement.billerooInvoiceReference ?? "View invoice"}
											</Link>
										</TableCell>
									)}
								</TableRow>
							)
						})}
					</TableBody>
				</Table>
			) : null}
		</section>
	)
}

function statementTransferStatus(statement: PostpaidStatement): TokenPurchaseStatus | null {
	if (!statement.paymentIntentId || !statement.externalPayment) return null
	const proof = statement.externalPayment.proofStatus
	const duePhp =
		statement.amountRemainingPhp > 0 ? statement.amountRemainingPhp : statement.amountPhp
	return {
		paymentIntentId: statement.paymentIntentId,
		status: proof === "confirmed" ? "succeeded" : proof === "submitted" ? "processing" : "pending",
		paid: proof === "confirmed",
		amountPhp: duePhp,
		tokensToCredit: statement.usageTokens,
		checkoutUrl: null,
		selectedPaymentBrand: "Bank transfer to Quanby",
		externalPayment: statement.externalPayment,
	}
}

function PostpaidStatementPayment({
	statement,
	statementPaymentsEnabled,
}: {
	statement: PostpaidStatement
	statementPaymentsEnabled: boolean
}) {
	const start = useStartPostpaidBankTransferMutation()
	const payable = statement.status === "issued" || statement.status === "overdue"
	if (!payable) return null

	const remainingPhp =
		statement.amountRemainingPhp > 0 ? statement.amountRemainingPhp : statement.amountPhp
	const partialPaid = statement.amountPaidPhp > 0 && remainingPhp > 0

	// When in-app payment is off, never show bank details or the proof panel —
	// ENPs settle via the separately sent billing statement.
	if (!statementPaymentsEnabled) {
		return (
			<p className="text-muted-foreground text-xs leading-relaxed">
				Pay this statement using the billing statement sent separately. You can still view your
				usage here.
			</p>
		)
	}

	const transfer = statementTransferStatus(statement)
	if (transfer) {
		return (
			<div className="space-y-2">
				{partialPaid ? (
					<p className="text-muted-foreground text-xs leading-relaxed">
						{formatPhpAmount(statement.amountPaidPhp)} of {formatPhpAmount(statement.amountPhp)}{" "}
						paid — transfer the remaining {formatPhpAmount(remainingPhp)} to Quanby.
					</p>
				) : null}
				<ExternalTokenPurchasePanel
					variant="statement"
					status={transfer}
					onCancelled={() => undefined}
					onBuyMore={() => undefined}
					onDone={() => undefined}
				/>
			</div>
		)
	}

	return (
		<div className="space-y-2">
			{partialPaid ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					{formatPhpAmount(statement.amountPaidPhp)} of {formatPhpAmount(statement.amountPhp)} paid
					— {formatPhpAmount(remainingPhp)} still due. Pay the remainder by bank transfer to Quanby.
				</p>
			) : (
				<p className="text-muted-foreground text-xs leading-relaxed">
					Pay this statement by bank transfer to Quanby.
				</p>
			)}
			<Button
				type="button"
				size="sm"
				variant="outline"
				disabled={start.isPending}
				onClick={() => {
					start.mutate(statement.id, {
						onError: err =>
							toast.error(getOrpcMutationErrorMessage(err, "Could not start the bank transfer")),
					})
				}}
			>
				{start.isPending
					? "Starting…"
					: partialPaid
						? `Pay remaining ${formatPhpAmount(remainingPhp)}`
						: "Pay by bank transfer"}
			</Button>
		</div>
	)
}
