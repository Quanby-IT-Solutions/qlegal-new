"use client"

import * as React from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import type { Ticket, TicketAnalyticsMineResult } from "@repo/contracts"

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
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { useMyTicketAnalyticsQuery } from "@/features/tickets/api/tickets.hooks"

function dateInputValue(value: Date): string {
	return value.toISOString().slice(0, 10)
}

function recentDateRange() {
	const to = new Date()
	const from = new Date(to)
	from.setUTCDate(from.getUTCDate() - 29)
	return { from: dateInputValue(from), to: dateInputValue(to) }
}

function statusLabel(status: Ticket["status"]): string {
	return status.replaceAll("_", " ").replace(/^./, value => value.toUpperCase())
}

function formatDay(date: string): string {
	return new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, {
		timeZone: "UTC",
		month: "short",
		day: "numeric",
	})
}

const volumeChartConfig = {
	submitted: { label: "Submitted", color: "var(--primary)" },
} satisfies ChartConfig

const STATUS_BAR_COLORS: Record<Ticket["status"], string> = {
	received: "var(--chart-2)",
	in_progress: "var(--primary)",
	resolved: "var(--chart-1)",
	closed: "var(--muted-foreground)",
}

function SummaryKpi({
	label,
	value,
	description,
}: {
	label: string
	value: number
	description: string
}) {
	return (
		<Card className="gap-0 py-0">
			<CardHeader className="gap-1 px-4 pt-4 pb-2">
				<CardDescription className="text-[0.7rem] font-semibold tracking-[0.08em] uppercase">
					{label}
				</CardDescription>
				<CardTitle className="text-primary text-3xl font-semibold tabular-nums">
					{value.toLocaleString()}
				</CardTitle>
			</CardHeader>
			<CardContent className="px-4 pb-4">
				<p className="text-muted-foreground text-xs leading-5">{description}</p>
			</CardContent>
		</Card>
	)
}

function SummaryLoading() {
	return (
		<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading support activity">
			{Array.from({ length: 4 }).map((_, index) => (
				<Card key={index} className="gap-0 py-0">
					<CardHeader className="space-y-2 px-4 pt-4 pb-2">
						<Skeleton className="h-4 w-24" />
						<Skeleton className="h-8 w-16" />
					</CardHeader>
					<CardContent className="px-4 pb-4">
						<Skeleton className="h-3 w-40" />
					</CardContent>
				</Card>
			))}
		</div>
	)
}

function VolumeChart({ data }: { data: TicketAnalyticsMineResult }) {
	const chartData = data.submissionTrend.map(point => ({
		...point,
		label: formatDay(point.date),
	}))
	const hasVolume = chartData.some(point => point.submitted > 0)

	return (
		<Card className="gap-0 py-0">
			<CardHeader className="px-4 pt-4 pb-2">
				<CardTitle className="text-base">Recent volume</CardTitle>
				<CardDescription>Daily ticket submissions over the last 30 days</CardDescription>
			</CardHeader>
			<CardContent className="px-2 pb-4 sm:px-4">
				{!hasVolume ? (
					<p className="text-muted-foreground px-2 py-8 text-sm">No submissions in this range.</p>
				) : (
					<>
						<ul className="sr-only" aria-label="Your recent ticket volume">
							{chartData.map(point => (
								<li key={point.date}>
									{point.label}: {point.submitted}
								</li>
							))}
						</ul>
						<ChartContainer config={volumeChartConfig} className="h-[220px] w-full">
							<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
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
									dataKey="submitted"
									fill="var(--color-submitted)"
									radius={[6, 6, 0, 0]}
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

function StatusBreakdownChart({ data }: { data: TicketAnalyticsMineResult }) {
	const total = data.statusBreakdown.reduce((sum, item) => sum + item.count, 0)
	const items = data.statusBreakdown.filter(item => item.count > 0)

	return (
		<Card className="gap-0 py-0">
			<CardHeader className="px-4 pt-4 pb-2">
				<CardTitle className="text-base">Breakdown</CardTitle>
				<CardDescription>Tickets by current support status</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4 px-4 pb-5">
				{items.length === 0 ? (
					<p className="text-muted-foreground py-8 text-sm">No status data yet.</p>
				) : (
					<ul className="space-y-3" aria-label="Your tickets by status">
						{items.map(item => {
							const percent = total > 0 ? Math.round((item.count / total) * 100) : 0
							return (
								<li key={item.key} className="space-y-1.5">
									<div className="flex items-center justify-between gap-3 text-sm">
										<span className="font-medium">{statusLabel(item.key)}</span>
										<span className="text-muted-foreground tabular-nums">
											{item.count}
											{total > 0 ? ` · ${percent}%` : null}
										</span>
									</div>
									<div className="bg-muted h-2 overflow-hidden rounded-full">
										<div
											className="h-full rounded-full transition-[width]"
											style={{
												width: `${percent}%`,
												background: STATUS_BAR_COLORS[item.key],
											}}
										/>
									</div>
								</li>
							)
						})}
					</ul>
				)}
			</CardContent>
		</Card>
	)
}

function ChartsRow({ data }: { data: TicketAnalyticsMineResult }) {
	return (
		<div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
			<VolumeChart data={data} />
			<StatusBreakdownChart data={data} />
		</div>
	)
}

export function TicketAnalyticsSummary() {
	const range = React.useMemo(() => recentDateRange(), [])
	const { data: session } = authClient.useSession()
	const isSignedIn = Boolean(session?.user?.id)
	const query = useMyTicketAnalyticsQuery(range, isSignedIn)
	const data = query.data

	if (!isSignedIn) return null

	return (
		<section aria-label="Your support activity" className="space-y-4">
			{query.isPending ? <SummaryLoading /> : null}
			{query.isError ? (
				<p className="text-destructive text-sm" role="alert">
					Could not load your support activity.
				</p>
			) : null}
			{data?.totals.submitted === 0 ? (
				<Card>
					<CardContent className="py-6">
						<p className="text-muted-foreground text-sm">
							No support activity in the last 30 days.
						</p>
					</CardContent>
				</Card>
			) : null}
			{data && data.totals.submitted > 0 ? (
				<>
					<div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4")}>
						<SummaryKpi
							label="Submitted"
							value={data.totals.submitted}
							description="Tickets opened in the last 30 days"
						/>
						<SummaryKpi
							label="Active"
							value={data.totals.open + data.totals.inProgress}
							description="Currently being worked on"
						/>
						<SummaryKpi
							label="Awaiting support"
							value={data.totals.open}
							description="Received and not yet in progress"
						/>
						<SummaryKpi
							label="Resolved or closed"
							value={data.totals.resolved + data.totals.closed}
							description="Tickets with a completed outcome"
						/>
					</div>
					<ChartsRow data={data} />
				</>
			) : null}
		</section>
	)
}
