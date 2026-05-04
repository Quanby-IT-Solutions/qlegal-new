"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"

interface RegistryKpiTilesProps {
	total: number
	monthly: number
	pendingSync: number
}

export function RegistryKpiTiles({ total, monthly, pendingSync }: RegistryKpiTilesProps) {
	const tiles = [
		{ label: "Total Acts", value: total },
		{ label: "This Month", value: monthly },
		{ label: "Pending SC Sync", value: pendingSync },
	]

	return (
		<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
			{tiles.map((t) => (
				<Card key={t.label} size="sm">
					<CardHeader className="pb-1">
						<CardTitle className="text-muted-foreground text-xs font-medium">
							{t.label}
						</CardTitle>
					</CardHeader>
					<CardContent>
						<span className="text-2xl font-bold tabular-nums">{t.value}</span>
					</CardContent>
				</Card>
			))}
		</div>
	)
}
