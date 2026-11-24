"use client"

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { pageCount, pageWindow } from "../lib/document-review-pagination"

interface DocumentReviewPaginationProps {
	ariaLabel?: string
	page: number
	pageSize: number
	total: number
	onPageChange: (page: number) => void
	/** Flat tint + hairline on the current page. Transactions uses this. */
	variant?: "default" | "flat"
}

export function DocumentReviewPagination({
	page,
	pageSize,
	total,
	onPageChange,
	variant = "default",
	ariaLabel = "Uploads pages",
}: DocumentReviewPaginationProps) {
	const totalPages = pageCount(total, pageSize)
	const first = (page - 1) * pageSize + 1
	const last = Math.min(page * pageSize, total)
	const flat = variant === "flat"
	const currentPageClass = flat
		? "border-transparent bg-[color-mix(in_srgb,var(--flat-blue)_var(--flat-tint),var(--flat-surface))] font-medium text-[var(--flat-blue-ink)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--flat-blue)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--flat-blue)_var(--flat-tint),var(--flat-surface))] hover:text-[var(--flat-blue-ink)]"
		: undefined

	return (
		<nav
			aria-label={ariaLabel}
			className={cn(
				"flex flex-col justify-between gap-3 pt-4 sm:flex-row sm:items-center",
				flat ? "items-start" : "items-center"
			)}
		>
			<p
				className={cn(
					"text-sm tabular-nums",
					flat ? "text-[var(--flat-muted)]" : "text-muted-foreground"
				)}
			>
				Showing{" "}
				<span
					className={cn(
						flat ? "font-semibold text-[var(--flat-text)]" : "text-foreground font-medium"
					)}
				>
					{first}
				</span>
				–
				<span
					className={cn(
						flat ? "font-semibold text-[var(--flat-text)]" : "text-foreground font-medium"
					)}
				>
					{last}
				</span>{" "}
				of{" "}
				<span
					className={cn(
						flat ? "font-semibold text-[var(--flat-text)]" : "text-foreground font-medium"
					)}
				>
					{total}
				</span>
			</p>
			{totalPages > 1 ? (
				<div
					className={cn(
						"flex items-center gap-1",
						flat && "w-full flex-wrap sm:w-auto sm:flex-nowrap"
					)}
				>
					<Button
						variant="ghost"
						size="sm"
						disabled={page <= 1}
						onClick={() => onPageChange(page - 1)}
						aria-label="Previous page"
						className={flat ? "text-[var(--flat-muted)] hover:text-[var(--flat-text)]" : undefined}
					>
						<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
						<span className={flat ? "inline" : "hidden sm:inline"}>Previous</span>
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
								className={cn(
									"tabular-nums",
									item === page ? currentPageClass : flat && "text-[var(--flat-text)]"
								)}
							>
								{item}
							</Button>
						) : (
							<span
								key={item}
								className={cn(
									"w-6 text-center",
									flat ? "text-[var(--flat-muted)]" : "text-muted-foreground"
								)}
								aria-hidden
							>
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
						className={flat ? "text-[var(--flat-muted)] hover:text-[var(--flat-text)]" : undefined}
					>
						<span className={flat ? "inline" : "hidden sm:inline"}>Next</span>
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" />
					</Button>
				</div>
			) : null}
		</nav>
	)
}
