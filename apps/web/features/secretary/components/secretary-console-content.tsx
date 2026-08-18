"use client"

import * as React from "react"

import type { SecretaryOverview } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	useSecretaryAssignedEnpsQuery,
	useSecretaryOverviewQuery,
} from "@/features/secretary/api/secretary.hooks"

const METRIC_LABELS: Array<[keyof SecretaryOverview["metrics"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["quicksignProjects", "QuickSign"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
	["pendingScSyncs", "SC sync pending"],
]

export function SecretaryConsoleContent() {
	const [enpUserId, setEnpUserId] = React.useState<string>("all")
	const assignedQ = useSecretaryAssignedEnpsQuery()
	const overviewQ = useSecretaryOverviewQuery(enpUserId === "all" ? {} : { enpUserId })
	const assignedEnps = assignedQ.data ?? overviewQ.data?.assignedEnps ?? []
	const metrics = overviewQ.data?.metrics

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>Sub-organization ENPs</CardTitle>
						<p className="text-muted-foreground text-sm">
							Data shown here is limited to your sub-organization.
						</p>
					</div>
					<Select value={enpUserId} onValueChange={value => setEnpUserId(value ?? "all")}>
						<SelectTrigger className="w-56">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All sub-organization ENPs</SelectItem>
							{assignedEnps.map(enp => (
								<SelectItem key={enp.id} value={enp.id}>
									{enp.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</CardHeader>
				<CardContent>
					{assignedQ.isPending ? (
						<div className="flex flex-wrap gap-2">
							<Skeleton className="h-6 w-32 rounded-full" />
							<Skeleton className="h-6 w-40 rounded-full" />
						</div>
					) : assignedEnps.length > 0 ? (
						<div className="flex flex-wrap gap-2">
							{assignedEnps.map(enp => (
								<Badge key={enp.id} variant="secondary" className="font-normal">
									{enp.name}
								</Badge>
							))}
						</div>
					) : (
						<p className="text-muted-foreground text-sm">No ENPs in your sub-organization yet.</p>
					)}
				</CardContent>
			</Card>

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
				{METRIC_LABELS.map(([key, label]) => (
					<Card key={key}>
						<CardContent className="p-4">
							<p className="text-muted-foreground text-xs tracking-wide uppercase">{label}</p>
							{overviewQ.isPending ? (
								<Skeleton className="mt-3 h-8 w-16" />
							) : (
								<p className="mt-2 text-2xl font-semibold tabular-nums">{metrics?.[key] ?? 0}</p>
							)}
						</CardContent>
					</Card>
				))}
			</div>
		</div>
	)
}
