"use client"

import * as React from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import type {
	NotarizationLogRow,
	NotarizationLogsResult,
	SessionQreditCharged,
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
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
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
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import {
	notarizationLogsListOptions,
	notarizationLogsQueryKey,
	useNotarizationLogsQuery,
	type NotarizationLogsListInput,
} from "@/features/admin/api/admin-notarization-logs.hooks"
import { AdminNotarizationUploadProgress } from "@/features/admin/components/admin-notarization-upload-progress"
import {
	downloadNotarizationLogsCsv,
	downloadNotarizationLogsPdf,
} from "@/features/admin/lib/export-notarization-logs"
import {
	ACT_TYPE_OPTIONS,
	actTypeLabel,
	bookPageLabel,
	COMPLETION_OPTIONS,
	completionLabel,
	formatElapsed,
	formatFeePhp,
	formatManilaDateTime,
	SC_STATUS_OPTIONS,
	scStatusLabel,
} from "@/features/admin/lib/notarization-log-labels"
import {
	formatRangeLabel,
	manilaToday,
	rangeForPreset,
	type NotarizationLogPreset,
} from "@/features/admin/lib/notarization-log-range"
import { formatQreditsLabel } from "@/features/tokens/lib/token-display"

type AdminNotarizationLogsContentProps = {
	initialEnpUserId?: string
	initialEnpName?: string
	initialFrom?: string
	initialTo?: string
	initialCompletionStatus?: NotarizationLogRow["completionStatus"]
	initialPreset?: NotarizationLogPreset
}

const PAGE_SIZE = 25
const EXPORT_LIMIT = 2000

const PRESETS: { id: Exclude<NotarizationLogPreset, "custom">; label: string }[] = [
	{ id: "today", label: "Today" },
	{ id: "yesterday", label: "Yesterday" },
	{ id: "last7", label: "Last 7 days" },
	{ id: "month", label: "This month" },
]

function comparisonCopy(
	completed: number,
	previous: number,
	singleDay: boolean,
	isToday: boolean
): string {
	const delta = completed - previous
	const windowLabel = singleDay
		? isToday
			? "yesterday"
			: "the previous day"
		: "the previous period"
	if (delta === 0) return `Same as ${windowLabel}`
	const noun = Math.abs(delta) === 1 ? "notarization" : "notarizations"
	return delta > 0
		? `${delta} more ${noun} than ${windowLabel}`
		: `${Math.abs(delta)} fewer ${noun} than ${windowLabel}`
}

function completionVariant(
	status: NotarizationLogRow["completionStatus"]
): "default" | "secondary" | "destructive" {
	if (status === "completed") return "default"
	if (status === "void") return "destructive"
	return "secondary"
}

export function AdminNotarizationLogsContent({
	initialEnpUserId,
	initialEnpName,
	initialFrom,
	initialTo,
	initialCompletionStatus,
	initialPreset,
}: AdminNotarizationLogsContentProps = {}) {
	const today = manilaToday()
	const fallbackRange = rangeForPreset("today")
	const [preset, setPreset] = React.useState<NotarizationLogPreset>(initialPreset ?? "today")
	const [from, setFrom] = React.useState(initialFrom ?? fallbackRange.from)
	const [to, setTo] = React.useState(initialTo ?? fallbackRange.to)
	const [searchDraft, setSearchDraft] = React.useState("")
	const [q, setQ] = React.useState("")
	const [enpUserId, setEnpUserId] = React.useState<string | undefined>(initialEnpUserId)
	const enpNameFallback = initialEnpName
	const [actType, setActType] = React.useState<NotarizationLogRow["actType"] | "all">("all")
	const [completionStatus, setCompletionStatus] = React.useState<
		NotarizationLogRow["completionStatus"] | "all"
	>(initialCompletionStatus ?? "all")
	const [showDrillInBanner, setShowDrillInBanner] = React.useState(Boolean(initialEnpUserId))
	const [scStatus, setScStatus] = React.useState<NotarizationLogRow["scStatus"] | "all">("all")
	const [offset, setOffset] = React.useState(0)
	const [exporting, setExporting] = React.useState<"csv" | "pdf" | null>(null)
	const [breakdownRow, setBreakdownRow] = React.useState<NotarizationLogRow | null>(null)
	const [entriesTab, setEntriesTab] = React.useState<"book" | "pipeline">("book")
	const queryClient = useQueryClient()

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQ(searchDraft.trim())
		}, 300)
		return () => window.clearTimeout(timer)
	}, [searchDraft])

	const skipSearchOffsetReset = React.useRef(true)
	React.useEffect(() => {
		if (skipSearchOffsetReset.current) {
			skipSearchOffsetReset.current = false
			return
		}
		setOffset(0)
	}, [q])

	const input = React.useMemo<NotarizationLogsListInput>(
		() => ({
			from,
			to,
			q: q || undefined,
			enpUserId,
			actType: actType === "all" ? undefined : actType,
			completionStatus: completionStatus === "all" ? undefined : completionStatus,
			scStatus: scStatus === "all" ? undefined : scStatus,
			limit: PAGE_SIZE,
			offset,
		}),
		[actType, completionStatus, enpUserId, from, offset, q, scStatus, to]
	)
	const logs = useNotarizationLogsQuery(input)
	const data = logs.data

	function applyPreset(next: Exclude<NotarizationLogPreset, "custom">) {
		const range = rangeForPreset(next)
		setPreset(next)
		setFrom(range.from)
		setTo(range.to)
		setOffset(0)
	}

	function selectEnp(id: string) {
		setEnpUserId(current => (current === id ? undefined : id))
		setOffset(0)
	}

	function clearDrillInFilters() {
		setEnpUserId(undefined)
		setCompletionStatus("all")
		setShowDrillInBanner(false)
		setOffset(0)
	}

	async function exportLogs(kind: "csv" | "pdf") {
		setExporting(kind)
		try {
			const result = (await queryClient.fetchQuery(
				notarizationLogsListOptions({ ...input, limit: EXPORT_LIMIT, offset: 0 })
			)) as NotarizationLogsResult
			if (result.total > result.rows.length) {
				toast.warning(
					`Export includes the first ${result.rows.length.toLocaleString()} of ${result.total.toLocaleString()} entries. Narrow the filters to export the rest.`
				)
			}
			if (kind === "csv") downloadNotarizationLogsCsv(result)
			else await downloadNotarizationLogsPdf(result)
		} catch {
			toast.error("Could not export notarization logs.")
		} finally {
			setExporting(null)
		}
	}

	const enpOptions = React.useMemo(() => {
		const options = data?.enpOptions ?? []
		if (enpUserId && !options.some(option => option.enpUserId === enpUserId)) {
			return [{ enpUserId, enpName: enpNameFallback?.trim() || "Selected notary" }, ...options]
		}
		return options
	}, [data?.enpOptions, enpNameFallback, enpUserId])
	const singleDay = from === to
	const pageStart = data && data.total > 0 ? data.offset + 1 : 0
	const pageEnd = data ? Math.min(data.offset + data.rows.length, data.total) : 0

	const drillInName =
		enpOptions.find(option => option.enpUserId === enpUserId)?.enpName ??
		enpNameFallback ??
		"selected notary"

	return (
		<div className="space-y-6">
			{showDrillInBanner && enpUserId ? (
				<div className="bg-muted/40 flex flex-col gap-2 rounded-lg border px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
					<p>
						Completed notarizations for{" "}
						<span className="text-foreground font-medium">{drillInName}</span>
						{" · "}
						{formatRangeLabel(from, to)}
					</p>
					<div className="flex flex-wrap gap-2">
						<Button
							nativeButton={false}
							size="sm"
							variant="ghost"
							render={<Link href="/admin/enp-performance" />}
						>
							Back to ENP Performance
						</Button>
						<Button type="button" size="sm" variant="outline" onClick={clearDrillInFilters}>
							Clear filters
						</Button>
					</div>
				</div>
			) : null}
			<Card>
				<CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div className="space-y-1">
						<CardTitle>Period</CardTitle>
						<CardDescription>
							Book entries by execution date; Upload pipeline by latest event (Asia/Manila).
						</CardDescription>
					</div>
					<div className="flex flex-wrap gap-2">
						<Button
							type="button"
							variant="outline"
							disabled={exporting !== null || logs.isLoading}
							onClick={() => void exportLogs("csv")}
						>
							{exporting === "csv" ? "Exporting CSV…" : "Export CSV"}
						</Button>
						<Button
							type="button"
							variant="outline"
							disabled={exporting !== null || logs.isLoading}
							onClick={() => void exportLogs("pdf")}
						>
							{exporting === "pdf" ? "Exporting PDF…" : "Export PDF"}
						</Button>
						<Button
							type="button"
							variant="ghost"
							disabled={logs.isFetching}
							onClick={() =>
								void queryClient.invalidateQueries({ queryKey: notarizationLogsQueryKey() })
							}
						>
							{logs.isFetching ? "Refreshing…" : "Refresh"}
						</Button>
					</div>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-wrap gap-2">
						{PRESETS.map(item => (
							<Button
								key={item.id}
								type="button"
								size="sm"
								variant={preset === item.id ? "default" : "outline"}
								onClick={() => applyPreset(item.id)}
							>
								{item.label}
							</Button>
						))}
					</div>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
						<div className="space-y-2">
							<Label htmlFor="log-from">From</Label>
							<Input
								id="log-from"
								type="date"
								value={from}
								max={to}
								onChange={event => {
									setFrom(event.target.value)
									setPreset("custom")
									setOffset(0)
								}}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="log-to">To</Label>
							<Input
								id="log-to"
								type="date"
								value={to}
								min={from}
								onChange={event => {
									setTo(event.target.value)
									setPreset("custom")
									setOffset(0)
								}}
							/>
						</div>
						<div className="space-y-2 sm:col-span-2">
							<Label htmlFor="log-search">Search</Label>
							<Input
								id="log-search"
								placeholder="Title, act number, entry, party, or notary"
								value={searchDraft}
								onChange={event => setSearchDraft(event.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="log-enp">Notary</Label>
							<Select
								value={enpUserId ?? "all"}
								onValueChange={value => {
									setEnpUserId(!value || value === "all" ? undefined : value)
									setOffset(0)
								}}
							>
								<SelectTrigger id="log-enp" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All notaries</SelectItem>
									{enpOptions.map(option => (
										<SelectItem key={option.enpUserId} value={option.enpUserId}>
											{option.enpName}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="log-type">Act type</Label>
							<Select
								value={actType}
								onValueChange={value => {
									setActType((value ?? "all") as typeof actType)
									setOffset(0)
								}}
							>
								<SelectTrigger id="log-type" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All types</SelectItem>
									{ACT_TYPE_OPTIONS.map(([value, label]) => (
										<SelectItem key={value} value={value}>
											{label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="log-completion">Completion</Label>
							<Select
								value={completionStatus}
								onValueChange={value => {
									setCompletionStatus((value ?? "all") as typeof completionStatus)
									setOffset(0)
								}}
							>
								<SelectTrigger id="log-completion" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All statuses</SelectItem>
									{COMPLETION_OPTIONS.map(([value, label]) => (
										<SelectItem key={value} value={value}>
											{label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="log-sc">Supreme Court</Label>
							<Select
								value={scStatus}
								onValueChange={value => {
									setScStatus((value ?? "all") as typeof scStatus)
									setOffset(0)
								}}
							>
								<SelectTrigger id="log-sc" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All sync statuses</SelectItem>
									{SC_STATUS_OPTIONS.map(([value, label]) => (
										<SelectItem key={value} value={value}>
											{label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<p className="text-muted-foreground text-xs">
						Dates use Asia/Manila. {formatRangeLabel(from, to)}
						{data ? ` · Updated ${formatManilaDateTime(data.generatedAt)}` : ""}
					</p>
				</CardContent>
			</Card>

			{logs.isError ? (
				<p className="text-destructive text-sm">Could not load notarization logs.</p>
			) : null}

			<div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
				<SummaryCard
					label="Completed"
					value={data ? data.summary.completed.toLocaleString() : "—"}
					detail={
						data
							? comparisonCopy(
									data.summary.completed,
									data.summary.previousCompleted,
									singleDay,
									from === today
								)
							: "Notarial book entries marked completed"
					}
				/>
				<SummaryCard
					label="Incomplete"
					value={data ? data.summary.incomplete.toLocaleString() : "—"}
					detail="Started and not finished"
				/>
				<SummaryCard
					label="Void"
					value={data ? data.summary.voided.toLocaleString() : "—"}
					detail="Voided entries in the range"
				/>
				<SummaryCard
					label="Notaries"
					value={data ? data.summary.uniqueEnps.toLocaleString() : "—"}
					detail="ENPs with at least one entry"
				/>
				<SummaryCard
					label="Fees"
					value={data ? formatFeePhp(data.summary.feePhp) : "—"}
					detail={
						data
							? `${data.summary.total.toLocaleString()} entries in the filter`
							: "Recorded notarial fees"
					}
				/>
				<SummaryCard
					label="Qredits"
					value={data ? formatQreditsLabel(data.summary.qreditsConsumed) : "—"}
					detail="Ended-session ENP usage (same as Accounting)"
				/>
			</div>

			{data && data.byHour.length > 0 ? (
				<Card>
					<CardHeader>
						<CardTitle>Hourly volume</CardTitle>
						<CardDescription>Notarial acts executed per hour (Manila time)</CardDescription>
					</CardHeader>
					<CardContent>
						<HourlyChart hours={data.byHour} />
					</CardContent>
				</Card>
			) : null}

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>By act type</CardTitle>
					</CardHeader>
					<CardContent className="space-y-2">
						{!data || data.byActType.length === 0 ? (
							<p className="text-muted-foreground text-sm">No entries in this range.</p>
						) : (
							data.byActType.map(row => (
								<button
									key={row.actType}
									type="button"
									className="hover:bg-muted/60 flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm"
									onClick={() => {
										setActType(current => (current === row.actType ? "all" : row.actType))
										setOffset(0)
									}}
								>
									<span>{actTypeLabel(row.actType)}</span>
									<span className="tabular-nums">{row.count.toLocaleString()}</span>
								</button>
							))
						)}
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Notaries</CardTitle>
					</CardHeader>
					<CardContent className="space-y-2">
						{!data || data.byEnp.length === 0 ? (
							<p className="text-muted-foreground text-sm">No notaries in this range.</p>
						) : (
							data.byEnp.map(row => (
								<button
									key={row.enpUserId}
									type="button"
									className="hover:bg-muted/60 flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm"
									onClick={() => selectEnp(row.enpUserId)}
								>
									<span className="min-w-0 truncate">{row.enpName}</span>
									<span className="text-muted-foreground shrink-0 tabular-nums">
										{row.completed.toLocaleString()} completed · {formatFeePhp(row.feePhp)} ·{" "}
										{formatQreditsLabel(row.qreditsConsumed)}
									</span>
								</button>
							))
						)}
					</CardContent>
				</Card>
			</div>

			<Card className="min-w-0 overflow-hidden">
				<CardHeader>
					<CardTitle>Entries</CardTitle>
					<CardDescription>
						Period, search, and Notary apply to both tabs. Stage pills are Upload pipeline only.
						Qredits are per meeting; Notaries counts each meeting once when several documents
						share a session.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Tabs
						value={entriesTab}
						onValueChange={value => setEntriesTab(value as "book" | "pipeline")}
						className="gap-4"
					>
						<TabsList>
							<TabsTrigger value="book">Book entries</TabsTrigger>
							<TabsTrigger value="pipeline">Upload pipeline</TabsTrigger>
						</TabsList>

						<TabsContent value="book" className="space-y-4">
							{logs.isLoading ? (
								<p className="text-muted-foreground text-sm">Loading notarization logs…</p>
							) : data && data.rows.length === 0 ? (
								<p className="text-muted-foreground text-sm">
									No notarizations match this filter.
								</p>
							) : data ? (
								<div className="overflow-x-auto rounded-lg border">
									<Table>
										<TableHeader>
											<TableRow>
												<TableHead>Time</TableHead>
												<TableHead>Document</TableHead>
												<TableHead>Type</TableHead>
												<TableHead>Notary</TableHead>
												<TableHead>Parties</TableHead>
												<TableHead>Book / page</TableHead>
												<TableHead className="text-right">Fee</TableHead>
												<TableHead className="text-right">Qredits</TableHead>
												<TableHead>Duration</TableHead>
												<TableHead>Status</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{data.rows.map(row => (
												<TableRow key={row.id}>
													<TableCell className="text-xs whitespace-nowrap">
														{formatManilaDateTime(row.executedAt)}
													</TableCell>
													<TableCell className="max-w-56">
														<div className="truncate text-sm" title={row.title}>
															{row.title}
														</div>
														<div className="text-muted-foreground font-mono text-xs">
															{row.actNumber}
														</div>
														{row.entryNumber ? (
															<div className="text-muted-foreground text-xs">
																Entry {row.entryNumber}
															</div>
														) : null}
													</TableCell>
													<TableCell className="text-xs">{actTypeLabel(row.actType)}</TableCell>
													<TableCell className="max-w-40">
														<div className="truncate text-sm">{row.enpName}</div>
														<div className="text-muted-foreground truncate text-xs">
															{row.enpEmail}
														</div>
													</TableCell>
													<TableCell
														className="max-w-48 truncate text-xs"
														title={row.parties}
													>
														{row.parties || "—"}
													</TableCell>
													<TableCell className="text-xs">
														{bookPageLabel(row.bookNo, row.pageNo)}
													</TableCell>
													<TableCell className="text-right text-xs">
														{formatFeePhp(row.feePhp)}
													</TableCell>
													<TableCell className="text-right text-xs">
														{row.qreditsConsumed ? (
															<div className="flex flex-col items-end gap-0.5">
																<button
																	type="button"
																	className="text-primary tabular-nums hover:underline"
																	onClick={() => setBreakdownRow(row)}
																>
																	{formatQreditsLabel(row.qreditsConsumed.totalTokens)}
																</button>
																{row.meetingDocumentCount > 1 ? (
																	<span className="text-muted-foreground text-[11px] leading-tight">
																		Shared meeting · {row.meetingDocumentCount} docs
																	</span>
																) : null}
															</div>
														) : (
															<span className="text-muted-foreground">—</span>
														)}
													</TableCell>
													<TableCell className="text-xs whitespace-nowrap">
														<div>
															Complete {formatElapsed(row.approvalToCompletedSeconds)}
														</div>
														<div className="text-muted-foreground">
															Sync {formatElapsed(row.completedToSyncedSeconds)}
														</div>
													</TableCell>
													<TableCell>
														<div className="flex flex-col items-start gap-1">
															<Badge variant={completionVariant(row.completionStatus)}>
																{completionLabel(row.completionStatus)}
															</Badge>
															<span className="text-muted-foreground text-xs">
																{scStatusLabel(row.scStatus)}
															</span>
														</div>
													</TableCell>
												</TableRow>
											))}
										</TableBody>
									</Table>
								</div>
							) : null}

							{data && data.total > 0 ? (
								<div className="flex items-center justify-between gap-3">
									<p className="text-muted-foreground text-xs">
										{pageStart.toLocaleString()}–{pageEnd.toLocaleString()} of{" "}
										{data.total.toLocaleString()}
									</p>
									<div className="flex gap-2">
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={offset === 0}
											onClick={() => setOffset(current => Math.max(0, current - PAGE_SIZE))}
										>
											Previous
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={offset + PAGE_SIZE >= data.total}
											onClick={() => setOffset(current => current + PAGE_SIZE)}
										>
											Next
										</Button>
									</div>
								</div>
							) : null}
						</TabsContent>

						<TabsContent value="pipeline">
							{entriesTab === "pipeline" ? (
								<AdminNotarizationUploadProgress
									from={from}
									to={to}
									q={q}
									enpUserId={enpUserId}
									embedded
								/>
							) : null}
						</TabsContent>
					</Tabs>
				</CardContent>
			</Card>

			<Sheet
				open={breakdownRow !== null}
				onOpenChange={open => {
					if (!open) setBreakdownRow(null)
				}}
			>
				<SheetContent side="right" className="overflow-y-auto sm:max-w-md">
					{breakdownRow?.qreditsConsumed ? (
						<>
							<SheetHeader>
								<SheetTitle>Qredits consumed</SheetTitle>
								<SheetDescription className="break-words">
									{breakdownRow.title} · {breakdownRow.enpName}
								</SheetDescription>
							</SheetHeader>
							<div className="px-4 pb-6">
								<QreditsConsumedBreakdown charged={breakdownRow.qreditsConsumed} />
							</div>
						</>
					) : null}
				</SheetContent>
			</Sheet>
		</div>
	)
}

function formatChargedAt(iso: string | null): string | null {
	if (!iso) return null
	const d = parseISO(iso)
	return Number.isNaN(d.getTime()) ? null : format(d, "MMM d, yyyy h:mm a")
}

function QreditsConsumedBreakdown({ charged }: { charged: SessionQreditCharged }) {
	const chargedAt = formatChargedAt(charged.chargedAt)
	return (
		<div className="space-y-3 text-sm">
			<p className="text-muted-foreground text-xs leading-relaxed">
				{chargedAt
					? `Charged when the quote was paid (${chargedAt}).`
					: "Charged when the quote was paid."}
			</p>
			<ul className="space-y-1.5">
				{charged.lines.map((line, index) => (
					<li
						key={`${index}-${line.label}`}
						className="flex items-start justify-between gap-3 text-xs"
					>
						<span className="text-muted-foreground min-w-0 break-words">{line.label}</span>
						<span className="shrink-0 font-medium tabular-nums">
							{formatQreditsLabel(line.tokens)}
						</span>
					</li>
				))}
			</ul>
			<div className="border-border flex items-center justify-between border-t pt-2 font-semibold">
				<span>Total</span>
				<span className="tabular-nums">{formatQreditsLabel(charged.totalTokens)}</span>
			</div>
			{charged.postpaidTokens > 0 ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					{formatQreditsLabel(charged.coveredByBalanceTokens)} from balance ·{" "}
					{formatQreditsLabel(charged.postpaidTokens)} billed on postpaid statement
				</p>
			) : null}
		</div>
	)
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
	return (
		<Card>
			<CardHeader className="pb-2">
				<CardTitle className="text-muted-foreground text-sm font-medium">{label}</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-2xl font-semibold tabular-nums">{value}</p>
				<p className="text-muted-foreground mt-1 text-xs">{detail}</p>
			</CardContent>
		</Card>
	)
}

const hourlyChartConfig = {
	count: { label: "Acts", color: "var(--primary)" },
} satisfies ChartConfig

function formatHour(hour: number): string {
	const suffix = hour < 12 ? "AM" : "PM"
	return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`
}

function HourlyChart({ hours }: { hours: NotarizationLogsResult["byHour"] }) {
	// Always plot all 24 hours so an empty hour reads as zero, not as a missing column.
	const counts = new Map(hours.map(row => [row.hour, row.count]))
	const data = Array.from({ length: 24 }, (_, hour) => ({ hour, count: counts.get(hour) ?? 0 }))

	return (
		<ChartContainer config={hourlyChartConfig} className="h-[220px] w-full">
			<BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis
					dataKey="hour"
					tickLine={false}
					axisLine={false}
					interval={2}
					tickFormatter={formatHour}
					tick={{ fontSize: 11 }}
				/>
				<YAxis
					allowDecimals={false}
					tickLine={false}
					axisLine={false}
					width={32}
					tick={{ fontSize: 11 }}
				/>
				<ChartTooltip
					cursor={{ fill: "var(--muted)", opacity: 0.6 }}
					content={
						<ChartTooltipContent
							labelFormatter={(_, payload) => {
								const hour = Number(payload?.[0]?.payload?.hour ?? 0)
								return `${formatHour(hour)} – ${formatHour((hour + 1) % 24)}`
							}}
						/>
					}
				/>
				<Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={32} />
			</BarChart>
		</ChartContainer>
	)
}
