"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { PostpaidPeriodOption } from "@repo/contracts"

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
	fetchPostpaidStatementCsv,
	fetchPostpaidStatementPdf,
	usePostpaidRealtimeSync,
	usePostpaidStatementsQuery,
	usePostpaidSummaryQuery,
	usePostpaidUsageQuery,
} from "../api/tokens.hooks"
import type { PostpaidInvoicePreview } from "../lib/export-postpaid-invoice"
import {
	formatPhpAmount,
	formatPostpaidDate,
	postpaidStatusBadge,
	postpaidUsageHref,
} from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"
import { PostpaidInvoicePreviewDialog } from "./postpaid-invoice-preview-dialog"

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

function periodSelectValue(statementId: string | null, periodKey: string | null): string {
	if (statementId) return `statement:${statementId}`
	if (periodKey) return `usage:${periodKey}`
	return CURRENT_PERIOD
}

function parsePeriodSelectValue(value: string | null): {
	statementId: string | null
	periodKey: string | null
} {
	if (!value || value === CURRENT_PERIOD) return { statementId: null, periodKey: null }
	if (value.startsWith("statement:")) {
		return { statementId: value.slice("statement:".length) || null, periodKey: null }
	}
	if (value.startsWith("usage:")) {
		return { statementId: null, periodKey: value.slice("usage:".length) || null }
	}
	// Legacy: bare statement id from older links
	return { statementId: value, periodKey: null }
}

function periodOptionLabel(period: PostpaidPeriodOption): string {
	if (period.kind === "statement") {
		return `${period.periodLabel} · ${formatPhpAmount(period.amountPhp ?? 0)}`
	}
	const free = period.freeTokens ?? 0
	return `${period.periodLabel} · free usage${free > 0 ? ` (${formatQreditsLabel(free)})` : ""}`
}

/** Every postpaid charge and free Qredit cover for the open month or a past period. */
export function PostpaidUsageBreakdown({
	initialStatementId,
	initialPeriodKey,
}: {
	initialStatementId: string | null
	initialPeriodKey?: string | null
}) {
	const router = useRouter()
	const pathname = usePathname()
	const [statementId, setStatementId] = React.useState<string | null>(initialStatementId)
	const [periodKey, setPeriodKey] = React.useState<string | null>(
		initialStatementId ? null : (initialPeriodKey ?? null)
	)
	const [loadingFormat, setLoadingFormat] = React.useState<"csv" | "pdf" | null>(null)
	const [preview, setPreview] = React.useState<PostpaidInvoicePreview | null>(null)

	const summaryQ = usePostpaidSummaryQuery()
	const statementsQ = usePostpaidStatementsQuery(true, 24)
	const usageQ = usePostpaidUsageQuery({ statementId, periodKey })
	usePostpaidRealtimeSync(summaryQ.data?.enabled === true)

	const firstPage = usageQ.data?.pages[0]
	const items = usageQ.data?.pages.flatMap(page => page.items) ?? []
	const statement = firstPage?.statement ?? null
	const statements = statementsQ.data?.items ?? []
	const periods: PostpaidPeriodOption[] =
		statementsQ.data?.periods ??
		statements.map(s => ({
			kind: "statement" as const,
			id: s.id,
			periodStart: s.periodStart,
			periodEnd: s.periodEnd,
			periodLabel: s.periodLabel,
			amountPhp: s.amountPhp,
		}))
	const selectedStatement = statementId
		? (statements.find(s => s.id === statementId) ?? statement)
		: null

	const periodLabel = statementId
		? (selectedStatement?.periodLabel ?? statement?.periodLabel ?? "Invoice")
		: periodKey
			? (periods.find(p => p.kind === "usage" && p.id === periodKey)?.periodLabel ??
				firstPage?.periodLabel ??
				"Usage")
			: `This month (unbilled)${summaryQ.data ? ` · ${summaryQ.data.currentPeriodLabel}` : ""}`

	function selectPeriod(value: string | null) {
		const next = parsePeriodSelectValue(value)
		setStatementId(next.statementId)
		setPeriodKey(next.periodKey)
		const href = next.statementId
			? postpaidUsageHref(next.statementId)
			: next.periodKey
				? postpaidUsageHref(null, next.periodKey)
				: pathname
		router.replace(href as Route, { scroll: false })
	}

	async function handleView(format: "csv" | "pdf") {
		if (!statementId) return
		setLoadingFormat(format)
		try {
			const next =
				format === "csv"
					? await fetchPostpaidStatementCsv(statementId)
					: await fetchPostpaidStatementPdf(statementId)
			setPreview(next)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not open the invoice."))
		} finally {
			setLoadingFormat(null)
		}
	}

	const freeTokens = firstPage?.freeTokens ?? 0
	const isFreeOnlyPeriod = Boolean(periodKey) && !statementId

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div className="w-full space-y-1.5 sm:max-w-xs">
					<Label>Period</Label>
					<Select
						value={periodSelectValue(statementId, periodKey)}
						onValueChange={selectPeriod}
					>
						<SelectTrigger className="w-full">
							<SelectValue>{periodLabel}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={CURRENT_PERIOD}>This month (unbilled)</SelectItem>
							{periods.map(period => (
								<SelectItem
									key={`${period.kind}:${period.id}`}
									value={`${period.kind}:${period.id}`}
								>
									{periodOptionLabel(period)}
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
								disabled={loadingFormat !== null}
								aria-label="View invoice as CSV"
								onClick={() => void handleView("csv")}
							>
								{loadingFormat === "csv" ? (
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-3.5 animate-spin"
										strokeWidth={2}
									/>
								) : (
									<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
								)}
								CSV
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={loadingFormat !== null}
								aria-label="View invoice as PDF"
								onClick={() => void handleView("pdf")}
							>
								{loadingFormat === "pdf" ? (
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-3.5 animate-spin"
										strokeWidth={2}
									/>
								) : (
									<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
								)}
								PDF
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
							{statement ? " invoice" : isFreeOnlyPeriod ? " · free usage" : " · unbilled so far"}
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
										: isFreeOnlyPeriod
											? firstPage.totalPhp
											: (summaryQ.data?.unbilledTotalPhp ?? firstPage.totalPhp)
								)}
							</span>
						</p>
					) : null}
					{freeTokens > 0 ? (
						<p className="text-muted-foreground text-xs tabular-nums">
							{formatQreditsLabel(freeTokens)} covered by free Qredits (not billed).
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
							{isFreeOnlyPeriod
								? "Free Qredit cover for this month. No postpaid invoice was issued."
								: "Billed on the 1st of next month. Free Qredit cover is listed and not billed."}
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
									{formatQreditsLabel(
										subtotal.postpaidTokens + (subtotal.coveredByBalanceTokens ?? 0)
									)}{" "}
									({subtotal.count})
									{(subtotal.coveredByBalanceTokens ?? 0) > 0
										? ` · ${formatQreditsLabel(subtotal.coveredByBalanceTokens)} free`
										: ""}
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
						<p className="text-muted-foreground text-sm">No Qredit charges in this period.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead>Charge</TableHead>
									<TableHead>Appointment</TableHead>
									<TableHead className="text-right">Postpaid</TableHead>
									<TableHead className="text-right">Amount</TableHead>
									<TableHead className="text-right">Free Qredits</TableHead>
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

			<PostpaidInvoicePreviewDialog
				preview={preview}
				periodLabel={selectedStatement?.periodLabel ?? statement?.periodLabel ?? null}
				onOpenChange={open => {
					if (!open) setPreview(null)
				}}
			/>
		</div>
	)
}
