"use client"

import * as React from "react"

import {
	TicketCategoryMetadata,
	type Ticket,
	type TicketAnalyticsMineResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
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

function formatDay(date: string): string {
	return new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, {
		timeZone: "UTC",
		month: "short",
		day: "numeric",
	})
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
		<Card>
			<CardHeader className="gap-1 pb-2">
				<CardDescription>{label}</CardDescription>
				<CardTitle className="text-2xl tabular-nums">{value.toLocaleString()}</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-muted-foreground text-xs">{description}</p>
			</CardContent>
		</Card>
	)
}

function SummaryLoading() {
	return (
		<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading support activity">
			{Array.from({ length: 4 }).map((_, index) => (
				<Card key={index}>
					<CardHeader className="space-y-2">
						<Skeleton className="h-4 w-24" />
						<Skeleton className="h-8 w-16" />
					</CardHeader>
				</Card>
			))}
		</div>
	)
}

function BreakdownTables({ data }: { data: TicketAnalyticsMineResult }) {
	const recentTrend = data.submissionTrend
		.filter(point => point.submitted > 0)
		.slice(-7)
		.reverse()

	return (
		<div className="grid gap-4 lg:grid-cols-3">
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Status breakdown</CardTitle>
					<CardDescription>Tickets by current support status</CardDescription>
				</CardHeader>
				<CardContent>
					{data.statusBreakdown.length === 0 ? (
						<p className="text-muted-foreground text-sm">No status data yet.</p>
					) : (
						<Table aria-label="Your tickets by status">
							<TableHeader>
								<TableRow>
									<TableHead>Status</TableHead>
									<TableHead className="text-right">Tickets</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.statusBreakdown.map(item => (
									<TableRow key={item.key}>
										<TableCell>
											<Badge variant={statusBadgeVariant(item.key)}>{statusLabel(item.key)}</Badge>
										</TableCell>
										<TableCell className="text-right tabular-nums">{item.count}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Category breakdown</CardTitle>
					<CardDescription>What your tickets are about</CardDescription>
				</CardHeader>
				<CardContent>
					{data.categoryBreakdown.length === 0 ? (
						<p className="text-muted-foreground text-sm">No category data yet.</p>
					) : (
						<Table aria-label="Your tickets by category">
							<TableHeader>
								<TableRow>
									<TableHead>Category</TableHead>
									<TableHead className="text-right">Tickets</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.categoryBreakdown.map(item => (
									<TableRow key={item.key}>
										<TableCell>
											<Badge variant="outline">{TicketCategoryMetadata[item.key].label}</Badge>
										</TableCell>
										<TableCell className="text-right tabular-nums">{item.count}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle className="text-base">Recent volume</CardTitle>
					<CardDescription>Latest days with new tickets</CardDescription>
				</CardHeader>
				<CardContent>
					{recentTrend.length === 0 ? (
						<p className="text-muted-foreground text-sm">No submissions in this range.</p>
					) : (
						<Table aria-label="Your recent ticket volume">
							<TableHeader>
								<TableRow>
									<TableHead>Date</TableHead>
									<TableHead className="text-right">Submitted</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{recentTrend.map(point => (
									<TableRow key={point.date}>
										<TableCell>{formatDay(point.date)}</TableCell>
										<TableCell className="text-right tabular-nums">{point.submitted}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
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
			<div>
				<h2 className="text-lg font-semibold tracking-normal">Your support activity</h2>
				<p className="text-muted-foreground mt-1 text-sm">
					A rolling 30-day view of your submitted tickets.
				</p>
			</div>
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
					<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
						<SummaryKpi
							label="Submitted"
							value={data.totals.submitted}
							description="Tickets opened in the last 30 days"
						/>
						<SummaryKpi
							label="Active"
							value={data.totals.open + data.totals.inProgress}
							description="Received or currently being worked on"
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
					<BreakdownTables data={data} />
				</>
			) : null}
		</section>
	)
}
