"use client"

import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Legend,
	Pie,
	PieChart,
	XAxis,
	YAxis,
} from "recharts"

import type { AdminOverviewInsights, AdminOverviewLeader } from "@repo/contracts"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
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
import { useAdminOverviewInsightsQuery } from "@/features/admin/api/admin.hooks"

const SLICE_COLORS = [
	"var(--primary)",
	"var(--chart-2)",
	"#f59e0b",
	"#10b981",
	"#8b5cf6",
	"#06b6d4",
	"#64748b",
	"#ec4899",
] as const

const MONTH_LABELS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const

/** `2026-11` → `Nov '26`. */
export function formatMonthLabel(month: string): string {
	const [year, m] = month.split("-")
	const label = MONTH_LABELS[Number(m) - 1]
	return label && year ? `${label} '${year.slice(2)}` : month
}

/** Whole-percent change vs last month; null when last month was zero. */
export function percentChange(thisMonth: number, lastMonth: number): number | null {
	if (lastMonth === 0) return null
	return Math.round(((thisMonth - lastMonth) / lastMonth) * 100)
}

export function formatPhp(amount: number): string {
	return `₱${Math.round(amount).toLocaleString("en-PH")}`
}

export function compactPhp(amount: number): string {
	if (Math.abs(amount) >= 1_000_000) return `₱${(amount / 1_000_000).toFixed(1)}M`
	if (Math.abs(amount) >= 1_000) return `₱${Math.round(amount / 1_000)}k`
	return `₱${amount}`
}

/** `deed_of_sale` → `Deed of sale`. */
export function humanizeKey(key: string): string {
	const text = key.replace(/_/g, " ").trim()
	return text ? text.charAt(0).toUpperCase() + text.slice(1) : key
}

export function initialsOf(name: string): string {
	const words = name
		.replace(/^(atty\.?|dr\.?|engr\.?)\s+/i, "")
		.split(/\s+/)
		.filter(Boolean)
	const first = words[0]?.[0] ?? ""
	const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : ""
	return (first + last).toUpperCase() || "?"
}

const ROLE_LABEL: Record<AdminOverviewLeader["role"], string> = {
	enp: "ENP",
	lawyer: "Lawyer",
	client: "Client",
}

const activityChartConfig = {
	notarizations: { label: "Notarizations", color: "var(--primary)" },
	consultations: { label: "Consultations", color: "var(--chart-2)" },
} satisfies ChartConfig

const revenueChartConfig = {
	revenuePhp: { label: "Revenue", color: "var(--primary)" },
} satisfies ChartConfig

const usersChartConfig = {
	newUsers: { label: "New users", color: "var(--primary)" },
} satisfies ChartConfig

const statusChartConfig = {
	count: { label: "Bookings", color: "var(--primary)" },
} satisfies ChartConfig

function EmptyChart({ message }: { message: string }) {
	return (
		<div
			className="text-muted-foreground border-border/60 bg-muted/20 flex h-[220px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-xs"
			role="img"
			aria-label={message}
		>
			{message}
		</div>
	)
}

function ChangeBadge({ thisMonth, lastMonth }: { thisMonth: number; lastMonth: number }) {
	const pct = percentChange(thisMonth, lastMonth)
	if (pct === null) {
		return <span className="text-muted-foreground text-xs">No data last month</span>
	}
	const tone =
		pct > 0
			? "text-emerald-600 dark:text-emerald-400"
			: pct < 0
				? "text-destructive"
				: "text-muted-foreground"
	return (
		<span className={cn("text-xs font-medium", tone)}>
			{pct > 0 ? "▲" : pct < 0 ? "▼" : "■"} {Math.abs(pct)}% vs last month
		</span>
	)
}

function TrendKpi({
	title,
	value,
	thisMonth,
	lastMonth,
	footnote,
}: {
	title: string
	value: string
	thisMonth: number
	lastMonth: number
	footnote?: string
}) {
	return (
		<Card>
			<CardContent className="pt-6">
				<p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
					{title}
				</p>
				<p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
				<div className="mt-0.5 flex flex-wrap items-center gap-x-2">
					<ChangeBadge thisMonth={thisMonth} lastMonth={lastMonth} />
					{footnote ? <span className="text-muted-foreground text-xs">{footnote}</span> : null}
				</div>
			</CardContent>
		</Card>
	)
}

function StatKpi({ title, value, subtitle }: { title: string; value: string; subtitle: string }) {
	return (
		<Card>
			<CardContent className="pt-6">
				<p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
					{title}
				</p>
				<p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
				<p className="text-muted-foreground mt-0.5 text-xs">{subtitle}</p>
			</CardContent>
		</Card>
	)
}

const RANK_STYLES = [
	"bg-amber-400 text-amber-950",
	"bg-slate-300 text-slate-900",
	"bg-orange-300 text-orange-950",
] as const

function Leaderboard({
	title,
	description,
	unit,
	leaders,
	emptyMessage,
}: {
	title: string
	description: string
	unit: string
	leaders: AdminOverviewLeader[]
	emptyMessage: string
}) {
	const top = leaders[0]?.count ?? 0
	return (
		<Card>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent>
				{leaders.length === 0 ? (
					<p className="text-muted-foreground py-6 text-center text-sm">{emptyMessage}</p>
				) : (
					<ol className="space-y-4">
						{leaders.map((leader, index) => {
							const width = top > 0 ? Math.max(6, Math.round((leader.count / top) * 100)) : 0
							return (
								<li key={leader.userId} className="flex items-center gap-3">
									<span
										className={cn(
											"flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
											RANK_STYLES[index] ?? "bg-muted text-foreground"
										)}
										aria-label={`Rank ${index + 1}`}
									>
										{index + 1}
									</span>
									<Avatar className="size-10">
										{leader.image ? <AvatarImage src={leader.image} alt="" /> : null}
										<AvatarFallback>{initialsOf(leader.name)}</AvatarFallback>
									</Avatar>
									<div className="min-w-0 flex-1">
										<div className="flex items-center gap-2">
											<p className="truncate text-sm font-medium">{leader.name}</p>
											<Badge variant="secondary" className="shrink-0">
												{ROLE_LABEL[leader.role]}
											</Badge>
										</div>
										<div className="bg-muted mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
											<div
												className="bg-primary h-full rounded-full"
												style={{ width: `${width}%` }}
											/>
										</div>
										<p className="text-muted-foreground mt-1 text-xs">
											{leader.feePhp > 0
												? `${formatPhp(leader.feePhp)} in fees`
												: "No fees recorded"}
										</p>
									</div>
									<div className="shrink-0 text-right">
										<p className="text-lg font-bold tabular-nums">
											{leader.count.toLocaleString()}
										</p>
										<p className="text-muted-foreground text-[0.625rem] uppercase tracking-wide">
											{unit}
										</p>
									</div>
								</li>
							)
						})}
					</ol>
				)}
			</CardContent>
		</Card>
	)
}

function ActivityTrendChart({ data }: { data: AdminOverviewInsights["monthly"] }) {
	const hasData = data.some(point => point.notarizations > 0 || point.consultations > 0)
	if (!hasData)
		return <EmptyChart message="No notarizations or consultations in the last 12 months" />
	const chartData = data.map(point => ({ ...point, label: formatMonthLabel(point.month) }))
	return (
		<ChartContainer config={activityChartConfig} className="h-[260px] w-full">
			<AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
				<defs>
					<linearGradient id="overviewNotarizationsFill" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="var(--color-notarizations)" stopOpacity={0.35} />
						<stop offset="100%" stopColor="var(--color-notarizations)" stopOpacity={0.02} />
					</linearGradient>
					<linearGradient id="overviewConsultationsFill" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="var(--color-consultations)" stopOpacity={0.3} />
						<stop offset="100%" stopColor="var(--color-consultations)" stopOpacity={0.02} />
					</linearGradient>
				</defs>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
				<YAxis
					allowDecimals={false}
					tickLine={false}
					axisLine={false}
					width={32}
					tick={{ fontSize: 11 }}
				/>
				<ChartTooltip content={<ChartTooltipContent />} />
				<Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: 12 }} />
				<Area
					type="monotone"
					dataKey="notarizations"
					name="Notarizations"
					stroke="var(--color-notarizations)"
					fill="url(#overviewNotarizationsFill)"
					strokeWidth={2}
				/>
				<Area
					type="monotone"
					dataKey="consultations"
					name="Consultations"
					stroke="var(--color-consultations)"
					fill="url(#overviewConsultationsFill)"
					strokeWidth={2}
				/>
			</AreaChart>
		</ChartContainer>
	)
}

function RevenueChart({ data }: { data: AdminOverviewInsights["monthly"] }) {
	if (!data.some(point => point.revenuePhp > 0)) {
		return <EmptyChart message="No paid revenue in the last 12 months" />
	}
	const chartData = data.map(point => ({ ...point, label: formatMonthLabel(point.month) }))
	return (
		<ChartContainer config={revenueChartConfig} className="h-[260px] w-full">
			<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
				<YAxis
					tickLine={false}
					axisLine={false}
					width={48}
					tick={{ fontSize: 11 }}
					tickFormatter={value => compactPhp(Number(value))}
				/>
				<ChartTooltip
					cursor={{ fill: "var(--muted)", opacity: 0.6 }}
					content={
						<ChartTooltipContent
							formatter={value => (typeof value === "number" ? formatPhp(value) : String(value))}
						/>
					}
				/>
				<Bar
					dataKey="revenuePhp"
					fill="var(--color-revenuePhp)"
					radius={[4, 4, 0, 0]}
					maxBarSize={32}
				/>
			</BarChart>
		</ChartContainer>
	)
}

function NewUsersChart({ data }: { data: AdminOverviewInsights["monthly"] }) {
	if (!data.some(point => point.newUsers > 0)) {
		return <EmptyChart message="No sign-ups in the last 12 months" />
	}
	const chartData = data.map(point => ({ ...point, label: formatMonthLabel(point.month) }))
	return (
		<ChartContainer config={usersChartConfig} className="h-[220px] w-full">
			<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
				<YAxis
					allowDecimals={false}
					tickLine={false}
					axisLine={false}
					width={32}
					tick={{ fontSize: 11 }}
				/>
				<ChartTooltip
					cursor={{ fill: "var(--muted)", opacity: 0.6 }}
					content={<ChartTooltipContent />}
				/>
				<Bar
					dataKey="newUsers"
					fill="var(--color-newUsers)"
					radius={[4, 4, 0, 0]}
					maxBarSize={28}
				/>
			</BarChart>
		</ChartContainer>
	)
}

function ActTypeDonut({ data }: { data: AdminOverviewInsights["actTypes"] }) {
	const total = data.reduce((sum, row) => sum + row.count, 0)
	if (total === 0) return <EmptyChart message="No completed notarizations yet" />
	const slices = data.slice(0, SLICE_COLORS.length).map((row, index) => ({
		key: row.actType,
		label: humanizeKey(row.actType),
		value: row.count,
		color: SLICE_COLORS[index]!,
	}))
	const config = Object.fromEntries(
		slices.map(slice => [slice.key, { label: slice.label, color: slice.color }])
	) satisfies ChartConfig
	return (
		<div className="flex flex-col gap-4">
			<div className="relative mx-auto size-[180px] shrink-0">
				<ChartContainer config={config} className="aspect-square size-full">
					<PieChart>
						<ChartTooltip content={<ChartTooltipContent hideLabel nameKey="label" />} />
						<Pie
							data={slices}
							dataKey="value"
							nameKey="label"
							innerRadius={56}
							outerRadius={82}
							paddingAngle={2}
							strokeWidth={0}
						>
							{slices.map(slice => (
								<Cell key={slice.key} fill={slice.color} />
							))}
						</Pie>
					</PieChart>
				</ChartContainer>
				<div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
					<span className="text-2xl font-bold tabular-nums">{total.toLocaleString()}</span>
					<span className="text-muted-foreground text-[0.625rem] font-medium uppercase tracking-wide">
						acts
					</span>
				</div>
			</div>
			<ul className="grid min-w-0 flex-1 gap-2">
				{slices.map(slice => (
					<li key={slice.key} className="flex items-center gap-2 text-xs">
						<span
							className="size-2 shrink-0 rounded-full"
							style={{ backgroundColor: slice.color }}
							aria-hidden
						/>
						<span className="text-muted-foreground min-w-0 flex-1 truncate">{slice.label}</span>
						<span className="font-semibold tabular-nums">
							{slice.value.toLocaleString()} / {Math.round((slice.value / total) * 100)}%
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}

function BookingStatusChart({ data }: { data: AdminOverviewInsights["appointmentStatuses"] }) {
	if (data.every(row => row.count === 0)) return <EmptyChart message="No bookings yet" />
	const chartData = data.map(row => ({ status: humanizeKey(row.status), count: row.count }))
	return (
		<ChartContainer config={statusChartConfig} className="h-[240px] w-full">
			<BarChart
				data={chartData}
				layout="vertical"
				margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
			>
				<CartesianGrid horizontal={false} strokeDasharray="3 3" />
				<XAxis
					type="number"
					allowDecimals={false}
					tickLine={false}
					axisLine={false}
					tick={{ fontSize: 11 }}
				/>
				<YAxis
					type="category"
					dataKey="status"
					tickLine={false}
					axisLine={false}
					width={84}
					tick={{ fontSize: 11 }}
				/>
				<ChartTooltip
					cursor={{ fill: "var(--muted)", opacity: 0.6 }}
					content={<ChartTooltipContent hideLabel />}
				/>
				<Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22}>
					{chartData.map((row, index) => (
						<Cell key={row.status} fill={SLICE_COLORS[index % SLICE_COLORS.length]} />
					))}
				</Bar>
			</BarChart>
		</ChartContainer>
	)
}

function InsightsSkeleton() {
	return (
		<div className="space-y-6" aria-busy="true">
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{Array.from({ length: 4 }, (_, i) => (
					<Card key={i}>
						<CardContent className="space-y-2 pt-6">
							<Skeleton className="h-3 w-24" />
							<Skeleton className="h-8 w-16" />
							<Skeleton className="h-3 w-28" />
						</CardContent>
					</Card>
				))}
			</div>
			<div className="grid gap-4 lg:grid-cols-2">
				<Skeleton className="h-[260px] w-full rounded-xl" />
				<Skeleton className="h-[260px] w-full rounded-xl" />
			</div>
		</div>
	)
}

/** Platform insights on the Admin Overview: leaderboards, trends and breakdowns. */
export function AdminOverviewInsightsSection() {
	const insightsQ = useAdminOverviewInsightsQuery()

	if (insightsQ.isLoading) return <InsightsSkeleton />
	if (insightsQ.isError || !insightsQ.data) {
		return (
			<Card>
				<CardContent className="text-destructive pt-6 text-sm">
					Could not load platform insights. Refresh and try again.
				</CardContent>
			</Card>
		)
	}

	const insights = insightsQ.data
	const { kpis } = insights

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<TrendKpi
					title="Notarizations this month"
					value={kpis.notarizations.thisMonth.toLocaleString()}
					thisMonth={kpis.notarizations.thisMonth}
					lastMonth={kpis.notarizations.lastMonth}
					footnote={`${kpis.totalNotarizations.toLocaleString()} all time`}
				/>
				<TrendKpi
					title="Consultations this month"
					value={kpis.consultations.thisMonth.toLocaleString()}
					thisMonth={kpis.consultations.thisMonth}
					lastMonth={kpis.consultations.lastMonth}
					footnote={`${kpis.totalConsultations.toLocaleString()} all time`}
				/>
				<TrendKpi
					title="Revenue this month"
					value={formatPhp(kpis.revenuePhp.thisMonth)}
					thisMonth={kpis.revenuePhp.thisMonth}
					lastMonth={kpis.revenuePhp.lastMonth}
				/>
				<TrendKpi
					title="New users this month"
					value={kpis.newUsers.thisMonth.toLocaleString()}
					thisMonth={kpis.newUsers.thisMonth}
					lastMonth={kpis.newUsers.lastMonth}
				/>
				<StatKpi
					title="Active ENPs"
					value={kpis.activeEnps.toLocaleString()}
					subtitle={`${kpis.notariesActiveThisMonth.toLocaleString()} notarized this month`}
				/>
				<StatKpi
					title="Active Lawyers"
					value={kpis.activeLawyers.toLocaleString()}
					subtitle={`${kpis.lawyersActiveThisMonth.toLocaleString()} consulted this month`}
				/>
				<StatKpi
					title="Avg Notarial Fee"
					value={formatPhp(kpis.avgNotarizationFeePhp)}
					subtitle="Per completed act with a fee"
				/>
				<StatKpi
					title="Last month"
					value={`${kpis.notarizations.lastMonth.toLocaleString()} / ${kpis.consultations.lastMonth.toLocaleString()}`}
					subtitle={`Notarizations / consultations · ${formatPhp(kpis.revenuePhp.lastMonth)} revenue`}
				/>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<Leaderboard
					title="Top Notaries"
					description="Most completed notarizations, all time"
					unit="notarized"
					leaders={insights.topNotaries}
					emptyMessage="No completed notarizations yet."
				/>
				<Leaderboard
					title="Top Lawyers by Consultations"
					description="Most completed consultations, all time"
					unit="consults"
					leaders={insights.topConsultants}
					emptyMessage="No completed consultations yet."
				/>
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Notarizations & Consultations</CardTitle>
						<CardDescription>Completed per month, last 12 months (Manila time)</CardDescription>
					</CardHeader>
					<CardContent>
						<ActivityTrendChart data={insights.monthly} />
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Revenue</CardTitle>
						<CardDescription>Paid payments per month, last 12 months (PHP)</CardDescription>
					</CardHeader>
					<CardContent>
						<RevenueChart data={insights.monthly} />
					</CardContent>
				</Card>
			</div>

			<div className="grid gap-4 lg:grid-cols-3">
				<Card>
					<CardHeader>
						<CardTitle>Notarizations by Act Type</CardTitle>
						<CardDescription>Completed acts, all time</CardDescription>
					</CardHeader>
					<CardContent>
						<ActTypeDonut data={insights.actTypes} />
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>Bookings by Status</CardTitle>
						<CardDescription>Notarization and consultation bookings, all time</CardDescription>
					</CardHeader>
					<CardContent>
						<BookingStatusChart data={insights.appointmentStatuses} />
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>New Sign-ups</CardTitle>
						<CardDescription>Accounts created per month, last 12 months</CardDescription>
					</CardHeader>
					<CardContent>
						<NewUsersChart data={insights.monthly} />
					</CardContent>
				</Card>
			</div>
		</div>
	)
}
