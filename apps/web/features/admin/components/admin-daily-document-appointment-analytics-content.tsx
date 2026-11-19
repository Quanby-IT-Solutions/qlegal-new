"use client"

import * as React from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import type { AdminDailyDocumentAppointmentAnalytics } from "@repo/contracts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminDailyDocumentAppointmentAnalyticsQuery } from "@/features/admin/api/admin-daily-document-appointment-analytics.hooks"

const C = {
	sky: "#38bdf8",
	violet: "#8b5cf6",
	emerald: "#10b981",
	amber: "#f59e0b",
	rose: "#f43f5e",
} as const

const trendChartConfig = {
	availableDocuments: { label: "Available", color: C.sky },
	newDocuments: { label: "New", color: C.violet },
	notarizedDocuments: { label: "Notarized", color: C.emerald },
	cancelledAppointments: { label: "Cancelled", color: C.amber },
	declinedRequests: { label: "Declined", color: C.rose },
} satisfies ChartConfig

function toDateInputValue(d: Date): string {
	return d.toISOString().slice(0, 10)
}

function defaultFrom(): string {
	const d = new Date()
	d.setDate(d.getDate() - 29)
	return toDateInputValue(d)
}

function defaultTo(): string {
	return toDateInputValue(new Date())
}

function formatDay(isoDate: React.ReactNode): string {
	const raw = typeof isoDate === "string" ? isoDate : String(isoDate ?? "")
	const d = new Date(`${raw}T00:00:00`)
	return d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

function KpiCard({
	title,
	value,
	description,
}: {
	title: string
	value: number
	description: string
}) {
	return (
		<Card>
			<CardHeader className="pb-2">
				<CardDescription>{title}</CardDescription>
				<CardTitle className="text-3xl tabular-nums">{value.toLocaleString()}</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-xs">{description}</p>
			</CardContent>
		</Card>
	)
}

function ChartEmpty({ message }: { message: string }) {
	return (
		<div
			className="text-muted-foreground border-border/60 bg-muted/20 flex h-full min-h-[160px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-xs"
			role="img"
			aria-label={message}
		>
			{message}
		</div>
	)
}

export function AdminDailyDocumentAppointmentAnalyticsContent() {
	const [from, setFrom] = React.useState(defaultFrom)
	const [to, setTo] = React.useState(defaultTo)
	const query = useAdminDailyDocumentAppointmentAnalyticsQuery({ from, to })
	const data = query.data

	const hasTrendActivity = Boolean(
		data?.trend.some(
			point =>
				point.availableDocuments +
					point.newDocuments +
					point.notarizedDocuments +
					point.cancelledAppointments +
					point.declinedRequests >
				0
		)
	)

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end gap-4">
				<div className="space-y-1.5">
					<Label htmlFor="daily-analytics-from">From</Label>
					<Input
						id="daily-analytics-from"
						type="date"
						value={from}
						onChange={event => setFrom(event.target.value)}
						className="w-[160px]"
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="daily-analytics-to">To</Label>
					<Input
						id="daily-analytics-to"
						type="date"
						value={to}
						onChange={event => setTo(event.target.value)}
						className="w-[160px]"
					/>
				</div>
				<p className="text-muted-foreground pb-2 text-xs">
					Counts use Asia/Manila calendar days from live system records.
				</p>
			</div>

			{query.isError ? (
				<p className="text-destructive text-sm">Could not load daily document analytics.</p>
			) : null}

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
				<KpiCard
					title="Currently available"
					value={data?.currentlyAvailable ?? 0}
					description="Open-pool documents waiting for a notary right now"
				/>
				<KpiCard
					title="Available documents"
					value={data?.totals.availableDocuments ?? 0}
					description="Entered the available pool in this date range"
				/>
				<KpiCard
					title="New documents"
					value={data?.totals.newDocuments ?? 0}
					description="Newly uploaded for notarization in this range"
				/>
				<KpiCard
					title="Notarized documents"
					value={data?.totals.notarizedDocuments ?? 0}
					description="Successfully notarized in this range"
				/>
				<KpiCard
					title="Cancelled appointments"
					value={data?.totals.cancelledAppointments ?? 0}
					description="Notarization appointments cancelled in this range"
				/>
				<KpiCard
					title="Declined requests"
					value={data?.totals.declinedRequests ?? 0}
					description="Notarization requests declined or rejected in this range"
				/>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Daily trend</CardTitle>
					<CardDescription>Per-day counts across the selected range</CardDescription>
				</CardHeader>
				<CardContent>
					{query.isLoading ? (
						<ChartEmpty message="Loading daily counts…" />
					) : !hasTrendActivity ? (
						<ChartEmpty message="No document or appointment activity in this range." />
					) : (
						<ChartContainer config={trendChartConfig} className="h-[280px] w-full">
							<AreaChart data={data?.trend ?? []} margin={{ left: 8, right: 8, top: 8 }}>
								<CartesianGrid vertical={false} strokeDasharray="3 3" />
								<XAxis
									dataKey="date"
									tickFormatter={formatDay}
									tickLine={false}
									axisLine={false}
									minTickGap={24}
								/>
								<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
								<ChartTooltip content={<ChartTooltipContent labelFormatter={formatDay} />} />
								<Area
									type="monotone"
									dataKey="newDocuments"
									stroke={C.violet}
									fill={C.violet}
									fillOpacity={0.15}
									strokeWidth={2}
								/>
								<Area
									type="monotone"
									dataKey="availableDocuments"
									stroke={C.sky}
									fill={C.sky}
									fillOpacity={0.12}
									strokeWidth={2}
								/>
								<Area
									type="monotone"
									dataKey="notarizedDocuments"
									stroke={C.emerald}
									fill={C.emerald}
									fillOpacity={0.12}
									strokeWidth={2}
								/>
								<Area
									type="monotone"
									dataKey="cancelledAppointments"
									stroke={C.amber}
									fill={C.amber}
									fillOpacity={0.1}
									strokeWidth={2}
								/>
								<Area
									type="monotone"
									dataKey="declinedRequests"
									stroke={C.rose}
									fill={C.rose}
									fillOpacity={0.1}
									strokeWidth={2}
								/>
							</AreaChart>
						</ChartContainer>
					)}
				</CardContent>
			</Card>

			<DailyTable data={data} loading={query.isLoading} />
		</div>
	)
}

function DailyTable({
	data,
	loading,
}: {
	data: AdminDailyDocumentAppointmentAnalytics | undefined
	loading: boolean
}) {
	const rows = [...(data?.trend ?? [])].reverse()

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Daily breakdown</CardTitle>
				<CardDescription>Exact counts for each Manila calendar day</CardDescription>
			</CardHeader>
			<CardContent>
				{loading ? (
					<p className="text-muted-foreground text-sm">Loading…</p>
				) : rows.length === 0 ? (
					<p className="text-muted-foreground text-sm">No days in range.</p>
				) : (
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead className="text-right">Available</TableHead>
									<TableHead className="text-right">New</TableHead>
									<TableHead className="text-right">Notarized</TableHead>
									<TableHead className="text-right">Cancelled</TableHead>
									<TableHead className="text-right">Declined</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map(row => (
									<TableRow key={row.date}>
										<TableCell>{formatDay(row.date)}</TableCell>
										<TableCell className="text-right tabular-nums">
											{row.availableDocuments}
										</TableCell>
										<TableCell className="text-right tabular-nums">{row.newDocuments}</TableCell>
										<TableCell className="text-right tabular-nums">
											{row.notarizedDocuments}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{row.cancelledAppointments}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{row.declinedRequests}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</CardContent>
		</Card>
	)
}
