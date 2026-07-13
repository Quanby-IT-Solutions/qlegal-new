"use client"

import * as React from "react"
import Link from "next/link"

import type { LivekitUsageEnpListResult } from "@repo/contracts"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import {
	type LivekitUsagePeriod,
	useEnpLivekitUsageQuery,
} from "@/features/dashboard/api/livekit-usage.hooks"

function formatPhp(amount: number): string {
	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
		maximumFractionDigits: 2,
	}).format(amount)
}

function formatDate(value: string | null | undefined): string {
	if (!value) return "—"
	return new Date(value).toLocaleDateString()
}

function monthLabel(monthKey: string): string {
	if (monthKey === "all") return "All time"
	const [year, mon] = monthKey.split("-").map(Number)
	if (!year || !mon) return monthKey
	return new Date(year, mon - 1, 1).toLocaleDateString(undefined, {
		month: "long",
		year: "numeric",
	})
}

function recentMonthOptions(count = 6): string[] {
	const options: string[] = []
	const now = new Date()
	for (let i = 0; i < count; i++) {
		const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
		options.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`)
	}
	return options
}

export function EnpSessionUsageCard() {
	const [period, setPeriod] = React.useState<LivekitUsagePeriod>("all")
	const usageQ = useEnpLivekitUsageQuery(period)
	const data = usageQ.data as LivekitUsageEnpListResult | undefined

	const summary = data?.summary
	const appointments = data?.appointments ?? []
	const periodLabel = monthLabel(data?.month ?? period)

	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
				<div className="space-y-1">
					<CardTitle>Session infrastructure usage</CardTitle>
					<CardDescription>
						Estimated LiveKit costs in PHP for {periodLabel} (connection + recording egress).
						Reconnects bill as separate participant minutes.
					</CardDescription>
				</div>
				<div className="min-w-[10rem] space-y-1">
					<Label htmlFor="usage-period" className="text-xs">
						Period
					</Label>
					<Select
						value={period}
						onValueChange={value => setPeriod(value as LivekitUsagePeriod)}
					>
						<SelectTrigger id="usage-period" className="w-full">
							<SelectValue placeholder="All time" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All time</SelectItem>
							{recentMonthOptions().map(month => (
								<SelectItem key={month} value={month}>
									{monthLabel(month)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent className="space-y-4">
				{usageQ.isLoading ? (
					<p className="text-muted-foreground text-sm">Loading usage…</p>
				) : usageQ.isError ? (
					<p className="text-muted-foreground text-sm">Could not load session usage.</p>
				) : (
					<>
						<div className="grid gap-3 sm:grid-cols-3">
							<div className="rounded-lg border p-3">
								<p className="text-muted-foreground text-xs">Connection minutes</p>
								<p className="text-lg font-semibold">{summary?.webrtcBillableMinutes ?? 0}</p>
							</div>
							<div className="rounded-lg border p-3">
								<p className="text-muted-foreground text-xs">Egress minutes</p>
								<p className="text-lg font-semibold">{summary?.egressBillableMinutes ?? 0}</p>
							</div>
							<div className="rounded-lg border p-3">
								<p className="text-muted-foreground text-xs">Estimated cost</p>
								<p className="text-lg font-semibold">
									{formatPhp(summary?.estimatedCostPhp ?? 0)}
								</p>
							</div>
						</div>

						{appointments.length === 0 ? (
							<p className="text-muted-foreground text-sm">
								No finalized sessions for {periodLabel.toLowerCase()} yet.
							</p>
						) : (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Appointment</TableHead>
										<TableHead>Date</TableHead>
										<TableHead className="text-right">Participants</TableHead>
										<TableHead className="text-right">Minutes</TableHead>
										<TableHead className="text-right">Est. cost</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{appointments.map(row => (
										<TableRow key={row.appointmentId}>
											<TableCell>
												<Link
													href={`/appointments/${row.appointmentId}`}
													className="font-medium hover:underline"
												>
													{row.title}
												</Link>
											</TableCell>
											<TableCell>{formatDate(row.scheduledAt ?? row.finalizedAt)}</TableCell>
											<TableCell className="text-right">{row.participantCount}</TableCell>
											<TableCell className="text-right">
												{row.totalBillableMinutes}
												{row.egressBillableMinutes > 0 ? (
													<span className="text-muted-foreground ml-1 text-xs">
														({row.webrtcBillableMinutes} conn + {row.egressBillableMinutes}{" "}
														egress)
													</span>
												) : null}
											</TableCell>
											<TableCell className="text-right">
												{formatPhp(row.estimatedCostPhp)}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						)}
					</>
				)}
			</CardContent>
		</Card>
	)
}
