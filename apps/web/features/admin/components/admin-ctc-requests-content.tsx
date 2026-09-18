"use client"

import * as React from "react"

import type { AdminCtcRequest } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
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
import { useAdminCtcRequestsQuery } from "@/features/admin/api/admin.hooks"

type OutcomeFilter = "all" | "pending" | "granted" | "refused"

/**
 * One source for the option labels, so the trigger cannot disagree with the list.
 *
 * Base UI's `Select.Value` has no `placeholder` — unlike Radix's, which this was written
 * against — and renders whatever it is given as children. Every other Select in this app
 * already supplies that text itself. `outcome` is never unset (it starts at `all`), so the
 * trigger always has a real label to show rather than placeholder text.
 */
const OUTCOME_LABELS: Record<OutcomeFilter, string> = {
	all: "All outcomes",
	pending: "Pending",
	granted: "Granted",
	refused: "Refused",
}

function formatDateTime(value: string | null): string {
	if (!value) return "—"
	const d = new Date(value)
	if (Number.isNaN(d.getTime())) return value.slice(0, 10)
	return d.toLocaleString()
}

function outcomeVariant(outcome: AdminCtcRequest["outcome"]): "default" | "secondary" | "destructive" {
	if (outcome === "granted") return "default"
	if (outcome === "refused") return "destructive"
	return "secondary"
}

function paymentLabel(row: AdminCtcRequest): string {
	if (row.requesterPaymentMethod === "cash") return "Cash"
	if (!row.requesterPaymentMethod) return "—"
	return row.ctcPaymentStatus ? `Online (${row.ctcPaymentStatus})` : "Online"
}

export function AdminCtcRequestsContent() {
	const [outcome, setOutcome] = React.useState<OutcomeFilter>("all")
	const [offset, setOffset] = React.useState(0)
	const limit = 50

	const query = useAdminCtcRequestsQuery({
		limit,
		offset,
		outcome: outcome === "all" ? undefined : outcome,
	})
	const rows = query.data?.items ?? []
	const total = query.data?.total ?? 0
	const canPrev = offset > 0
	const canNext = offset + limit < total

	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
				<div>
					<CardTitle>Certified true copy requests</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						System-wide CTC requests between clients and Electronic Notaries Public.
					</p>
				</div>
				<Select
					value={outcome}
					onValueChange={value => {
						setOutcome(value as OutcomeFilter)
						setOffset(0)
					}}
				>
					<SelectTrigger className="w-[160px]">
						<SelectValue>{OUTCOME_LABELS[outcome]}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(OUTCOME_LABELS) as OutcomeFilter[]).map(key => (
							<SelectItem key={key} value={key}>
								{OUTCOME_LABELS[key]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</CardHeader>
			<CardContent className="space-y-4">
				{query.isError && (
					<div className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-sm">
						<span>
							{query.error instanceof Error
								? query.error.message
								: "Failed to load CTC requests"}
						</span>
						<Button variant="outline" size="sm" onClick={() => query.refetch()}>
							Retry
						</Button>
					</div>
				)}

				<div className="overflow-x-auto rounded-lg border">
					<Table>
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead>Client</TableHead>
								<TableHead>ENP</TableHead>
								<TableHead>Document / entry</TableHead>
								<TableHead>Purpose</TableHead>
								<TableHead>Payment</TableHead>
								<TableHead>Outcome</TableHead>
								<TableHead>Requested</TableHead>
								<TableHead>Decided</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{query.isPending ? (
								<TableRow>
									<TableCell colSpan={8} className="text-muted-foreground py-8 text-center">
										Loading CTC requests…
									</TableCell>
								</TableRow>
							) : rows.length > 0 ? (
								rows.map(row => (
									<TableRow key={row.id}>
										<TableCell className="font-medium">{row.requesterName}</TableCell>
										<TableCell>{row.enpName}</TableCell>
										<TableCell>
											<div className="max-w-[220px]">
												<p className="truncate text-sm">
													{row.registryActTitle ?? "Notarized document"}
												</p>
												<p className="text-muted-foreground text-xs">
													{[row.entryNumber, row.bookNo ? `Book ${row.bookNo}` : null]
														.filter(Boolean)
														.join(" · ") || "—"}
												</p>
											</div>
										</TableCell>
										<TableCell className="max-w-[200px] truncate text-sm">
											{row.lawfulPurpose}
										</TableCell>
										<TableCell className="capitalize">{paymentLabel(row)}</TableCell>
										<TableCell>
											<Badge variant={outcomeVariant(row.outcome)} className="capitalize">
												{row.outcome}
											</Badge>
											{row.refusalReason ? (
												<p className="text-muted-foreground mt-1 max-w-[160px] truncate text-xs">
													{row.refusalReason}
												</p>
											) : null}
										</TableCell>
										<TableCell className="whitespace-nowrap text-sm">
											{formatDateTime(row.requestedAt)}
										</TableCell>
										<TableCell className="whitespace-nowrap text-sm">
											{formatDateTime(row.decidedAt)}
										</TableCell>
									</TableRow>
								))
							) : (
								<TableRow>
									<TableCell colSpan={8} className="text-muted-foreground py-8 text-center">
										No certified true copy requests found.
									</TableCell>
								</TableRow>
							)}
						</TableBody>
					</Table>
				</div>

				<div className="flex flex-wrap items-center justify-between gap-2">
					<p className="text-muted-foreground text-sm">
						{total === 0
							? "0 requests"
							: `Showing ${offset + 1}–${Math.min(offset + limit, total)} of ${total}`}
					</p>
					<div className="flex gap-2">
						<Button
							variant="outline"
							size="sm"
							disabled={!canPrev || query.isFetching}
							onClick={() => setOffset(current => Math.max(0, current - limit))}
						>
							Previous
						</Button>
						<Button
							variant="outline"
							size="sm"
							disabled={!canNext || query.isFetching}
							onClick={() => setOffset(current => current + limit)}
						>
							Next
						</Button>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}
