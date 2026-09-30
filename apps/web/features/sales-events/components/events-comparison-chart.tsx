"use client"

import { Cell, Label, Pie, PieChart } from "recharts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import type { SalesEventListRow } from "@/features/sales-events/api/sales-events.hooks"

const CHART_COLORS = [
	"var(--chart-1)",
	"var(--chart-2)",
	"var(--chart-3)",
	"var(--chart-4)",
	"var(--chart-5)",
] as const

function shortEventLabel(name: string): string {
	return name.length > 18 ? `${name.slice(0, 16)}…` : name
}

export function EventsComparisonChart({ events }: { events: SalesEventListRow[] }) {
	const data = events.map((event, index) => ({
		id: event.id,
		key: `event-${index}`,
		name: shortEventLabel(event.name),
		fullName: event.name,
		signIns: event.uniqueSignIns,
		fill: CHART_COLORS[index % CHART_COLORS.length]!,
	}))

	const totalSignIns = data.reduce((sum, row) => sum + row.signIns, 0)

	const chartConfig = {
		signIns: {
			label: "Sign-ins",
		},
		...Object.fromEntries(
			data.map(row => [
				row.key,
				{
					label: row.fullName,
					color: row.fill,
				},
			])
		),
	} satisfies ChartConfig

	const hasSignIns = totalSignIns > 0

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between gap-3">
				<div className="space-y-1">
					<CardTitle>Event comparison</CardTitle>
					<p className="text-muted-foreground text-xs">Sign-ins by event</p>
				</div>
				<div className="text-right">
					<p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
						Total sign-ins
					</p>
					<p className="text-2xl font-semibold tabular-nums" data-testid="total-sign-ins">
						{totalSignIns}
					</p>
				</div>
			</CardHeader>
			<CardContent>
				{data.length === 0 ? (
					<p className="text-muted-foreground py-10 text-center text-sm">
						Create events to compare attendance.
					</p>
				) : !hasSignIns ? (
					<p className="text-muted-foreground py-10 text-center text-sm">
						No sign-ins recorded yet.
					</p>
				) : (
					<>
						<ul className="sr-only" aria-label="Event comparison by sign-ins">
							{data.map(row => (
								<li key={row.id}>
									{row.fullName}: {row.signIns} sign-ins
								</li>
							))}
							<li>Total across all events: {totalSignIns} sign-ins</li>
						</ul>
						<ChartContainer config={chartConfig} className="mx-auto h-[280px] w-full max-w-md">
							<PieChart>
								<ChartTooltip
									content={
										<ChartTooltipContent
											nameKey="key"
											labelFormatter={(_value, payload) => {
												const row = payload?.[0]?.payload as { fullName?: string } | undefined
												return row?.fullName ?? ""
											}}
										/>
									}
								/>
								<Pie
									data={data}
									dataKey="signIns"
									nameKey="key"
									innerRadius={56}
									outerRadius={96}
									strokeWidth={2}
								>
									{data.map(row => (
										<Cell key={row.id} fill={row.fill} />
									))}
									<Label
										content={({ viewBox }: { viewBox?: unknown }) => {
											if (
												typeof viewBox !== "object" ||
												viewBox === null ||
												!("cx" in viewBox) ||
												!("cy" in viewBox)
											) {
												return null
											}
											const { cx, cy } = viewBox
											if (typeof cx !== "number" || typeof cy !== "number") return null
											return (
												<text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
													<tspan
														x={cx}
														y={cy - 6}
														className="fill-foreground text-2xl font-semibold"
													>
														{totalSignIns}
													</tspan>
													<tspan x={cx} y={cy + 14} className="fill-muted-foreground text-[11px]">
														Total
													</tspan>
												</text>
											)
										}}
									/>
								</Pie>
								<ChartLegend
									content={<ChartLegendContent nameKey="key" />}
									className="-translate-y-1 flex-wrap gap-2 *:justify-center"
								/>
							</PieChart>
						</ChartContainer>
					</>
				)}
			</CardContent>
		</Card>
	)
}
