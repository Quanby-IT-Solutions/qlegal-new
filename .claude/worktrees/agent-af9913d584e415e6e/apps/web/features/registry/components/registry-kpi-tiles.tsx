"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"

interface RegistryKpiTilesProps {
	total: number
	currentBook: { label: string; count: number }
	pendingSync: number
}

export function RegistryKpiTiles({ total, currentBook, pendingSync }: RegistryKpiTilesProps) {
	const tiles = [
		{ label: "Total Acts", value: total, anchor: tourAnchors.notarialBookKpiTotal },
		{ label: currentBook.label, value: currentBook.count, anchor: tourAnchors.notarialBookKpiBook },
		{ label: "Pending SC Sync", value: pendingSync, anchor: tourAnchors.notarialBookKpiPending },
	]

	return (
		<div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
			{tiles.map(t => (
				<Card key={t.label} id={t.anchor} size="sm">
					<CardHeader className="pb-1">
						<CardTitle className="text-muted-foreground text-xs font-medium">{t.label}</CardTitle>
					</CardHeader>
					<CardContent>
						<span className="text-2xl font-bold tabular-nums">{t.value}</span>
					</CardContent>
				</Card>
			))}
		</div>
	)
}
