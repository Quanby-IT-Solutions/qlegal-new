"use client"

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"

import { pageCount, pageWindow } from "../lib/document-review-pagination"

interface DocumentReviewPaginationProps {
	page: number
	pageSize: number
	total: number
	onPageChange: (page: number) => void
}

export function DocumentReviewPagination({
	page,
	pageSize,
	total,
	onPageChange,
}: DocumentReviewPaginationProps) {
	const totalPages = pageCount(total, pageSize)
	const first = (page - 1) * pageSize + 1
	const last = Math.min(page * pageSize, total)

	return (
		<nav
			aria-label="Uploads pages"
			className="flex flex-col items-center justify-between gap-3 pt-4 sm:flex-row"
		>
			<p className="text-muted-foreground text-sm tabular-nums">
				Showing <span className="text-foreground font-medium">{first}</span>–
				<span className="text-foreground font-medium">{last}</span> of{" "}
				<span className="text-foreground font-medium">{total}</span>
			</p>
			{totalPages > 1 ? (
				<div className="flex items-center gap-1">
					<Button
						variant="ghost"
						size="sm"
						disabled={page <= 1}
						onClick={() => onPageChange(page - 1)}
						aria-label="Previous page"
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
						<span className="hidden sm:inline">Previous</span>
					</Button>
					{pageWindow(page, totalPages).map(item =>
						typeof item === "number" ? (
							<Button
								key={item}
								variant={item === page ? "outline" : "ghost"}
								size="icon-sm"
								aria-current={item === page ? "page" : undefined}
								aria-label={`Page ${item}`}
								onClick={() => onPageChange(item)}
								className="tabular-nums"
							>
								{item}
							</Button>
						) : (
							<span key={item} className="text-muted-foreground w-6 text-center" aria-hidden>
								…
							</span>
						)
					)}
					<Button
						variant="ghost"
						size="sm"
						disabled={page >= totalPages}
						onClick={() => onPageChange(page + 1)}
						aria-label="Next page"
					>
						<span className="hidden sm:inline">Next</span>
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
					</Button>
				</div>
			) : null}
		</nav>
	)
}
