"use client"

import type { ReactNode } from "react"
import {
	Award01FreeIcons,
	BubbleChatFreeIcons,
	JusticeScale01FreeIcons,
	Money03FreeIcons,
	Stamp01FreeIcons,
	UserAdd01FreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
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
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useAdminOverviewInsightsQuery } from "@/features/admin/api/admin.hooks"
import {
	compactPhp,
	EmptyPanel,
	ErrorPanel,
	formatPhp,
	MetricCard,
	MetricCardSkeleton,
	SectionHeading,
} from "@/features/admin/components/admin-overview-ui"

/** Brand blue scale, darkest to lightest, then neutral. */
const BLUE_SCALE = [
	"#2563eb",
	"#3b82f6",
	"#60a5fa",
	"#93c5fd",
	"#1e40af",
	"#bfdbfe",
	"#64748b",
	"#94a3b8",
] as const

const STATUS_COLORS: Record<string, string> = {
	ended: "#2563eb",
	in_session: "#3b82f6",
	confirmed: "#60a5fa",
	quote_sent: "#93c5fd",
	pending: "#bfdbfe",
	cancelled: "#94a3b8",
	declined: "#cbd5e1",
}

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
	notarizations: { label: "Notarizations", theme: { light: "#2563eb", dark: "#3b82f6" } },
	consultations: { label: "Consultations", theme: { light: "#7dd3fc", dark: "#93c5fd" } },
} satisfies ChartConfig

const revenueChartConfig = {
	revenuePhp: { label: "Revenue", theme: { light: "#2563eb", dark: "#3b82f6" } },
} satisfies ChartConfig

const usersChartConfig = {
	newUsers: { label: "New users", theme: { light: "#3b82f6", dark: "#60a5fa" } },
} satisfies ChartConfig

const statusChartConfig = {
	count: { label: "Bookings", theme: { light: "#2563eb", dark: "#3b82f6" } },
} satisfies ChartConfig

const RANK_STYLES = [
	"bg-amber-400 text-amber-950 ring-amber-300/60",
	"bg-slate-300 text-slate-900 ring-slate-200/60 dark:bg-slate-400",
	"bg-orange-300 text-orange-950 ring-orange-200/60",
] as const

function ChartCard({
	title,
	description,
	className,
	children,
}: {
	title: string
	description: string
	className?: string
	children: ReactNode
}) {
	return (
		<Card className={className}>
			<CardHeader>
				<CardTitle className="font-semibold">{title}</CardTitle>
				<CardDescription className="text-xs">{description}</CardDescription>
			</CardHeader>
			<CardContent className="flex-1">{children}</CardContent>
		</Card>
	)
}

function Leaderboard({
	title,
	description,
	unit,
	icon,
	leaders,
	emptyMessage,
}: {
	title: string
	description: string
	unit: string
	icon: typeof Award01FreeIcons
	leaders: AdminOverviewLeader[]
	emptyMessage: string
}) {
	const top = leaders[0]?.count ?? 0
	return (
		<Card>
			<CardHeader className="grid-cols-[1fr_auto]">
				<div className="space-y-1">
					<CardTitle className="font-semibold">{title}</CardTitle>
					<CardDescription className="text-xs">{description}</CardDescription>
				</div>
				<span
					className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg"
					aria-hidden
				>
					<HugeiconsIcon icon={icon} className="size-4" strokeWidth={2} />
				</span>
			</CardHeader>
			<CardContent className="flex-1">
				{leaders.length === 0 ? (
					<EmptyPanel
						message={emptyMessage}
						hint="Leaders show up here once sessions are completed."
						className="min-h-[180px]"
					/>
				) : (
					<ol className="divide-border/60 divide-y">
						{leaders.map((leader, index) => {
							const width = top > 0 ? Math.max(6, Math.round((leader.count / top) * 100)) : 0
							return (
								<li
									key={leader.userId}
									className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
								>
									<div className="relative shrink-0">
										<Avatar className="size-11">
											{leader.image ? <AvatarImage src={leader.image} alt="" /> : null}
											<AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
												{initialsOf(leader.name)}
											</AvatarFallback>
										</Avatar>
										<span
											className={cn(
												"ring-card absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full text-[0.625rem] font-bold ring-2",
												RANK_STYLES[index] ?? "bg-muted text-foreground"
											)}
											aria-label={`Rank ${index + 1}`}
										>
											{index + 1}
										</span>
									</div>
									<div className="min-w-0 flex-1">
										<div className="flex items-center gap-2">
											<p className="truncate text-sm font-semibold">{leader.name}</p>
											<Badge variant="secondary" className="shrink-0 text-[0.625rem]">
												{ROLE_LABEL[leader.role]}
											</Badge>
										</div>
										<div className="bg-muted mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
											<div
												className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-500"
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
										<p className="text-xl leading-none font-bold tabular-nums">
											{leader.count.toLocaleString()}
										</p>
										<p className="text-muted-foreground mt-1 text-[0.625rem] tracking-wide uppercase">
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

function ProfessionalsCard({ insights }: { insights: AdminOverviewInsights }) {
	const { kpis } = insights
	const rows = [
		{
			label: "Active ENPs",
			value: kpis.activeEnps.toLocaleString(),
			hint: `${kpis.notariesActiveThisMonth} notarized this month`,
		},
		{
			label: "Active lawyers",
			value: kpis.activeLawyers.toLocaleString(),
			hint: `${kpis.lawyersActiveThisMonth} consulted this month`,
		},
		{
			label: "Notarizations",
			value: kpis.totalNotarizations.toLocaleString(),
			hint: "Completed, all time",
		},
		{
			label: "Consultations",
			value: kpis.totalConsultations.toLocaleString(),
			hint: "Completed, all time",
		},
		{
			label: "Avg notarial fee",
			value: formatPhp(kpis.avgNotarizationFeePhp),
			hint: "Per act with a fee",
		},
	]
	return (
		<Card>
			<CardHeader className="grid-cols-[1fr_auto]">
				<div className="space-y-1">
					<CardTitle className="font-semibold">Professionals</CardTitle>
					<CardDescription className="text-xs">
						Who is on the platform and how busy they are
					</CardDescription>
				</div>
				<span
					className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg"
					aria-hidden
				>
					<HugeiconsIcon icon={JusticeScale01FreeIcons} className="size-4" strokeWidth={2} />
				</span>
			</CardHeader>
			<CardContent>
				<dl className="divide-border/60 divide-y">
					{rows.map(row => (
						<div
							key={row.label}
							className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
						>
							<div className="min-w-0">
								<dt className="text-sm font-medium">{row.label}</dt>
								<p className="text-muted-foreground text-xs">{row.hint}</p>
							</div>
							<dd className="text-lg font-bold tabular-nums">{row.value}</dd>
						</div>
					))}
				</dl>
			</CardContent>
		</Card>
	)
}

function ActivityTrendChart({ data }: { data: AdminOverviewInsights["monthly"] }) {
	const hasData = data.some(point => point.notarizations > 0 || point.consultations > 0)
	if (!hasData)
		return (
			<EmptyPanel
				message="No activity yet"
				hint="Completed notarizations and consultations will chart here."
				className="h-[280px]"
			/>
		)
	const chartData = data.map(point => ({ ...point, label: formatMonthLabel(point.month) }))
	return (
		<ChartContainer config={activityChartConfig} className="aspect-auto h-[280px] w-full">
			<AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
				<defs>
					<linearGradient id="overviewNotarizationsFill" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="var(--color-notarizations)" stopOpacity={0.35} />
						<stop offset="100%" stopColor="var(--color-notarizations)" stopOpacity={0.02} />
					</linearGradient>
					<linearGradient id="overviewConsultationsFill" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0%" stopColor="var(--color-consultations)" stopOpacity={0.35} />
						<stop offset="100%" stopColor="var(--color-consultations)" stopOpacity={0.02} />
					</linearGradient>
				</defs>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis
					dataKey="label"
					tickLine={false}
					axisLine={false}
					tickMargin={8}
					tick={{ fontSize: 11 }}
				/>
				<YAxis
					allowDecimals={false}
					tickLine={false}
					axisLine={false}
					width={32}
					tick={{ fontSize: 11 }}
				/>
				<ChartTooltip content={<ChartTooltipContent indicator="dot" />} />
				<ChartLegend content={<ChartLegendContent />} />
				<Area
					type="monotoneX"
					dataKey="notarizations"
					stroke="var(--color-notarizations)"
					fill="url(#overviewNotarizationsFill)"
					strokeWidth={2}
				/>
				<Area
					type="monotoneX"
					dataKey="consultations"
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
		return (
			<EmptyPanel
				message="No paid revenue yet"
				hint="Succeeded payments will chart here."
				className="h-[240px]"
			/>
		)
	}
	const chartData = data.map(point => ({ ...point, label: formatMonthLabel(point.month) }))
	return (
		<ChartContainer config={revenueChartConfig} className="aspect-auto h-[240px] w-full">
			<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis
					dataKey="label"
					tickLine={false}
					axisLine={false}
					tickMargin={8}
					tick={{ fontSize: 11 }}
				/>
				<YAxis
					tickLine={false}
					axisLine={false}
					width={52}
					tick={{ fontSize: 11 }}
					tickFormatter={value => compactPhp(Number(value))}
				/>
				<ChartTooltip
					cursor={{ fill: "var(--muted)", opacity: 0.6 }}
					content={
						<ChartTooltipContent
							formatter={(value, _name, item) => (
								<div className="flex w-full items-center justify-between gap-4">
									<span className="text-muted-foreground">{item.payload?.label ?? "Revenue"}</span>
									<span className="font-mono font-semibold tabular-nums">
										{typeof value === "number" ? formatPhp(value) : String(value)}
									</span>
								</div>
							)}
							hideLabel
						/>
					}
				/>
				<Bar
					dataKey="revenuePhp"
					fill="var(--color-revenuePhp)"
					radius={[6, 6, 0, 0]}
					maxBarSize={36}
				/>
			</BarChart>
		</ChartContainer>
	)
}

function NewUsersChart({ data }: { data: AdminOverviewInsights["monthly"] }) {
	if (!data.some(point => point.newUsers > 0)) {
		return (
			<EmptyPanel
				message="No sign-ups yet"
				hint="New accounts will chart here."
				className="h-[240px]"
			/>
		)
	}
	const chartData = data.map(point => ({ ...point, label: formatMonthLabel(point.month) }))
	return (
		<ChartContainer config={usersChartConfig} className="aspect-auto h-[240px] w-full">
			<BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
				<CartesianGrid vertical={false} strokeDasharray="3 3" />
				<XAxis
					dataKey="label"
					tickLine={false}
					axisLine={false}
					tickMargin={8}
					tick={{ fontSize: 10 }}
					interval="preserveStartEnd"
				/>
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
					radius={[6, 6, 0, 0]}
					maxBarSize={28}
				/>
			</BarChart>
		</ChartContainer>
	)
}

function ActTypeDonut({ data }: { data: AdminOverviewInsights["actTypes"] }) {
	const total = data.reduce((sum, row) => sum + row.count, 0)
	if (total === 0) return <EmptyPanel message="No completed acts yet" className="h-[280px]" />
	const slices = data.slice(0, BLUE_SCALE.length).map((row, index) => ({
		key: row.actType,
		label: humanizeKey(row.actType),
		value: row.count,
		color: BLUE_SCALE[index]!,
	}))
	const config = Object.fromEntries(
		slices.map(slice => [slice.key, { label: slice.label, color: slice.color }])
	) satisfies ChartConfig
	return (
		<div className="flex flex-col items-center gap-5">
			<div className="relative size-[180px] shrink-0">
				<ChartContainer
					config={config}
					className="aspect-square size-full"
					initialDimension={{ width: 180, height: 180 }}
				>
					<PieChart>
						<ChartTooltip content={<ChartTooltipContent hideLabel nameKey="label" />} />
						<Pie
							data={slices}
							dataKey="value"
							nameKey="label"
							innerRadius={58}
							outerRadius={84}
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
					<span className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
						acts
					</span>
				</div>
			</div>
			<ul className="grid w-full gap-2">
				{slices.map(slice => (
					<li key={slice.key} className="flex items-center gap-2 text-xs">
						<span
							className="size-2.5 shrink-0 rounded-full"
							style={{ backgroundColor: slice.color }}
							aria-hidden
						/>
						<span className="text-muted-foreground min-w-0 flex-1 truncate">{slice.label}</span>
						<span className="font-semibold tabular-nums">{slice.value.toLocaleString()}</span>
						<span className="text-muted-foreground w-10 text-right tabular-nums">
							{Math.round((slice.value / total) * 100)}%
						</span>
					</li>
				))}
			</ul>
		</div>
	)
}

function BookingStatusChart({ data }: { data: AdminOverviewInsights["appointmentStatuses"] }) {
	if (data.every(row => row.count === 0))
		return <EmptyPanel message="No bookings yet" className="h-[240px]" />
	const chartData = data.map((row, index) => ({
		key: row.status,
		status: humanizeKey(row.status),
		count: row.count,
		fill: STATUS_COLORS[row.status] ?? BLUE_SCALE[index % BLUE_SCALE.length],
	}))
	return (
		<ChartContainer config={statusChartConfig} className="aspect-auto h-[240px] w-full">
			<BarChart
				data={chartData}
				layout="vertical"
				margin={{ top: 0, right: 16, left: 4, bottom: 0 }}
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
					width={80}
					tick={{ fontSize: 11 }}
				/>
				<ChartTooltip
					cursor={{ fill: "var(--muted)", opacity: 0.6 }}
					content={<ChartTooltipContent hideLabel nameKey="status" />}
				/>
				<Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={22}>
					{chartData.map(row => (
						<Cell key={row.key} fill={row.fill} />
					))}
				</Bar>
			</BarChart>
		</ChartContainer>
	)
}

function InsightsSkeleton() {
	return (
		<div className="space-y-6" aria-busy="true" aria-label="Loading platform insights">
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				{Array.from({ length: 4 }, (_, i) => (
					<MetricCardSkeleton key={i} />
				))}
			</div>
			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				{Array.from({ length: 3 }, (_, i) => (
					<Card key={i}>
						<CardContent className="space-y-4">
							<Skeleton className="h-4 w-32" />
							{Array.from({ length: 3 }, (_, j) => (
								<div key={j} className="flex items-center gap-3">
									<Skeleton className="size-11 rounded-full" />
									<div className="flex-1 space-y-2">
										<Skeleton className="h-3 w-3/4" />
										<Skeleton className="h-1.5 w-full" />
									</div>
								</div>
							))}
						</CardContent>
					</Card>
				))}
			</div>
			<div className="grid gap-4 xl:grid-cols-3">
				<Skeleton className="h-[340px] w-full rounded-xl xl:col-span-2" />
				<Skeleton className="h-[340px] w-full rounded-xl" />
			</div>
		</div>
	)
}

/** Platform insights on the Admin Overview: KPIs, leaderboards, trends and breakdowns. */
export function AdminOverviewInsightsSection() {
	const insightsQ = useAdminOverviewInsightsQuery()

	if (insightsQ.isLoading) return <InsightsSkeleton />
	if (insightsQ.isError || !insightsQ.data) {
		return (
			<ErrorPanel
				message="We couldn't load platform insights."
				onRetry={() => void insightsQ.refetch()}
				retrying={insightsQ.isFetching}
			/>
		)
	}

	const insights = insightsQ.data
	const { kpis, monthly } = insights
	const trend = (key: "notarizations" | "consultations" | "revenuePhp" | "newUsers") =>
		monthly.slice(-6).map(point => point[key])

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<SectionHeading title="This month" description="Compared with last month (Manila time)" />
				<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
					<MetricCard
						title="Notarizations"
						icon={Stamp01FreeIcons}
						value={kpis.notarizations.thisMonth.toLocaleString()}
						delta={kpis.notarizations}
						subtitle={`${kpis.notarizations.lastMonth.toLocaleString()} last month`}
						trend={trend("notarizations")}
					/>
					<MetricCard
						title="Consultations"
						icon={BubbleChatFreeIcons}
						value={kpis.consultations.thisMonth.toLocaleString()}
						delta={kpis.consultations}
						subtitle={`${kpis.consultations.lastMonth.toLocaleString()} last month`}
						trend={trend("consultations")}
					/>
					<MetricCard
						title="Revenue"
						icon={Money03FreeIcons}
						tone="success"
						value={formatPhp(kpis.revenuePhp.thisMonth)}
						delta={kpis.revenuePhp}
						subtitle={`${compactPhp(kpis.revenuePhp.lastMonth)} last month`}
						trend={trend("revenuePhp")}
					/>
					<MetricCard
						title="New users"
						icon={UserAdd01FreeIcons}
						value={kpis.newUsers.thisMonth.toLocaleString()}
						delta={kpis.newUsers}
						subtitle={`${kpis.newUsers.lastMonth.toLocaleString()} last month`}
						trend={trend("newUsers")}
					/>
				</div>
			</section>

			<section className="space-y-3">
				<SectionHeading title="Top performers" description="Completed work, all time" />
				<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
					<Leaderboard
						title="Top Notaries"
						description="Most completed notarizations"
						unit="notarized"
						icon={Award01FreeIcons}
						leaders={insights.topNotaries}
						emptyMessage="No completed notarizations yet"
					/>
					<Leaderboard
						title="Top Lawyers"
						description="Most completed consultations"
						unit="consults"
						icon={BubbleChatFreeIcons}
						leaders={insights.topConsultants}
						emptyMessage="No completed consultations yet"
					/>
					<div className="md:col-span-2 xl:col-span-1">
						<ProfessionalsCard insights={insights} />
					</div>
				</div>
			</section>

			<section className="space-y-3">
				<SectionHeading title="Trends" description="Last 12 months" />
				<div className="grid gap-4 xl:grid-cols-3">
					<ChartCard
						className="xl:col-span-2"
						title="Notarizations & Consultations"
						description="Completed per month"
					>
						<ActivityTrendChart data={monthly} />
					</ChartCard>
					<ChartCard title="Notarizations by Act Type" description="Completed acts, all time">
						<ActTypeDonut data={insights.actTypes} />
					</ChartCard>
				</div>
				<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
					<ChartCard
						className="md:col-span-2 xl:col-span-1"
						title="Revenue"
						description="Paid payments per month (PHP)"
					>
						<RevenueChart data={monthly} />
					</ChartCard>
					<ChartCard
						title="Bookings by Status"
						description="Notarization and consultation bookings"
					>
						<BookingStatusChart data={insights.appointmentStatuses} />
					</ChartCard>
					<ChartCard title="New Sign-ups" description="Accounts created per month">
						<NewUsersChart data={monthly} />
					</ChartCard>
				</div>
			</section>
		</div>
	)
}
