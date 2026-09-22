"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import type { SalesEventStats } from "@/features/sales-events/api/sales-events.hooks"

function formatPercent(value: number): string {
	return `${Number.isInteger(value) ? value : value.toFixed(2)}%`
}

export function EventAnalyticsCards({ stats }: { stats: SalesEventStats | null | undefined }) {
	const items = [
		{ label: "Unique sign-ins", value: stats?.uniqueSignIns ?? 0 },
		{ label: "Total scans", value: stats?.scanCount ?? 0 },
		{ label: "Today", value: stats?.todaySignIns ?? 0 },
		{ label: "Last 24h", value: stats?.last24HourSignIns ?? 0 },
		{ label: "Scan to unique", value: formatPercent(stats?.scanToUniqueRate ?? 0) },
	]

	return (
		<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
			{items.map(item => (
				<Card key={item.label} size="sm">
					<CardHeader>
						<CardTitle className="text-muted-foreground text-xs font-medium">
							{item.label}
						</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-2xl font-semibold tabular-nums">{item.value}</p>
					</CardContent>
				</Card>
			))}
		</div>
	)
}
