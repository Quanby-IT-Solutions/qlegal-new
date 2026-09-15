import { Card, CardContent } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"

export function BookNotarizationSkeleton() {
	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<Skeleton className="h-4 w-40" />
				<Card>
					<CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
						<div className="min-w-0 space-y-2">
							<Skeleton className="h-4 w-44 max-w-full" />
							<Skeleton className="h-3 w-72 max-w-full" />
							<Skeleton className="h-3 w-36" />
						</div>
						<Skeleton className="h-8 w-28 rounded-md" />
					</CardContent>
				</Card>
			</div>

			<div className="space-y-4">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div className="bg-muted flex w-full gap-1 rounded-lg p-1 sm:w-auto">
						<Skeleton className="h-8 flex-1 rounded-md sm:w-24 sm:flex-none" />
						<Skeleton className="h-8 flex-1 rounded-md sm:w-24 sm:flex-none" />
					</div>
					<Skeleton className="h-9 w-full rounded-md sm:w-36" />
				</div>

				<div className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="bg-muted flex w-full flex-wrap gap-1 rounded-lg p-1 sm:w-auto">
							<Skeleton className="h-8 w-16 rounded-md" />
							<Skeleton className="h-8 w-24 rounded-md" />
							<Skeleton className="h-8 w-20 rounded-md" />
							<Skeleton className="h-8 w-24 rounded-md" />
							<Skeleton className="h-8 w-24 rounded-md" />
						</div>
						<div className="ml-auto flex items-center gap-2">
							<Skeleton className="h-8 w-32 rounded-md" />
							<Skeleton className="h-8 w-20 rounded-md" />
						</div>
					</div>

					<div className="flex flex-col gap-3">
						{[0, 1, 2].map(index => (
							<Card key={index}>
								<CardContent className="space-y-3 py-4">
									<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
										<div className="min-w-0 space-y-2">
											<div className="flex items-center gap-2">
												<Skeleton className="h-4 w-44 max-w-full" />
												<Skeleton className="h-6 w-20 rounded-full" />
											</div>
											<Skeleton className="h-3 w-72 max-w-full" />
											<Skeleton className="h-3 w-56 max-w-full" />
										</div>
										<div className="flex gap-2">
											<Skeleton className="h-8 w-24 rounded-md" />
											<Skeleton className="h-8 w-20 rounded-md" />
										</div>
									</div>
									<Skeleton className="h-16 w-full rounded-lg" />
								</CardContent>
							</Card>
						))}
					</div>
				</div>
			</div>

			<Card>
				<CardContent className="space-y-4 py-5">
					<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
						<div className="space-y-2">
							<Skeleton className="h-4 w-48" />
							<Skeleton className="h-3 w-80 max-w-full" />
						</div>
						<Skeleton className="h-8 w-32 rounded-md" />
					</div>
					<div className="grid gap-3 sm:grid-cols-3">
						<Skeleton className="h-20 rounded-lg" />
						<Skeleton className="h-20 rounded-lg" />
						<Skeleton className="h-20 rounded-lg" />
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
