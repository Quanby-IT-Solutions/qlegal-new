"use client"

import * as React from "react"

import { CTC_STAGE_LABELS, CtcStageEnum, type CtcStage } from "@repo/contracts"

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
import { useAdminCtcReviewRequestsQuery } from "@/features/admin/api/admin.hooks"

type StageFilter = "all" | CtcStage

function formatDate(value: string | null): string {
	if (!value) return "—"
	const d = new Date(value)
	return Number.isNaN(d.getTime()) ? value.slice(0, 10) : d.toLocaleDateString()
}

/**
 * RON-124 — read-only oversight of current Certified True Copy requests. There are no actions:
 * only the ENP who notarized the record approves, denies, quotes, confirms payment and certifies.
 */
export function AdminCtcReviewRequestsCard() {
	const [stage, setStage] = React.useState<StageFilter>("all")
	const [offset, setOffset] = React.useState(0)
	const limit = 50
	const query = useAdminCtcReviewRequestsQuery({
		limit,
		offset,
		stage: stage === "all" ? undefined : stage,
	})
	const rows = query.data?.items ?? []
	const total = query.data?.total ?? 0

	return (
		<Card>
			<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
				<div>
					<CardTitle>Certified True Copy requests</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Read-only. Each request is handled only by the ENP who notarized the record.
					</p>
				</div>
				<Select
					value={stage}
					onValueChange={value => {
						setStage(value as StageFilter)
						setOffset(0)
					}}
				>
					<SelectTrigger className="w-[240px]" aria-label="Filter by stage">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All stages</SelectItem>
						{CtcStageEnum.options.map(option => (
							<SelectItem key={option} value={option}>
								{CTC_STAGE_LABELS[option]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</CardHeader>
			<CardContent className="space-y-4">
				{query.isError ? (
					<p className="text-destructive text-sm">Could not load Certified True Copy requests.</p>
				) : null}
				<div className="overflow-x-auto">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Reference</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Requester</TableHead>
								<TableHead>Originating ENP</TableHead>
								<TableHead>Record</TableHead>
								<TableHead>Fee</TableHead>
								<TableHead>Requested</TableHead>
								<TableHead>Released</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.length === 0 ? (
								<TableRow>
									<TableCell colSpan={8} className="text-muted-foreground text-center text-sm">
										{query.isPending ? "Loading…" : "No Certified True Copy requests."}
									</TableCell>
								</TableRow>
							) : (
								rows.map(row => (
									<TableRow key={row.id}>
										<TableCell className="font-mono text-xs">{row.referenceNo}</TableCell>
										<TableCell>
											<Badge variant={row.stage === "denied" ? "destructive" : "secondary"}>
												{CTC_STAGE_LABELS[row.stage]}
											</Badge>
										</TableCell>
										<TableCell>{row.requesterName}</TableCell>
										<TableCell>{row.enpName}</TableCell>
										<TableCell>
											{row.registryActTitle ?? "—"}
											{row.entryNumber ? (
												<span className="text-muted-foreground block font-mono text-xs">
													{row.entryNumber}
												</span>
											) : null}
										</TableCell>
										<TableCell>
											{row.feePhp ? `₱${row.feePhp.toLocaleString("en-PH")}` : "—"}
										</TableCell>
										<TableCell>{formatDate(row.requestedAt)}</TableCell>
										<TableCell>{formatDate(row.releasedAt)}</TableCell>
									</TableRow>
								))
							)}
						</TableBody>
					</Table>
				</div>
				<div className="flex items-center justify-between text-sm">
					<span className="text-muted-foreground">
						{total === 0 ? "0" : `${offset + 1}–${Math.min(offset + limit, total)}`} of {total}
					</span>
					<div className="flex gap-2">
						<Button
							variant="outline"
							size="sm"
							disabled={offset === 0}
							onClick={() => setOffset(current => Math.max(0, current - limit))}
						>
							Previous
						</Button>
						<Button
							variant="outline"
							size="sm"
							disabled={offset + limit >= total}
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
