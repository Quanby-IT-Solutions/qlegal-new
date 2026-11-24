"use client"

import type { PostpaidWaiveRequestStatus } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { postpaidListPageRange } from "@/features/admin/lib/postpaid-admin-tabs"

/** Prev / Next + `Showing X–Y of Z` under a postpaid admin table. */
export function PostpaidListPaging({
	page,
	total,
	onPageChange,
}: {
	page: number
	total: number
	onPageChange: (page: number) => void
}) {
	const range = postpaidListPageRange(page, total)
	if (range.total === 0) return null
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 text-sm">
			<span className="text-muted-foreground tabular-nums">{range.label}</span>
			<div className="flex gap-2">
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={!range.hasPrev}
					onClick={() => onPageChange(page - 1)}
				>
					Previous
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={!range.hasNext}
					onClick={() => onPageChange(page + 1)}
				>
					Next
				</Button>
			</div>
		</div>
	)
}

export function PostpaidListSkeleton() {
	return (
		<div className="space-y-2" aria-busy="true">
			<Skeleton className="h-10 w-full" />
			<Skeleton className="h-10 w-full" />
			<Skeleton className="h-10 w-full" />
		</div>
	)
}

/** Inline error with Retry, e.g. `Could not load waive requests.` */
export function PostpaidListError({ message, onRetry }: { message: string; onRetry: () => void }) {
	return (
		<div
			className="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
			role="alert"
		>
			<p className="text-destructive text-sm">{message}</p>
			<Button type="button" size="sm" variant="outline" onClick={onRetry}>
				Retry
			</Button>
		</div>
	)
}

export function waiveStatusBadge(status: PostpaidWaiveRequestStatus): {
	label: string
	variant: "default" | "secondary" | "destructive" | "outline"
} {
	switch (status) {
		case "approved":
			return { label: "Approved", variant: "default" }
		case "rejected":
			return { label: "Rejected", variant: "destructive" }
		case "cancelled":
			return { label: "Cancelled", variant: "outline" }
		default:
			return { label: "Pending", variant: "secondary" }
	}
}
