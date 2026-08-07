"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import type { AdminTicket } from "@repo/contracts"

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
import { Separator } from "@/core/components/ui/separator"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	useAdminTicketQuery,
	useUpdateAdminTicketStatusMutation,
} from "@/features/admin/api/admin.hooks"

type TicketStatus = AdminTicket["status"]

const STATUS_OPTIONS: TicketStatus[] = ["received", "in_progress", "resolved", "closed"]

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

interface AdminTicketDetailContentProps {
	ticketId: number
}

export function AdminTicketDetailContent({ ticketId }: AdminTicketDetailContentProps) {
	const ticketQ = useAdminTicketQuery(ticketId)
	const updateStatus = useUpdateAdminTicketStatusMutation()
	const [nextStatus, setNextStatus] = React.useState<TicketStatus | null>(null)

	React.useEffect(() => {
		if (ticketQ.data) {
			setNextStatus(ticketQ.data.status)
		}
	}, [ticketQ.data])

	async function onUpdateStatus() {
		if (!nextStatus) return
		await updateStatus.mutateAsync({ id: ticketId, status: nextStatus })
	}

	if (ticketQ.isPending) {
		return (
			<div className="space-y-4">
				<Skeleton className="h-20 w-full" />
				<Skeleton className="h-40 w-full" />
			</div>
		)
	}

	if (ticketQ.isError || !ticketQ.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				{ticketQ.error instanceof Error ? ticketQ.error.message : "Ticket not found."}
			</p>
		)
	}

	const ticket = ticketQ.data
	const statusChanged = nextStatus !== null && nextStatus !== ticket.status

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between gap-3">
				<Link
					href={"/admin/tickets" as Route}
					className="text-muted-foreground text-sm hover:underline"
				>
					{"<- Back to tickets"}
				</Link>
				<Badge variant={statusBadgeVariant(ticket.status)}>{prettyLabel(ticket.status)}</Badge>
			</div>

			<Card>
				<CardHeader className="gap-2">
					<CardTitle>{ticket.subject}</CardTitle>
					<p className="text-muted-foreground text-sm">
						{ticket.name} · {ticket.email}
					</p>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="grid gap-3 sm:grid-cols-2">
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Priority
							</p>
							<p className="text-sm">{prettyLabel(ticket.priority)}</p>
						</div>
						<div>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								Submitted
							</p>
							<p className="text-sm">{new Date(ticket.createdAt).toLocaleString()}</p>
						</div>
					</div>
					<Separator />
					<div>
						<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
							Concern
						</p>
						<p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{ticket.concern}</p>
					</div>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Ticket status</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3">
					<div className="max-w-xs">
						<Select
							value={nextStatus ?? ticket.status}
							onValueChange={value => setNextStatus(value as TicketStatus)}
						>
							<SelectTrigger>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{STATUS_OPTIONS.map(option => (
									<SelectItem key={option} value={option}>
										{prettyLabel(option)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							disabled={!statusChanged || updateStatus.isPending}
							onClick={() => void onUpdateStatus()}
						>
							{updateStatus.isPending ? "Updating..." : "Update status"}
						</Button>
						{updateStatus.isError ? (
							<p className="text-destructive text-sm" role="alert">
								{updateStatus.error instanceof Error
									? updateStatus.error.message
									: "Could not update status."}
							</p>
						) : null}
						{updateStatus.isSuccess && !statusChanged ? (
							<p className="text-sm text-emerald-700">Status updated.</p>
						) : null}
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
