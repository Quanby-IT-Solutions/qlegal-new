"use client"

import { useTheme } from "next-themes"
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	LabelList,
	Pie,
	PieChart,
	XAxis,
	YAxis,
} from "recharts"

import type {
	AppointmentStatusCounts,
	EnpMonthlyActCount,
	EnpScSyncBreakdown,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { alpha, mix } from "@/core/brand/color"
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import { cn } from "@/core/lib/utils"

/**
 * Chart colours, from the brand this build serves (`SET-3`).
 *
 * Recharts takes colour strings in JS, not CSS variables, so these cannot ride on the
 * theme tokens — they read the same kit the stylesheet does.
 */
const P = brand.palette
const C = {
	gold: P.gold,
	goldSoft: P.goldSoft,
	red: P.red,
	redSoft: mix(P.red, P.white, 0.12),
	royal: P.royal,
	royalSoft: P.royalSoft,
	navy: P.navy,
	white: P.white,
	slate: "#94a3b8",
	mutedTrack: alpha(P.royal, 0.14),
	mutedTrackLight: alpha(P.navy, 0.12),
} as const

/** Light → royal blue accents; dark → gold accents. */
function useBrandAccent() {
	const { resolvedTheme } = useTheme()
	const isLight = resolvedTheme === "light"
	return {
		isLight,
		accent: isLight ? C.royal : C.gold,
		accentSoft: isLight ? C.royalSoft : C.goldSoft,
		mutedTrack: isLight ? C.mutedTrackLight : C.mutedTrack,
	}
}

const actsChartConfig = {
	count: { label: "Acts", color: C.gold },
} satisfies ChartConfig

const scSyncChartConfig = {
	synced: { label: "Synced", color: C.gold },
	pending: { label: "Pending", color: C.red },
} satisfies ChartConfig

const appointmentChartConfig = {
	awaiting: { label: "Awaiting", color: C.goldSoft },
	active: { label: "Active", color: C.gold },
	completed: { label: "Completed", color: C.red },
	closed: { label: "Closed", color: C.slate },
} satisfies ChartConfig

const notarizationChartConfig = {
	value: { label: "Appointments", color: C.gold },
} satisfies ChartConfig

const earningsChartConfig = {
	amount: { label: "Quoted earnings", color: C.gold },
} satisfies ChartConfig

function formatCount(n: number) {
	return n.toLocaleString()
}

function ChartEmptyState({ message }: { message: string }) {
	return (
		<div
			className="text-muted-foreground border-border/60 bg-muted/20 flex h-full min-h-[120px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-xs leading-relaxed"
			role="img"
			aria-label={message}
		>
			{message}
		</div>
	)
}

function CenterMetric({
	value,
	caption,
	className,
}: {
	value: string | number
	caption?: string
	className?: string
}) {
	return (
		<div
			className={cn(
				"pointer-events-none absolute inset-0 flex flex-col items-center justify-center",
				className
			)}
		>
			<span className="text-foreground text-2xl font-bold tabular-nums">{value}</span>
			{caption ? (
				<span className="text-muted-foreground mt-0.5 text-[0.625rem] font-medium tracking-wide uppercase">
					{caption}
				</span>
			) : null}
		</div>
	)
}

function LegendRow({ items }: { items: { label: string; value: number; color: string }[] }) {
	return (
		<ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
			{items.map(item => (
				<li key={item.label} className="flex items-center gap-1.5 text-xs">
					<span
						className="size-2 shrink-0 rounded-full"
						style={{ backgroundColor: item.color }}
						aria-hidden
					/>
					<span className="text-muted-foreground">{item.label}</span>
					<span className="text-foreground font-semibold tabular-nums">
						{formatCount(item.value)}
					</span>
				</li>
			))}
		</ul>
	)
}

export function DocumentTypeOverviewPieChart({
	data,
	total,
	className,
}: {
	data: { key: string; label: string; value: number; color: string }[]
	total: number
	className?: string
}) {
	const slices = data.filter(item => item.value > 0)
	if (slices.length === 0 || total === 0) {
		return <ChartEmptyState message="No notarization data yet" />
	}

	return (
		<div
			className={cn("flex h-full min-h-0 flex-col gap-4 sm:flex-row sm:items-center", className)}
		>
			<div className="relative size-[176px] shrink-0 sm:-ml-2">
				<ChartContainer
					config={notarizationChartConfig}
					className="aspect-square size-full"
					initialDimension={{ width: 176, height: 176 }}
				>
					<PieChart>
						<ChartTooltip content={<ChartTooltipContent hideLabel nameKey="label" />} />
						<Pie
							data={slices}
							dataKey="value"
							nameKey="label"
							innerRadius={54}
							outerRadius={80}
							paddingAngle={2}
							strokeWidth={0}
						>
							{slices.map(entry => (
								<Cell key={entry.key} fill={entry.color} />
							))}
						</Pie>
					</PieChart>
				</ChartContainer>
				<CenterMetric value={formatCount(total)} caption="total" />
			</div>
			<ul className="grid min-w-0 flex-1 gap-2">
				{slices.map(item => {
					const pct = total > 0 ? Math.round((item.value / total) * 100) : 0
					return (
						<li key={item.key} className="flex items-start gap-2 text-xs">
							<span
								className="mt-1 size-2 shrink-0 rounded-full"
								style={{ backgroundColor: item.color }}
								aria-hidden
							/>
							<span className="text-muted-foreground min-w-0 flex-1 leading-relaxed break-words">
								{item.label}
							</span>
							<span className="text-foreground shrink-0 leading-relaxed font-semibold tabular-nums">
								{formatCount(item.value)} / {pct}%
							</span>
						</li>
					)
				})}
			</ul>
		</div>
	)
}

export function MonthlyEarningsBarChart({
	data,
	className,
}: {
	data: { month: string; amount: number }[]
	className?: string
}) {
	const { accent } = useBrandAccent()
	const hasData = data.some(point => point.amount > 0)
	if (!hasData) {
		return <ChartEmptyState message="No quoted earnings yet" />
	}

	const maxAmount = Math.max(...data.map(point => point.amount), 0)
	const yAxisWidth = Math.max(36, String(maxAmount).length * 7 + 8)

	return (
		<div className={cn("flex h-full min-h-0 flex-col", className)}>
			<ChartContainer
				config={earningsChartConfig}
				className="aspect-auto min-h-[220px] w-full flex-1 overflow-visible"
				initialDimension={{ width: 320, height: 220 }}
			>
				<BarChart data={data} margin={{ top: 16, right: 8, left: 0, bottom: 14 }}>
					<CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
					<XAxis
						dataKey="month"
						tickLine={false}
						axisLine={false}
						tickMargin={10}
						fontSize={11}
						interval={0}
					/>
					<YAxis
						allowDecimals={false}
						tickFormatter={value => `₱${Number(value) / 1000}k`}
						tickLine={false}
						axisLine={false}
						width={yAxisWidth}
						fontSize={11}
						tickMargin={4}
					/>
					<ChartTooltip
						content={
							<ChartTooltipContent
								hideLabel
								formatter={value =>
									typeof value === "number" ? `₱${value.toLocaleString("en-PH")}` : value
								}
							/>
						}
					/>
					<Bar dataKey="amount" fill={accent} radius={[4, 4, 0, 0]} maxBarSize={34}>
						<LabelList
							dataKey="amount"
							position="top"
							className="fill-foreground text-[0.625rem] font-semibold"
							formatter={value =>
								typeof value === "number" && value > 0 ? `₱${Math.round(value / 1000)}k` : ""
							}
						/>
					</Bar>
				</BarChart>
			</ChartContainer>
		</div>
	)
}

/** 6-month notarial trend — area chart with total in header slot. */
export function NotarialActsTrendChart({
	data,
	total,
	className,
}: {
	data: EnpMonthlyActCount[]
	total: number
	className?: string
}) {
	const { accent, accentSoft } = useBrandAccent()
	const hasData = data.some(point => point.count > 0)
	const maxCount = Math.max(...data.map(point => point.count), 0)
	const yAxisWidth = Math.max(32, String(maxCount).length * 9 + 8)

	return (
		<div className={cn("flex h-full min-h-[200px] flex-col", className)}>
			<div className="mb-2 flex items-baseline justify-between gap-2">
				<p className="text-foreground text-3xl font-bold tabular-nums">{formatCount(total)}</p>
				<p className="text-muted-foreground text-xs">total notarized</p>
			</div>
			{!hasData ? (
				<ChartEmptyState message="No acts in the last six months" />
			) : (
				<ChartContainer
					config={actsChartConfig}
					className="aspect-auto min-h-[160px] w-full flex-1 overflow-visible"
					initialDimension={{ width: 360, height: 180 }}
				>
					<AreaChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
						<defs>
							<linearGradient id="actsFill" x1="0" y1="0" x2="0" y2="1">
								<stop offset="0%" stopColor={accent} stopOpacity={0.45} />
								<stop offset="100%" stopColor={accent} stopOpacity={0.02} />
							</linearGradient>
						</defs>
						<CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
						<XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
						<YAxis
							allowDecimals={false}
							tickLine={false}
							axisLine={false}
							width={yAxisWidth}
							fontSize={11}
							tickMargin={4}
						/>
						<ChartTooltip content={<ChartTooltipContent />} />
						<Area
							type="monotone"
							dataKey="count"
							stroke={accent}
							strokeWidth={2}
							fill="url(#actsFill)"
							dot={{ r: 3, fill: accent, strokeWidth: 0 }}
							activeDot={{ r: 5, fill: accentSoft, strokeWidth: 0 }}
						/>
					</AreaChart>
				</ChartContainer>
			)}
		</div>
	)
}

/** Donut — synced vs pending SC acts. Center shows pending count. */
export function ScSyncDonutChart({
	breakdown,
	className,
}: {
	breakdown: EnpScSyncBreakdown
	className?: string
}) {
	const { accent } = useBrandAccent()
	const total = breakdown.synced + breakdown.pending
	if (total === 0) {
		return <ChartEmptyState message="No registry acts yet" />
	}

	const slices = [
		{ key: "synced", name: "Synced", value: breakdown.synced, fill: accent },
		{ key: "pending", name: "Pending", value: breakdown.pending, fill: C.red },
	].filter(s => s.value > 0)

	return (
		<div className={cn("flex h-full min-h-[160px] flex-col", className)}>
			<div className="relative mx-auto size-[140px] shrink-0">
				<ChartContainer
					config={scSyncChartConfig}
					className="aspect-square size-full"
					initialDimension={{ width: 140, height: 140 }}
				>
					<PieChart>
						<ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" />} />
						<Pie
							data={slices}
							dataKey="value"
							nameKey="name"
							innerRadius={46}
							outerRadius={62}
							paddingAngle={3}
							strokeWidth={0}
						>
							{slices.map(entry => (
								<Cell key={entry.key} fill={entry.fill} />
							))}
						</Pie>
					</PieChart>
				</ChartContainer>
				<CenterMetric value={formatCount(breakdown.pending)} caption="pending" />
			</div>
			<LegendRow
				items={[
					{ label: "Synced", value: breakdown.synced, color: accent },
					{ label: "Pending", value: breakdown.pending, color: C.red },
				]}
			/>
		</div>
	)
}

/** Compact donut with center number — ring shows value relative to max. */
export function MetricDonutChart({
	value,
	max,
	color,
	centerCaption,
	className,
}: {
	value: number
	max: number
	color: string
	centerCaption: string
	className?: string
}) {
	const cap = Math.max(max, value, 1)
	const data = [
		{ key: "value", value: value > 0 ? value : 0.001, fill: value > 0 ? color : C.mutedTrack },
		{ key: "track", value: cap - (value > 0 ? value : 0.001), fill: C.mutedTrack },
	]

	return (
		<div className={cn("flex h-full flex-col items-center justify-center py-2", className)}>
			<div className="relative size-[108px]">
				<ChartContainer
					config={{ value: { label: centerCaption, color } }}
					className="aspect-square size-full"
					initialDimension={{ width: 108, height: 108 }}
				>
					<PieChart>
						<Pie
							data={data}
							dataKey="value"
							innerRadius={36}
							outerRadius={48}
							startAngle={90}
							endAngle={-270}
							strokeWidth={0}
						>
							{data.map(entry => (
								<Cell key={entry.key} fill={entry.fill} />
							))}
						</Pie>
					</PieChart>
				</ChartContainer>
				<CenterMetric value={formatCount(value)} caption={centerCaption} className="text-lg" />
			</div>
		</div>
	)
}

function buildAppointmentPipeline(statusCounts: AppointmentStatusCounts) {
	return {
		awaiting: statusCounts.pending + statusCounts.quote_sent,
		active: statusCounts.confirmed + statusCounts.in_session,
		completed: statusCounts.ended,
		closed: statusCounts.declined + statusCounts.cancelled,
	}
}

/** Single stacked horizontal bar — full appointment pipeline with inline counts. */
export function AppointmentPipelineChart({
	statusCounts,
	className,
}: {
	statusCounts: AppointmentStatusCounts | undefined
	className?: string
}) {
	const { accent, accentSoft } = useBrandAccent()
	if (!statusCounts || statusCounts.all === 0) {
		return <ChartEmptyState message="No appointments yet" />
	}

	const pipeline = buildAppointmentPipeline(statusCounts)
	const total = pipeline.awaiting + pipeline.active + pipeline.completed + pipeline.closed

	if (total === 0) {
		return <ChartEmptyState message="No appointment data" />
	}

	const row = {
		name: "Pipeline",
		awaiting: pipeline.awaiting,
		active: pipeline.active,
		completed: pipeline.completed,
		closed: pipeline.closed,
	}

	const legend = [
		{ label: "Awaiting", value: pipeline.awaiting, color: accentSoft },
		{ label: "Active", value: pipeline.active, color: accent },
		{ label: "Completed", value: pipeline.completed, color: C.red },
		{ label: "Closed", value: pipeline.closed, color: C.slate },
	].filter(item => item.value > 0)

	return (
		<div className={cn("flex h-full min-h-[120px] flex-col justify-center", className)}>
			<div className="mb-1 flex items-baseline justify-between gap-2">
				<p className="text-foreground text-2xl font-bold tabular-nums">
					{formatCount(pipeline.active)}
				</p>
				<p className="text-muted-foreground text-xs">active now</p>
			</div>
			<ChartContainer
				config={appointmentChartConfig}
				className="aspect-auto h-14 w-full"
				initialDimension={{ width: 640, height: 56 }}
			>
				<BarChart
					layout="vertical"
					data={[row]}
					margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
					barSize={28}
				>
					<XAxis type="number" hide domain={[0, total]} />
					<YAxis type="category" dataKey="name" hide width={0} />
					<Bar dataKey="awaiting" stackId="pipeline" fill={accentSoft} radius={[6, 0, 0, 6]}>
						<LabelList
							dataKey="awaiting"
							position="center"
							className="fill-white text-[0.6875rem] font-semibold"
							formatter={value =>
								typeof value === "number" && value > 0 ? formatCount(value) : ""
							}
						/>
					</Bar>
					<Bar dataKey="active" stackId="pipeline" fill={accent}>
						<LabelList
							dataKey="active"
							position="center"
							className="fill-white text-[0.6875rem] font-semibold"
							formatter={value =>
								typeof value === "number" && value > 0 ? formatCount(value) : ""
							}
						/>
					</Bar>
					<Bar dataKey="completed" stackId="pipeline" fill={C.red}>
						<LabelList
							dataKey="completed"
							position="center"
							className="fill-white text-[0.6875rem] font-semibold"
							formatter={value =>
								typeof value === "number" && value > 0 ? formatCount(value) : ""
							}
						/>
					</Bar>
					<Bar dataKey="closed" stackId="pipeline" fill={C.slate} radius={[0, 6, 6, 0]}>
						<LabelList
							dataKey="closed"
							position="center"
							className="fill-white text-[0.6875rem] font-semibold"
							formatter={value =>
								typeof value === "number" && value > 0 ? formatCount(value) : ""
							}
						/>
					</Bar>
				</BarChart>
			</ChartContainer>
			<LegendRow items={legend} />
		</div>
	)
}

/** Vertical bar chart — appointment counts by status (client / ENP overview). */
export function AppointmentStatusBarChart({
	statusCounts,
	className,
}: {
	statusCounts: AppointmentStatusCounts | undefined
	className?: string
}) {
	const { accent, accentSoft } = useBrandAccent()
	if (!statusCounts || statusCounts.all === 0) {
		return <ChartEmptyState message="No appointments yet" />
	}

	const pipeline = buildAppointmentPipeline(statusCounts)
	const data = [
		{ status: "Awaiting", key: "awaiting" as const, count: pipeline.awaiting, fill: accentSoft },
		{ status: "Active", key: "active" as const, count: pipeline.active, fill: accent },
		{ status: "Done", key: "completed" as const, count: pipeline.completed, fill: C.red },
		{ status: "Closed", key: "closed" as const, count: pipeline.closed, fill: C.slate },
	]

	const maxCount = Math.max(...data.map(d => d.count), 1)
	const yAxisWidth = Math.max(32, String(maxCount).length * 9 + 8)

	return (
		<div className={cn("flex h-full min-h-[200px] flex-col", className)}>
			<div className="mb-2 flex items-baseline justify-between gap-2">
				<p className="text-foreground text-3xl font-bold tabular-nums">
					{formatCount(statusCounts.all)}
				</p>
				<p className="text-muted-foreground text-xs">total bookings</p>
			</div>
			<ChartContainer
				config={appointmentChartConfig}
				className="aspect-auto min-h-[160px] w-full flex-1 overflow-visible"
				initialDimension={{ width: 360, height: 180 }}
			>
				<BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
					<CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
					<XAxis dataKey="status" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
					<YAxis
						allowDecimals={false}
						tickLine={false}
						axisLine={false}
						width={yAxisWidth}
						fontSize={11}
						tickMargin={4}
					/>
					<ChartTooltip content={<ChartTooltipContent hideLabel />} />
					<Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={40}>
						{data.map(entry => (
							<Cell key={entry.key} fill={entry.fill} />
						))}
						<LabelList
							dataKey="count"
							position="top"
							className="fill-foreground text-[0.6875rem] font-semibold"
							formatter={value =>
								typeof value === "number" && value > 0 ? formatCount(value) : ""
							}
						/>
					</Bar>
				</BarChart>
			</ChartContainer>
		</div>
	)
}
