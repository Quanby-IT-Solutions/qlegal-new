"use client"

import * as React from "react"
import Link from "next/link"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminTopEnpsByNotarizationsQuery } from "@/features/admin/api/admin-enp-performance.hooks"
import { enpPerformanceLogsHref } from "@/features/admin/lib/enp-performance-logs-href"
import {
	ENP_PERFORMANCE_PERIODS,
	formatRangeLabel,
	previewEnpPerformanceRange,
	type EnpPerformancePeriod,
} from "@/features/admin/lib/enp-performance-range"

const logsLinkClassName =
	"text-primary rounded-sm font-medium underline underline-offset-2 hover:text-primary/90 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none"

function formatChangePct(changePct: number | null): string {
	if (changePct === null) return "New"
	const sign = changePct > 0 ? "+" : ""
	return `${sign}${changePct.toLocaleString("en-PH", { maximumFractionDigits: 1 })}%`
}

function changeClassName(changePct: number | null, completed: number): string {
	if (changePct === null) return completed > 0 ? "text-emerald-600 dark:text-emerald-400" : ""
	if (changePct > 0) return "text-emerald-600 dark:text-emerald-400"
	if (changePct < 0) return "text-rose-600 dark:text-rose-400"
	return "text-muted-foreground"
}

export function AdminEnpPerformanceContent() {
	const [period, setPeriod] = React.useState<EnpPerformancePeriod>("daily")
	const preview = previewEnpPerformanceRange(period)
	const query = useAdminTopEnpsByNotarizationsQuery({ period })
	const data = query.data

	const rangeLabel = data
		? formatRangeLabel(data.from, data.to)
		: preview.label
	const priorLabel = data ? formatRangeLabel(data.priorFrom, data.priorTo) : null

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div className="space-y-1">
						<CardTitle>Top 10 ENPs</CardTitle>
						<CardDescription>
							Ranked by completed notarizations.
						</CardDescription>
					</div>
					<div role="group" aria-label="Period" className="flex flex-wrap gap-2">
						{ENP_PERFORMANCE_PERIODS.map(option => (
							<Button
								key={option.value}
								type="button"
								size="sm"
								variant={period === option.value ? "default" : "outline"}
								aria-pressed={period === option.value}
								onClick={() => setPeriod(option.value)}
							>
								{option.label}
							</Button>
						))}
					</div>
				</CardHeader>
				<CardContent className="space-y-4">
					<p className="text-muted-foreground text-sm">
						<span className="text-foreground font-medium">{rangeLabel}</span>
						{priorLabel ? (
							<>
								{" "}
								· vs prior {priorLabel}
							</>
						) : null}
					</p>

					{query.isError ? (
						<p className="text-destructive text-sm">
							Could not load ENP performance.{" "}
							<button
								type="button"
								className="underline"
								onClick={() => void query.refetch()}
							>
								Try again
							</button>
						</p>
					) : null}

					{query.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading rankings…</p>
					) : null}

					{!query.isLoading && data && data.items.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No completed notarizations in this period.
						</p>
					) : null}

					{data && data.items.length > 0 ? (
						<div className="overflow-x-auto">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead className="w-14">Rank</TableHead>
										<TableHead>ENP</TableHead>
										<TableHead className="text-right">Completed</TableHead>
										<TableHead className="text-right">Prior</TableHead>
										<TableHead className="text-right">Change</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{data.items.map(item => {
										const logsHref = enpPerformanceLogsHref({
											enpUserId: item.userId,
											from: data.from,
											to: data.to,
											enpName: item.name,
										})
										const completedAria = `Completed notarizations for ${item.name}`
										return (
										<TableRow key={item.userId}>
											<TableCell className="tabular-nums font-medium">
												{item.rank}
											</TableCell>
											<TableCell>
												<div className="min-w-0">
													<p className="font-medium">
														<Link
															href={logsHref}
															className={logsLinkClassName}
															aria-label={completedAria}
														>
															{item.name}
														</Link>
													</p>
													{item.email ? (
														<p className="text-muted-foreground truncate text-xs">
															{item.email}
														</p>
													) : null}
												</div>
											</TableCell>
											<TableCell className="text-right tabular-nums">
												<Link
													href={logsHref}
													className={logsLinkClassName}
													aria-label={completedAria}
												>
													{item.completed.toLocaleString("en-PH")}
												</Link>
											</TableCell>
											<TableCell className="text-muted-foreground text-right tabular-nums">
												{item.priorCompleted.toLocaleString("en-PH")}
											</TableCell>
											<TableCell
												className={`text-right tabular-nums font-medium ${changeClassName(item.changePct, item.completed)}`}
											>
												{formatChangePct(item.changePct)}
											</TableCell>
										</TableRow>
										)
									})}
								</TableBody>
							</Table>
						</div>
					) : null}

					<p className="text-muted-foreground text-xs">
						Drill into act-level detail in{" "}
						<Link href="/admin/notarization-logs" className="underline underline-offset-2">
							Notarization Logs
						</Link>
						.
					</p>
				</CardContent>
			</Card>
		</div>
	)
}
