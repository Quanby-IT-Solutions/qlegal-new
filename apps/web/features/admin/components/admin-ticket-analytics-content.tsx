"use client"

import * as React from "react"

import {
	TICKET_ANALYTICS_MAX_RANGE_DAYS,
	TicketCategoryMetadata,
	type AdminTicketAnalyticsResult,
	type Ticket,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminTicketAnalyticsQuery } from "@/features/admin/api/admin-ticket-analytics.hooks"

type DatePreset = 7 | 30 | 90

function dateInputValue(value: Date): string {
	return value.toISOString().slice(0, 10)
}

function rangeForDays(days: DatePreset) {
	const to = new Date()
	const from = new Date(to)
	from.setUTCDate(from.getUTCDate() - (days - 1))
	return { from: dateInputValue(from), to: dateInputValue(to) }
}

function utcDate(value: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
	const date = new Date(`${value}T00:00:00.000Z`)
	return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date
}

function rangeError(from: string, to: string): string | null {
	const fromDate = utcDate(from)
	const toDate = utcDate(to)
	if (!fromDate || !toDate) return "Choose valid calendar dates."
	if (fromDate > toDate) return "The end date must be on or after the start date."
	const days = Math.floor((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1
	if (days > TICKET_ANALYTICS_MAX_RANGE_DAYS) {
		return `Choose a range of ${TICKET_ANALYTICS_MAX_RANGE_DAYS} days or fewer.`
	}
	return null
}

function statusLabel(status: Ticket["status"]): string {
	return status.replaceAll("_", " ").replace(/^./, value => value.toUpperCase())
}

function statusBadgeVariant(
	status: Ticket["status"]
): "default" | "secondary" | "outline" | "destructive" {
	switch (status) {
		case "received":
			return "outline"
		case "in_progress":
			return "secondary"
		case "resolved":
			return "default"
		case "closed":
			return "destructive"
	}
}

function formatMinutes(value: number | null): string {
	if (value === null) return "No data"
	if (value < 60) return `${Math.round(value)} min`
	const hours = value / 60
	return `${hours.toFixed(hours >= 10 ? 0 : 1)} hr`
}

function formatDay(date: string): string {
	return new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, {
		timeZone: "UTC",
		month: "short",
		day: "numeric",
	})
}

function KpiCard({
	label,
	value,
	description,
}: {
	label: string
	value: string | number
	description: string
}) {
	return (
		<Card>
			<CardHeader className="gap-1 pb-2">
				<CardDescription>{label}</CardDescription>
				<CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-xs">{description}</p>
			</CardContent>
		</Card>
	)
}

function AnalyticsLoading() {
	return (
		<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading ticket analytics">
			{Array.from({ length: 4 }).map((_, index) => (
				<Card key={index}>
					<CardHeader className="space-y-2">
						<Skeleton className="h-4 w-28" />
						<Skeleton className="h-8 w-20" />
					</CardHeader>
				</Card>
			))}
		</div>
	)
}

type BreakdownTableProps =
	| {
			title: string
			description: string
			ariaLabel: string
			items: AdminTicketAnalyticsResult["statusBreakdown"]
			kind: "status"
	  }
	| {
			title: string
			description: string
			ariaLabel: string
			items: AdminTicketAnalyticsResult["categoryBreakdown"]
			kind: "category"
	  }

function BreakdownTable(props: BreakdownTableProps) {
	const rows =
		props.kind === "status"
			? props.items.map(item => (
					<TableRow key={item.key}>
						<TableCell>
							<Badge variant={statusBadgeVariant(item.key)}>{statusLabel(item.key)}</Badge>
						</TableCell>
						<TableCell className="text-right tabular-nums">{item.count}</TableCell>
					</TableRow>
				))
			: props.items.map(item => (
					<TableRow key={item.key}>
						<TableCell>
							<Badge variant="outline">{TicketCategoryMetadata[item.key].label}</Badge>
						</TableCell>
						<TableCell className="text-right tabular-nums">{item.count}</TableCell>
					</TableRow>
				))

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">{props.title}</CardTitle>
				<CardDescription>{props.description}</CardDescription>
			</CardHeader>
			<CardContent>
				{props.items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No tickets in this range.</p>
				) : (
					<Table aria-label={props.ariaLabel}>
						<TableHeader>
							<TableRow>
								<TableHead>{props.kind === "status" ? "Status" : "Category"}</TableHead>
								<TableHead className="text-right">Tickets</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>{rows}</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	)
}

function VolumeTrend({ trend }: { trend: AdminTicketAnalyticsResult["trend"] }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Ticket volume trend</CardTitle>
				<CardDescription>Submitted and resolved tickets by day</CardDescription>
			</CardHeader>
			<CardContent>
				{trend.every(point => point.submitted === 0 && point.resolved === 0) ? (
					<p className="text-muted-foreground text-sm">No ticket activity in this range.</p>
				) : (
					<Table aria-label="Ticket volume trend">
						<TableHeader>
							<TableRow>
								<TableHead>Date</TableHead>
								<TableHead className="text-right">Submitted</TableHead>
								<TableHead className="text-right">Resolved</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{trend.map(point => (
								<TableRow key={point.date}>
									<TableCell>{formatDay(point.date)}</TableCell>
									<TableCell className="text-right tabular-nums">{point.submitted}</TableCell>
									<TableCell className="text-right tabular-nums">{point.resolved}</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	)
}

export function AdminTicketAnalyticsContent() {
	const [from, setFrom] = React.useState(() => rangeForDays(30).from)
	const [to, setTo] = React.useState(() => rangeForDays(30).to)
	const validationError = rangeError(from, to)
	const query = useAdminTicketAnalyticsQuery({ from, to }, validationError === null)
	const data = query.data
	const hasActivity = Boolean(
		data && (data.totals.submitted > 0 || data.trend.some(day => day.resolved > 0))
	)

	function applyPreset(days: DatePreset) {
		const range = rangeForDays(days)
		setFrom(range.from)
		setTo(range.to)
	}

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader className="gap-4">
					<div>
						<CardTitle>Reporting range</CardTitle>
						<CardDescription>
							Choose up to {TICKET_ANALYTICS_MAX_RANGE_DAYS} days of ticket activity.
						</CardDescription>
					</div>
					<div className="flex flex-wrap gap-2" aria-label="Date presets">
						{([7, 30, 90] as const).map(days => (
							<Button
								key={days}
								type="button"
								variant="outline"
								size="sm"
								onClick={() => applyPreset(days)}
							>
								Last {days} days
							</Button>
						))}
					</div>
					<div className="flex flex-wrap items-end gap-4">
						<div className="space-y-1.5">
							<Label htmlFor="ticket-analytics-from">From</Label>
							<Input
								id="ticket-analytics-from"
								type="date"
								value={from}
								onChange={event => setFrom(event.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="ticket-analytics-to">To</Label>
							<Input
								id="ticket-analytics-to"
								type="date"
								value={to}
								onChange={event => setTo(event.target.value)}
							/>
						</div>
					</div>
				</CardHeader>
			</Card>

			{validationError ? (
				<p className="text-destructive text-sm" role="alert">
					{validationError}
				</p>
			) : null}
			{query.isError ? (
				<p className="text-destructive text-sm" role="alert">
					Could not load ticket analytics. Adjust the range or try again.
				</p>
			) : null}
			{query.isPending && !validationError ? <AnalyticsLoading /> : null}
			{data && !hasActivity ? (
				<Card>
					<CardContent className="py-6">
						<p className="text-muted-foreground text-sm">No support tickets match this range.</p>
					</CardContent>
				</Card>
			) : null}
			{data && hasActivity ? (
				<>
					<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
						<KpiCard
							label="Submitted"
							value={data.totals.submitted.toLocaleString()}
							description="Tickets opened in range"
						/>
						<KpiCard
							label="Unread"
							value={data.totals.unread.toLocaleString()}
							description="Tickets not yet viewed by support"
						/>
						<KpiCard
							label="Active"
							value={(data.totals.open + data.totals.inProgress).toLocaleString()}
							description="Received or in progress"
						/>
						<KpiCard
							label="Resolved or closed"
							value={(data.totals.resolved + data.totals.closed).toLocaleString()}
							description="Completed ticket outcomes"
						/>
					</div>
					<div className="grid gap-4 lg:grid-cols-3">
						<KpiCard
							label="Response rate"
							value={`${Math.round(data.timing.responseRate)}%`}
							description="Tickets with a linked support response"
						/>
						<KpiCard
							label="First response"
							value={formatMinutes(data.timing.averageFirstResponseMinutes)}
							description="Average time to first response"
						/>
						<KpiCard
							label="Resolution time"
							value={formatMinutes(data.timing.averageResolutionMinutes)}
							description="Average time to resolved or closed"
						/>
					</div>
					<div className="grid gap-4 lg:grid-cols-2">
						<BreakdownTable
							title="Status breakdown"
							description="Tickets by current support status"
							ariaLabel="Tickets by status"
							items={data.statusBreakdown}
							kind="status"
						/>
						<BreakdownTable
							title="Category breakdown"
							description="What customers need help with"
							ariaLabel="Tickets by category"
							items={data.categoryBreakdown}
							kind="category"
						/>
					</div>
					<VolumeTrend trend={data.trend} />
				</>
			) : null}
		</div>
	)
}
