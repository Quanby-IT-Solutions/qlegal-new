"use client"

import * as React from "react"
import Link from "next/link"
import type { Route } from "next"
import { Add01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import {
	useCreateSalesEventMutation,
	useSalesEventsQuery,
	type CreateSalesEventInput,
	type SalesEventListRow,
	type SalesEventStatus,
} from "@/features/sales-events/api/sales-events.hooks"

function statusVariant(status: SalesEventStatus): "default" | "secondary" | "outline" {
	if (status === "active") return "default"
	if (status === "archived" || status === "ended") return "secondary"
	return "outline"
}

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

function eventHref(id: string): Route<string> {
	return `/sales/events/${id}` as Route<string>
}

function dateTimeInputValue(value: Date | string | null | undefined): string {
	if (!value) return ""
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return ""
	const offset = date.getTimezoneOffset() * 60 * 1000
	return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function dateFromDateTimeInput(value: Date | string | null | undefined): Date | null {
	if (!value) return null
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return null
	return date
}

export function SalesEventsContent() {
	const eventsQ = useSalesEventsQuery()
	const createEvent = useCreateSalesEventMutation()
	const [formOpen, setFormOpen] = React.useState(false)
	const [error, setError] = React.useState<string | null>(null)
	const [form, setForm] = React.useState<CreateSalesEventInput>({
		name: "",
		description: "",
		location: "",
		status: "active",
	})

	async function handleCreateEvent(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const name = form.name.trim()
		if (!name) {
			setError("Event name is required")
			return
		}
		setError(null)
		try {
			await createEvent.mutateAsync({
				name,
				description: form.description?.trim() || null,
				location: form.location?.trim() || null,
				startsAt: dateFromDateTimeInput(form.startsAt),
				endsAt: dateFromDateTimeInput(form.endsAt),
				status: form.status ?? "active",
			})
			toast.success("Event created")
			setForm({ name: "", description: "", location: "", status: "active" })
			setFormOpen(false)
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not create event")
		}
	}

	const events = eventsQ.data ?? []

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<h1 className="text-2xl font-semibold">Events</h1>
					<p className="text-muted-foreground text-sm">
						Create event QR links and monitor attendees who sign in through them.
					</p>
				</div>
				<Button type="button" onClick={() => setFormOpen(open => !open)}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" />
					Create event
				</Button>
			</div>

			{formOpen ? (
				<Card>
					<CardHeader>
						<CardTitle>New event</CardTitle>
					</CardHeader>
					<CardContent>
						<form className="grid gap-4 md:grid-cols-2" onSubmit={handleCreateEvent}>
							<div className="space-y-2">
								<Label htmlFor="sales-event-name">Name</Label>
								<Input
									id="sales-event-name"
									value={form.name}
									onChange={event =>
										setForm(current => ({ ...current, name: event.target.value }))
									}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="sales-event-location">Location</Label>
								<Input
									id="sales-event-location"
									value={form.location ?? ""}
									onChange={event =>
										setForm(current => ({ ...current, location: event.target.value }))
									}
								/>
							</div>
							<div className="space-y-2 md:col-span-2">
								<Label htmlFor="sales-event-description">Description</Label>
								<Textarea
									id="sales-event-description"
									value={form.description ?? ""}
									onChange={event =>
										setForm(current => ({ ...current, description: event.target.value }))
									}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="sales-event-starts-at">Start date</Label>
								<Input
									id="sales-event-starts-at"
									type="datetime-local"
									value={dateTimeInputValue(form.startsAt)}
									onChange={event =>
										setForm(current => ({ ...current, startsAt: event.target.value || null }))
									}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="sales-event-ends-at">End date</Label>
								<Input
									id="sales-event-ends-at"
									type="datetime-local"
									value={dateTimeInputValue(form.endsAt)}
									onChange={event =>
										setForm(current => ({ ...current, endsAt: event.target.value || null }))
									}
								/>
							</div>
							{error ? (
								<p role="alert" className="text-destructive text-sm md:col-span-2">
									{error}
								</p>
							) : null}
							<div className="flex justify-end gap-2 md:col-span-2">
								<Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
									Cancel
								</Button>
								<Button type="submit" disabled={createEvent.isPending}>
									Save event
								</Button>
							</div>
						</form>
					</CardContent>
				</Card>
			) : null}

			<Card>
				<CardHeader>
					<CardTitle>Created events</CardTitle>
				</CardHeader>
				<CardContent>
					{eventsQ.isPending ? (
						<p className="text-muted-foreground text-sm">Loading events...</p>
					) : events.length === 0 ? (
						<div className="border-border rounded-lg border border-dashed p-6 text-center">
							<p className="font-medium">No events yet</p>
							<p className="text-muted-foreground mt-1 text-sm">
								Create an event before displaying a QR at your booth.
							</p>
						</div>
					) : (
						<div className="grid gap-3">
							{events.map(event => (
								<EventRow key={event.id} event={event} />
							))}
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	)
}

function EventRow({ event }: { event: SalesEventListRow }) {
	return (
		<div className="border-border grid gap-3 rounded-lg border p-3 md:grid-cols-[1.5fr_1fr_auto] md:items-center">
			<div className="min-w-0 space-y-1">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="truncate text-sm font-semibold">{event.name}</h2>
					<Badge variant={statusVariant(event.status)}>{event.status}</Badge>
					{event.activeQrCode ? <Badge variant="secondary">QR active</Badge> : null}
				</div>
				<p className="text-muted-foreground text-sm">{event.location || "No location"}</p>
				<p className="text-muted-foreground text-xs">{formatDate(event.startsAt)}</p>
			</div>
			<div className="grid grid-cols-2 gap-2 text-sm">
				<div>
					<p className="text-muted-foreground text-xs">Unique sign-ins</p>
					<p className="font-semibold">{event.uniqueSignIns}</p>
				</div>
				<div>
					<p className="text-muted-foreground text-xs">Total scans</p>
					<p className="font-semibold">{event.scanCount}</p>
				</div>
			</div>
			<Link className={buttonVariants({ variant: "outline" })} href={eventHref(event.id)}>
				Open event
			</Link>
		</div>
	)
}
