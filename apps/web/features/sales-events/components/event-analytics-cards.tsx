"use client"

import { Card, CardContent } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import type { SalesEventStats } from "@/features/sales-events/api/sales-events.hooks"

function formatPercent(value: number): string {
	return `${Number.isInteger(value) ? value : value.toFixed(2)}%`
}

export function EventAnalyticsCards({ stats }: { stats: SalesEventStats | null | undefined }) {
	const items = [
		{ label: "Unique sign-ins", value: String(stats?.uniqueSignIns ?? 0) },
		{ label: "Total scans", value: String(stats?.scanCount ?? 0) },
		{ label: "Today", value: String(stats?.todaySignIns ?? 0) },
		{
			label: "Scan to unique",
			value: formatPercent(stats?.scanToUniqueRate ?? 0),
			emphasize: true,
		},
	]

	return (
		<section aria-label="Event summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
			{items.map(item => (
				<Card key={item.label} size="sm">
					<CardContent className="px-4 py-3">
						<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
							{item.label}
						</p>
						<p
							className={cn(
								"mt-1 text-2xl font-semibold tabular-nums",
								item.emphasize && "text-primary"
							)}
						>
							{item.value}
						</p>
					</CardContent>
				</Card>
			))}
		</section>
	)
}
