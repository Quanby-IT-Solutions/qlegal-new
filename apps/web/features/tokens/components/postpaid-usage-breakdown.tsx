"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { PostpaidPeriodOption, PostpaidUsageItem } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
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
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	fetchAdminEnpPostpaidStatementCsv,
	fetchAdminEnpPostpaidStatementPdf,
	fetchPostpaidStatementCsv,
	fetchPostpaidStatementPdf,
	useAdminEnpPostpaidPeriodsQuery,
	useAdminEnpPostpaidUsageQuery,
	useCancelPostpaidWaiveRequestMutation,
	useCreatePostpaidWaiveRequestMutation,
	usePostpaidRealtimeSync,
	usePostpaidStatementsQuery,
	usePostpaidSummaryQuery,
	usePostpaidUsageQuery,
} from "../api/tokens.hooks"
import {
	downloadPostpaidInvoiceCsvFile,
	type PostpaidInvoicePreview,
} from "../lib/export-postpaid-invoice"
import { QUOTE_PAYMENT_PROOF_ACCEPT } from "@/features/appointments/lib/upload-quote-payment-proof"

import {
	formatPhpAmount,
	formatPostpaidDate,
	postpaidStatusBadge,
	postpaidUsageHref,
} from "../lib/postpaid-display"
import { formatQreditsLabel } from "../lib/token-display"
import { uploadPostpaidWaiveRefundProof } from "../lib/upload-postpaid-waive-refund-proof"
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

function periodSelectValue(
	statementId: string | null,
	periodKey: string | null,
	billingScope: "personal" | "firm" | null
): string {
	if (statementId) return `statement:${statementId}`
	if (periodKey) {
		return billingScope === "firm" ? `usage:firm:${periodKey}` : `usage:${periodKey}`
	}
	return CURRENT_PERIOD
}

function parsePeriodSelectValue(value: string | null): {
	statementId: string | null
	periodKey: string | null
	billingScope: "personal" | "firm"
} {
	if (!value || value === CURRENT_PERIOD) {
		return { statementId: null, periodKey: null, billingScope: "personal" }
	}
	if (value.startsWith("statement:")) {
		return {
			statementId: value.slice("statement:".length) || null,
			periodKey: null,
			billingScope: "personal",
		}
	}
	if (value.startsWith("usage:firm:")) {
		return {
			statementId: null,
			periodKey: value.slice("usage:firm:".length) || null,
			billingScope: "firm",
		}
	}
	if (value.startsWith("usage:")) {
		return {
			statementId: null,
			periodKey: value.slice("usage:".length) || null,
			billingScope: "personal",
		}
	}
	// Legacy: bare statement id from older links
	return { statementId: value, periodKey: null, billingScope: "personal" }
}

function periodOptionValue(period: PostpaidPeriodOption): string {
	if (period.kind === "statement") return `statement:${period.id}`
	return period.billingScope === "firm" ? `usage:firm:${period.id}` : `usage:${period.id}`
}

function periodOptionLabel(period: PostpaidPeriodOption): string {
	const firmTag = period.billingScope === "firm" ? " · firm" : ""
	if (period.kind === "statement") {
		return `${period.periodLabel}${firmTag} · ${formatPhpAmount(period.amountPhp ?? 0)}`
	}
	const free = period.freeTokens ?? 0
	return `${period.periodLabel}${firmTag} · free usage${free > 0 ? ` (${formatQreditsLabel(free)})` : ""}`
}

function waiveStatusBadge(status: PostpaidUsageItem["waiveStatus"]) {
	if (status === "pending") return { label: "Waive pending", variant: "secondary" as const }
	if (status === "approved") return { label: "Waived", variant: "outline" as const }
	if (status === "rejected") return { label: "Waive rejected", variant: "destructive" as const }
	return null
}

/** Every postpaid charge and free Qredit cover for the open month or a past period. */
export function PostpaidUsageBreakdown({
	initialStatementId,
	initialPeriodKey,
	mode = "self",
	enpUserId = null,
}: {
	initialStatementId: string | null
	initialPeriodKey?: string | null
	/** `admin` = Accounting/Admin read-only view for another ENP. */
	mode?: "self" | "admin"
	/** Required when `mode="admin"`. */
	enpUserId?: string | null
}) {
	const isAdmin = mode === "admin"
	const adminUserId = isAdmin ? (enpUserId?.trim() || null) : null
	const router = useRouter()
	const pathname = usePathname()
	const [statementId, setStatementId] = React.useState<string | null>(initialStatementId)
	const [periodKey, setPeriodKey] = React.useState<string | null>(
		initialStatementId ? null : (initialPeriodKey ?? null)
	)
	const [billingScope, setBillingScope] = React.useState<"personal" | "firm">("personal")
	const [loadingFormat, setLoadingFormat] = React.useState<"csv" | "pdf" | null>(null)
	const [preview, setPreview] = React.useState<PostpaidInvoicePreview | null>(null)
	const [waiveItem, setWaiveItem] = React.useState<PostpaidUsageItem | null>(null)
	const [pageIndex, setPageIndex] = React.useState(0)

	const summaryQ = usePostpaidSummaryQuery(!isAdmin)
	const selfStatementsQ = usePostpaidStatementsQuery(!isAdmin, 24)
	const adminPeriodsQ = useAdminEnpPostpaidPeriodsQuery(adminUserId, 24)
	const statementsQ = isAdmin ? adminPeriodsQ : selfStatementsQ
	const selfUsageQ = usePostpaidUsageQuery({ statementId, periodKey }, 10, !isAdmin)
	const adminUsageQ = useAdminEnpPostpaidUsageQuery(
		adminUserId,
		{ statementId, periodKey, billingScope },
		10
	)
	const usageQ = isAdmin ? adminUsageQ : selfUsageQ
	usePostpaidRealtimeSync(!isAdmin && summaryQ.data?.enabled === true)
	const cancelWaiveM = useCancelPostpaidWaiveRequestMutation()

	const firstPage = usageQ.data?.pages[0]
	const loadedPages = usageQ.data?.pages ?? []
	const items = loadedPages[pageIndex]?.items ?? []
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
			billingScope: s.billingScope === "firm" ? ("firm" as const) : ("personal" as const),
		}))
	const selectedStatement = statementId
		? (statements.find(s => s.id === statementId) ?? statement)
		: null
	const selectedPeriod = statementId
		? periods.find(p => p.kind === "statement" && p.id === statementId)
		: periodKey
			? periods.find(
					p =>
						p.kind === "usage" &&
						p.id === periodKey &&
						(p.billingScope ?? "personal") === billingScope
				)
			: null
	const effectiveBillingScope =
		selectedStatement?.billingScope === "firm" || selectedPeriod?.billingScope === "firm"
			? "firm"
			: billingScope

	const periodLabel = statementId
		? `${selectedStatement?.periodLabel ?? statement?.periodLabel ?? "Invoice"}${
				effectiveBillingScope === "firm" ? " · firm" : ""
			}`
		: periodKey
			? `${
					selectedPeriod?.periodLabel ??
					periods.find(p => p.kind === "usage" && p.id === periodKey)?.periodLabel ??
					firstPage?.periodLabel ??
					"Usage"
				}${effectiveBillingScope === "firm" ? " · firm" : ""}`
			: `This month (unbilled)${!isAdmin && summaryQ.data ? ` · ${summaryQ.data.currentPeriodLabel}` : firstPage?.periodLabel ? ` · ${firstPage.periodLabel}` : ""}`

	React.useEffect(() => {
		setPageIndex(0)
	}, [statementId, periodKey, billingScope, adminUserId])

	function selectPeriod(value: string | null) {
		const next = parsePeriodSelectValue(value)
		setStatementId(next.statementId)
		setPeriodKey(next.periodKey)
		setBillingScope(next.billingScope)
		if (isAdmin) return
		const href = next.statementId
			? postpaidUsageHref(next.statementId)
			: next.periodKey
				? postpaidUsageHref(null, next.periodKey)
				: pathname
		router.replace(href as Route, { scroll: false })
	}

	async function handleDownloadCsv() {
		if (!statementId) return
		setLoadingFormat("csv")
		try {
			const next =
				isAdmin && adminUserId
					? await fetchAdminEnpPostpaidStatementCsv(adminUserId, statementId)
					: await fetchPostpaidStatementCsv(statementId)
			if (next.format !== "csv") return
			downloadPostpaidInvoiceCsvFile(next.filename, next.csv)
			toast.success("CSV downloaded")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not download the CSV invoice."))
		} finally {
			setLoadingFormat(null)
		}
	}

	async function handlePreviewPdf() {
		if (!statementId) return
		setLoadingFormat("pdf")
		try {
			setPreview(
				isAdmin && adminUserId
					? await fetchAdminEnpPostpaidStatementPdf(adminUserId, statementId)
					: await fetchPostpaidStatementPdf(statementId)
			)
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not open the PDF invoice."))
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
						value={periodSelectValue(statementId, periodKey, billingScope)}
						onValueChange={selectPeriod}
					>
						<SelectTrigger className="w-full">
							<SelectValue>{periodLabel}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={CURRENT_PERIOD}>This month (unbilled)</SelectItem>
							{periods.map(period => (
								<SelectItem
									key={`${period.kind}:${period.billingScope ?? "personal"}:${period.id}`}
									value={periodOptionValue(period)}
								>
									{periodOptionLabel(period)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<div className="flex flex-wrap gap-2">
					{!isAdmin ? (
						<Link
							href={"/profile?focus=tokens" as Route}
							className="text-muted-foreground self-center text-sm underline-offset-4 hover:underline"
						>
							Back to Qredits
						</Link>
					) : null}
					{statementId ? (
						<>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={loadingFormat !== null}
								aria-label="Download invoice CSV"
								onClick={() => void handleDownloadCsv()}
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
								onClick={() => void handlePreviewPdf()}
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

			{!isAdmin && summaryQ.data?.suspended ? (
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
							{statement?.billingScope === "firm" ? " · firm" : ""}
						</CardTitle>
						{statement?.billingScope === "firm" ? (
							<Badge variant="outline">Firm bill</Badge>
						) : null}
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
											: (isAdmin
													? firstPage.totalPhp
													: (summaryQ.data?.unbilledTotalPhp ?? firstPage.totalPhp))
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
							{statement.vatPhp > 0 || (statement.priorPeriodCarryover?.amountPhp ?? 0) > 0 ? (
								<p className="tabular-nums">
									{formatPhpAmount(statement.subtotalPhp)}
									{statement.vatPhp > 0
										? ` + ${formatPhpAmount(statement.vatPhp)} VAT`
										: ""}
									{(statement.priorPeriodCarryover?.amountPhp ?? 0) > 0
										? ` + ${formatPhpAmount(statement.priorPeriodCarryover!.amountPhp)} prior-period remainder`
										: ""}{" "}
									= {formatPhpAmount(statement.amountPhp)}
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
							{statement.priorPeriodCarryover ? (
								<p className="border-border/60 bg-muted/40 rounded-md border px-2.5 py-2 text-xs leading-relaxed text-foreground">
									<span className="font-medium">
										{formatPhpAmount(statement.priorPeriodCarryover.amountPhp)} carried from a
										prior statement
										{statement.priorPeriodCarryover.period
											? ` (${statement.priorPeriodCarryover.period})`
											: ""}
										.
									</span>{" "}
									{statement.priorPeriodCarryover.note ??
										"Unpaid remainder from an earlier monthly bill."}
									{statement.priorPeriodCarryover.bankReferenceNo ? (
										<>
											{" "}
											Bank ref{" "}
											<span className="font-mono">
												{statement.priorPeriodCarryover.bankReferenceNo}
											</span>
											.
										</>
									) : null}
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
					) : items.length === 0 && !statement?.priorPeriodCarryover ? (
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
									{!isAdmin ? <TableHead className="text-right">Actions</TableHead> : null}
								</TableRow>
							</TableHeader>
							<TableBody>
								{statement?.priorPeriodCarryover ? (
									<TableRow className="bg-muted/30">
										<TableCell className="text-muted-foreground whitespace-nowrap text-xs">
											Prior period
										</TableCell>
										<TableCell>
											<div className="space-y-0.5">
												<div className="flex flex-wrap items-center gap-1.5">
													<span className="font-medium">Prior-period remainder</span>
													<Badge variant="secondary">Carryover</Badge>
												</div>
												<p className="text-muted-foreground max-w-md text-xs leading-relaxed">
													{statement.priorPeriodCarryover.note ??
														"Unpaid remainder from an earlier monthly bill."}
													{statement.priorPeriodCarryover.period
														? ` · ${statement.priorPeriodCarryover.period}`
														: ""}
													{statement.priorPeriodCarryover.bankReferenceNo
														? ` · ${statement.priorPeriodCarryover.bankReferenceNo}`
														: ""}
												</p>
											</div>
										</TableCell>
										<TableCell className="text-muted-foreground text-xs">—</TableCell>
										<TableCell className="text-muted-foreground text-right text-xs">—</TableCell>
										<TableCell className="text-right font-medium tabular-nums">
											{formatPhpAmount(statement.priorPeriodCarryover.amountPhp)}
										</TableCell>
										<TableCell className="text-muted-foreground text-right text-xs">—</TableCell>
										{!isAdmin ? <TableCell /> : null}
									</TableRow>
								) : null}
								{items.map(item => {
									const waiveBadge = waiveStatusBadge(item.waiveStatus ?? null)
									return (
										<TableRow key={item.id}>
											<TableCell className="whitespace-nowrap tabular-nums">
												{formatDateTime(item.createdAt)}
											</TableCell>
											<TableCell>
												<div className="flex flex-wrap items-center gap-1.5">
													<span>{item.chargeLabel}</span>
													{waiveBadge ? (
														<Badge variant={waiveBadge.variant}>{waiveBadge.label}</Badge>
													) : null}
												</div>
											</TableCell>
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
											{!isAdmin ? (
												<TableCell className="text-right">
													{item.canRequestWaive ? (
														<Button
															type="button"
															size="sm"
															variant="outline"
															onClick={() => setWaiveItem(item)}
														>
															Request waive
														</Button>
													) : item.waiveStatus === "pending" && item.waiveRequestId ? (
														<Button
															type="button"
															size="sm"
															variant="ghost"
															disabled={cancelWaiveM.isPending}
															onClick={() =>
																cancelWaiveM.mutate(item.waiveRequestId!, {
																	onSuccess: () => toast.success("Waive request cancelled"),
																	onError: err =>
																		toast.error(getOrpcMutationErrorMessage(err)),
																})
															}
														>
															{cancelWaiveM.isPending ? "Cancelling…" : "Cancel request"}
														</Button>
													) : (
														<span className="text-muted-foreground text-xs">—</span>
													)}
												</TableCell>
											) : null}
										</TableRow>
									)
								})}
							</TableBody>
						</Table>
					)}

					{loadedPages.length > 0 && (usageQ.hasNextPage || loadedPages.length > 1) ? (
						<div className="flex items-center justify-center gap-3">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={pageIndex <= 0 || usageQ.isFetchingNextPage}
								onClick={() => setPageIndex(prev => Math.max(0, prev - 1))}
							>
								Previous
							</Button>
							<span className="text-muted-foreground text-xs tabular-nums">
								Page {pageIndex + 1}
							</span>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={
									usageQ.isFetchingNextPage ||
									(pageIndex >= loadedPages.length - 1 && !usageQ.hasNextPage)
								}
								onClick={() => {
									if (pageIndex < loadedPages.length - 1) {
										setPageIndex(prev => prev + 1)
										return
									}
									if (!usageQ.hasNextPage) return
									void usageQ.fetchNextPage().then(result => {
										if (result.data && result.data.pages.length > pageIndex + 1) {
											setPageIndex(prev => prev + 1)
										}
									})
								}}
							>
								{usageQ.isFetchingNextPage ? "Loading…" : "Next"}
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

			{!isAdmin ? (
				<PostpaidWaiveRequestDialog item={waiveItem} onClose={() => setWaiveItem(null)} />
			) : null}
		</div>
	)
}

function PostpaidWaiveRequestDialog({
	item,
	onClose,
}: {
	item: PostpaidUsageItem | null
	onClose: () => void
}) {
	const [reason, setReason] = React.useState("")
	const [enpRefundedClient, setEnpRefundedClient] = React.useState(false)
	const [proofFile, setProofFile] = React.useState<File | null>(null)
	const [submitting, setSubmitting] = React.useState(false)
	const createM = useCreatePostpaidWaiveRequestMutation()

	React.useEffect(() => {
		if (item) {
			setReason("")
			setEnpRefundedClient(false)
			setProofFile(null)
			setSubmitting(false)
		}
	}, [item])

	const valid = reason.trim().length > 0 && (!enpRefundedClient || proofFile !== null)
	const busy = submitting || createM.isPending

	return (
		<Dialog
			open={item !== null}
			onOpenChange={open => {
				if (!open && !busy) onClose()
			}}
		>
			<DialogContent className="sm:max-w-md">
				{item ? (
					<form
						className="space-y-4"
						onSubmit={e => {
							e.preventDefault()
							if (!valid || busy) return
							void (async () => {
								setSubmitting(true)
								try {
									let refundProofFileObjectId: string | undefined
									if (enpRefundedClient) {
										if (!proofFile) return
										const uploaded = await uploadPostpaidWaiveRefundProof(item.id, proofFile)
										refundProofFileObjectId = uploaded.fileObjectId
									}
									await createM.mutateAsync({
										ledgerEntryId: item.id,
										reason: reason.trim(),
										enpRefundedClient,
										refundProofFileObjectId,
									})
									toast.success("Waive requested", {
										description: "Quanby will review this charge.",
									})
									onClose()
								} catch (err) {
									toast.error(getOrpcMutationErrorMessage(err))
								} finally {
									setSubmitting(false)
								}
							})()
						}}
					>
						<DialogHeader>
							<DialogTitle>Request waive</DialogTitle>
							<DialogDescription>
								Ask Quanby to remove {formatQreditsLabel(item.postpaidTokens)} (
								{formatPhpAmount(item.postpaidPhp)}) postpaid Qredits for{" "}
								{item.chargeLabel.toLowerCase()}
								{item.appointmentTitle ? ` on “${item.appointmentTitle}”` : ""}. Free Qredit
								cover is not waived.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-1.5">
							<Label htmlFor="postpaid-waive-reason">Reason</Label>
							<Textarea
								id="postpaid-waive-reason"
								value={reason}
								maxLength={500}
								placeholder="e.g. Notarization was voided / appointment cancelled after charge"
								onChange={e => setReason(e.target.value)}
							/>
						</div>
						<div className="space-y-3">
							<div className="flex items-start gap-2.5">
								<Checkbox
									id="postpaid-waive-enp-refunded"
									checked={enpRefundedClient}
									disabled={busy}
									onCheckedChange={value => {
										const checked = value === true
										setEnpRefundedClient(checked)
										if (!checked) setProofFile(null)
									}}
									className="mt-0.5"
								/>
								<Label
									htmlFor="postpaid-waive-enp-refunded"
									className="text-sm leading-snug font-normal"
								>
									I have already refunded the client
								</Label>
							</div>
							{enpRefundedClient ? (
								<div className="space-y-1.5 pl-7">
									<Label htmlFor="postpaid-waive-refund-proof">Proof of refund payment</Label>
									<Input
										id="postpaid-waive-refund-proof"
										type="file"
										accept={QUOTE_PAYMENT_PROOF_ACCEPT}
										disabled={busy}
										onChange={e => setProofFile(e.target.files?.[0] ?? null)}
									/>
									<p className="text-muted-foreground text-xs">
										Upload a PDF, PNG, JPG, or WEBP (max 10MB).
									</p>
								</div>
							) : null}
						</div>
						<DialogFooter className="gap-2">
							<Button type="button" variant="outline" disabled={busy} onClick={onClose}>
								Cancel
							</Button>
							<Button type="submit" disabled={!valid || busy}>
								{busy ? "Submitting…" : "Submit request"}
							</Button>
						</DialogFooter>
					</form>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
