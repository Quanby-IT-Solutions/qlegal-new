"use client"

import * as React from "react"
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Pie,
	PieChart,
	XAxis,
	YAxis,
} from "recharts"

import type { AdminCancellationAnalytics } from "@repo/contracts"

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
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminCancellationAnalyticsQuery } from "@/features/admin/api/admin-cancellation-analytics.hooks"

const C = {
	violet: "#8b5cf6",
	violetGlow: "#a78bfa",
	emerald: "#10b981",
	amber: "#f59e0b",
	sky: "#38bdf8",
	slate: "#94a3b8",
	rose: "#f43f5e",
	orange: "#fb923c",
} as const

const PIE_COLORS = [C.violet, C.emerald, C.amber, C.sky, C.rose, C.orange, C.slate]

const trendChartConfig = {
	clientCount: { label: "Client", color: C.sky },
	enpCount: { label: "ENP", color: C.violetGlow },
} satisfies ChartConfig

const reasonChartConfig = {
	count: { label: "Cancellations", color: C.violet },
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

function formatDay(isoDate: string): string {
	const d = new Date(`${isoDate}T00:00:00`)
	return d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

function formatDateTime(iso: string): string {
	return new Date(iso).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function ChartEmpty({ message }: { message: string }) {
	return (
		<div
			className="text-muted-foreground border-border/60 bg-muted/20 flex h-full min-h-[140px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-xs"
			role="img"
			aria-label={message}
		>
			{message}
		</div>
	)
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

function ReasonPie({
	title,
	description,
	items,
}: {
	title: string
	description: string
	items: { label: string; count: number }[]
}) {
	const data = items.filter(i => i.count > 0)
	const total = data.reduce((sum, i) => sum + i.count, 0)

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent>
				{data.length === 0 ? (
					<ChartEmpty message="No cancellations in this range." />
				) : (
					<div className="grid gap-4 sm:grid-cols-[1fr_auto]">
						<ChartContainer config={reasonChartConfig} className="mx-auto aspect-square h-[220px]">
							<PieChart>
								<ChartTooltip content={<ChartTooltipContent hideLabel />} />
								<Pie
									data={data}
									dataKey="count"
									nameKey="label"
									innerRadius={48}
									outerRadius={80}
									paddingAngle={2}
								>
									{data.map((entry, index) => (
										<Cell
											key={entry.label}
											fill={PIE_COLORS[index % PIE_COLORS.length]}
											stroke="transparent"
										/>
									))}
								</Pie>
							</PieChart>
						</ChartContainer>
						<ul className="space-y-2 self-center text-sm">
							{data.map((item, index) => (
								<li key={item.label} className="flex items-center justify-between gap-3">
									<span className="flex min-w-0 items-center gap-2">
										<span
											className="size-2.5 shrink-0 rounded-full"
											style={{ background: PIE_COLORS[index % PIE_COLORS.length] }}
										/>
										<span className="truncate">{item.label}</span>
									</span>
									<span className="text-muted-foreground tabular-nums">
										{item.count}
										{total > 0 ? ` (${Math.round((item.count / total) * 100)}%)` : null}
									</span>
								</li>
							))}
						</ul>
					</div>
				)}
			</CardContent>
		</Card>
	)
}

function ReasonBar({ title, items }: { title: string; items: { label: string; count: number }[] }) {
	const data = items.filter(i => i.count > 0).slice(0, 8)

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">{title}</CardTitle>
				<CardDescription>Top reasons in the selected range</CardDescription>
			</CardHeader>
			<CardContent>
				{data.length === 0 ? (
					<ChartEmpty message="No cancellations in this range." />
				) : (
					<ChartContainer config={reasonChartConfig} className="h-[240px] w-full">
						<BarChart data={data} layout="vertical" margin={{ left: 8, right: 12 }}>
							<CartesianGrid horizontal={false} strokeDasharray="3 3" />
							<XAxis type="number" allowDecimals={false} />
							<YAxis
								type="category"
								dataKey="label"
								width={120}
								tickLine={false}
								axisLine={false}
								tick={{ fontSize: 11 }}
							/>
							<ChartTooltip content={<ChartTooltipContent />} />
							<Bar dataKey="count" fill={C.violet} radius={[0, 4, 4, 0]} />
						</BarChart>
					</ChartContainer>
				)}
			</CardContent>
		</Card>
	)
}

function RecentTable({ recent }: { recent: AdminCancellationAnalytics["recent"] }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Recent cancellations</CardTitle>
				<CardDescription>Latest 25 cancelled appointments in this range</CardDescription>
			</CardHeader>
			<CardContent>
				{recent.length === 0 ? (
					<p className="text-muted-foreground text-sm">No cancellations to show.</p>
				) : (
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Appointment</TableHead>
									<TableHead>Who</TableHead>
									<TableHead>Reason</TableHead>
									<TableHead>Cancelled</TableHead>
									<TableHead>Parties</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{recent.map(row => (
									<TableRow key={row.id}>
										<TableCell>
											<div className="font-medium">{row.title}</div>
											<div className="text-muted-foreground font-mono text-xs">{row.id}</div>
										</TableCell>
										<TableCell className="capitalize">{row.cancelledBy}</TableCell>
										<TableCell>
											<div>{row.reasonLabel}</div>
											{row.reasonText && row.reasonText !== row.reasonLabel ? (
												<div className="text-muted-foreground max-w-[240px] truncate text-xs">
													{row.reasonText}
												</div>
											) : null}
										</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											{formatDateTime(row.cancelledAt)}
										</TableCell>
										<TableCell className="text-sm">
											<div>Client: {row.clientName ?? "—"}</div>
											<div className="text-muted-foreground">ENP: {row.enpName ?? "—"}</div>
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

export function AdminCancellationAnalyticsContent() {
	const [from, setFrom] = React.useState(defaultFrom)
	const [to, setTo] = React.useState(defaultTo)
	const [cancelledBy, setCancelledBy] = React.useState<"all" | "client" | "enp">("all")

	const query = useAdminCancellationAnalyticsQuery({ from, to, cancelledBy })
	const data = query.data

	const clientReasons = React.useMemo(
		() =>
			(data?.reasonBreakdown ?? [])
				.filter(r => r.cancelledBy === "client")
				.map(r => ({ label: r.label, count: r.count })),
		[data?.reasonBreakdown]
	)
	const enpReasons = React.useMemo(
		() =>
			(data?.reasonBreakdown ?? [])
				.filter(r => r.cancelledBy === "enp")
				.map(r => ({ label: r.label, count: r.count })),
		[data?.reasonBreakdown]
	)
	const combinedReasons = React.useMemo(() => {
		const map = new Map<string, number>()
		for (const item of data?.reasonBreakdown ?? []) {
			map.set(item.label, (map.get(item.label) ?? 0) + item.count)
		}
		return [...map.entries()]
			.map(([label, count]) => ({ label, count }))
			.sort((a, b) => b.count - a.count)
	}, [data?.reasonBreakdown])

	const trendData = React.useMemo(
		() =>
			(data?.trend ?? []).map(point => ({
				...point,
				day: formatDay(point.date),
			})),
		[data?.trend]
	)

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end gap-4">
				<div className="space-y-1.5">
					<Label htmlFor="cancel-analytics-from">From</Label>
					<Input
						id="cancel-analytics-from"
						type="date"
						value={from}
						onChange={e => setFrom(e.target.value)}
						className="w-[160px]"
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="cancel-analytics-to">To</Label>
					<Input
						id="cancel-analytics-to"
						type="date"
						value={to}
						onChange={e => setTo(e.target.value)}
						className="w-[160px]"
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="cancel-analytics-by">Cancelled by</Label>
					<Select
						value={cancelledBy}
						onValueChange={value => setCancelledBy(value as "all" | "client" | "enp")}
					>
						<SelectTrigger id="cancel-analytics-by" className="w-[160px]">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All</SelectItem>
							<SelectItem value="client">Client</SelectItem>
							<SelectItem value="enp">ENP</SelectItem>
						</SelectContent>
					</Select>
				</div>
			</div>

			{query.isError ? (
				<p className="text-destructive text-sm">Could not load cancellation analytics.</p>
			) : null}

			<div className="grid gap-4 sm:grid-cols-3">
				<KpiCard
					title="Total cancellations"
					value={data?.totals.all ?? 0}
					description="Cancelled appointments in range"
				/>
				<KpiCard
					title="Client cancellations"
					value={data?.totals.client ?? 0}
					description="Cancelled by the client"
				/>
				<KpiCard
					title="ENP cancellations"
					value={data?.totals.enp ?? 0}
					description="Cancelled by the notary"
				/>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<ReasonPie
					title="Client reasons"
					description="Why clients cancelled"
					items={clientReasons}
				/>
				<ReasonPie title="ENP reasons" description="Why ENPs cancelled" items={enpReasons} />
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<ReasonBar title="Top reasons (combined)" items={combinedReasons} />
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Daily trend</CardTitle>
						<CardDescription>Client vs ENP cancellations over time</CardDescription>
					</CardHeader>
					<CardContent>
						{trendData.every(p => p.clientCount === 0 && p.enpCount === 0) ? (
							<ChartEmpty message="No cancellations in this range." />
						) : (
							<ChartContainer config={trendChartConfig} className="h-[240px] w-full">
								<AreaChart data={trendData} margin={{ left: 4, right: 8 }}>
									<CartesianGrid vertical={false} strokeDasharray="3 3" />
									<XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
									<YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
									<ChartTooltip content={<ChartTooltipContent />} />
									<Area
										type="monotone"
										dataKey="clientCount"
										stackId="1"
										stroke={C.sky}
										fill={C.sky}
										fillOpacity={0.35}
									/>
									<Area
										type="monotone"
										dataKey="enpCount"
										stackId="1"
										stroke={C.violetGlow}
										fill={C.violetGlow}
										fillOpacity={0.45}
									/>
								</AreaChart>
							</ChartContainer>
						)}
					</CardContent>
				</Card>
			</div>

			<RecentTable recent={data?.recent ?? []} />
		</div>
	)
}
