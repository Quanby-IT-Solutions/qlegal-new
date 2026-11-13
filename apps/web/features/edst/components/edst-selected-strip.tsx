"use client"

import { Button } from "@/core/components/ui/button"
import {
	documentOrdinalLabel,
	edstStatusLabel,
	stampCountLabel,
	type EdstTileStatus,
} from "@/features/edst/lib/edst-receipt-draft"

export function EdstSelectedStrip({
	index,
	total,
	label,
	category,
	stampCount,
	status,
	onEdit,
	showEditButton,
}: {
	index: number
	total: number
	label: string
	category: string | null
	stampCount: number
	status: EdstTileStatus
	onEdit?: () => void
	showEditButton?: boolean
}) {
	return (
		<div className="min-w-0 rounded-lg border px-3 py-2" aria-live="polite">
			<p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-wide uppercase">
				Selected · {documentOrdinalLabel(index, total)}
			</p>
			<p className="text-foreground truncate text-sm font-semibold" title={label}>
				{label}
			</p>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-muted-foreground min-w-0 text-xs [overflow-wrap:anywhere]">
					{category ? `${category} · ` : ""}
					{stampCountLabel(stampCount)} · {edstStatusLabel(status)}
				</p>
				{showEditButton && onEdit ? (
					<Button type="button" variant="outline" size="sm" onClick={onEdit}>
						Edit details
					</Button>
				) : null}
			</div>
		</div>
	)
}
