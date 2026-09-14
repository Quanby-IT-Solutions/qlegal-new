"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import {
	TicketCategoryMetadata,
	type AdminListTicketsInput,
	type AdminTicket,
} from "@repo/contracts"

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
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminTicketsQuery,
	useMarkAdminTicketViewedMutation,
} from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 20

type TicketStatus = AdminTicket["status"]
type TicketPriority = AdminTicket["priority"]
type TicketCategory = AdminTicket["category"]

type TicketStatusFilter = TicketStatus | "all"
type TicketPriorityFilter = TicketPriority | "all"
type TicketCategoryFilter = TicketCategory | "all"
type TicketReadStatusFilter = "all" | "unread" | "viewed"

const STATUS_OPTIONS: TicketStatusFilter[] = [
	"all",
	"received",
	"in_progress",
	"resolved",
	"closed",
]

const PRIORITY_OPTIONS: TicketPriorityFilter[] = ["all", "low", "medium", "high", "urgent"]
const CATEGORY_OPTIONS: TicketCategoryFilter[] = [
	"all",
	...(Object.keys(TicketCategoryMetadata) as TicketCategory[]),
]
const READ_STATUS_OPTIONS: TicketReadStatusFilter[] = ["all", "unread", "viewed"]

function prettyLabel(value: string): string {
	return value.replace(/_/g, " ")
}

function statusBadgeVariant(
	status: TicketStatus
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
		default:
			return "outline"
	}
}

export function adminTicketRowClass(ticket: AdminTicket) {
	if (ticket.isUnread) return "bg-sky-50/70 hover:bg-sky-50 dark:bg-sky-950/20"
	if (ticket.status === "in_progress")
		return "bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20"
	if (ticket.status === "resolved")
		return "bg-emerald-50/70 hover:bg-emerald-50 dark:bg-emerald-950/20"
	if (ticket.status === "closed") return "bg-muted/40 hover:bg-muted/60"
	return "hover:bg-muted/50"
}

export function AdminTicketsContent() {
	const router = useRouter()
	const markViewed = useMarkAdminTicketViewedMutation()
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [status, setStatus] = React.useState<TicketStatusFilter>("all")
	const [priority, setPriority] = React.useState<TicketPriorityFilter>("all")
	const [category, setCategory] = React.useState<TicketCategoryFilter>("all")
	const [readStatus, setReadStatus] = React.useState<TicketReadStatusFilter>("all")
	const [viewingTicketId, setViewingTicketId] = React.useState<number | null>(null)

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const ticketsInput = {
		limit: PAGE_SIZE,
		offset,
		...(query ? { q: query } : {}),
		...(status !== "all" ? { status } : {}),
		...(priority !== "all" ? { priority } : {}),
		...(category !== "all" ? { category } : {}),
		...(readStatus !== "all" ? { readStatus } : {}),
	} as AdminListTicketsInput
	const ticketsQ = useAdminTicketsQuery(ticketsInput)

	const items = ticketsQ.data?.items ?? []
	const total = ticketsQ.data?.total ?? 0
	const canPrev = page > 0
	const canNext = offset + PAGE_SIZE < total
	const rangeStart = total > 0 ? offset + 1 : 0
	const rangeEnd = Math.min(offset + items.length, total)

	async function onViewTicket(ticket: AdminTicket) {
		setViewingTicketId(ticket.id)
		try {
			if (ticket.isUnread) {
				await markViewed.mutateAsync({ id: ticket.id })
			}
			router.push(`/admin/tickets/${ticket.id}`)
		} finally {
			setViewingTicketId(null)
		}
	}

	return (
		<Card>
			<CardHeader className="gap-4">
				<div>
					<CardTitle>Support tickets</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Review submissions from the public support form and route them through resolution.
					</p>
				</div>
				<div className="grid grid-cols-1 gap-3 sm:max-w-6xl sm:grid-cols-5">
					<Input
						placeholder="Search ticket code, name, email, subject, concern"
						value={searchInput}
						onChange={e => setSearchInput(e.target.value)}
					/>
					<Select
						value={status}
						onValueChange={value => {
							setStatus(value as TicketStatusFilter)
							setPage(0)
						}}
					>
						<SelectTrigger aria-label="Status">
							<SelectValue>{status === "all" ? "All statuses" : prettyLabel(status)}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{STATUS_OPTIONS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All statuses" : prettyLabel(option)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Select
						value={category}
						onValueChange={value => {
							setCategory(value as TicketCategoryFilter)
							setPage(0)
						}}
					>
						<SelectTrigger aria-label="Category">
							<SelectValue>
								{category === "all" ? "All categories" : TicketCategoryMetadata[category].label}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{CATEGORY_OPTIONS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All categories" : TicketCategoryMetadata[option].label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Select
						value={priority}
						onValueChange={value => {
							setPriority(value as TicketPriorityFilter)
							setPage(0)
						}}
					>
						<SelectTrigger aria-label="Priority">
							<SelectValue>
								{priority === "all" ? "All priorities" : prettyLabel(priority)}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{PRIORITY_OPTIONS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All priorities" : prettyLabel(option)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Select
						value={readStatus}
						onValueChange={value => {
							setReadStatus(value as TicketReadStatusFilter)
							setPage(0)
						}}
					>
						<SelectTrigger aria-label="Read status">
							<SelectValue>
								{readStatus === "all" ? "All read statuses" : prettyLabel(readStatus)}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{READ_STATUS_OPTIONS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All read statuses" : prettyLabel(option)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent>
				{ticketsQ.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : ticketsQ.isError ? (
					<p className="text-destructive text-sm" role="alert">
						{ticketsQ.error instanceof Error
							? ticketsQ.error.message
							: "Could not load support tickets."}
					</p>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No support tickets found.</p>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Ticket</TableHead>
									<TableHead>Submitted</TableHead>
									<TableHead>Reporter</TableHead>
									<TableHead>Subject</TableHead>
									<TableHead>Priority</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Read</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(ticket => (
									<TableRow key={ticket.id} className={adminTicketRowClass(ticket)}>
										<TableCell className="whitespace-nowrap">
											<p className="text-sm font-medium">{ticket.ticketCode}</p>
											<p className="text-muted-foreground text-xs">
												{TicketCategoryMetadata[ticket.category].label}
											</p>
										</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(ticket.createdAt).toLocaleString()}
										</TableCell>
										<TableCell className="max-w-[18rem]">
											<p className="truncate text-sm font-medium">{ticket.name}</p>
											<p className="text-muted-foreground truncate text-xs">{ticket.email}</p>
										</TableCell>
										<TableCell className="max-w-[20rem]">
											<p className="truncate text-sm">{ticket.subject}</p>
										</TableCell>
										<TableCell>
											<Badge variant="secondary">{prettyLabel(ticket.priority)}</Badge>
										</TableCell>
										<TableCell>
											<Badge variant={statusBadgeVariant(ticket.status)}>
												{prettyLabel(ticket.status)}
											</Badge>
										</TableCell>
										<TableCell>
											<Badge variant={ticket.isUnread ? "default" : "secondary"}>
												{ticket.isUnread ? "Unread" : "Viewed"}
											</Badge>
										</TableCell>
										<TableCell className="text-right">
											<Button
												type="button"
												variant="outline"
												size="sm"
												disabled={markViewed.isPending && viewingTicketId === ticket.id}
												onClick={() => void onViewTicket(ticket)}
											>
												{markViewed.isPending && viewingTicketId === ticket.id
													? "Viewing..."
													: "View"}
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {rangeStart}-{rangeEnd} of {total}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={!canPrev || ticketsQ.isFetching}
									onClick={() => setPage(prev => Math.max(0, prev - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={!canNext || ticketsQ.isFetching}
									onClick={() => setPage(prev => prev + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					</>
				)}
			</CardContent>
		</Card>
	)
}
