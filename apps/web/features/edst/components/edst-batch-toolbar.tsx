"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export type EdstDocumentViewMode = "squares" | "list"

export function EdstBatchToolbar({
	completeCount,
	totalCount,
	view,
	onViewChange,
	onNextIncomplete,
}: {
	completeCount: number
	totalCount: number
	view: EdstDocumentViewMode
	onViewChange: (view: EdstDocumentViewMode) => void
	onNextIncomplete: () => void
}) {
	const percent = totalCount === 0 ? 0 : Math.round((completeCount / totalCount) * 100)

	return (
		<div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
			<div className="min-w-0 flex-1 space-y-2">
				<p className="text-sm font-semibold">
					{completeCount} of {totalCount} complete
				</p>
				<div
					className="bg-muted h-2 w-full max-w-xs overflow-hidden rounded-full"
					role="progressbar"
					aria-valuemin={0}
					aria-valuemax={totalCount}
					aria-valuenow={completeCount}
					aria-label={`${completeCount} of ${totalCount} complete`}
				>
					<div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
				</div>
			</div>
			<div className="flex min-w-0 flex-wrap items-center gap-2">
				<div
					className="flex overflow-hidden rounded-md border"
					role="tablist"
					aria-label="Document view"
				>
					<button
						type="button"
						role="tab"
						aria-selected={view === "squares"}
						className={cn(
							"px-3 py-1.5 text-xs font-semibold",
							view === "squares"
								? "bg-primary text-primary-foreground"
								: "bg-background text-muted-foreground"
						)}
						onClick={() => onViewChange("squares")}
					>
						Squares
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={view === "list"}
						className={cn(
							"px-3 py-1.5 text-xs font-semibold",
							view === "list"
								? "bg-primary text-primary-foreground"
								: "bg-background text-muted-foreground"
						)}
						onClick={() => onViewChange("list")}
					>
						List
					</button>
				</div>
				<Button type="button" variant="outline" size="sm" onClick={onNextIncomplete}>
					Next incomplete
				</Button>
			</div>
		</div>
	)
}
