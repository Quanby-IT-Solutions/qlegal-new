"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	formatFeesCharged,
	type AdminMonthlyBookSubmission,
	type UserProfile,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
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
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"
import {
	useAdminEnpNotarialBookQuery,
	useAdminMonthlyBookSubmissionsQuery,
} from "@/features/admin/api/admin-enp-notarial-books.hooks"
import {
	ACT_TYPE_LABELS,
	buildEnbActiveFilterChips,
	buildEnbDeadlineCallout,
	clearEnbFilterChip,
	collectEnbActTypes,
	collectEnbRegions,
	EMPTY_ENB_OVERSIGHT_FILTERS,
	ENB_ENTRIES_FILTER_OPTIONS,
	ENB_OVERSIGHT_PAGE_SIZE,
	ENB_STATUS_FILTER_OPTIONS,
	enbOversightStatusBadgeClass,
	enbOversightStatusLabel,
	filterEnbOversightRows,
	formatEnbMonthLabel,
	formatEnbShortMonthLabel,
	formatEnbSubmittedOn,
	resolveEnbOversightStatus,
	resolveEnbScSync,
	sortEnbOversightRows,
	summarizeEnbOversightRows,
	type EnbOversightFilters,
	type EnbOversightSortKey,
	type EnbOversightSummaryCard,
} from "@/features/admin/lib/admin-enp-notarial-books-oversight"
import {
	downloadAdminEnbOversightExport,
	type EnbOversightEntryDetail,
	type EnbOversightExportFormat,
} from "@/features/admin/lib/export-admin-enp-notarial-books"
import { displayDocNo, type RegistryAct } from "@/features/registry/lib/fixtures"
import { mapApiRegistryActToRow } from "@/features/registry/lib/map-api-registry-act"
import {
	bookYearKey,
	buildBookFilterOptions,
	currentBookYearKey,
	labelForBookYearKey,
	shiftBookYearKey,
	type BookYearKey,
} from "@/features/registry/lib/notarial-book-filters"
import {
	buildNotarialRegisterHtml,
	openNotarialRegisterPrintWindow,
} from "@/features/registry/lib/notarial-register-export"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const client = orpcClient as any

function bookStatus(act: RegistryAct): string {
	if (act.completionStatus === "void") return "void"
	if (act.completionStatus === "completed") return "notarized"
	if (act.appointmentStatus === "cancelled") return "cancelled"
	if (act.completionStatus === "incomplete") return "not completed"
	return "notarized"
}

function formatFee(act: RegistryAct): string {
	return formatFeesCharged({
		feePhp: act.quotedFeePhp === undefined ? act.fee : act.quotedFeePhp,
		edstAmountPhp: act.edstAmountPhp,
		positiveFeeLabel: act.fee.toLocaleString("en-PH", { style: "currency", currency: "PHP" }),
	})
}

function FilterFields({
	filters,
	setFilters,
	regions,
	actTypes,
	idPrefix,
}: {
	filters: EnbOversightFilters
	setFilters: React.Dispatch<React.SetStateAction<EnbOversightFilters>>
	regions: string[]
	actTypes: string[]
	idPrefix: string
}) {
	return (
		<>
			<div className="grid min-w-[12rem] flex-1 gap-1.5">
				<Label htmlFor={`${idPrefix}-search`} className="text-[13px] font-medium text-muted-foreground">
					Search
				</Label>
				<Input
					id={`${idPrefix}-search`}
					value={filters.search}
					onChange={event => setFilters(prev => ({ ...prev, search: event.target.value }))}
					placeholder="Name or commission no."
					className="h-9 text-sm"
				/>
			</div>
			<div className="grid min-w-[10rem] gap-1.5">
				<Label htmlFor={`${idPrefix}-status`} className="text-[13px] font-medium text-muted-foreground">
					Status
				</Label>
				<Select
					value={filters.status}
					onValueChange={value => {
						if (!value) return
						setFilters(prev => ({
							...prev,
							status: value as EnbOversightFilters["status"],
							summaryCard:
								prev.summaryCard === "not_submitted" ||
								prev.summaryCard === "submitted" ||
								prev.summaryCard === "sync_failed"
									? null
									: prev.summaryCard,
						}))
					}}
				>
					<SelectTrigger id={`${idPrefix}-status`} className="h-9 w-full min-w-[10rem]">
						<SelectValue>
							{(value: string | null) =>
								ENB_STATUS_FILTER_OPTIONS.find(option => option.value === value)?.label ?? "All"
							}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{ENB_STATUS_FILTER_OPTIONS.map(option => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="grid min-w-[10rem] gap-1.5">
				<Label htmlFor={`${idPrefix}-region`} className="text-[13px] font-medium text-muted-foreground">
					Region / Location
				</Label>
				<Select
					value={filters.region}
					onValueChange={value => {
						if (value) setFilters(prev => ({ ...prev, region: value }))
					}}
				>
					<SelectTrigger id={`${idPrefix}-region`} className="h-9 w-full min-w-[10rem]">
						<SelectValue>
							{(value: string | null) => (!value || value === "all" ? "All regions" : value)}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All regions</SelectItem>
						{regions.map(region => (
							<SelectItem key={region} value={region}>
								{region}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="grid min-w-[10rem] gap-1.5">
				<Label htmlFor={`${idPrefix}-act-type`} className="text-[13px] font-medium text-muted-foreground">
					Act type
				</Label>
				<Select
					value={filters.actType}
					onValueChange={value => {
						if (value) setFilters(prev => ({ ...prev, actType: value }))
					}}
				>
					<SelectTrigger id={`${idPrefix}-act-type`} className="h-9 w-full min-w-[10rem]">
						<SelectValue>
							{(value: string | null) =>
								!value || value === "all" ? "All act types" : (ACT_TYPE_LABELS[value] ?? value)
							}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All act types</SelectItem>
						{actTypes.map(type => (
							<SelectItem key={type} value={type}>
								{ACT_TYPE_LABELS[type] ?? type}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="grid min-w-[8rem] gap-1.5">
				<Label htmlFor={`${idPrefix}-entries`} className="text-[13px] font-medium text-muted-foreground">
					Entries
				</Label>
				<Select
					value={filters.entries}
					onValueChange={value => {
						if (!value) return
						setFilters(prev => ({
							...prev,
							entries: value as EnbOversightFilters["entries"],
							summaryCard: prev.summaryCard === "zero_entries" ? null : prev.summaryCard,
						}))
					}}
				>
					<SelectTrigger id={`${idPrefix}-entries`} className="h-9 w-full min-w-[8rem]">
						<SelectValue>
							{(value: string | null) =>
								ENB_ENTRIES_FILTER_OPTIONS.find(option => option.value === value)?.label ?? "Any"
							}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{ENB_ENTRIES_FILTER_OPTIONS.map(option => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</>
	)
}

function SortableHead({
	label,
	sortKey,
	activeKey,
	direction,
	onSort,
}: {
	label: string
	sortKey: EnbOversightSortKey
	activeKey: EnbOversightSortKey
	direction: "asc" | "desc"
	onSort: (key: EnbOversightSortKey) => void
}) {
	const active = activeKey === sortKey
	return (
		<TableHead className="sticky top-0 z-10 bg-muted">
			<button
				type="button"
				className="inline-flex items-center gap-1 text-left text-[13px] font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				onClick={() => onSort(sortKey)}
				aria-label={`Sort by ${label}`}
			>
				{label}
				<span className="text-muted-foreground" aria-hidden>
					{active ? (direction === "asc" ? "↑" : "↓") : "↕"}
				</span>
			</button>
		</TableHead>
	)
}

export function AdminEnpNotarialBooksContent() {
	const [enpUserId, setEnpUserId] = React.useState("")
	const [selectedLedgerMeta, setSelectedLedgerMeta] = React.useState<{
		name: string
		commissionNumber: string | null
		location: string | null
	} | null>(null)
	const bookQ = useAdminEnpNotarialBookQuery(enpUserId)

	const defaultMonth = React.useMemo(() => shiftBookYearKey(currentBookYearKey(), -1), [])
	const [submissionMonth, setSubmissionMonth] = React.useState<BookYearKey>(defaultMonth)
	const submissionsQ = useAdminMonthlyBookSubmissionsQuery(submissionMonth)

	const [filters, setFilters] = React.useState<EnbOversightFilters>(EMPTY_ENB_OVERSIGHT_FILTERS)
	const [sortKey, setSortKey] = React.useState<EnbOversightSortKey>("name")
	const [sortDir, setSortDir] = React.useState<"asc" | "desc">("asc")
	const [page, setPage] = React.useState(0)
	const [filtersOpen, setFiltersOpen] = React.useState(false)
	const [exportOpen, setExportOpen] = React.useState(false)
	const [exportFormat, setExportFormat] = React.useState<EnbOversightExportFormat>("csv")
	const [exportScope, setExportScope] = React.useState<"filtered" | "all">("filtered")
	const [includeEntryDetails, setIncludeEntryDetails] = React.useState(false)
	const [exporting, setExporting] = React.useState(false)

	const submissions = React.useMemo(() => submissionsQ.data ?? [], [submissionsQ.data])

	React.useEffect(() => {
		setPage(0)
	}, [submissionMonth, filters, sortKey, sortDir])

	const summary = React.useMemo(() => summarizeEnbOversightRows(submissions), [submissions])
	const regions = React.useMemo(() => collectEnbRegions(submissions), [submissions])
	const actTypes = React.useMemo(() => collectEnbActTypes(submissions), [submissions])
	const filtered = React.useMemo(
		() => filterEnbOversightRows(submissions, filters),
		[submissions, filters]
	)
	const sorted = React.useMemo(
		() => sortEnbOversightRows(filtered, sortKey, sortDir),
		[filtered, sortKey, sortDir]
	)
	const pageCount = Math.max(1, Math.ceil(sorted.length / ENB_OVERSIGHT_PAGE_SIZE))
	const safePage = Math.min(page, pageCount - 1)
	const pageRows = sorted.slice(
		safePage * ENB_OVERSIGHT_PAGE_SIZE,
		safePage * ENB_OVERSIGHT_PAGE_SIZE + ENB_OVERSIGHT_PAGE_SIZE
	)
	const rangeStart = sorted.length === 0 ? 0 : safePage * ENB_OVERSIGHT_PAGE_SIZE + 1
	const rangeEnd = Math.min(sorted.length, (safePage + 1) * ENB_OVERSIGHT_PAGE_SIZE)

	const activeChips = React.useMemo(() => buildEnbActiveFilterChips(filters), [filters])
	const deadline = React.useMemo(() => buildEnbDeadlineCallout(submissionMonth), [submissionMonth])
	const monthLabel = formatEnbMonthLabel(submissionMonth)
	const shortMonth = formatEnbShortMonthLabel(submissionMonth)
	const hasActiveFilters = activeChips.length > 0

	const mappedActs = React.useMemo(() => {
		const acts = bookQ.data?.acts ?? []
		return acts.map(mapApiRegistryActToRow)
	}, [bookQ.data?.acts])

	const ledgerBookOptions = React.useMemo(
		() => buildBookFilterOptions(mappedActs, { recentMonthCount: 24 }),
		[mappedActs]
	)

	const [ledgerBookKey, setLedgerBookKey] = React.useState<BookYearKey | null>(null)
	const selectedEnpForBookRef = React.useRef("")

	React.useEffect(() => {
		if (!enpUserId) {
			selectedEnpForBookRef.current = ""
			setLedgerBookKey(null)
			return
		}
		const enpChanged = selectedEnpForBookRef.current !== enpUserId
		if (enpChanged) selectedEnpForBookRef.current = enpUserId

		setLedgerBookKey(prev => {
			if (!enpChanged && prev && ledgerBookOptions.some(option => option.value === prev)) {
				return prev
			}
			// Prefer the oversight submission month; if that month has no entries, first month with entries.
			const submissionOption = ledgerBookOptions.find(option => option.value === submissionMonth)
			if (submissionOption && submissionOption.entryCount > 0) {
				return submissionMonth
			}
			const withEntries = ledgerBookOptions.filter(option => option.entryCount > 0)
			return withEntries[0]?.value ?? submissionMonth
		})
	}, [enpUserId, ledgerBookOptions, submissionMonth])

	const ledgerRows = React.useMemo(() => {
		const filteredActs = ledgerBookKey
			? mappedActs.filter(act => bookYearKey(act) === ledgerBookKey)
			: mappedActs
		return filteredActs.sort((a, b) => a.registryNo.localeCompare(b.registryNo))
	}, [mappedActs, ledgerBookKey])

	const handleSort = React.useCallback((key: EnbOversightSortKey) => {
		setSortKey(prev => {
			if (prev === key) {
				setSortDir(dir => (dir === "asc" ? "desc" : "asc"))
				return prev
			}
			setSortDir("asc")
			return key
		})
	}, [])

	const toggleSummaryCard = React.useCallback((card: EnbOversightSummaryCard) => {
		setFilters(prev => {
			if (card === "total") {
				return { ...EMPTY_ENB_OVERSIGHT_FILTERS, search: prev.search }
			}
			const nextCard = prev.summaryCard === card ? null : card
			const next: EnbOversightFilters = {
				...prev,
				summaryCard: nextCard,
			}
			if (card === "not_submitted") {
				next.status = nextCard ? "not_submitted" : "all"
			} else if (card === "submitted") {
				next.status = nextCard ? "submitted" : "all"
			} else if (card === "sync_failed") {
				next.status = nextCard ? "sync_failed" : "all"
			} else if (card === "zero_entries") {
				next.entries = nextCard ? "no_entries" : "any"
			}
			return next
		})
	}, [])

	const handleExportLedger = React.useCallback(() => {
		const book = bookQ.data
		if (!book || ledgerRows.length === 0) return
		try {
			const html = buildNotarialRegisterHtml(ledgerRows, {
				profile: {
					name: book.profile.name,
					namePrefix: book.profile.namePrefix,
					rollNumber: book.profile.rollNumber,
					commissionNumber: book.profile.commissionNumber,
					rollDate: book.profile.rollDate,
					commissionExpiry: book.profile.commissionExpiry,
					officeAddress: book.profile.officeAddress,
				} as UserProfile,
				assetOrigin: window.location.origin,
				enpSignatureImageData: book.ledgerSignatureImageData,
				enfAccreditationNo: book.enfAccreditationNo ?? undefined,
				bookYearKey: ledgerBookKey,
			})
			openNotarialRegisterPrintWindow(html)
			if (!book.ledgerSignatureImageData) {
				toast.info("This ENP has no ENP Digital Signature on file. The certification box will be blank.")
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "Could not open the ledger"
			toast.error(message)
		}
	}, [bookQ.data, ledgerRows, ledgerBookKey])

	const viewBook = React.useCallback((row: AdminMonthlyBookSubmission) => {
		setEnpUserId(row.enpUserId)
		setSelectedLedgerMeta({
			name: row.name,
			commissionNumber: row.commissionNumber,
			location: row.location,
		})
		requestAnimationFrame(() => {
			document
				.getElementById("admin-enb-ledger")
				?.scrollIntoView({ behavior: "smooth", block: "start" })
		})
	}, [])

	const closeLedger = React.useCallback(() => {
		setEnpUserId("")
		setSelectedLedgerMeta(null)
		setLedgerBookKey(null)
	}, [])

	const loadEntryDetails = React.useCallback(
		async (
			rows: AdminMonthlyBookSubmission[]
		): Promise<{ details: EnbOversightEntryDetail[]; failedEnpCount: number }> => {
			const details: EnbOversightEntryDetail[] = []
			let failedEnpCount = 0
			for (const row of rows) {
				try {
					const book = await client.registry.getAdminEnpBook({ enpUserId: row.enpUserId })
					const acts: RegistryAct[] = (book?.acts ?? []).map(mapApiRegistryActToRow)
					const monthActs = acts.filter(act => bookYearKey(act) === submissionMonth)
					for (const act of monthActs) {
						details.push({
							enpUserId: row.enpUserId,
							enpName: row.name,
							commissionNumber: row.commissionNumber,
							docNo: displayDocNo(act),
							date: act.date,
							documentTitle: act.documentTitle,
							principal: act.principals.map(principal => principal.name).join(", ") || "—",
							actType: ACT_TYPE_LABELS[act.actType] ?? act.actType,
							fee: formatFee(act),
							status: bookStatus(act),
						})
					}
				} catch {
					failedEnpCount += 1
				}
			}
			return { details, failedEnpCount }
		},
		[submissionMonth]
	)

	const handleDownloadExport = React.useCallback(async () => {
		const baseRows = exportScope === "filtered" ? filtered : submissions
		const exportRows = sortEnbOversightRows(baseRows, sortKey, sortDir)
		if (exportRows.length === 0) {
			toast.error("No ENPs to export.")
			return
		}
		setExporting(true)
		try {
			let details: EnbOversightEntryDetail[] = []
			if (includeEntryDetails) {
				const loaded = await loadEntryDetails(exportRows)
				details = loaded.details
				if (loaded.failedEnpCount > 0) {
					toast.warning(
						`Could not load entry details for ${loaded.failedEnpCount} ENP${loaded.failedEnpCount === 1 ? "" : "s"}. Summary rows are still included.`
					)
				}
			}
			const scopeLabel =
				exportScope === "filtered"
					? `${exportRows.length} ENPs · ${shortMonth}${hasActiveFilters ? " · current filters" : ""}`
					: `${exportRows.length} ENPs · ${shortMonth} · all ENPs`
			await downloadAdminEnbOversightExport(
				exportRows,
				details,
				{
					scopeLabel,
					bookYearKey: submissionMonth,
					includeEntryDetails,
				},
				exportFormat
			)
			toast.success(
				`Exported ${exportRows.length} ENP${exportRows.length === 1 ? "" : "s"} as ${exportFormat.toUpperCase()}.`
			)
			setExportOpen(false)
		} catch (error) {
			const message = error instanceof Error ? error.message : "Could not generate export"
			toast.error(message)
		} finally {
			setExporting(false)
		}
	}, [
		exportScope,
		filtered,
		submissions,
		sortKey,
		sortDir,
		includeEntryDetails,
		loadEntryDetails,
		shortMonth,
		hasActiveFilters,
		submissionMonth,
		exportFormat,
	])

	const summaryCards: {
		id: EnbOversightSummaryCard
		value: number
		label: string
		hint?: string
		valueClassName?: string
	}[] = [
		{ id: "total", value: summary.total, label: "Total ENPs" },
		{ id: "submitted", value: summary.submitted, label: "Submitted" },
		{
			id: "not_submitted",
			value: summary.notSubmitted,
			label: "Not submitted",
			valueClassName: "text-orange-800 dark:text-orange-300",
		},
		{
			id: "sync_failed",
			value: summary.syncFailed,
			label: "Sync failed",
			valueClassName: "text-red-700 dark:text-red-400",
		},
		{
			id: "zero_entries",
			value: summary.zeroEntries,
			label: "Zero entries",
			hint: "Still requires submission",
		},
	]

	const exportCount = exportScope === "filtered" ? filtered.length : submissions.length

	return (
		<div className="space-y-6 text-sm text-foreground">
			<section className="space-y-4">
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="max-w-3xl space-y-1">
						<h2 className="text-[26px] leading-tight font-semibold tracking-tight text-foreground">
							ENP Notarial Books
						</h2>
						<p className="text-[14px] text-muted-foreground">
							Monitor every ENP&apos;s monthly Electronic Notarial Book (ENB) submission to the
							Supreme Court — including ENPs with zero entries.
						</p>
					</div>
					<div
						className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-card"
						role="group"
						aria-label="Reporting month"
					>
						<button
							type="button"
							className="px-3 py-2 text-base text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							aria-label="Previous month"
							onClick={() => setSubmissionMonth(prev => shiftBookYearKey(prev, -1))}
						>
							‹
						</button>
						<span className="min-w-[130px] px-2 text-center text-sm font-semibold">
							{monthLabel}
						</span>
						<button
							type="button"
							className="px-3 py-2 text-base text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							aria-label="Next month"
							onClick={() => setSubmissionMonth(prev => shiftBookYearKey(prev, 1))}
						>
							›
						</button>
					</div>
				</div>

				{deadline ? (
					<div className="rounded-lg border border-l-4 border-primary/30 border-l-primary bg-primary/5 px-4 py-3 text-foreground">
						<p className="text-[15px] font-semibold">{deadline.headline}</p>
						<p className="mt-0.5 text-[14px] text-muted-foreground">{deadline.detail}</p>
					</div>
				) : null}

				<div className="grid grid-cols-2 gap-3 md:grid-cols-5">
					{summaryCards.map(card => {
						const active =
							card.id === "total"
								? !filters.summaryCard || filters.summaryCard === "total"
								: filters.summaryCard === card.id
						return (
							<button
								key={card.id}
								type="button"
								onClick={() => toggleSummaryCard(card.id)}
								aria-pressed={active}
								className={cn(
									"rounded-[10px] border bg-card px-4 py-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
									active
										? "border-2 border-primary bg-primary/10"
										: "border-border hover:border-border"
								)}
							>
								<div
									className={cn(
										"text-[26px] leading-none font-bold tabular-nums",
										card.valueClassName
									)}
								>
									{card.value}
								</div>
								<div className="mt-1 text-[14px] font-medium text-muted-foreground">{card.label}</div>
								{card.hint ? (
									<div className="mt-0.5 text-[12px] text-muted-foreground">{card.hint}</div>
								) : null}
								{active && card.id !== "total" ? (
									<div className="mt-0.5 text-[12px] text-muted-foreground">Filter active</div>
								) : null}
							</button>
						)
					})}
				</div>

				<div className="overflow-hidden rounded-xl border border-border bg-card">
					<div className="hidden flex-wrap items-end gap-3 border-b border-border p-4 md:flex">
						<FilterFields
							filters={filters}
							setFilters={setFilters}
							regions={regions}
							actTypes={actTypes}
							idPrefix="desktop"
						/>
					</div>

					<div className="flex items-center gap-2 border-b border-border p-3 md:hidden">
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setFiltersOpen(true)}
							aria-label={`Open filters${activeChips.length ? `, ${activeChips.length} active` : ""}`}
						>
							☰ Filters{activeChips.length > 0 ? ` (${activeChips.length})` : ""}
						</Button>
					</div>

					<div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
						<span className="text-[13px] text-muted-foreground">Active filters:</span>
						{activeChips.length === 0 ? (
							<span className="text-[13px] text-muted-foreground">None</span>
						) : (
							<>
								{activeChips.map(chip => (
									<button
										key={chip.id}
										type="button"
										className="rounded-full bg-primary/15 px-2.5 py-1 text-[13px] text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
										aria-label={`Remove filter ${chip.label}`}
										onClick={() => setFilters(prev => clearEnbFilterChip(prev, chip.id))}
									>
										{chip.label} ✕
									</button>
								))}
								<button
									type="button"
									className="text-[13px] font-semibold text-primary underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
									onClick={() => setFilters(EMPTY_ENB_OVERSIGHT_FILTERS)}
								>
									Clear all
								</button>
							</>
						)}
					</div>

					<div className="relative flex flex-wrap items-center justify-between gap-3 px-4 py-3">
						<div className="text-[14px]">
							<span className="font-semibold">
								Showing {filtered.length} ENP{filtered.length === 1 ? "" : "s"}
							</span>{" "}
							<span className="text-muted-foreground">
								{hasActiveFilters ? "matching current filters" : `· all ENPs, ${shortMonth}`}
							</span>
						</div>

						<Popover open={exportOpen} onOpenChange={setExportOpen}>
							<PopoverTrigger
								render={
									<Button
										type="button"
										variant="outline"
										className="border-primary font-semibold text-primary"
										aria-haspopup="dialog"
									/>
								}
							>
								⤓ Export {filtered.length} ENP{filtered.length === 1 ? "" : "s"} ▾
							</PopoverTrigger>
							<PopoverContent align="end" className="w-[360px] gap-3 p-4">
								<h3 className="text-[15px] font-semibold">Export ENP notarial books</h3>
								<fieldset className="space-y-2">
									<legend className="text-[13px] font-semibold">Format</legend>
									<div className="flex gap-1.5">
										{(["csv", "pdf", "xlsx"] as const).map(format => (
											<button
												key={format}
												type="button"
												onClick={() => setExportFormat(format)}
												className={cn(
													"flex-1 rounded-md border px-2 py-1.5 text-center text-[13px] font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
													exportFormat === format
														? "border-primary bg-primary text-primary-foreground"
														: "border-border bg-card text-foreground"
												)}
												aria-pressed={exportFormat === format}
											>
												{format.toUpperCase()}
											</button>
										))}
									</div>
								</fieldset>
								<fieldset className="space-y-2">
									<legend className="text-[13px] font-semibold">Scope</legend>
									<RadioGroup
										value={exportScope}
										onValueChange={value => {
											if (value === "filtered" || value === "all") setExportScope(value)
										}}
										className="gap-2"
									>
										<label className="flex cursor-pointer items-start gap-2">
											<RadioGroupItem value="filtered" className="mt-0.5" />
											<span>
												<span className="font-semibold">Current filters</span>
												<br />
												<span className="text-[13px] text-muted-foreground">
													{filtered.length} ENPs · {shortMonth}
													{hasActiveFilters ? " · filtered" : ""}
												</span>
											</span>
										</label>
										<label className="flex cursor-pointer items-start gap-2">
											<RadioGroupItem value="all" className="mt-0.5" />
											<span>
												<span className="font-semibold">All ENPs</span>
												<br />
												<span className="text-[13px] text-muted-foreground">
													{submissions.length} ENPs · {shortMonth}
												</span>
											</span>
										</label>
									</RadioGroup>
								</fieldset>
								<label className="flex cursor-pointer items-start gap-2 text-[13px]">
									<Checkbox
										checked={includeEntryDetails}
										onCheckedChange={checked => setIncludeEntryDetails(checked === true)}
										className="mt-0.5"
									/>
									<span>Include entry details (one row per notarial act)</span>
								</label>
								<p className="rounded-md bg-muted p-2 text-[12px] text-muted-foreground">
									ⓘ Export follows the filters applied above. Change filters to change what&apos;s
									exported.
								</p>
								<Button
									type="button"
									className="w-full bg-primary font-semibold hover:bg-primary/90"
									disabled={exporting || exportCount === 0}
									onClick={() => void handleDownloadExport()}
								>
									{exporting
										? "Preparing…"
										: `Download ${exportFormat.toUpperCase()} · ${exportCount} ENP${exportCount === 1 ? "" : "s"}`}
								</Button>
							</PopoverContent>
						</Popover>
					</div>

					{submissionsQ.isLoading ? (
						<p className="px-4 py-6 text-muted-foreground">Loading ENP notarial books…</p>
					) : null}
					{submissionsQ.isError ? (
						<p className="text-destructive px-4 py-6">
							Could not load ENP notarial books.
							{submissionsQ.error instanceof Error && submissionsQ.error.message
								? ` ${submissionsQ.error.message}`
								: ""}
						</p>
					) : null}

					{submissionsQ.isSuccess ? (
						<>
							<div className="hidden md:block">
								<div className="max-h-[560px] overflow-auto">
									<Table>
										<TableHeader>
											<TableRow>
												<SortableHead
													label="ENP"
													sortKey="name"
													activeKey={sortKey}
													direction={sortDir}
													onSort={handleSort}
												/>
												<SortableHead
													label="Location"
													sortKey="location"
													activeKey={sortKey}
													direction={sortDir}
													onSort={handleSort}
												/>
												<SortableHead
													label="Entries this month"
													sortKey="entries"
													activeKey={sortKey}
													direction={sortDir}
													onSort={handleSort}
												/>
												<SortableHead
													label="Status"
													sortKey="status"
													activeKey={sortKey}
													direction={sortDir}
													onSort={handleSort}
												/>
												<SortableHead
													label="Submitted on"
													sortKey="submittedOn"
													activeKey={sortKey}
													direction={sortDir}
													onSort={handleSort}
												/>
												<SortableHead
													label="SC sync"
													sortKey="scSync"
													activeKey={sortKey}
													direction={sortDir}
													onSort={handleSort}
												/>
												<TableHead className="sticky top-0 z-10 bg-muted text-[13px] text-muted-foreground">
													Action
												</TableHead>
											</TableRow>
										</TableHeader>
										<TableBody>
											{pageRows.length === 0 ? (
												<TableRow>
													<TableCell colSpan={7} className="text-muted-foreground">
														No ENPs match the current filters for {monthLabel}.
													</TableCell>
												</TableRow>
											) : (
												pageRows.map(row => {
													const status = resolveEnbOversightStatus(row)
													const sync = resolveEnbScSync(row)
													return (
														<TableRow key={row.enpUserId}>
															<TableCell>
																<div className="font-semibold">{row.name}</div>
																<div className="text-[13px] text-muted-foreground">
																	{row.commissionNumber ?? "—"}
																</div>
															</TableCell>
															<TableCell>{row.location ?? "—"}</TableCell>
															<TableCell className="font-semibold tabular-nums">
																{row.entryCount === 0 ? (
																	<span className="font-semibold text-orange-800 dark:text-orange-300">0 entries</span>
																) : (
																	row.entryCount
																)}
															</TableCell>
															<TableCell>
																<Badge
																	className={cn(
																		"h-auto rounded-full px-2.5 py-0.5 text-[13px] font-semibold",
																		enbOversightStatusBadgeClass(status)
																	)}
																>
																	{enbOversightStatusLabel(status)}
																</Badge>
															</TableCell>
															<TableCell>{formatEnbSubmittedOn(row)}</TableCell>
															<TableCell>
																<span
																	className={cn(
																		sync.kind === "synced" && "text-green-700 dark:text-green-400",
																		sync.kind === "failed" && "font-semibold text-red-700 dark:text-red-400",
																		sync.kind === "none" && "text-muted-foreground"
																	)}
																>
																	{sync.label}
																</span>
															</TableCell>
															<TableCell className="whitespace-nowrap">
																<Button
																	type="button"
																	variant="outline"
																	size="sm"
																	onClick={() => viewBook(row)}
																>
																	View book
																</Button>
																<DropdownMenu>
																	<DropdownMenuTrigger
																		render={
																			<Button
																				type="button"
																				variant="ghost"
																				size="icon-sm"
																				className="ml-1"
																				aria-label={`More actions for ${row.name}`}
																			/>
																		}
																	>
																		⋯
																	</DropdownMenuTrigger>
																	<DropdownMenuContent align="end">
																		<DropdownMenuItem
																			onClick={async () => {
																				const text = row.commissionNumber ?? row.enpUserId
																				try {
																					await navigator.clipboard.writeText(text)
																					toast.success("Copied to clipboard.")
																				} catch {
																					toast.error("Could not copy.")
																				}
																			}}
																		>
																			Copy commission no.
																		</DropdownMenuItem>
																	</DropdownMenuContent>
																</DropdownMenu>
															</TableCell>
														</TableRow>
													)
												})
											)}
										</TableBody>
									</Table>
								</div>
							</div>

							<div className="md:hidden">
								{pageRows.length === 0 ? (
									<p className="px-4 py-6 text-muted-foreground">
										No ENPs match the current filters for {monthLabel}.
									</p>
								) : (
									pageRows.map(row => {
										const status = resolveEnbOversightStatus(row)
										const sync = resolveEnbScSync(row)
										return (
											<div
												key={row.enpUserId}
												className="space-y-2 border-b border-border px-4 py-3.5"
											>
												<div className="flex items-start justify-between gap-2">
													<div>
														<div className="font-semibold">{row.name}</div>
														<div className="text-[13px] text-muted-foreground">
															{row.commissionNumber ?? "—"}
															{row.location ? ` · ${row.location}` : ""}
														</div>
													</div>
													<Badge
														className={cn(
															"h-auto shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold",
															enbOversightStatusBadgeClass(status)
														)}
													>
														{enbOversightStatusLabel(status)}
													</Badge>
												</div>
												<div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[13px]">
													<span>
														Entries:{" "}
														<b className={row.entryCount === 0 ? "text-orange-800 dark:text-orange-300" : undefined}>
															{row.entryCount === 0 ? "0 entries" : row.entryCount}
														</b>
													</span>
													<span>Submitted: {formatEnbSubmittedOn(row)}</span>
													<span
														className={cn(
															sync.kind === "synced" && "text-green-700 dark:text-green-400",
															sync.kind === "failed" && "font-semibold text-red-700 dark:text-red-400",
															sync.kind === "none" && "text-muted-foreground"
														)}
													>
														{sync.label}
													</span>
												</div>
												<Button
													type="button"
													variant="outline"
													className="w-full"
													onClick={() => viewBook(row)}
												>
													View book
												</Button>
											</div>
										)
									})
								)}
							</div>

							<div className="flex items-center justify-between gap-3 px-4 py-3 text-muted-foreground">
								<span>
									{rangeStart}–{rangeEnd} of {sorted.length}
								</span>
								<span className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={safePage <= 0}
										onClick={() => setPage(safePage - 1)}
									>
										‹ Prev
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={safePage >= pageCount - 1}
										onClick={() => setPage(safePage + 1)}
									>
										Next ›
									</Button>
								</span>
							</div>
						</>
					) : null}
				</div>
			</section>

			{enpUserId ? (
				<section id="admin-enb-ledger" className="scroll-mt-6 space-y-4">
					<div className="overflow-hidden rounded-xl border border-border bg-card">
						<div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3.5">
							<div className="min-w-0 space-y-1">
								<h2 className="text-base font-semibold text-foreground">
									{selectedLedgerMeta?.name ??
										bookQ.data?.profile.name ??
										"Notarial book"}
								</h2>
								<p className="text-muted-foreground text-sm">
									{[
										selectedLedgerMeta?.commissionNumber ??
											bookQ.data?.profile.commissionNumber,
										selectedLedgerMeta?.location,
									]
										.filter(Boolean)
										.join(" · ") || "—"}
								</p>
							</div>
							<Button type="button" variant="ghost" size="sm" onClick={closeLedger}>
								Close
							</Button>
						</div>

						<div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-3">
							<div className="grid min-w-[14rem] flex-1 gap-1.5">
								<label className="text-sm font-medium text-foreground" htmlFor="enp-ledger-book-select">
									Book
								</label>
								<p className="text-muted-foreground text-xs">
									Same register the ENP prints.
								</p>
								<Select
									value={ledgerBookKey}
									onValueChange={value => {
										if (value) setLedgerBookKey(value as BookYearKey)
									}}
									disabled={!bookQ.data || bookQ.isLoading}
								>
									<SelectTrigger id="enp-ledger-book-select" className="w-full max-w-sm">
										<SelectValue>
											{(value: string | null) => {
												if (!value) {
													return bookQ.isLoading
														? "Loading books…"
														: bookQ.data
															? "Select a monthly book"
															: "—"
												}
												const option = ledgerBookOptions.find(item => item.value === value)
												return option?.label ?? labelForBookYearKey(value as BookYearKey)
											}}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{ledgerBookOptions.map(option => (
											<SelectItem key={option.value} value={option.value}>
												{option.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<Button
								type="button"
								onClick={handleExportLedger}
								disabled={
									bookQ.isLoading || bookQ.isError || !bookQ.data || ledgerRows.length === 0
								}
							>
								Export ledger
							</Button>
						</div>

						<div className="space-y-3 px-4 py-4">
							{bookQ.isLoading ? (
								<p className="text-muted-foreground text-sm">Loading the book…</p>
							) : null}
							{bookQ.isError ? (
								<div className="flex flex-wrap items-center gap-3">
									<p className="text-destructive text-sm">
										Could not load this notarial book.
									</p>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => void bookQ.refetch()}
									>
										Retry
									</Button>
								</div>
							) : null}

							{bookQ.data ? (
								<div className="space-y-2">
									<p className="text-muted-foreground text-sm">
										{ledgerRows.length} {ledgerRows.length === 1 ? "entry" : "entries"} in{" "}
										{bookQ.data.profile.name}
										&apos;s {ledgerBookKey ? labelForBookYearKey(ledgerBookKey) : "book"}.
										Pending reservations stay out of this list and out of the export.
									</p>
									<div className="overflow-x-auto rounded-lg border border-border">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead>Doc No.</TableHead>
													<TableHead>Date</TableHead>
													<TableHead>Document</TableHead>
													<TableHead>Principal</TableHead>
													<TableHead>Fee</TableHead>
													<TableHead>Status</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{ledgerRows.length === 0 ? (
													<TableRow>
														<TableCell colSpan={6} className="text-muted-foreground">
															This book has no entries to export.
														</TableCell>
													</TableRow>
												) : (
													ledgerRows.map(act => (
														<TableRow key={act.id}>
															<TableCell>{displayDocNo(act)}</TableCell>
															<TableCell>{act.date}</TableCell>
															<TableCell>{act.documentTitle}</TableCell>
															<TableCell>
																{act.principals.map(principal => principal.name).join(", ") ||
																	"—"}
															</TableCell>
															<TableCell>{formatFee(act)}</TableCell>
															<TableCell>{bookStatus(act)}</TableCell>
														</TableRow>
													))
												)}
											</TableBody>
										</Table>
									</div>
								</div>
							) : null}
						</div>
					</div>
				</section>
			) : null}

			<Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
				<SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto sm:max-w-none">
					<SheetHeader>
						<SheetTitle>Filters</SheetTitle>
						<SheetDescription>
							Narrow the ENP list by status, region, act type, or entries.
						</SheetDescription>
					</SheetHeader>
					<div className="grid gap-3 px-4 pb-4">
						<FilterFields
							filters={filters}
							setFilters={setFilters}
							regions={regions}
							actTypes={actTypes}
							idPrefix="mobile"
						/>
						<div className="flex gap-2 pt-2">
							<Button
								type="button"
								variant="outline"
								className="flex-1"
								onClick={() => setFilters(EMPTY_ENB_OVERSIGHT_FILTERS)}
							>
								Clear all
							</Button>
							<Button type="button" className="flex-1" onClick={() => setFiltersOpen(false)}>
								Apply
							</Button>
						</div>
					</div>
				</SheetContent>
			</Sheet>
		</div>
	)
}
