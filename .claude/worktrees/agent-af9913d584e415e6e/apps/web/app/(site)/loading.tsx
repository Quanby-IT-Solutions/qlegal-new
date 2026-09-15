import { Card, CardContent, CardHeader } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"

export default function SiteSegmentLoading() {
	return (
		<div className="w-full space-y-6" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading page…</span>
			<div className="space-y-2">
				<Skeleton className="h-8 w-48" />
				<Skeleton className="h-4 w-full max-w-xl" />
			</div>
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				<LoadingCard />
				<LoadingCard />
				<LoadingCard />
			</div>
		</div>
	)
}

function LoadingCard() {
	return (
		<Card>
			<CardHeader className="space-y-2">
				<Skeleton className="h-5 w-32" />
				<Skeleton className="h-4 w-24" />
			</CardHeader>
			<CardContent className="space-y-2">
				<Skeleton className="h-4 w-full" />
				<Skeleton className="h-4 w-3/4" />
			</CardContent>
		</Card>
	)
}
