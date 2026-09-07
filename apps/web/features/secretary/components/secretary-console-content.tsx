"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { SecretaryOverview } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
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
import {
	addDaysToYmd,
	secretaryOverviewSearchParams,
	selectedOverviewDateFromSearch,
	todayYmd,
} from "@/features/secretary/lib/secretary-overview-date"

const METRIC_LABELS: Array<[keyof SecretaryOverview["metrics"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["quicksignProjects", "QuickSign"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
	["pendingScSyncs", "SC sync pending"],
]

const DATE_LABELS: Array<[keyof SecretaryOverview["dateLabels"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
]

export function SecretaryConsoleContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const selectedDate = selectedOverviewDateFromSearch(searchParams)
	const requestedEnpUserId = searchParams.get("enpUserId") ?? "all"
	const [enpUserId, setEnpUserId] = React.useState<string>(requestedEnpUserId)
	const assignedQ = useSecretaryAssignedEnpsQuery()
	const overviewInput =
		enpUserId === "all"
			? { from: selectedDate, to: selectedDate }
			: { enpUserId, from: selectedDate, to: selectedDate }
	const overviewQ = useSecretaryOverviewQuery(overviewInput)
	const assignedEnps = assignedQ.data ?? overviewQ.data?.assignedEnps ?? []
	const dateLabels = overviewQ.data?.dateLabels
	const metrics = overviewQ.data?.metrics

	function replaceOverviewDate(nextDate: string, nextEnpUserId = enpUserId) {
		const qs = secretaryOverviewSearchParams({
			date: nextDate,
			enpUserId: nextEnpUserId,
		}).toString()
		router.replace(`${pathname}?${qs}`, { scroll: false })
	}

	function handleEnpChange(value: string | null) {
		const nextEnpUserId = value || "all"
		setEnpUserId(nextEnpUserId)
		replaceOverviewDate(selectedDate, nextEnpUserId)
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
				<div className="space-y-1.5">
					<label
						htmlFor="secretary-overview-date"
						className="text-muted-foreground text-xs font-medium"
					>
						Selected Date
					</label>
					<Input
						id="secretary-overview-date"
						type="date"
						value={selectedDate}
						onChange={event => replaceOverviewDate(event.target.value)}
						className="h-9 w-full sm:w-44"
					/>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						aria-label="Previous Day"
						onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, -1))}
					>
						Previous
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => replaceOverviewDate(todayYmd())}
					>
						Today
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						aria-label="Next Day"
						onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, 1))}
					>
						Next
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => replaceOverviewDate(addDaysToYmd(todayYmd(), 1))}
					>
						Tomorrow
					</Button>
				</div>
			</div>

			{dateLabels ? (
				<div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{DATE_LABELS.map(([key, label]) => (
						<p key={key}>
							{label}: {dateLabels[key]}
						</p>
					))}
				</div>
			) : null}

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>Sub-organization ENPs</CardTitle>
						<p className="text-muted-foreground text-sm">
							Data shown here is limited to your sub-organization.
						</p>
					</div>
					<Select value={enpUserId} onValueChange={handleEnpChange}>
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
