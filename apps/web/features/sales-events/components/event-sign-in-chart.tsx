"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import type { SalesEventTimeBucket } from "@/features/sales-events/api/sales-events.hooks"

const chartConfig = {
	uniqueSignIns: {
		label: "Unique sign-ins",
		color: "var(--chart-1)",
	},
	scanCount: {
		label: "Total scans",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig

export function EventSignInChart({ buckets }: { buckets: SalesEventTimeBucket[] }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Sign-ins over time</CardTitle>
			</CardHeader>
			<CardContent>
				{buckets.length === 0 ? (
					<p className="text-muted-foreground py-10 text-center text-sm">No sign-ins yet</p>
				) : (
					<>
						<ul className="sr-only" aria-label="Event sign-ins by time bucket">
							{buckets.map(bucket => (
								<li key={`${bucket.label}-${String(bucket.startedAt)}`}>
									{bucket.label}: {bucket.uniqueSignIns} unique, {bucket.scanCount} scans
								</li>
							))}
						</ul>
						<ChartContainer config={chartConfig} className="h-[260px] w-full">
							<BarChart data={buckets} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
								<CartesianGrid vertical={false} strokeDasharray="3 3" />
								<XAxis
									dataKey="label"
									tickLine={false}
									axisLine={false}
									tick={{ fontSize: 11 }}
									interval="preserveStartEnd"
									minTickGap={28}
								/>
								<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
								<ChartTooltip content={<ChartTooltipContent />} />
								<Bar
									dataKey="scanCount"
									fill="var(--color-scanCount)"
									radius={[6, 6, 0, 0]}
									maxBarSize={30}
								/>
								<Bar
									dataKey="uniqueSignIns"
									fill="var(--color-uniqueSignIns)"
									radius={[6, 6, 0, 0]}
									maxBarSize={30}
								/>
							</BarChart>
						</ChartContainer>
					</>
				)}
			</CardContent>
		</Card>
	)
}
