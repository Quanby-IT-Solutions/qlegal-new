"use client"

import { Label } from "@/core/components/ui/label"
import {
	Pagination,
	PaginationContent,
	PaginationItem,
	PaginationNext,
	PaginationPrevious,
} from "@/core/components/ui/pagination"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"

interface AppointmentsListPaginationProps {
	page: number
	limit: number
	totalPages: number
	total: number
	onPageChange: (page: number) => void
	pageSizeOptions?: number[]
	onLimitChange?: (limit: number) => void
	disabled?: boolean
}

export function AppointmentsListPagination({
	page,
	limit,
	totalPages,
	total,
	onPageChange,
	pageSizeOptions,
	onLimitChange,
	disabled,
}: AppointmentsListPaginationProps) {
	if (totalPages <= 1 && !onLimitChange) return null

	const from = total === 0 ? 0 : (page - 1) * limit + 1
	const to = Math.min(page * limit, total)

	return (
		<div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
			<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
				<p className="text-muted-foreground text-xs">
					Showing {from}–{to} of {total}
				</p>
				{onLimitChange ? (
					<div className="flex items-center gap-2">
						<Label htmlFor="appointments-page-size" className="text-muted-foreground text-xs">
							Results per page
						</Label>
						<Select
							value={String(limit)}
							onValueChange={value => {
								if (value) onLimitChange(Number(value))
							}}
						>
							<SelectTrigger id="appointments-page-size" className="h-8 w-20">
								<SelectValue />
							</SelectTrigger>
							<SelectContent alignItemWithTrigger={false}>
								{(pageSizeOptions ?? [limit]).map(option => (
									<SelectItem key={option} value={String(option)}>
										{option}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				) : null}
			</div>
			{totalPages > 1 ? (
				<Pagination className="mx-0 w-auto">
					<PaginationContent>
						<PaginationItem>
							<PaginationPrevious
								href="#"
								text="Previous"
								className={page <= 1 || disabled ? "pointer-events-none opacity-50" : undefined}
								onClick={event => {
									event.preventDefault()
									if (page > 1 && !disabled) onPageChange(page - 1)
								}}
							/>
						</PaginationItem>
						<PaginationItem>
							<span className="text-muted-foreground px-2 text-xs tabular-nums">
								Page {page} of {totalPages}
							</span>
						</PaginationItem>
						<PaginationItem>
							<PaginationNext
								href="#"
								text="Next"
								className={
									page >= totalPages || disabled ? "pointer-events-none opacity-50" : undefined
								}
								onClick={event => {
									event.preventDefault()
									if (page < totalPages && !disabled) onPageChange(page + 1)
								}}
							/>
						</PaginationItem>
					</PaginationContent>
				</Pagination>
			) : null}
		</div>
	)
}
