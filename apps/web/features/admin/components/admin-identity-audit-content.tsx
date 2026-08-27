"use client"

import * as React from "react"

import type { AdminIdentityAudit } from "@repo/contracts"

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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useAdminIdentityAuditsQuery } from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 10

const STATUS_BADGE: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	approved: "default",
	manually_approved: "default",
	pending: "secondary",
	in_progress: "secondary",
	not_started: "outline",
	needs_review: "secondary",
	rejected: "destructive",
	manually_declined: "destructive",
	expired: "outline",
}

const STATUS_FILTERS = [
	"all",
	"needs_review",
	"in_progress",
	"pending",
	"approved",
	"manually_approved",
	"rejected",
	"manually_declined",
	"expired",
	"not_started",
] as const

type StatusFilter = (typeof STATUS_FILTERS)[number]
type QueueFilter = "waiting" | "all"

function formatStatus(status: string): string {
	return status.replaceAll("_", " ")
}

function formatDate(value: string | null): string {
	if (!value) return "—"
	return new Date(value).toLocaleString()
}

function waitingOnHyperverge(status: AdminIdentityAudit["status"]): boolean {
	return status === "needs_review" || status === "pending" || status === "in_progress"
}

function matchesSearch(entry: AdminIdentityAudit, query: string): boolean {
	if (!query) return true
	return [entry.userName, entry.userEmail, entry.hvTransactionId ?? "", entry.documentType]
		.join(" ")
		.toLowerCase()
		.includes(query)
}

export function AdminIdentityAuditContent() {
	const auditsQ = useAdminIdentityAuditsQuery()
	const audits = (auditsQ.data ?? []) as AdminIdentityAudit[]
	const [queue, setQueue] = React.useState<QueueFilter>("all")
	const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all")
	const [search, setSearch] = React.useState("")
	const deferredSearch = React.useDeferredValue(search)
	const [page, setPage] = React.useState(0)

	const searchQuery = deferredSearch.trim().toLowerCase()

	const filtered = React.useMemo(() => {
		return audits.filter(entry => {
			if (queue === "waiting" && !waitingOnHyperverge(entry.status)) return false
			if (statusFilter !== "all" && entry.status !== statusFilter) return false
			return matchesSearch(entry, searchQuery)
		})
	}, [audits, queue, statusFilter, searchQuery])

	const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
	const safePage = Math.min(page, pageCount - 1)
	const pageOffset = safePage * PAGE_SIZE
	const visible = filtered.slice(pageOffset, pageOffset + PAGE_SIZE)
	const rangeStart = filtered.length > 0 ? pageOffset + 1 : 0
	const rangeEnd = Math.min(pageOffset + visible.length, filtered.length)

	React.useEffect(() => {
		setPage(0)
	}, [queue, statusFilter, searchQuery])

	React.useEffect(() => {
		if (queue !== "waiting") return
		if (statusFilter === "all" || waitingOnHyperverge(statusFilter)) return
		setStatusFilter("all")
	}, [queue, statusFilter])

	React.useEffect(() => {
		if (page !== safePage) setPage(safePage)
	}, [page, safePage])

	const statusOptions =
		queue === "waiting"
			? (["all", "needs_review", "in_progress", "pending"] as const)
			: STATUS_FILTERS

	return (
		<Card>
			<CardHeader className="gap-4">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div className="space-y-1.5">
						<CardTitle>KYC</CardTitle>
						<CardDescription>
							Decide pending cases in HyperVerge. QLegal updates after HyperVerge records the
							result.
						</CardDescription>
					</div>
					<Tabs value={queue} onValueChange={value => setQueue(value as QueueFilter)}>
						<TabsList>
							<TabsTrigger value="waiting">Waiting on HyperVerge</TabsTrigger>
							<TabsTrigger value="all">All</TabsTrigger>
						</TabsList>
					</Tabs>
				</div>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
					<Input
						placeholder="Search name, email, or HyperVerge ID…"
						value={search}
						onChange={e => setSearch(e.target.value)}
						className="max-w-sm"
					/>
					<Select
						value={statusFilter}
						onValueChange={value => setStatusFilter(value as StatusFilter)}
					>
						<SelectTrigger className="w-full sm:w-48">
							<SelectValue>
								{statusFilter === "all" ? "All statuses" : formatStatus(statusFilter)}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{statusOptions.map(status => (
								<SelectItem key={status} value={status}>
									{status === "all" ? "All statuses" : formatStatus(status)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent className="space-y-4">
				{auditsQ.isLoading ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : auditsQ.isError ? (
					<p className="text-destructive text-sm">Could not load KYC records.</p>
				) : (
					<>
						<div className="overflow-x-auto">
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>User</TableHead>
										<TableHead>Email</TableHead>
										<TableHead>HyperVerge ID</TableHead>
										<TableHead>Document</TableHead>
										<TableHead>Status</TableHead>
										<TableHead>Submitted</TableHead>
										<TableHead>Reviewed</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{visible.length === 0 ? (
										<TableRow>
											<TableCell colSpan={7} className="text-muted-foreground py-8 text-center">
												{queue === "waiting" && !searchQuery && statusFilter === "all"
													? "No KYC cases waiting on HyperVerge."
													: "No KYC records match the current filters."}
											</TableCell>
										</TableRow>
									) : (
										visible.map(entry => (
											<TableRow key={entry.id}>
												<TableCell className="font-medium">{entry.userName}</TableCell>
												<TableCell className="text-muted-foreground text-sm">
													{entry.userEmail}
												</TableCell>
												<TableCell className="font-mono text-xs">
													{entry.hvTransactionId ?? "—"}
												</TableCell>
												<TableCell className="text-sm">{entry.documentType}</TableCell>
												<TableCell>
													<Badge variant={STATUS_BADGE[entry.status] ?? "outline"}>
														{formatStatus(entry.status)}
													</Badge>
												</TableCell>
												<TableCell className="text-muted-foreground text-sm">
													{formatDate(entry.submittedAt)}
												</TableCell>
												<TableCell className="text-muted-foreground text-sm">
													{formatDate(entry.reviewedAt)}
												</TableCell>
											</TableRow>
										))
									)}
								</TableBody>
							</Table>
						</div>
						{filtered.length > 0 ? (
							<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
								<p className="text-muted-foreground text-xs">
									Showing {rangeStart}–{rangeEnd} of {filtered.length}
								</p>
								<div className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={safePage === 0}
										onClick={() => setPage(current => Math.max(0, current - 1))}
									>
										Previous
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={pageOffset + PAGE_SIZE >= filtered.length}
										onClick={() => setPage(current => current + 1)}
									>
										Next
									</Button>
								</div>
							</div>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	)
}
