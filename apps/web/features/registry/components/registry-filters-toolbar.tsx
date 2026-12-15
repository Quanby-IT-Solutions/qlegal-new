"use client"

import { useState, type ReactNode } from "react"
import {
	Add01Icon,
	Csv01Icon,
	FilterHorizontalFreeIcons,
	MoreHorizontalIcon,
	Pdf01Icon,
	Search01Icon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/core/components/ui/dropdown-menu"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import {
	Sheet,
	SheetContent,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { cn } from "@/core/lib/utils"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

import { REGISTRY_ACT_TYPE_LABELS, type RegistryActType } from "../lib/fixtures"
import {
	labelForBookYearKey,
	sortLabel,
	type BookFilterOption,
	type BookYearKey,
	type RegistryBookSort,
} from "../lib/notarial-book-filters"
import { LedgerSignatureDialog } from "./ledger-signature-dialog"

function FilterField({
	label,
	anchorId,
	htmlFor,
	children,
}: {
	label: string
	anchorId?: string
	htmlFor?: string
	children: ReactNode
}) {
	return (
		<div id={anchorId} className="flex min-w-0 flex-col gap-1.5">
			<Label htmlFor={htmlFor} className="text-muted-foreground text-xs font-medium">
				{label}
			</Label>
			{children}
		</div>
	)
}

/** The Monthly book, Sort and Act type controls. Shared by the desktop row and the mobile sheet. */
function FilterSelectFields({
	bookFilter,
	onBookFilterChange,
	bookOptions,
	activeBookKey,
	sortBy,
	onSortChange,
	actTypeFilter,
	onActTypeFilterChange,
	triggerClassName,
}: {
	bookFilter: BookYearKey | "all"
	onBookFilterChange: (value: BookYearKey | "all") => void
	bookOptions: BookFilterOption[]
	activeBookKey: BookYearKey
	sortBy: RegistryBookSort
	onSortChange: (value: RegistryBookSort) => void
	actTypeFilter: RegistryActType | "all"
	onActTypeFilterChange: (value: RegistryActType | "all") => void
	triggerClassName: string
}) {
	const bookFilterLabel =
		bookFilter === "all" ? "All monthly books" : labelForBookYearKey(bookFilter)

	const actTypeLabel =
		actTypeFilter === "all" ? "All act types" : REGISTRY_ACT_TYPE_LABELS[actTypeFilter]
	return (
		<>
			<FilterField label="Monthly book" anchorId={tourAnchors.notarialBookFilter}>
				<Select
					value={bookFilter}
					onValueChange={v => onBookFilterChange(v as BookYearKey | "all")}
				>
					<SelectTrigger className={triggerClassName}>
						<span className="truncate text-left text-sm">{bookFilterLabel}</span>
					</SelectTrigger>
					<SelectContent className="max-h-72">
						<SelectItem value="all">All monthly books</SelectItem>
						{bookOptions.map(option => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
								{option.value === activeBookKey ? " · current" : ""}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</FilterField>

			<FilterField label="Sort" anchorId={tourAnchors.notarialBookSort}>
				<Select value={sortBy} onValueChange={v => onSortChange(v as RegistryBookSort)}>
					<SelectTrigger className={triggerClassName}>
						<span className="truncate text-left text-sm">{sortLabel(sortBy)}</span>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="book">Latest page first</SelectItem>
						<SelectItem value="newest">Newest day first</SelectItem>
					</SelectContent>
				</Select>
			</FilterField>

			<FilterField label="Act type" anchorId={tourAnchors.notarialBookActType}>
				<Select
					value={actTypeFilter}
					onValueChange={v => onActTypeFilterChange(v as RegistryActType | "all")}
				>
					<SelectTrigger className={triggerClassName}>
						<span className="truncate text-left text-sm">{actTypeLabel}</span>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All act types</SelectItem>
						{(Object.keys(REGISTRY_ACT_TYPE_LABELS) as RegistryActType[]).map(k => (
							<SelectItem key={k} value={k}>
								{REGISTRY_ACT_TYPE_LABELS[k]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</FilterField>
		</>
	)
}

export function RegistryFiltersToolbar({
	search,
	onSearchChange,
	bookFilter,
	onBookFilterChange,
	bookOptions,
	activeBookKey,
	sortBy,
	onSortChange,
	actTypeFilter,
	onActTypeFilterChange,
	pendingSyncCount,
	onRecordIncomplete,
	onBulkSync,
	onExportCsv,
	onExportPdf,
	canEditLedgerSignature = true,
	readOnly = false,
}: {
	search: string
	onSearchChange: (value: string) => void
	bookFilter: BookYearKey | "all"
	onBookFilterChange: (value: BookYearKey | "all") => void
	bookOptions: BookFilterOption[]
	activeBookKey: BookYearKey
	sortBy: RegistryBookSort
	onSortChange: (value: RegistryBookSort) => void
	actTypeFilter: RegistryActType | "all"
	onActTypeFilterChange: (value: RegistryActType | "all") => void
	pendingSyncCount: number
	onRecordIncomplete: () => void
	onBulkSync: () => void
	onExportCsv: () => void
	onExportPdf: () => void
	/**
	 * The register signature printed on every export is the ENP's own. Secretaries acting for a
	 * covered ENP can export it but not replace or remove it (the server rejects it with a 403).
	 */
	canEditLedgerSignature?: boolean
	/**
	 * Secretaries have view-only access to a covered ENP's book: hides "Record incomplete act",
	 * "Sync all pending" and the ENP signature. Search, filters and exports stay.
	 */
	readOnly?: boolean
}) {
	const showLedgerSignature = canEditLedgerSignature && !readOnly
	const isMobile = useIsMobile()
	const [signatureOpen, setSignatureOpen] = useState(false)
	const [filtersOpen, setFiltersOpen] = useState(false)

	if (isMobile) {
		// Defaults mirror the initial state in RegistryContent: the current monthly book,
		// "Latest page first" and all act types.
		const activeFilterCount =
			(bookFilter !== activeBookKey ? 1 : 0) +
			(sortBy !== "book" ? 1 : 0) +
			(actTypeFilter !== "all" ? 1 : 0)

		return (
			<div
				data-testid="registry-filters-toolbar-mobile"
				className="space-y-3 rounded-lg border p-4"
			>
				<FilterField
					label="Search"
					anchorId={tourAnchors.notarialBookSearch}
					htmlFor="registry-search-mobile"
				>
					<div className="flex items-center gap-2">
						<div className="relative min-w-0 flex-1">
							<HugeiconsIcon
								icon={Search01Icon}
								className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
								strokeWidth={2}
							/>
							<Input
								id="registry-search-mobile"
								placeholder="Doc no., entry no., document, NRID…"
								value={search}
								onChange={e => onSearchChange(e.target.value)}
								className="h-11 rounded-xl pl-9 text-ellipsis"
							/>
						</div>
						<Button
							type="button"
							variant="outline"
							className="relative size-11 shrink-0 rounded-xl"
							aria-label="Filters"
							aria-haspopup="dialog"
							aria-describedby={activeFilterCount > 0 ? "registry-filters-active" : undefined}
							onClick={() => setFiltersOpen(true)}
						>
							<HugeiconsIcon icon={FilterHorizontalFreeIcons} className="size-5" strokeWidth={2} />
							{activeFilterCount > 0 ? (
								<>
									<span
										data-testid="registry-filters-badge"
										aria-hidden="true"
										className="bg-primary text-primary-foreground absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full text-[0.65rem] leading-none font-semibold"
									>
										{activeFilterCount}
									</span>
									<span id="registry-filters-active" className="sr-only">
										{activeFilterCount} {activeFilterCount === 1 ? "filter" : "filters"} active
									</span>
								</>
							) : null}
						</Button>
					</div>
				</FilterField>

				<div className="flex flex-wrap items-center gap-2 border-t pt-3">
					{readOnly ? null : (
						<Button
							id={tourAnchors.notarialBookRecordIncomplete}
							variant="outline"
							className="h-11 min-w-0 flex-1 rounded-xl"
							onClick={onRecordIncomplete}
						>
							<HugeiconsIcon icon={Add01Icon} className="size-4" strokeWidth={2} />
							Record incomplete act
						</Button>
					)}
					<DropdownMenu>
						<DropdownMenuTrigger
							render={<Button variant="outline" className="h-11 shrink-0 rounded-xl px-4" />}
						>
							<HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" strokeWidth={2} />
							More
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-52">
							{showLedgerSignature ? (
								<DropdownMenuItem className="min-h-11 gap-3" onClick={() => setSignatureOpen(true)}>
									<HugeiconsIcon icon={SignatureIcon} className="size-4" strokeWidth={2} />
									ENP signature
								</DropdownMenuItem>
							) : null}
							<DropdownMenuItem
								id={tourAnchors.notarialBookExportCsv}
								className="min-h-11 gap-3"
								onClick={onExportCsv}
							>
								<HugeiconsIcon icon={Csv01Icon} className="size-4" strokeWidth={2} />
								Export CSV
							</DropdownMenuItem>
							<DropdownMenuItem
								id={tourAnchors.notarialBookExportPdf}
								className="min-h-11 gap-3"
								onClick={onExportPdf}
							>
								<HugeiconsIcon icon={Pdf01Icon} className="size-4" strokeWidth={2} />
								Export PDF
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
					{pendingSyncCount > 0 && !readOnly ? (
						<Button
							variant="secondary"
							className="h-11 w-full shrink-0 rounded-xl"
							onClick={onBulkSync}
						>
							Sync all pending ({pendingSyncCount})
						</Button>
					) : null}
				</div>

				{showLedgerSignature ? (
					<LedgerSignatureDialog open={signatureOpen} onOpenChange={setSignatureOpen} />
				) : null}

				<Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
					<SheetContent
						side="bottom"
						className={cn("max-h-[85vh] overflow-y-auto rounded-t-2xl")}
						aria-describedby={undefined}
					>
						<SheetHeader>
							<SheetTitle className="text-lg font-semibold">Filters</SheetTitle>
						</SheetHeader>
						<div className="space-y-4 px-4">
							<FilterSelectFields
								bookFilter={bookFilter}
								onBookFilterChange={onBookFilterChange}
								bookOptions={bookOptions}
								activeBookKey={activeBookKey}
								sortBy={sortBy}
								onSortChange={onSortChange}
								actTypeFilter={actTypeFilter}
								onActTypeFilterChange={onActTypeFilterChange}
								triggerClassName="h-11 w-full rounded-xl"
							/>
						</div>
						<SheetFooter>
							<Button className="h-11 w-full rounded-xl" onClick={() => setFiltersOpen(false)}>
								Done
							</Button>
						</SheetFooter>
					</SheetContent>
				</Sheet>
			</div>
		)
	}

	return (
		<div className="space-y-3 rounded-lg border p-4">
			<div className="grid gap-3 lg:grid-cols-[minmax(12rem,1.4fr)_minmax(11rem,1fr)_minmax(9rem,0.8fr)_minmax(9rem,0.8fr)] lg:items-end">
				<FilterField label="Search" anchorId={tourAnchors.notarialBookSearch}>
					<Input
						placeholder="Doc no., entry no., document, NRID…"
						value={search}
						onChange={e => onSearchChange(e.target.value)}
						className="h-9"
					/>
				</FilterField>

				<FilterSelectFields
					bookFilter={bookFilter}
					onBookFilterChange={onBookFilterChange}
					bookOptions={bookOptions}
					activeBookKey={activeBookKey}
					sortBy={sortBy}
					onSortChange={onSortChange}
					actTypeFilter={actTypeFilter}
					onActTypeFilterChange={onActTypeFilterChange}
					triggerClassName="h-9 w-full"
				/>
			</div>

			<div className="flex flex-wrap gap-2 border-t pt-3">
				{readOnly ? null : (
					<Button
						id={tourAnchors.notarialBookRecordIncomplete}
						size="sm"
						variant="outline"
						onClick={onRecordIncomplete}
					>
						Record incomplete act
					</Button>
				)}
				{pendingSyncCount > 0 && !readOnly ? (
					<Button size="sm" variant="secondary" className="shrink-0" onClick={onBulkSync}>
						Sync all pending ({pendingSyncCount})
					</Button>
				) : null}
				<div className="flex flex-wrap gap-2 sm:ml-auto">
					{showLedgerSignature ? (
						<>
							<Button size="sm" variant="outline" onClick={() => setSignatureOpen(true)}>
								<HugeiconsIcon icon={SignatureIcon} className="size-3.5" strokeWidth={2} />
								ENP signature
							</Button>
							<LedgerSignatureDialog open={signatureOpen} onOpenChange={setSignatureOpen} />
						</>
					) : null}
					<Button
						id={tourAnchors.notarialBookExportCsv}
						size="sm"
						variant="outline"
						onClick={onExportCsv}
					>
						<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
						Export CSV
					</Button>
					<Button
						id={tourAnchors.notarialBookExportPdf}
						size="sm"
						variant="outline"
						onClick={onExportPdf}
					>
						<HugeiconsIcon icon={Pdf01Icon} className="size-3.5" strokeWidth={2} />
						Export PDF
					</Button>
				</div>
			</div>
		</div>
	)
}
