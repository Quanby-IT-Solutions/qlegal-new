"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	QREDIT_VOUCHER_MAX_BATCH,
	QREDIT_VOUCHER_MAX_QREDITS,
	TOKEN_PHP_PER_TOKEN,
	type QreditVoucher,
	type QreditVoucherStatus,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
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
	fetchAllQreditVouchers,
	useGenerateQreditVouchersMutation,
	useQreditVouchersQuery,
	useRevokeQreditVoucherMutation,
} from "@/features/vouchers/api/vouchers.hooks"

const PAGE_SIZE = 50

type StatusFilter = "all" | QreditVoucherStatus
type ExportFormat = "csv" | "pdf"

const STATUS_LABELS: Record<QreditVoucherStatus, string> = {
	active: "Valid",
	redeemed: "Redeemed",
	revoked: "Revoked",
}

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
	all: "All statuses",
	...STATUS_LABELS,
}

const STATUS_BADGE_CLASS: Record<QreditVoucherStatus, string> = {
	active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
	redeemed: "bg-primary/10 text-primary",
	revoked: "bg-muted text-muted-foreground",
}

function formatDateTime(iso: string | null): string {
	if (!iso) return "—"
	return new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
}

async function copyText(text: string, successMessage: string) {
	try {
		await navigator.clipboard.writeText(text)
		toast.success(successMessage)
	} catch {
		toast.error("Could not copy to clipboard")
	}
}

async function exportVoucherCodes(vouchers: QreditVoucher[], format: ExportFormat) {
	const { downloadQreditVouchersCsv, downloadQreditVouchersPdf } =
		await import("@/features/vouchers/lib/export-qredit-vouchers")
	if (format === "csv") downloadQreditVouchersCsv(vouchers)
	else await downloadQreditVouchersPdf(vouchers)
}

function ExportButtons({
	onExport,
	disabled,
}: {
	onExport: (format: ExportFormat) => Promise<void>
	disabled?: boolean
}) {
	const [pending, setPending] = React.useState<ExportFormat | null>(null)

	const run = (format: ExportFormat) => {
		setPending(format)
		void onExport(format)
			.catch(err => toast.error(getOrpcMutationErrorMessage(err, "Export failed. Try again.")))
			.finally(() => setPending(null))
	}

	return (
		<>
			<Button
				size="sm"
				variant="outline"
				disabled={disabled || pending !== null}
				onClick={() => run("csv")}
			>
				{pending === "csv" ? "Exporting…" : "Export CSV"}
			</Button>
			<Button
				size="sm"
				variant="outline"
				disabled={disabled || pending !== null}
				onClick={() => run("pdf")}
			>
				{pending === "pdf" ? "Exporting…" : "Export PDF"}
			</Button>
		</>
	)
}

function GenerateVouchersCard() {
	const generateM = useGenerateQreditVouchersMutation()
	const [count, setCount] = React.useState("10")
	const [qredits, setQredits] = React.useState("10")
	const [label, setLabel] = React.useState("")
	const [lastBatch, setLastBatch] = React.useState<{
		batchId: string
		vouchers: QreditVoucher[]
	} | null>(null)

	const parsedCount = Math.floor(Number(count))
	const parsedQredits = Math.floor(Number(qredits))
	const countValid =
		Number.isFinite(parsedCount) && parsedCount >= 1 && parsedCount <= QREDIT_VOUCHER_MAX_BATCH
	const qreditsValid =
		Number.isFinite(parsedQredits) &&
		parsedQredits >= 1 &&
		parsedQredits <= QREDIT_VOUCHER_MAX_QREDITS

	const onSubmit = (e: React.FormEvent) => {
		e.preventDefault()
		if (!countValid || !qreditsValid || generateM.isPending) return
		generateM.mutate(
			{ count: parsedCount, qredits: parsedQredits, label: label.trim() || undefined },
			{
				onSuccess: result => {
					setLastBatch(result)
					toast.success(
						`Generated ${result.vouchers.length} voucher${result.vouchers.length === 1 ? "" : "s"}`
					)
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err)),
			}
		)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Generate vouchers</CardTitle>
				<CardDescription>
					Each code is single-use and grants its Qredits to the redeeming ENP&apos;s personal wallet
					({`₱${TOKEN_PHP_PER_TOKEN}`} per Qredit reference rate).
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				<form
					className="grid gap-4 sm:grid-cols-[8rem_8rem_1fr_auto] sm:items-end"
					onSubmit={onSubmit}
				>
					<div className="space-y-2">
						<Label htmlFor="voucher-count">Number of codes</Label>
						<Input
							id="voucher-count"
							type="number"
							inputMode="numeric"
							min={1}
							max={QREDIT_VOUCHER_MAX_BATCH}
							value={count}
							onChange={e => setCount(e.target.value)}
							aria-invalid={!countValid || undefined}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="voucher-qredits">Qredits each</Label>
						<Input
							id="voucher-qredits"
							type="number"
							inputMode="numeric"
							min={1}
							max={QREDIT_VOUCHER_MAX_QREDITS}
							value={qredits}
							onChange={e => setQredits(e.target.value)}
							aria-invalid={!qreditsValid || undefined}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="voucher-label">Label (optional)</Label>
						<Input
							id="voucher-label"
							maxLength={120}
							placeholder="e.g. October promo"
							value={label}
							onChange={e => setLabel(e.target.value)}
						/>
					</div>
					<Button type="submit" disabled={!countValid || !qreditsValid || generateM.isPending}>
						{generateM.isPending ? "Generating…" : "Generate"}
					</Button>
				</form>
				{!countValid ? (
					<p className="text-destructive text-xs">
						Enter between 1 and {QREDIT_VOUCHER_MAX_BATCH} codes.
					</p>
				) : null}
				{!qreditsValid ? (
					<p className="text-destructive text-xs">
						Enter between 1 and {QREDIT_VOUCHER_MAX_QREDITS.toLocaleString("en-PH")} Qredits.
					</p>
				) : null}

				{lastBatch ? (
					<div className="space-y-3 rounded-lg border p-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-sm font-medium">
								New batch: {lastBatch.vouchers.length} codes ×{" "}
								{lastBatch.vouchers[0]?.qredits.toLocaleString("en-PH")} Qredits
							</p>
							<div className="flex gap-2">
								<Button
									size="sm"
									variant="outline"
									onClick={() =>
										void copyText(lastBatch.vouchers.map(v => v.code).join("\n"), "Codes copied")
									}
								>
									Copy all
								</Button>
								<ExportButtons
									onExport={format => exportVoucherCodes(lastBatch.vouchers, format)}
								/>
							</div>
						</div>
						<div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-6">
							{lastBatch.vouchers.map(v => (
								<code
									key={v.id}
									className="bg-muted rounded-md px-2 py-1 text-center font-mono text-sm font-semibold tracking-widest"
								>
									{v.code}
								</code>
							))}
						</div>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}

function VoucherListCard() {
	const [status, setStatus] = React.useState<StatusFilter>("all")
	const [searchInput, setSearchInput] = React.useState("")
	const [search, setSearch] = React.useState("")
	const [page, setPage] = React.useState(0)
	const revokeM = useRevokeQreditVoucherMutation()

	React.useEffect(() => {
		const t = setTimeout(() => {
			setSearch(searchInput.trim())
			setPage(0)
		}, 300)
		return () => clearTimeout(t)
	}, [searchInput])

	const listQ = useQreditVouchersQuery({
		status,
		search: search || undefined,
		limit: PAGE_SIZE,
		offset: page * PAGE_SIZE,
	})
	const items = listQ.data?.items ?? []
	const total = listQ.data?.total ?? 0
	const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

	const revoke = (voucher: QreditVoucher) => {
		if (!window.confirm(`Revoke voucher ${voucher.code}? It can no longer be redeemed.`)) return
		revokeM.mutate(voucher.id, {
			onSuccess: () => toast.success(`Voucher ${voucher.code} revoked`),
			onError: err => toast.error(getOrpcMutationErrorMessage(err)),
		})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Vouchers</CardTitle>
				<CardDescription>Track which codes are still active and who redeemed them.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="flex flex-col gap-2 sm:flex-row">
					<Input
						placeholder="Search code, label, or redeemer email…"
						aria-label="Search vouchers"
						value={searchInput}
						onChange={e => setSearchInput(e.target.value)}
						className="sm:max-w-xs"
					/>
					<Select
						value={status}
						onValueChange={value => {
							if (typeof value === "string") {
								setStatus(value as StatusFilter)
								setPage(0)
							}
						}}
					>
						<SelectTrigger className="sm:w-44" aria-label="Filter by status">
							<SelectValue>{STATUS_FILTER_LABELS[status]}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{(Object.keys(STATUS_FILTER_LABELS) as StatusFilter[]).map(key => (
								<SelectItem key={key} value={key}>
									{STATUS_FILTER_LABELS[key]}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<div className="flex gap-2 sm:ml-auto">
						<ExportButtons
							disabled={total === 0}
							onExport={async format => {
								const all = await fetchAllQreditVouchers({ status, search: search || undefined })
								if (all.length === 0) {
									toast.message("No vouchers to export")
									return
								}
								await exportVoucherCodes(all, format)
							}}
						/>
					</div>
				</div>

				{listQ.isPending ? (
					<p className="text-muted-foreground text-sm">Loading vouchers…</p>
				) : listQ.isError ? (
					<p className="text-destructive text-sm">Could not load vouchers.</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No vouchers found.</p>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Code</TableHead>
								<TableHead className="text-right">Qredits</TableHead>
								<TableHead>Label</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Redeemed by</TableHead>
								<TableHead>Created</TableHead>
								<TableHead className="text-right">Actions</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.map(v => (
								<TableRow key={v.id}>
									<TableCell>
										<button
											type="button"
											className="hover:bg-muted rounded px-1 font-mono font-semibold tracking-widest"
											onClick={() => void copyText(v.code, `Copied ${v.code}`)}
											aria-label={`Copy code ${v.code}`}
										>
											{v.code}
										</button>
									</TableCell>
									<TableCell className="text-right tabular-nums">
										{v.qredits.toLocaleString("en-PH")}
									</TableCell>
									<TableCell className="text-muted-foreground max-w-48 truncate">
										{v.label ?? "—"}
									</TableCell>
									<TableCell>
										<Badge variant="secondary" className={STATUS_BADGE_CLASS[v.status]}>
											{STATUS_FILTER_LABELS[v.status]}
										</Badge>
									</TableCell>
									<TableCell>
										{v.redeemedBy ? (
											<div>
												{v.redeemedBy.email ? (
													<button
														type="button"
														className="hover:bg-muted -mx-1 rounded px-1 text-left font-medium break-all"
														onClick={() => void copyText(v.redeemedBy?.email ?? "", "Email copied")}
														aria-label={`Copy email ${v.redeemedBy.email}`}
													>
														{v.redeemedBy.email}
													</button>
												) : (
													<div className="font-medium">Email unavailable</div>
												)}
												<div className="text-muted-foreground text-xs">
													{v.redeemedBy.name ?? "Unknown user"} · {formatDateTime(v.redeemedAt)}
												</div>
											</div>
										) : (
											<span className="text-muted-foreground">—</span>
										)}
									</TableCell>
									<TableCell className="text-muted-foreground whitespace-nowrap">
										{formatDateTime(v.createdAt)}
									</TableCell>
									<TableCell className="text-right">
										{v.status === "active" ? (
											<Button
												size="sm"
												variant="outline"
												disabled={revokeM.isPending}
												onClick={() => revoke(v)}
											>
												Revoke
											</Button>
										) : null}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}

				{total > PAGE_SIZE ? (
					<div className="flex items-center justify-between gap-2 text-sm">
						<span className="text-muted-foreground">
							Page {page + 1} of {pageCount} · {total.toLocaleString("en-PH")} vouchers
						</span>
						<div className="flex gap-2">
							<Button
								size="sm"
								variant="outline"
								disabled={page === 0}
								onClick={() => setPage(p => Math.max(0, p - 1))}
							>
								Previous
							</Button>
							<Button
								size="sm"
								variant="outline"
								disabled={page + 1 >= pageCount}
								onClick={() => setPage(p => p + 1)}
							>
								Next
							</Button>
						</div>
					</div>
				) : null}
			</CardContent>
		</Card>
	)
}

export function AdminVouchersContent() {
	return (
		<div className="space-y-6">
			<GenerateVouchersCard />
			<VoucherListCard />
		</div>
	)
}
