"use client"

import * as React from "react"

import type { LivekitUsageAdminListResult } from "@repo/contracts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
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
import { useAdminLivekitUsageQuery } from "@/features/admin/api/admin-livekit-usage.hooks"

type AdminEnpRow = LivekitUsageAdminListResult["enpRows"][number]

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

function currentMonthKey(): string {
	const now = new Date()
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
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

function EnpSessionsDialog({
	row,
	periodLabel,
	open,
	onOpenChange,
}: {
	row: AdminEnpRow | null
	periodLabel: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const sessions = row?.appointments ?? []

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[min(88vh,42rem)] w-[min(98vw,72rem)] max-w-[min(98vw,72rem)] flex-col gap-4 overflow-hidden p-5 sm:max-w-[min(98vw,72rem)]">
				<DialogHeader className="shrink-0 text-left">
					<DialogTitle className="text-base">
						{row ? `${row.enpName} — session usage` : "Session usage"}
					</DialogTitle>
					<DialogDescription className="text-xs">
						{row
							? `${row.enpEmail} · ${monthLabel(periodLabel)} · ${row.appointmentCount} session${
									row.appointmentCount === 1 ? "" : "s"
								}`
							: null}
					</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 flex-1 overflow-auto">
					{sessions.length === 0 ? (
						<p className="text-muted-foreground text-sm">No session details.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Appointment</TableHead>
									<TableHead>Date</TableHead>
									<TableHead className="text-right">Participants</TableHead>
									<TableHead className="text-right">Connection min</TableHead>
									<TableHead className="text-right">Egress min</TableHead>
									<TableHead className="text-right">Est. cost (PHP)</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{sessions.map(session => (
									<TableRow key={session.appointmentId}>
										<TableCell className="font-medium">{session.title}</TableCell>
										<TableCell>{formatDate(session.scheduledAt ?? session.finalizedAt)}</TableCell>
										<TableCell className="text-right">{session.participantCount}</TableCell>
										<TableCell className="text-right">{session.webrtcBillableMinutes}</TableCell>
										<TableCell className="text-right">{session.egressBillableMinutes}</TableCell>
										<TableCell className="text-right">
											{formatPhp(session.estimatedCostPhp)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}

export function AdminLivekitUsageContent() {
	const [month, setMonth] = React.useState("all")
	const [selectedEnpId, setSelectedEnpId] = React.useState<string | null>(null)
	const usageQ = useAdminLivekitUsageQuery(month)
	const data = usageQ.data as LivekitUsageAdminListResult | undefined
	const rows = data?.enpRows ?? []
	const periodLabel = data?.month ?? month
	const selectedRow = rows.find(row => row.enpUserId === selectedEnpId) ?? null

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Filter</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="max-w-xs space-y-2">
						<Label htmlFor="usage-month">Period</Label>
						<Select value={month} onValueChange={value => setMonth(String(value ?? "all"))}>
							<SelectTrigger id="usage-month" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All time</SelectItem>
								<SelectItem value={currentMonthKey()}>{monthLabel(currentMonthKey())}</SelectItem>
							</SelectContent>
						</Select>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>ENP LiveKit usage — {monthLabel(periodLabel)}</CardTitle>
				</CardHeader>
				<CardContent>
					{usageQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading usage…</p>
					) : rows.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No finalized session usage for this month.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>ENP</TableHead>
									<TableHead>Email</TableHead>
									<TableHead className="text-right">Sessions</TableHead>
									<TableHead className="text-right">Connection min</TableHead>
									<TableHead className="text-right">Egress min</TableHead>
									<TableHead className="text-right">Est. cost (PHP)</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map(row => (
									<TableRow
										key={row.enpUserId}
										className="hover:bg-muted/50 cursor-pointer"
										onClick={() => setSelectedEnpId(row.enpUserId)}
										role="button"
										tabIndex={0}
										aria-label={`View sessions for ${row.enpName}`}
										onKeyDown={event => {
											if (event.key === "Enter" || event.key === " ") {
												event.preventDefault()
												setSelectedEnpId(row.enpUserId)
											}
										}}
									>
										<TableCell className="font-medium">{row.enpName}</TableCell>
										<TableCell>{row.enpEmail}</TableCell>
										<TableCell className="text-right">{row.appointmentCount}</TableCell>
										<TableCell className="text-right">{row.webrtcBillableMinutes}</TableCell>
										<TableCell className="text-right">{row.egressBillableMinutes}</TableCell>
										<TableCell className="text-right">{formatPhp(row.estimatedCostPhp)}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<EnpSessionsDialog
				row={selectedRow}
				periodLabel={periodLabel}
				open={selectedEnpId !== null}
				onOpenChange={next => {
					if (!next) setSelectedEnpId(null)
				}}
			/>
		</div>
	)
}
