"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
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

function toDate(value: Date | string | null | undefined): Date | null {
	if (!value) return null
	const date = value instanceof Date ? value : new Date(value)
	return Number.isNaN(date.getTime()) ? null : date
}

function floorToHour(date: Date): Date {
	const next = new Date(date)
	next.setMinutes(0, 0, 0)
	return next
}

function hourKey(date: Date): number {
	return floorToHour(date).getTime()
}

function formatHourLabel(date: Date, includeDay: boolean): string {
	return new Intl.DateTimeFormat("en", {
		...(includeDay ? { month: "short", day: "numeric" } : {}),
		hour: "numeric",
	}).format(date)
}

function buildHourlyBuckets({
	buckets,
	startsAt,
	endsAt,
}: {
	buckets: SalesEventTimeBucket[]
	startsAt?: Date | string | null
	endsAt?: Date | string | null
}): Array<SalesEventTimeBucket & { startedAtMs: number }> {
	const byHour = new Map<number, SalesEventTimeBucket>()

	for (const bucket of buckets) {
		const startedAt = toDate(bucket.startedAt)
		if (!startedAt) continue
		byHour.set(hourKey(startedAt), {
			...bucket,
			startedAt: floorToHour(startedAt),
		})
	}

	const dataHours = Array.from(byHour.keys()).sort((a, b) => a - b)
	if (dataHours.length === 0) return []

	const eventStart = toDate(startsAt)
	const eventEnd = toDate(endsAt)
	let rangeStart = floorToHour(new Date(dataHours[0]!))
	let rangeEnd = floorToHour(new Date(dataHours[dataHours.length - 1]!))

	if (eventStart)
		rangeStart = floorToHour(eventStart.getTime() < rangeStart.getTime() ? eventStart : rangeStart)
	if (eventEnd)
		rangeEnd = floorToHour(eventEnd.getTime() > rangeEnd.getTime() ? eventEnd : rangeEnd)

	// Cap padding so sparse multi-day events stay readable (max 48 hours around activity).
	const maxSpanMs = 48 * 60 * 60 * 1000
	if (rangeEnd.getTime() - rangeStart.getTime() > maxSpanMs) {
		rangeStart = floorToHour(new Date(dataHours[0]!))
		rangeEnd = floorToHour(new Date(dataHours[dataHours.length - 1]!))
	}

	const includeDay = rangeEnd.getTime() - rangeStart.getTime() >= 24 * 60 * 60 * 1000
	const filled: Array<SalesEventTimeBucket & { startedAtMs: number }> = []

	for (let cursor = rangeStart.getTime(); cursor <= rangeEnd.getTime(); cursor += 60 * 60 * 1000) {
		const startedAt = new Date(cursor)
		const existing = byHour.get(cursor)
		filled.push({
			label: formatHourLabel(startedAt, includeDay),
			startedAt,
			startedAtMs: cursor,
			uniqueSignIns: existing?.uniqueSignIns ?? 0,
			scanCount: existing?.scanCount ?? 0,
		})
	}

	return filled
}

export function EventSignInChart({
	buckets,
	startsAt,
	endsAt,
}: {
	buckets: SalesEventTimeBucket[]
	startsAt?: Date | string | null
	endsAt?: Date | string | null
}) {
	const hourlyBuckets = buildHourlyBuckets({ buckets, startsAt, endsAt })

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between gap-3">
				<CardTitle>Sign-ins over time</CardTitle>
				<p className="text-muted-foreground text-xs">Hourly</p>
			</CardHeader>
			<CardContent>
				{hourlyBuckets.length === 0 ? (
					<p className="text-muted-foreground py-10 text-center text-sm">No sign-ins yet</p>
				) : (
					<>
						<ul className="sr-only" aria-label="Event sign-ins by time bucket">
							{hourlyBuckets.map(bucket => (
								<li key={bucket.startedAtMs}>
									{bucket.label}: {bucket.uniqueSignIns} unique, {bucket.scanCount} scans
								</li>
							))}
						</ul>
						<ChartContainer config={chartConfig} className="h-[220px] w-full sm:h-[240px]">
							<BarChart data={hourlyBuckets} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
								<CartesianGrid vertical={false} strokeDasharray="3 3" />
								<XAxis
									dataKey="label"
									tickLine={false}
									axisLine={false}
									tick={{ fontSize: 11 }}
									interval="preserveStartEnd"
									minTickGap={24}
								/>
								<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
								<ChartTooltip content={<ChartTooltipContent />} />
								<Bar
									dataKey="scanCount"
									fill="var(--color-scanCount)"
									radius={[4, 4, 0, 0]}
									maxBarSize={28}
								/>
								<Bar
									dataKey="uniqueSignIns"
									fill="var(--color-uniqueSignIns)"
									radius={[4, 4, 0, 0]}
									maxBarSize={28}
								/>
							</BarChart>
						</ChartContainer>
					</>
				)}
			</CardContent>
		</Card>
	)
}
