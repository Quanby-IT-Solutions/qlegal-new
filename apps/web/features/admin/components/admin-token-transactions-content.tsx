"use client"

import * as React from "react"
import { Csv01Icon, Loading03Icon, Pdf01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
	AdminGrantQreditsToEnpInput,
	AdminListTokenTransactionsResult,
	AdminTokenTransaction,
	AdminTokenTransactionFilter,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import { Spinner } from "@/core/components/ui/spinner"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Textarea } from "@/core/components/ui/textarea"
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
	enp_full_cancellation: "ENP full cancellation",
	enp_reschedule: "ENP reschedule",
	notarial_request_processing: "Notarial record request processing",
	voucher_redeem: "Voucher redeemed",
	billeroo_sync: "Billeroo sync",
	postpaid_settlement: "Postpaid statement settled",
	signup_bonus_forfeit: "Signup bonus removed (postpaid)",
	admin_grant: "Free Qredits",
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
	if (row.entryType === "enp_full_cancellation") return "ENP full cancellation"
	if (row.entryType === "enp_reschedule") return "ENP reschedule"
	if (row.entryType === "voucher_redeem") return "Voucher redeemed"
	if (row.entryType === "billeroo_sync") return "Billeroo sync"
	if (row.entryType === "postpaid_settlement") return "Postpaid statement settled"
	if (row.entryType === "signup_bonus_forfeit") return "Signup bonus removed (postpaid)"
	if (row.entryType === "admin_grant") return "Free Qredits"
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

type EnpSearchResult = { id: string; name: string; email: string }

function GrantQreditsDialog({
	open,
	onOpenChange,
	onSuccess,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onSuccess: () => void
}) {
	const [enpSearch, setEnpSearch] = React.useState("")
	const [debouncedSearch, setDebouncedSearch] = React.useState("")
	const [selectedEnp, setSelectedEnp] = React.useState<EnpSearchResult | null>(null)
	const [tokens, setTokens] = React.useState("")
	const [reason, setReason] = React.useState("")
	const [workspace, setWorkspace] = React.useState<"personal" | "firm">("personal")

	React.useEffect(() => {
		const t = window.setTimeout(() => setDebouncedSearch(enpSearch.trim()), 300)
		return () => window.clearTimeout(t)
	}, [enpSearch])

	const enpListQ = useQuery({
		queryKey: ["admin", "users", "enp-search", debouncedSearch],
		enabled: open && debouncedSearch.length >= 2 && !selectedEnp,
		staleTime: 30_000,
		queryFn: async () =>
			(
				orpcClient as {
					admin: {
						listUsers: (input: {
							search?: string
							role?: string
							limit?: number
						}) => Promise<{ items: EnpSearchResult[] }>
					}
				}
			).admin.listUsers({ search: debouncedSearch, role: "enp", limit: 10 }),
	})

	const grantMutation = useMutation({
		mutationFn: async (input: AdminGrantQreditsToEnpInput) =>
			(
				orpcClient as {
					admin: {
						grantQreditsToEnp: (
							input: AdminGrantQreditsToEnpInput
						) => Promise<{
							ok: true
							enpAvailableTokens: number
							ledgerEntryId: string
							workspace: "personal" | "firm"
						}>
					}
				}
			).admin.grantQreditsToEnp(input),
		onSuccess: data => {
			const where = data.workspace === "firm" ? "firm" : "personal"
			toast.success(
				`Granted ${Number(tokens)} free Qredits to ${selectedEnp?.name ?? "ENP"} (${where}). New balance: ${data.enpAvailableTokens}`
			)
			setSelectedEnp(null)
			setEnpSearch("")
			setTokens("")
			setReason("")
			setWorkspace("personal")
			onOpenChange(false)
			onSuccess()
		},
		onError: (err: unknown) => {
			const message = err instanceof Error ? err.message : "Failed to grant free Qredits"
			toast.error(message)
		},
	})

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!selectedEnp || !tokens || !reason.trim()) return
		grantMutation.mutate({
			enpUserId: selectedEnp.id,
			tokens: Number(tokens),
			reason: reason.trim(),
			workspace,
		})
	}

	function handleOpenChange(next: boolean) {
		if (!next) {
			setSelectedEnp(null)
			setEnpSearch("")
			setTokens("")
			setReason("")
			setWorkspace("personal")
		}
		onOpenChange(next)
	}

	const enpResults = enpListQ.data?.items ?? []
	const parsedTokens = Number(tokens)
	const canSubmit =
		selectedEnp &&
		Number.isInteger(parsedTokens) &&
		parsedTokens > 0 &&
		parsedTokens <= 100_000 &&
		reason.trim().length > 0 &&
		!grantMutation.isPending

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Grant free Qredits</DialogTitle>
					<DialogDescription>
						Complimentary free Qredits go to a shared pool usable in both personal and firm
						workspaces (spent before purchased / postpaid). Not a purchase or statement payment.
						This is audited.
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="space-y-1.5">
						<Label htmlFor="grant-enp-search">ENP</Label>
						{selectedEnp ? (
							<div className="bg-muted flex items-center justify-between gap-2 rounded-md px-3 py-2">
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">{selectedEnp.name}</p>
									<p className="text-muted-foreground truncate text-xs">{selectedEnp.email}</p>
								</div>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={() => {
										setSelectedEnp(null)
										setEnpSearch("")
									}}
								>
									Change
								</Button>
							</div>
						) : (
							<div className="space-y-1">
								<Input
									id="grant-enp-search"
									placeholder="Search ENP by name or email"
									value={enpSearch}
									onChange={e => setEnpSearch(e.target.value)}
									autoFocus
								/>
								{enpListQ.isFetching && (
									<div className="flex items-center gap-1.5 px-1 py-1">
										<Spinner className="size-3" />
										<span className="text-muted-foreground text-xs">Searching…</span>
									</div>
								)}
								{!enpListQ.isFetching && enpResults.length > 0 && (
									<ul className="border-border max-h-40 overflow-y-auto rounded-md border">
										{enpResults.map(enp => (
											<li key={enp.id}>
												<button
													type="button"
													className="hover:bg-muted w-full px-3 py-2 text-left"
													onClick={() => {
														setSelectedEnp(enp)
														setEnpSearch("")
													}}
												>
													<p className="truncate text-sm font-medium">{enp.name}</p>
													<p className="text-muted-foreground truncate text-xs">{enp.email}</p>
												</button>
											</li>
										))}
									</ul>
								)}
								{!enpListQ.isFetching && debouncedSearch.length >= 2 && enpResults.length === 0 && (
									<p className="text-muted-foreground px-1 py-1 text-xs">No ENPs found</p>
								)}
							</div>
						)}
					</div>

					<p className="text-muted-foreground text-xs">
						Credits the shared free pool (available in personal and firm). Optional workspace note
						below is for the audit trail only.
					</p>
					<div className="space-y-1.5">
						<Label htmlFor="grant-workspace">Ledger note</Label>
						<Select
							value={workspace}
							onValueChange={value => {
								if (value === "personal" || value === "firm") setWorkspace(value)
							}}
						>
							<SelectTrigger id="grant-workspace" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="personal">Personal context</SelectItem>
								<SelectItem value="firm">Firm context</SelectItem>
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="grant-tokens">Free Qredits</Label>
						<Input
							id="grant-tokens"
							type="number"
							min={1}
							max={100000}
							step={1}
							placeholder="Number of free Qredits"
							value={tokens}
							onChange={e => setTokens(e.target.value)}
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="grant-reason">Reason</Label>
						<Textarea
							id="grant-reason"
							placeholder="Why are you granting these free Qredits?"
							rows={2}
							maxLength={500}
							value={reason}
							onChange={e => setReason(e.target.value)}
						/>
					</div>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => handleOpenChange(false)}
							disabled={grantMutation.isPending}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit}>
							{grantMutation.isPending ? (
								<>
									<Spinner className="size-3.5" />
									Granting…
								</>
							) : (
								"Grant free Qredits"
							)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}

export function AdminTokenTransactionsContent() {
	const queryClient = useQueryClient()
	const [page, setPage] = React.useState(0)
	const [entryType, setEntryType] = React.useState<EntryTypeFilter>("all")
	const [searchInput, setSearchInput] = React.useState("")
	const [q, setQ] = React.useState("")
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)
	const [grantOpen, setGrantOpen] = React.useState(false)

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
							<CardTitle>Qredit consumption</CardTitle>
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
							<Button type="button" size="sm" onClick={() => setGrantOpen(true)}>
								Grant free Qredits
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
							<Table className="min-w-[56rem]">
								<TableHeader>
									<TableRow>
										<TableHead>When</TableHead>
										<TableHead>User</TableHead>
										<TableHead>Type</TableHead>
										<TableHead className="text-right">Amount</TableHead>
										<TableHead className="text-right">Balance after</TableHead>
										<TableHead>Workspace</TableHead>
										<TableHead>Reason / Reference</TableHead>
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
											<TableCell className="text-sm capitalize">
												{row.workspace ?? "—"}
											</TableCell>
											<TableCell className="text-muted-foreground max-w-[16rem] truncate text-xs">
												{row.reason?.trim()
													? row.reason
													: row.appointmentId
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
			<GrantQreditsDialog
				open={grantOpen}
				onOpenChange={setGrantOpen}
				onSuccess={() =>
					queryClient.invalidateQueries({ queryKey: ["admin", "token-transactions"] })
				}
			/>
		</div>
	)
}
