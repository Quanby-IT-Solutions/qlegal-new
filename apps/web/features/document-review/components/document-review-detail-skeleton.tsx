import { Skeleton } from "@/core/components/ui/skeleton"

export function DocumentReviewDetailSkeleton() {
	return (
		<div
			data-testid="document-review-detail-skeleton"
			className="space-y-5"
			aria-label="Loading upload details"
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
					<Skeleton className="h-9 w-24" />
					<Skeleton className="h-9 w-20" />
				</div>
			</div>

			<div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
				<div className="space-y-4">
					<div className="rounded-xl border p-6">
						<div className="space-y-2">
							<Skeleton className="h-6 w-32" />
							<Skeleton className="h-4 w-56 max-w-full" />
						</div>
						<div className="mt-6 grid gap-5 sm:grid-cols-2">
							{[0, 1, 2, 3].map(index => (
								<div key={index} className="space-y-2">
									<Skeleton className="h-3 w-16" />
									<Skeleton className="h-4 w-32 max-w-full" />
								</div>
							))}
						</div>
					</div>

					<div className="rounded-xl border p-6">
						<div className="flex items-start justify-between gap-3">
							<div className="space-y-2">
								<Skeleton className="h-6 w-40" />
								<Skeleton className="h-4 w-64 max-w-full" />
							</div>
							<Skeleton className="h-7 w-32" />
						</div>
						<div className="mt-6 space-y-5">
							{[0, 1, 2, 3].map(index => (
								<div key={index} className="grid grid-cols-[2rem_1fr] gap-3">
									<Skeleton className="size-8 rounded-full" />
									<div className="space-y-2 pt-1">
										<Skeleton className="h-4 w-36" />
										<Skeleton className="h-3 w-full max-w-lg" />
									</div>
								</div>
							))}
						</div>
					</div>
				</div>

				<div className="space-y-4">
					<div className="rounded-xl border p-6">
						<Skeleton className="h-6 w-28" />
						<div className="mt-5 space-y-4">
							<Skeleton className="h-3 w-full" />
							<Skeleton className="h-3 w-4/5" />
							<Skeleton className="h-20 w-full rounded-lg" />
						</div>
					</div>
					<div className="rounded-xl border p-6">
						<Skeleton className="h-6 w-36" />
						<div className="mt-5 space-y-3">
							<Skeleton className="h-4 w-full" />
							<Skeleton className="h-4 w-11/12" />
							<Skeleton className="h-4 w-3/4" />
						</div>
					</div>
				</div>
			</div>
		</div>
	)
}
