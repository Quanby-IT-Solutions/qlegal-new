"use client"

import type { EnbEntry, ViewGrantedEnbResult } from "@repo/contracts"

import {
	Pagination,
	PaginationContent,
	PaginationItem,
	PaginationNext,
	PaginationPrevious,
} from "@/core/components/ui/pagination"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"

function partyNames(entry: EnbEntry): string {
	return entry.parties.length > 0 ? entry.parties.map(p => p.name).join(", ") : "—"
}

function fmt(iso: string | null): string {
	if (!iso) return "—"
	const d = new Date(iso)
	return Number.isNaN(d.getTime()) ? iso.slice(0, 10) : d.toISOString().slice(0, 10)
}

export function EnbBookSummary({ data }: { data: Pick<ViewGrantedEnbResult, "enpName" | "bookNo" | "actCount" | "firstActAt" | "lastActAt"> }) {
	return (
		<div className="text-muted-foreground grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
			<p className="min-w-0">
				<span className="text-foreground font-medium">Notary:</span> {data.enpName}
			</p>
			<p>
				<span className="text-foreground font-medium">Book:</span> {data.bookNo}
			</p>
			<p>
				<span className="text-foreground font-medium">Entries:</span> {data.actCount}
			</p>
			<p>
				<span className="text-foreground font-medium">Period:</span> {fmt(data.firstActAt)} –{" "}
				{fmt(data.lastActAt)}
			</p>
		</div>
	)
}

interface EnbEntriesReadonlyPanelProps {
	entries: EnbEntry[]
	page: number
	pageSize: number
	totalEntries: number
	isFetching?: boolean
	onPageChange: (page: number) => void
}

export function EnbEntriesReadonlyPanel({
	entries,
	page,
	pageSize,
	totalEntries,
	isFetching = false,
	onPageChange,
}: EnbEntriesReadonlyPanelProps) {
	const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize))
	const rangeStart = totalEntries > 0 ? (page - 1) * pageSize + 1 : 0
	const rangeEnd = Math.min(page * pageSize, totalEntries)

	return (
		<div className="flex min-h-full flex-col">
			<div className="overflow-x-auto">
				<Table className="w-full min-w-[72rem] text-sm">
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="w-[8.5rem] whitespace-nowrap">Act #</TableHead>
							<TableHead className="w-16 whitespace-nowrap">Page</TableHead>
							<TableHead className="w-32 whitespace-nowrap">Type</TableHead>
							<TableHead className="min-w-[14rem]">Title</TableHead>
							<TableHead className="min-w-[16rem]">Parties</TableHead>
							<TableHead className="w-28 whitespace-nowrap">Executed</TableHead>
							<TableHead className="w-20 whitespace-nowrap">Fee</TableHead>
							<TableHead className="w-28 whitespace-nowrap">SC</TableHead>
							<TableHead className="w-14 whitespace-nowrap">Doc</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{entries.map(entry => {
							const parties = partyNames(entry)
							return (
								<TableRow key={entry.id} className="align-top">
									<TableCell className="font-medium whitespace-nowrap">{entry.actNumber}</TableCell>
									<TableCell className="whitespace-nowrap">{entry.pageNo ?? "—"}</TableCell>
									<TableCell className="text-muted-foreground text-xs whitespace-nowrap capitalize">
										{entry.actType}
									</TableCell>
									<TableCell className="leading-snug break-words whitespace-normal">
										{entry.title}
									</TableCell>
									<TableCell className="text-muted-foreground text-xs leading-snug break-words whitespace-normal">
										{parties}
									</TableCell>
									<TableCell className="text-muted-foreground whitespace-nowrap">
										{fmt(entry.executedAt)}
									</TableCell>
									<TableCell className="text-muted-foreground whitespace-nowrap">
										{entry.feePhp !== null ? `₱${entry.feePhp}` : "—"}
									</TableCell>
									<TableCell className="text-muted-foreground text-xs whitespace-nowrap capitalize">
										{entry.scStatus}
									</TableCell>
									<TableCell className="text-muted-foreground text-xs whitespace-nowrap">
										{entry.hasDocument ? "Yes" : "—"}
									</TableCell>
								</TableRow>
							)
						})}
						{entries.length === 0 ? (
							<TableRow>
								<TableCell colSpan={9} className="text-muted-foreground text-center">
									No entries in this scope.
								</TableCell>
							</TableRow>
						) : null}
					</TableBody>
				</Table>
			</div>

			{totalPages > 1 ? (
				<div className="bg-muted/20 flex shrink-0 flex-col items-center gap-2 border-t px-3 py-2 sm:flex-row sm:justify-between">
					<p className="text-muted-foreground text-xs">
						Page {page} of {totalPages} ({pageSize} per page)
					</p>
					<Pagination className="mx-0 w-auto">
						<PaginationContent>
							<PaginationItem>
								<PaginationPrevious
									href="#"
									text="Previous"
									className={
										page <= 1 || isFetching ? "pointer-events-none opacity-50" : undefined
									}
									onClick={e => {
										e.preventDefault()
										if (page > 1 && !isFetching) onPageChange(page - 1)
									}}
								/>
							</PaginationItem>
							<PaginationItem>
								<span className="text-muted-foreground px-2 text-xs tabular-nums">
									{rangeStart}–{rangeEnd} of {totalEntries}
								</span>
							</PaginationItem>
							<PaginationItem>
								<PaginationNext
									href="#"
									text="Next"
									className={
										page >= totalPages || isFetching
											? "pointer-events-none opacity-50"
											: undefined
									}
									onClick={e => {
										e.preventDefault()
										if (page < totalPages && !isFetching) onPageChange(page + 1)
									}}
								/>
							</PaginationItem>
						</PaginationContent>
					</Pagination>
				</div>
			) : null}
		</div>
	)
}
