"use client"

import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"
import {
	documentOrdinalLabel,
	edstStatusLabel,
	stampCountLabel,
	type EdstTileStatus,
} from "@/features/edst/lib/edst-receipt-draft"

export type EdstDocumentListItem = {
	fileObjectId: string
	index: number
	label: string
	category: string | null
	stampCount: number
	status: EdstTileStatus
	selected: boolean
	active: boolean
}

export function EdstDocumentList({
	items,
	total,
	onActivate,
	onToggleSelect,
}: {
	items: EdstDocumentListItem[]
	total: number
	onActivate: (fileObjectId: string) => void
	onToggleSelect: (fileObjectId: string, selected: boolean) => void
}) {
	return (
		<ul
			className="divide-border min-w-0 overflow-hidden rounded-lg border"
			aria-label="Stamped documents"
		>
			{items.map(item => (
				<li key={item.fileObjectId} className="min-w-0">
					<div
						className={cn(
							"flex items-center gap-2 px-2 py-2 sm:px-3",
							item.active && "bg-primary/5"
						)}
					>
						<Checkbox
							checked={item.selected}
							onCheckedChange={value => onToggleSelect(item.fileObjectId, value === true)}
							aria-label={`Select ${documentOrdinalLabel(item.index, total)}`}
							className="shrink-0"
						/>
						<button
							type="button"
							onClick={() => onActivate(item.fileObjectId)}
							aria-current={item.active ? "true" : undefined}
							className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-left"
						>
							<span className="text-foreground shrink-0 text-xs font-extrabold tabular-nums">
								#{item.index + 1}
							</span>
							<span className="min-w-0">
								<span
									className="text-foreground block truncate text-sm font-medium"
									title={item.label}
								>
									{item.label}
								</span>
								<span className="text-muted-foreground block truncate text-[0.6875rem]">
									{documentOrdinalLabel(item.index, total)}
									{item.category ? ` · ${item.category}` : ""} · {stampCountLabel(item.stampCount)}
								</span>
							</span>
							<span
								className={cn(
									"shrink-0 rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold",
									item.status === "complete" && "bg-primary text-primary-foreground border-primary",
									item.status === "ready" &&
										"border-primary bg-primary/5 text-primary border-dashed",
									item.status === "partial" && "border-amber-300 bg-amber-50 text-amber-900",
									item.status === "error" &&
										"border-destructive/40 bg-destructive/10 text-destructive",
									item.status === "empty" && "text-muted-foreground"
								)}
							>
								{edstStatusLabel(item.status)}
							</span>
						</button>
					</div>
				</li>
			))}
		</ul>
	)
}
