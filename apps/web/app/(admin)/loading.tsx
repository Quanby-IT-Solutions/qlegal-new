import { Skeleton } from "@/core/components/ui/skeleton"

export default function AdminSegmentLoading() {
	return (
		<div className="space-y-4" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading admin page…</span>
			<div className="space-y-2">
				<Skeleton className="h-8 w-44" />
				<Skeleton className="h-4 w-72 max-w-full" />
			</div>
			<div className="space-y-2 rounded-lg border p-4">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-5/6" />
			</div>
		</div>
	)
}
