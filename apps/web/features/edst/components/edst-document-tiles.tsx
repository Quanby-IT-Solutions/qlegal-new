"use client"

import { Checkbox } from "@/core/components/ui/checkbox"
import { cn } from "@/core/lib/utils"
import {
	documentOrdinalLabel,
	edstStatusLabel,
	type EdstTileStatus,
} from "@/features/edst/lib/edst-receipt-draft"

export type EdstDocumentTileItem = {
	fileObjectId: string
	index: number
	label: string
	status: EdstTileStatus
	selected: boolean
	active: boolean
}

const statusClass: Record<EdstTileStatus, string> = {
	empty: "border-border bg-muted/40 text-foreground",
	ready: "border-primary border-dashed bg-primary/5 text-primary",
	partial: "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
	complete:
		"border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100",
	error: "border-destructive/40 bg-destructive/10 text-destructive",
}

const dotClass: Record<EdstTileStatus, string> = {
	empty: "bg-muted-foreground/40",
	ready: "bg-primary",
	partial: "bg-amber-500",
	complete: "bg-emerald-600",
	error: "bg-destructive",
}

export function EdstDocumentTiles({
	items,
	total,
	onActivate,
	onToggleSelect,
}: {
	items: EdstDocumentTileItem[]
	total: number
	onActivate: (fileObjectId: string) => void
	onToggleSelect: (fileObjectId: string, selected: boolean) => void
}) {
	return (
		<div className="space-y-2">
			<ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-[0.6875rem] font-medium">
				<li className="flex items-center gap-1.5">
					<span className="bg-muted size-2.5 rounded-sm border" /> Empty
				</li>
				<li className="flex items-center gap-1.5">
					<span className="border-primary bg-primary/5 size-2.5 rounded-sm border border-dashed" />{" "}
					Filled, not saved
				</li>
				<li className="flex items-center gap-1.5">
					<span className="size-2.5 rounded-sm border border-amber-300 bg-amber-50" /> Partial
				</li>
				<li className="flex items-center gap-1.5">
					<span className="size-2.5 rounded-sm border border-emerald-300 bg-emerald-50" /> Complete
				</li>
				<li className="flex items-center gap-1.5">
					<span className="bg-destructive/10 border-destructive/40 size-2.5 rounded-sm border" />{" "}
					Error
				</li>
			</ul>
			<p className="text-muted-foreground text-[0.6875rem]">
				Checkboxes only affect Apply to selected. Apply to all and Save all do not need a selection.
			</p>
			<div
				className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-10"
				role="list"
				aria-label="Stamped documents"
			>
				{items.map(item => (
					<div key={item.fileObjectId} className="relative min-w-0" role="listitem">
						<button
							type="button"
							onClick={() => onActivate(item.fileObjectId)}
							aria-current={item.active ? "true" : undefined}
							aria-label={`${documentOrdinalLabel(item.index, total)}, ${item.label}, ${edstStatusLabel(item.status)}`}
							title={`${documentOrdinalLabel(item.index, total)} — ${item.label}`}
							className={cn(
								"relative flex aspect-square w-full min-w-0 flex-col items-center justify-center rounded-lg border pt-3 text-center",
								statusClass[item.status],
								item.active && "ring-primary ring-2 ring-offset-2",
								item.selected && !item.active && "ring-primary/50 ring-2"
							)}
						>
							<span
								className={cn(
									"absolute top-1.5 left-1.5 size-1.5 rounded-full",
									dotClass[item.status]
								)}
							/>
							<span className="text-sm leading-none font-extrabold">#{item.index + 1}</span>
							<span className="text-[0.625rem] font-semibold opacity-70">of {total}</span>
						</button>
						<div className="absolute top-1 right-1 z-10">
							<Checkbox
								checked={item.selected}
								onCheckedChange={value => onToggleSelect(item.fileObjectId, value === true)}
								aria-label={`Select ${documentOrdinalLabel(item.index, total)}`}
								className="bg-background size-3.5"
							/>
						</div>
					</div>
				))}
			</div>
		</div>
	)
}
