"use client"

import Link from "next/link"
import type { Route } from "next"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { cn } from "@/core/lib/utils"
import { EventAnalyticsCards } from "@/features/sales-events/components/event-analytics-cards"
import { EventQrCard } from "@/features/sales-events/components/event-qr-card"
import { EventSignInChart } from "@/features/sales-events/components/event-sign-in-chart"
import {
	useSalesEventQuery,
	useSalesEventStatsQuery,
	useUpdateSalesEventMutation,
	type SalesEventStatus,
} from "@/features/sales-events/api/sales-events.hooks"

const statuses: SalesEventStatus[] = ["draft", "active", "ended", "archived"]

function formatDate(value: Date | string | null): string {
	if (!value) return "Not scheduled"
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return "Not scheduled"
	return new Intl.DateTimeFormat("en", {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

function statusVariant(status: SalesEventStatus): "default" | "secondary" | "outline" {
	if (status === "active") return "default"
	if (status === "ended" || status === "archived") return "secondary"
	return "outline"
}

export function SalesEventDetailContent({ eventId }: { eventId: string }) {
	const eventQ = useSalesEventQuery(eventId)
	const statsQ = useSalesEventStatsQuery(eventId)
	const updateEvent = useUpdateSalesEventMutation()
	const event = eventQ.data

	async function updateStatus(status: SalesEventStatus) {
		if (!event || status === event.status) return
		try {
			await updateEvent.mutateAsync({ id: event.id, status })
			toast.success("Event status updated")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not update status")
		}
	}

	if (eventQ.isPending) {
		return <p className="text-muted-foreground text-sm">Loading event...</p>
	}

	if (eventQ.isError || !event) {
		return (
			<div className="space-y-3">
				<Link className={cn(buttonVariants({ variant: "outline" }), "w-fit")} href="/sales/events">
					Back to events
				</Link>
				<Card>
					<CardContent className="py-8">
						<p className="text-destructive text-sm">
							{eventQ.error instanceof Error ? eventQ.error.message : "Could not load event."}
						</p>
					</CardContent>
				</Card>
			</div>
		)
	}

	const stats = statsQ.data

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="space-y-2">
					<Link
						className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}
						href={"/sales/events" as Route}
					>
						Back to events
					</Link>
					<div>
						<div className="flex flex-wrap items-center gap-2">
							<h1 className="text-2xl font-semibold">{event.name}</h1>
							<Badge variant={statusVariant(event.status)}>{event.status}</Badge>
						</div>
						<p className="text-muted-foreground text-sm">
							{event.description || "No description provided."}
						</p>
					</div>
				</div>
				<div className="space-y-2">
					<Label htmlFor="sales-event-status">Event status</Label>
					<NativeSelect
						id="sales-event-status"
						aria-label="Event status"
						value={event.status}
						disabled={updateEvent.isPending}
						onChange={changeEvent => void updateStatus(changeEvent.target.value as SalesEventStatus)}
					>
						{statuses.map(status => (
							<NativeSelectOption key={status} value={status}>
								{status}
							</NativeSelectOption>
						))}
					</NativeSelect>
				</div>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Event details</CardTitle>
					<CardDescription>Schedule, location, and audit timestamps</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<DetailItem label="Location" value={event.location || "No location"} />
					<DetailItem label="Starts" value={formatDate(event.startsAt)} />
					<DetailItem label="Ends" value={formatDate(event.endsAt)} />
					<DetailItem label="Active QR" value={event.activeQrCode ? "Yes" : "No"} />
					<DetailItem label="Created" value={formatDate(event.createdAt)} />
					<DetailItem label="Updated" value={formatDate(event.updatedAt)} />
					<DetailItem label="Created by" value={event.createdByUserId} />
					<DetailItem label="Updated by" value={event.updatedByUserId || "Not updated"} />
				</CardContent>
			</Card>

			<EventQrCard event={event} />
			<EventAnalyticsCards stats={stats} />
			<EventSignInChart buckets={stats?.buckets ?? []} />
		</div>
	)
}

function DetailItem({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="mt-1 text-sm font-medium break-words">{value}</p>
		</div>
	)
}
