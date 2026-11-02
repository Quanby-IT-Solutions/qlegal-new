"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	downloadPostpaidStatementCsv,
	downloadPostpaidStatementPdf,
	usePostpaidRealtimeSync,
	usePostpaidStatementsQuery,
	usePostpaidSummaryQuery,
	usePostpaidUsageQuery,
} from "../api/tokens.hooks"
import {
	formatPhpAmount,
	formatPostpaidDate,
	postpaidStatusBadge,
	postpaidUsageHref,
} from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"

const CURRENT_PERIOD = "current"

function formatDateTime(iso: string): string {
	return new Date(iso).toLocaleString("en-PH", {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone: "Asia/Manila",
	})
}

/** Every postpaid charge for the open month or a past statement, with invoice CSV/PDF export. */
export function PostpaidUsageBreakdown({
	initialStatementId,
}: {
	initialStatementId: string | null
}) {
	const router = useRouter()
	const pathname = usePathname()
	const [statementId, setStatementId] = React.useState<string | null>(initialStatementId)
	const [downloading, setDownloading] = React.useState<"csv" | "pdf" | null>(null)

	const summaryQ = usePostpaidSummaryQuery()
	const statementsQ = usePostpaidStatementsQuery(true, 24)
	const usageQ = usePostpaidUsageQuery(statementId)
	usePostpaidRealtimeSync(summaryQ.data?.enabled === true)

	const firstPage = usageQ.data?.pages[0]
	const items = usageQ.data?.pages.flatMap(page => page.items) ?? []
	const statement = firstPage?.statement ?? null
	const statements = statementsQ.data?.items ?? []
	const selectedStatement = statementId
		? (statements.find(s => s.id === statementId) ?? statement)
		: null

	const periodLabel = statementId
		? (selectedStatement?.periodLabel ?? statement?.periodLabel ?? "Invoice")
		: `This month (unbilled)${summaryQ.data ? ` · ${summaryQ.data.currentPeriodLabel}` : ""}`

	function selectPeriod(value: string | null) {
		const next = !value || value === CURRENT_PERIOD ? null : value
		setStatementId(next)
		router.replace((next ? postpaidUsageHref(next) : pathname) as Route, { scroll: false })
	}

	async function handleDownload(format: "csv" | "pdf") {
		if (!statementId) return
		setDownloading(format)
		try {
			if (format === "csv") await downloadPostpaidStatementCsv(statementId)
			else await downloadPostpaidStatementPdf(statementId)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not download the invoice."))
		} finally {
			setDownloading(null)
		}
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div className="w-full space-y-1.5 sm:max-w-xs">
					<Label>Period</Label>
					<Select value={statementId ?? CURRENT_PERIOD} onValueChange={selectPeriod}>
						<SelectTrigger className="w-full">
							<SelectValue>{periodLabel}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={CURRENT_PERIOD}>This month (unbilled)</SelectItem>
							{statements.map(s => (
								<SelectItem key={s.id} value={s.id}>
									{s.periodLabel} · {formatPhpAmount(s.amountPhp)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="flex flex-wrap gap-2">
					<Link
						href={"/profile?focus=tokens" as Route}
						className="text-muted-foreground self-center text-sm underline-offset-4 hover:underline"
					>
						Back to Qredits
					</Link>
					{statementId ? (
						<>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={downloading !== null}
								aria-label="Download invoice as CSV"
								onClick={() => void handleDownload("csv")}
							>
								{downloading === "csv" ? "Preparing…" : "Download CSV"}
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={downloading !== null}
								aria-label="Download invoice as PDF"
								onClick={() => void handleDownload("pdf")}
							>
								{downloading === "pdf" ? "Preparing…" : "Download PDF"}
							</Button>
						</>
					) : null}
				</div>
			</div>

			{summaryQ.data?.suspended ? (
				<p className="text-destructive text-sm" role="alert">
					Postpaid billing is paused because a statement is overdue. New spends need Qredits in your
					balance until it&apos;s paid.
				</p>
			) : null}

			<Card>
				<CardHeader className="space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<CardTitle className="text-base">
							{firstPage?.periodLabel ?? "Usage"}
							{statement ? " invoice" : " · unbilled so far"}
						</CardTitle>
						{statement ? (
							<Badge variant={postpaidStatusBadge(statement.status).variant}>
								{postpaidStatusBadge(statement.status).label}
							</Badge>
						) : null}
					</div>
					{firstPage ? (
						<p className="font-poppins text-2xl font-bold tabular-nums">
							{formatQreditsLabel(firstPage.totalTokens)}{" "}
							<span className="text-muted-foreground text-base font-medium">
								·{" "}
								{formatPhpAmount(
									statement
										? statement.amountPhp
										: (summaryQ.data?.unbilledTotalPhp ?? firstPage.totalPhp)
								)}
							</span>
						</p>
					) : null}
					{statement ? (
						<div className="text-muted-foreground space-y-1 text-xs">
							<p>
								Invoice{" "}
								<span className="font-mono">
									{statement.billerooInvoiceReference ?? statement.id}
								</span>
								{" · "}
								issued {formatPostpaidDate(statement.issuedAt)}
								{statement.dueAt ? ` · due ${formatPostpaidDate(statement.dueAt)}` : ""}
								{statement.paidAt ? ` · paid ${formatPostpaidDate(statement.paidAt)}` : ""}
							</p>
							{statement.vatPhp > 0 ? (
								<p className="tabular-nums">
									{formatPhpAmount(statement.subtotalPhp)} + {formatPhpAmount(statement.vatPhp)}{" "}
									VAT = {formatPhpAmount(statement.amountPhp)}
									{statement.amountPaidPhp > 0
										? ` · ${formatPhpAmount(statement.amountPaidPhp)} paid`
										: ""}
									{statement.amountRemainingPhp > 0 &&
									statement.status !== "settled" &&
									statement.status !== "void"
										? ` · ${formatPhpAmount(statement.amountRemainingPhp)} remaining`
										: ""}
								</p>
							) : null}
						</div>
					) : (
						<p className="text-muted-foreground text-xs">
							Billed on the 1st of next month. Charges your balance covered aren&apos;t listed.
						</p>
					)}
					{firstPage && firstPage.subtotals.length > 0 ? (
						<ul className="flex flex-wrap gap-2 pt-1" aria-label="Subtotals by charge">
							{firstPage.subtotals.map(subtotal => (
								<li
									key={subtotal.entryType}
									className="bg-muted/60 rounded-full px-3 py-1 text-xs tabular-nums"
								>
									<span className="font-medium">{subtotal.chargeLabel}</span> ·{" "}
									{formatQreditsLabel(subtotal.postpaidTokens)} ({subtotal.count})
								</li>
							))}
						</ul>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{usageQ.isPending ? (
						<div className="space-y-2">
							<Skeleton className="h-8 w-full" />
							<Skeleton className="h-8 w-full" />
							<Skeleton className="h-8 w-full" />
						</div>
					) : usageQ.isError ? (
						<p className="text-destructive text-sm" role="alert">
							{getOrpcMutationErrorMessage(usageQ.error, "Could not load usage.")}
						</p>
					) : items.length === 0 ? (
						<p className="text-muted-foreground text-sm">No postpaid charges in this period.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead>Charge</TableHead>
									<TableHead>Appointment</TableHead>
									<TableHead className="text-right">Postpaid</TableHead>
									<TableHead className="text-right">Amount</TableHead>
									<TableHead className="text-right">Balance covered</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(item => (
									<TableRow key={item.id}>
										<TableCell className="whitespace-nowrap tabular-nums">
											{formatDateTime(item.createdAt)}
										</TableCell>
										<TableCell>{item.chargeLabel}</TableCell>
										<TableCell className="max-w-56">
											{item.appointmentId ? (
												<Link
													href={`/appointments/${item.appointmentId}` as Route}
													className="block truncate underline-offset-4 hover:underline"
												>
													{item.appointmentTitle ?? "Appointment"}
												</Link>
											) : (
												<span className="text-muted-foreground">—</span>
											)}
											{item.clientName ? (
												<span className="text-muted-foreground block truncate text-xs">
													{item.clientName}
												</span>
											) : null}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatQreditsLabel(item.postpaidTokens)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatPhpAmount(item.postpaidPhp)}
										</TableCell>
										<TableCell className="text-muted-foreground text-right tabular-nums">
											{item.coveredByBalanceTokens > 0
												? formatQreditsLabel(item.coveredByBalanceTokens)
												: "—"}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}

					{usageQ.hasNextPage ? (
						<div className="flex justify-center">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={usageQ.isFetchingNextPage}
								onClick={() => void usageQ.fetchNextPage()}
							>
								{usageQ.isFetchingNextPage ? "Loading…" : "Load more"}
							</Button>
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}
