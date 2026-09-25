"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	Add01Icon,
	Calendar03Icon,
	Delete02Icon,
	PencilEdit02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { type DateRange } from "react-day-picker"
import { toast } from "sonner"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { cn } from "@/core/lib/utils"
import {
	useCreateSalesEventMutation,
	useDeleteSalesEventMutation,
	useSalesEventsQuery,
	useUpdateSalesEventMutation,
	type SalesEventListRow,
	type SalesEventStatus,
} from "@/features/sales-events/api/sales-events.hooks"
import { EventsComparisonChart } from "@/features/sales-events/components/events-comparison-chart"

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

function formatDay(value: Date): string {
	return new Intl.DateTimeFormat("en", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(value)
}

function eventHref(id: string): Route<string> {
	return `/sales/events/${id}` as Route<string>
}

function startOfDay(value: Date): Date {
	const date = new Date(value)
	date.setHours(0, 0, 0, 0)
	return date
}

function endOfDay(value: Date): Date {
	const date = new Date(value)
	date.setHours(23, 59, 59, 999)
	return date
}

function toDateOrUndefined(value: Date | string | null | undefined): Date | undefined {
	if (!value) return undefined
	const date = value instanceof Date ? value : new Date(value)
	return Number.isNaN(date.getTime()) ? undefined : date
}

function dateRangeFromEvent(event: SalesEventListRow | null): DateRange | undefined {
	if (!event) return undefined
	const from = toDateOrUndefined(event.startsAt)
	const to = toDateOrUndefined(event.endsAt) ?? from
	if (!from) return undefined
	return { from, to }
}

const emptyForm = {
	name: "",
	description: "",
	location: "",
}

const rangeCalendarClassNames = {
	range_start: "bg-primary/15 rounded-l-full",
	range_end: "bg-primary/15 rounded-r-full",
	day_button:
		"data-[range-end=true]:rounded-full! data-[range-start=true]:rounded-full! data-[range-start=true]:bg-primary! data-[range-start=true]:text-primary-foreground! data-[range-start=true]:group-data-[focused=true]/day:ring-primary/20 data-[range-end=true]:bg-primary! data-[range-end=true]:text-primary-foreground! data-[range-end=true]:group-data-[focused=true]/day:ring-primary/20 data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-primary/15 hover:rounded-full",
	today:
		"data-[selected=true]:rounded-l-none! rounded-full bg-accent! data-[selected=true]:bg-primary/15! [&_button[data-range-middle=true]]:bg-transparent!",
}

export function SalesEventsContent() {
	const eventsQ = useSalesEventsQuery()
	const createEvent = useCreateSalesEventMutation()
	const updateEvent = useUpdateSalesEventMutation()
	const deleteEvent = useDeleteSalesEventMutation()

	const [createOpen, setCreateOpen] = React.useState(false)
	const [editingEvent, setEditingEvent] = React.useState<SalesEventListRow | null>(null)
	const [deletingEvent, setDeletingEvent] = React.useState<SalesEventListRow | null>(null)

	const events = eventsQ.data ?? []

	async function handleDeleteEvent() {
		if (!deletingEvent) return
		try {
			await deleteEvent.mutateAsync({ id: deletingEvent.id })
			toast.success("Event deleted")
			setDeletingEvent(null)
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not delete event")
		}
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<h1 className="text-2xl font-semibold">Events</h1>
					<p className="text-muted-foreground text-sm">
						Create event QR links and monitor attendees who sign in through them.
					</p>
				</div>
				<Button type="button" onClick={() => setCreateOpen(true)}>
					<HugeiconsIcon icon={Add01Icon} className="size-4" />
					Create event
				</Button>
				<EventFormDialog
					mode="create"
					open={createOpen}
					onOpenChange={setCreateOpen}
					pending={createEvent.isPending}
					onSubmit={async values => {
						await createEvent.mutateAsync({
							...values,
							status: "active",
						})
						toast.success("Event created")
						setCreateOpen(false)
					}}
				/>
			</div>

			<EventsComparisonChart events={events} />

			{eventsQ.isPending ? (
				<p className="text-muted-foreground text-sm">Loading events...</p>
			) : events.length === 0 ? (
				<div className="border-border rounded-xl border border-dashed p-6 text-center">
					<p className="font-medium">No events yet</p>
					<p className="text-muted-foreground mt-1 text-sm">
						Create an event before displaying a QR at your booth.
					</p>
				</div>
			) : (
				<div className="grid gap-3">
					{events.map(event => (
						<EventRow
							key={event.id}
							event={event}
							onEdit={() => setEditingEvent(event)}
							onDelete={() => setDeletingEvent(event)}
						/>
					))}
				</div>
			)}

			<EventFormDialog
				mode="edit"
				open={Boolean(editingEvent)}
				event={editingEvent}
				onOpenChange={open => {
					if (!open) setEditingEvent(null)
				}}
				pending={updateEvent.isPending}
				onSubmit={async values => {
					if (!editingEvent) return
					await updateEvent.mutateAsync({
						id: editingEvent.id,
						...values,
					})
					toast.success("Event updated")
					setEditingEvent(null)
				}}
			/>

			<AlertDialog
				open={Boolean(deletingEvent)}
				onOpenChange={open => {
					if (!open) setDeletingEvent(null)
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete event?</AlertDialogTitle>
						<AlertDialogDescription>
							This permanently removes{" "}
							<span className="text-foreground font-medium">{deletingEvent?.name}</span>, its QR
							codes, and all sign-in records.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={deleteEvent.isPending}
							onClick={event => {
								event.preventDefault()
								void handleDeleteEvent()
							}}
						>
							Delete event
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}

function EventRow({
	event,
	onEdit,
	onDelete,
}: {
	event: SalesEventListRow
	onEdit: () => void
	onDelete: () => void
}) {
	return (
		<Card size="sm">
			<CardContent className="grid gap-3 md:grid-cols-[1.4fr_1fr_auto] md:items-center">
				<div className="min-w-0 space-y-1">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="truncate text-sm font-semibold">{event.name}</h2>
						<Badge variant={statusVariant(event.status)}>{event.status}</Badge>
						{event.activeQrCode ? <Badge variant="secondary">QR active</Badge> : null}
					</div>
					<p className="text-muted-foreground text-sm">{event.location || "No location"}</p>
					<p className="text-muted-foreground flex items-center gap-1.5 text-xs">
						<HugeiconsIcon icon={Calendar03Icon} className="size-3.5 shrink-0" strokeWidth={2} />
						{formatDate(event.startsAt)}
					</p>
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
				<div className="flex flex-wrap items-center gap-2">
					<Button type="button" variant="outline" size="sm" onClick={onEdit}>
						<HugeiconsIcon icon={PencilEdit02Icon} className="size-4" />
						Edit
					</Button>
					<Button type="button" variant="outline" size="sm" onClick={onDelete}>
						<HugeiconsIcon icon={Delete02Icon} className="size-4" />
						Delete
					</Button>
					<Link
						className={buttonVariants({ variant: "outline", size: "sm" })}
						href={eventHref(event.id)}
					>
						Open
					</Link>
				</div>
			</CardContent>
		</Card>
	)
}

function EventFormDialog({
	mode,
	open,
	onOpenChange,
	onSubmit,
	pending,
	event = null,
}: {
	mode: "create" | "edit"
	open: boolean
	onOpenChange: (open: boolean) => void
	onSubmit: (values: {
		name: string
		description: string | null
		location: string | null
		startsAt: Date | null
		endsAt: Date | null
	}) => Promise<void>
	pending: boolean
	event?: SalesEventListRow | null
}) {
	const [form, setForm] = React.useState(emptyForm)
	const [dateRange, setDateRange] = React.useState<DateRange | undefined>()
	const [nameInvalid, setNameInvalid] = React.useState(false)

	React.useEffect(() => {
		if (!open) return
		if (mode === "edit" && event) {
			setForm({
				name: event.name,
				description: event.description ?? "",
				location: event.location ?? "",
			})
			setDateRange(dateRangeFromEvent(event))
		} else {
			setForm(emptyForm)
			setDateRange(undefined)
		}
		setNameInvalid(false)
	}, [open, mode, event])

	const dateSummary =
		dateRange?.from && dateRange?.to
			? `${formatDay(dateRange.from)} – ${formatDay(dateRange.to)}`
			: dateRange?.from
				? `${formatDay(dateRange.from)} · select end date`
				: "Select a start and end date"

	async function handleSubmit(submitEvent: React.FormEvent<HTMLFormElement>) {
		submitEvent.preventDefault()
		const name = form.name.trim()
		if (!name) {
			setNameInvalid(true)
			toast.error("Event name is required")
			return
		}
		setNameInvalid(false)
		try {
			await onSubmit({
				name,
				description: form.description.trim() || null,
				location: form.location.trim() || null,
				startsAt: dateRange?.from ? startOfDay(dateRange.from) : null,
				endsAt: dateRange?.to
					? endOfDay(dateRange.to)
					: dateRange?.from
						? endOfDay(dateRange.from)
						: null,
			})
		} catch (err) {
			toast.error(err instanceof Error ? err.message : `Could not ${mode} event`)
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[min(90vh,44rem)] gap-0 overflow-y-auto p-0 sm:max-w-md">
				<form className="flex flex-col" onSubmit={handleSubmit}>
					<DialogHeader className="gap-1 px-5 pt-5 pb-4">
						<DialogTitle>{mode === "create" ? "New event" : "Edit event"}</DialogTitle>
						<DialogDescription>
							{mode === "create"
								? "Set the booth details and event dates."
								: "Update the booth details and event dates."}
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4 px-5 pb-5">
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label
									htmlFor={`sales-event-name-${mode}`}
									className={cn(nameInvalid && "text-destructive")}
								>
									Name
								</Label>
								<Input
									id={`sales-event-name-${mode}`}
									value={form.name}
									aria-invalid={nameInvalid || undefined}
									onChange={changeEvent => {
										setNameInvalid(false)
										setForm(current => ({ ...current, name: changeEvent.target.value }))
									}}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor={`sales-event-location-${mode}`}>Location</Label>
								<Input
									id={`sales-event-location-${mode}`}
									value={form.location}
									onChange={changeEvent =>
										setForm(current => ({ ...current, location: changeEvent.target.value }))
									}
								/>
							</div>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor={`sales-event-description-${mode}`}>Description</Label>
							<Textarea
								id={`sales-event-description-${mode}`}
								rows={3}
								value={form.description}
								onChange={changeEvent =>
									setForm(current => ({
										...current,
										description: changeEvent.target.value,
									}))
								}
							/>
						</div>

						<div className="space-y-2">
							<Label>Event dates</Label>
							<div className="border-border bg-muted/20 flex flex-col items-center rounded-xl border p-3">
								<Calendar
									mode="range"
									defaultMonth={dateRange?.from}
									selected={dateRange}
									onSelect={setDateRange}
									numberOfMonths={1}
									className="bg-background rounded-lg border"
									classNames={rangeCalendarClassNames}
								/>
								<p className="text-muted-foreground mt-3 text-center text-xs">{dateSummary}</p>
							</div>
						</div>
					</div>

					<DialogFooter className="mx-0 mb-0 w-full max-w-none gap-2 rounded-none px-5">
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={pending}>
							{mode === "create" ? "Save event" : "Save changes"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
