import { Skeleton } from "@/core/components/ui/skeleton"

export default function WarehouseSegmentLoading() {
	return (
		<div className="space-y-4" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading warehouse page…</span>
			<div className="space-y-2">
				<Skeleton className="h-8 w-52" />
				<Skeleton className="h-4 w-64 max-w-full" />
			</div>
			<div className="space-y-2 rounded-lg border p-4">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-2/3" />
			</div>
		</div>
	)
}
