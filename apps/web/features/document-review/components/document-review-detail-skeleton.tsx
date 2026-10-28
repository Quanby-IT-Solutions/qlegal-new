import { Skeleton } from "@/core/components/ui/skeleton"

export function DocumentReviewDetailSkeleton() {
	return (
		<div
			data-testid="document-review-detail-skeleton"
			className="space-y-5"
			aria-label="Loading review"
			aria-live="polite"
		>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-3">
					<Skeleton className="h-8 w-36" />
					<div className="space-y-2">
						<div className="flex items-center gap-2">
							<Skeleton className="h-8 w-64 max-w-[70vw]" />
							<Skeleton className="h-6 w-20 rounded-full" />
						</div>
						<Skeleton className="h-4 w-40" />
					</div>
				</div>
				<div className="flex gap-2">
					<Skeleton className="h-9 w-28" />
					<Skeleton className="h-9 w-24" />
				</div>
			</div>

			<div className="space-y-4">
				<div className="rounded-xl border p-6">
					<Skeleton className="h-6 w-32" />
					<Skeleton className="mt-2 h-4 w-72 max-w-full" />
					<div className="mt-6 space-y-3">
						<Skeleton className="h-16 w-full rounded-lg" />
						<Skeleton className="h-16 w-full rounded-lg" />
					</div>
				</div>
				<div className="rounded-xl border p-6">
					<Skeleton className="h-6 w-36" />
					<div className="mt-6 grid gap-5 sm:grid-cols-2">
						{[0, 1, 2, 3].map(index => (
							<div key={index} className="space-y-2">
								<Skeleton className="h-3 w-16" />
								<Skeleton className="h-4 w-32 max-w-full" />
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	)
}
