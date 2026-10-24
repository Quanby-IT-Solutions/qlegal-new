"use client"

import * as React from "react"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	AdminListTokenTransactionsResult,
	AdminTokenTransaction,
	AdminTokenTransactionFilter,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import {
	downloadAdminTokenTransactionsCsv,
	downloadAdminTokenTransactionsPdf,
} from "@/features/admin/lib/export-admin-token-transactions"

const PAGE_SIZE = 25

type EntryTypeFilter = AdminTokenTransactionFilter | "all"

const FILTER_LABELS: Record<EntryTypeFilter, string> = {
	all: "All types",
	purchase: "Purchase",
	signup_bonus: "Signup bonus",
	kyc: "KYC",
	session_liveness: "Liveness + KYC & ID Verification",
	session_documents: "Blockchain doc storage & security",
	session_livekit: "Recorded Live Session",
	session_kyc: "Session KYC",
	session_time: "Meeting time",
	debt_repay: "Debt repay",
	wallet_migration: "Wallet migration",
	cancel_credit: "Cancel credit",
	cancel_credit_migration: "Cancel credit migration",
	quote_apply: "Quote apply",
	quote_apply_reversal: "Quote apply reversal",
	hearing_apply: "Hearing apply",
	sub_org_grant: "Sub-org grant",
	storage_upgrade: "Storage upgrade",
	ren_reschedule: "REN reschedule",
	voucher_redeem: "Voucher redeemed",
	billeroo_sync: "Billeroo sync",
	postpaid_settlement: "Postpaid statement settled",
	signup_bonus_forfeit: "Signup bonus removed (postpaid)",
}

function typeLabel(row: AdminTokenTransaction): string {
	if (row.sessionPart === "liveness") return "Liveness + KYC & ID Verification"
	if (row.sessionPart === "documents") return "Blockchain doc storage & security"
	if (row.sessionPart === "livekit") return "Recorded Live Session"
	if (row.sessionPart === "time") return "Meeting time"
	if (row.entryType === "purchase") return "Purchase"
	if (row.entryType === "signup_bonus") return "Signup bonus"
	if (row.entryType === "kyc") return "KYC"
	if (row.entryType === "debt_repay") return "Debt repay"
	if (row.entryType === "wallet_migration") return "Wallet migration"
	if (row.entryType === "session_liveness") return "Liveness + KYC & ID Verification"
	if (row.entryType === "session_documents") return "Blockchain doc storage & security"
	if (row.entryType === "session_livekit") return "Recorded Live Session"
	if (row.entryType === "session_kyc") return "Session KYC"
	if (row.entryType === "session_time") return "Meeting time"
	if (row.entryType === "session_fee") return "Session (1 Qredit per signer)"
	if (row.entryType === "cancel_credit") return "Cancel credit"
	if (row.entryType === "cancel_credit_migration") return "Cancel credit migration"
	if (row.entryType === "quote_apply") return "Quote apply"
	if (row.entryType === "quote_apply_reversal") return "Quote apply reversal"
	if (row.entryType === "hearing_apply") return "Hearing apply"
	if (row.entryType === "sub_org_grant") return "Sub-org grant"
	if (row.entryType === "storage_upgrade") return "Storage upgrade"
	if (row.entryType === "ren_reschedule") return "REN reschedule"
	if (row.entryType === "voucher_redeem") return "Voucher redeemed"
	if (row.entryType === "billeroo_sync") return "Billeroo sync"
	if (row.entryType === "postpaid_settlement") return "Postpaid statement settled"
	if (row.entryType === "signup_bonus_forfeit") return "Signup bonus removed (postpaid)"
	return row.entryType
}

function formatDateTime(value: string): string {
	return new Date(value).toLocaleString("en-PH", {
		year: "numeric",
		month: "numeric",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		second: "2-digit",
	})
}

function formatTokens(n: number): string {
	const formatted = n.toLocaleString("en-PH")
	return n > 0 ? `+${formatted}` : formatted
}

export function AdminTokenTransactionsContent() {
	const [page, setPage] = React.useState(0)
	const [entryType, setEntryType] = React.useState<EntryTypeFilter>("all")
	const [searchInput, setSearchInput] = React.useState("")
	const [q, setQ] = React.useState("")
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)

	React.useEffect(() => {
		const t = window.setTimeout(() => {
			setQ(searchInput.trim())
			setPage(0)
		}, 300)
		return () => window.clearTimeout(t)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const listQ = useQuery({
		queryKey: ["admin", "token-transactions", PAGE_SIZE, offset, entryType, q],
		staleTime: 15_000,
		queryFn: async () =>
			(
				orpcClient as {
					admin: {
						listTokenTransactions: (input: {
							limit?: number
							offset?: number
							entryType?: AdminTokenTransactionFilter
							q?: string
						}) => Promise<AdminListTokenTransactionsResult>
					}
				}
			).admin.listTokenTransactions({
				limit: PAGE_SIZE,
				offset,
				...(entryType !== "all" ? { entryType } : {}),
				...(q ? { q } : {}),
			}),
	})

	const data = listQ.data
	const items = data?.items ?? []
	const total = data?.total ?? 0
	const rangeStart = total > 0 ? offset + 1 : 0
	const rangeEnd = Math.min(offset + Math.min(items.length, PAGE_SIZE), total)
	const canPrev = page > 0
	const canNext = offset + PAGE_SIZE < total

	const exportMeta = React.useMemo(
		() => ({
			typeLabel: FILTER_LABELS[entryType],
			search: q,
		}),
		[entryType, q]
	)

	function handleExportCsv() {
		if (items.length === 0) {
			toast.error("No loaded token transactions to export.")
			return
		}
		setExporting("csv")
		try {
			downloadAdminTokenTransactionsCsv(items, exportMeta)
			toast.success(`Exported ${items.length} transaction${items.length === 1 ? "" : "s"} as CSV.`)
		} catch {
			toast.error("Could not generate CSV.")
		} finally {
			setExporting(null)
		}
	}

	async function handleExportPdf() {
		if (items.length === 0) {
			toast.error("No loaded token transactions to export.")
			return
		}
		setExporting("pdf")
		try {
			await downloadAdminTokenTransactionsPdf(items, exportMeta)
			toast.success(`Exported ${items.length} transaction${items.length === 1 ? "" : "s"} as PDF.`)
		} catch {
			toast.error("Could not generate PDF.")
		} finally {
			setExporting(null)
		}
	}

	return (
		<div className="space-y-4">
			<Card className="min-w-0">
				<CardHeader className="gap-4">
					<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
						<div>
							<CardTitle>Token transactions</CardTitle>
							<p className="text-muted-foreground mt-1 text-sm">
								Ledger credits and debits across client and ENP wallets. Session charges appear as
								liveness, LiveKit, and document rows per user.
							</p>
						</div>
						<div className="flex flex-wrap gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={exporting !== null || listQ.isLoading || items.length === 0}
								onClick={handleExportCsv}
								aria-label="Export loaded token transactions page as CSV"
							>
								{exporting === "csv" ? (
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-3.5 animate-spin"
										strokeWidth={2}
									/>
								) : (
									<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
								)}
								Save as CSV
							</Button>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={exporting !== null || listQ.isLoading || items.length === 0}
								onClick={() => void handleExportPdf()}
								aria-label="Export loaded token transactions page as PDF"
							>
								{exporting === "pdf" ? (
									<HugeiconsIcon
										icon={Loading03Icon}
										className="size-3.5 animate-spin"
										strokeWidth={2}
									/>
								) : (
									<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
								)}
								Save as PDF
							</Button>
						</div>
					</div>
					<div className="grid grid-cols-1 gap-3 sm:max-w-xl sm:grid-cols-2">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="token-txn-search">User</Label>
							<Input
								id="token-txn-search"
								placeholder="Name or email"
								value={searchInput}
								onChange={e => setSearchInput(e.target.value)}
								className="h-8 w-full"
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="token-txn-type">Type</Label>
							<Select
								value={entryType}
								onValueChange={v => {
									setEntryType((v as EntryTypeFilter) || "all")
									setPage(0)
								}}
							>
								<SelectTrigger id="token-txn-type" className="h-8 w-full">
									<SelectValue>{FILTER_LABELS[entryType]}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{(Object.keys(FILTER_LABELS) as EntryTypeFilter[]).map(value => (
										<SelectItem key={value} value={value}>
											{FILTER_LABELS[value]}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
				</CardHeader>
				<CardContent className="min-w-0">
					{listQ.isLoading ? (
						<div className="space-y-2">
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
						</div>
					) : listQ.isError ? (
						<p className="text-destructive text-sm" role="alert">
							Could not load token transactions.
						</p>
					) : items.length === 0 ? (
						<p className="text-muted-foreground text-sm">No token transactions found.</p>
					) : (
						<>
							<Table className="min-w-[48rem]">
								<TableHeader>
									<TableRow>
										<TableHead>When</TableHead>
										<TableHead>User</TableHead>
										<TableHead>Type</TableHead>
										<TableHead className="text-right">Amount</TableHead>
										<TableHead className="text-right">Balance after</TableHead>
										<TableHead>Reference</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{items.map(row => (
										<TableRow key={row.id}>
											<TableCell className="text-sm whitespace-nowrap">
												{formatDateTime(row.createdAt)}
											</TableCell>
											<TableCell className="max-w-[14rem]">
												<p className="truncate text-sm font-medium">{row.userName || "—"}</p>
												<p className="text-muted-foreground truncate text-xs">{row.userEmail}</p>
											</TableCell>
											<TableCell>
												<Badge variant="secondary">{typeLabel(row)}</Badge>
											</TableCell>
											<TableCell
												className={cn(
													"text-right text-sm font-medium tabular-nums",
													row.amountTokens > 0
														? "text-emerald-700 dark:text-emerald-400"
														: row.amountTokens < 0
															? "text-destructive"
															: ""
												)}
											>
												{formatTokens(row.amountTokens)}
											</TableCell>
											<TableCell className="text-right text-sm tabular-nums">
												{row.balanceAfterTokens.toLocaleString("en-PH")}
											</TableCell>
											<TableCell className="text-muted-foreground max-w-[12rem] truncate font-mono text-xs">
												{row.appointmentId
													? `appt ${row.appointmentId.slice(0, 8)}…`
													: row.paymentIntentId
														? `pay ${row.paymentIntentId.slice(0, 8)}…`
														: row.hypervergeTransactionId
															? `kyc ${row.hypervergeTransactionId.slice(0, 8)}…`
															: "—"}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
							<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
								<p className="text-muted-foreground text-xs">
									Showing {rangeStart}–{rangeEnd} of {total}
								</p>
								<div className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canPrev || listQ.isFetching}
										onClick={() => setPage(p => Math.max(0, p - 1))}
									>
										Previous
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canNext || listQ.isFetching}
										onClick={() => setPage(p => p + 1)}
									>
										Next
									</Button>
								</div>
							</div>
						</>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
