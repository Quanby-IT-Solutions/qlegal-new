"use client"

import type { Route } from "next"
import Link from "next/link"
import { Alert02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { Progress } from "@/core/components/ui/progress"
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
	usePostpaidRealtimeSync,
	usePostpaidStatementsQuery,
	usePostpaidSummaryQuery,
} from "../api/tokens.hooks"
import {
	formatPhpAmount,
	formatPostpaidDate,
	postpaidLimitUsage,
	postpaidStatusBadge,
	postpaidUsageHref,
} from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"
import { PostpaidReloadAction } from "./postpaid-reload-request"

/** Profile Qredits: this month's unbilled postpaid usage plus the statement history. */
export function PostpaidBillingCard({ compact = false }: { compact?: boolean }) {
	const summaryQ = usePostpaidSummaryQuery()
	const summary = summaryQ.data
	const enabled = summary?.enabled === true
	const statementsQ = usePostpaidStatementsQuery(enabled, compact ? 3 : 12)
	usePostpaidRealtimeSync(enabled)

	if (!summary || !enabled) return null

	const statements = statementsQ.data?.items ?? []
	const open = summary.openStatement
	const limit = postpaidLimitUsage(summary)

	return (
		<section
			className={cn(
				"space-y-4 rounded-lg border p-4",
				compact && "border-border/80 bg-card shadow-sm"
			)}
			aria-labelledby="postpaid-billing-heading"
		>
			{summary.suspended ? (
				<Alert variant="destructive">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Postpaid billing paused</AlertTitle>
					<AlertDescription>
						A statement is past due, so new spends need Qredits in your balance. Paying the Billeroo
						invoice restores postpaid billing automatically.
					</AlertDescription>
				</Alert>
			) : summary.active && limit.level === "reached" ? (
				<Alert variant="destructive">
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Postpaid limit reached</AlertTitle>
					<AlertDescription className="space-y-2">
						<p>Request a reload or wait until your statement is paid to start new sessions.</p>
						<PostpaidReloadAction
							creditLimitTokens={summary.creditLimitTokens}
							pendingRequest={summary.pendingReloadRequest}
						/>
					</AlertDescription>
				</Alert>
			) : summary.active && limit.level === "near" ? (
				<Alert>
					<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
					<AlertTitle>Close to your postpaid limit</AlertTitle>
					<AlertDescription className="space-y-2">
						<p>
							{formatQreditsLabel(summary.remainingTokens)} left before new sessions are blocked.
							Request a reload to keep working without interruption.
						</p>
						<PostpaidReloadAction
							creditLimitTokens={summary.creditLimitTokens}
							pendingRequest={summary.pendingReloadRequest}
						/>
					</AlertDescription>
				</Alert>
			) : summary.active && summary.pendingReloadRequest ? (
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
							Postpaid
						</h2>
						<Badge variant={summary.active ? "default" : "destructive"}>
							{summary.active ? "Active" : "Paused"}
						</Badge>
					</div>
					<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
						Spends beyond your balance are billed on the 1st of each month. Invoices are due{" "}
						{summary.graceDays} days after they&apos;re sent.
					</p>
				</div>
				<Link
					href={postpaidUsageHref() as Route}
					className={cn(buttonVariants({ size: "sm", variant: "outline" }), "shrink-0 self-start")}
				>
					View usage
				</Link>
			</div>

			<div className="grid gap-3 sm:grid-cols-2">
				<div className="bg-muted/40 rounded-md p-3">
					<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
						Unbilled · {summary.currentPeriodLabel}
					</p>
					<p className="font-poppins mt-1 text-xl font-bold tabular-nums">
						{formatQreditsLabel(summary.unbilledTokens)}
					</p>
					<p className="text-muted-foreground text-xs tabular-nums">
						{formatPhpAmount(summary.unbilledPhp)}
					</p>
				</div>
				{open ? (
					<div className="bg-muted/40 rounded-md p-3">
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							Open statement · {open.periodLabel}
						</p>
						<p className="font-poppins mt-1 text-xl font-bold tabular-nums">
							{formatPhpAmount(open.amountPhp)}
						</p>
						<p className="text-muted-foreground text-xs">
							{postpaidStatusBadge(open.status).label}
							{open.dueAt ? ` · due ${formatPostpaidDate(open.dueAt)}` : ""}
						</p>
					</div>
				) : null}
			</div>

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
											href={postpaidUsageHref(statement.id) as Route}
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
										<TableCell className="text-muted-foreground font-mono text-xs">
											{statement.billerooInvoiceReference ?? "—"}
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
