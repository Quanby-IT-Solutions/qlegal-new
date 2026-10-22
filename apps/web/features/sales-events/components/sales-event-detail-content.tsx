"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	ArrowDown01Icon,
	ArrowLeft01Icon,
	Calendar03Icon,
	Location01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import { cn } from "@/core/lib/utils"
import {
	useSalesEventQuery,
	useSalesEventStatsQuery,
	type SalesEventStatus,
} from "@/features/sales-events/api/sales-events.hooks"
import { EventAnalyticsCards } from "@/features/sales-events/components/event-analytics-cards"
import { EventQrCard } from "@/features/sales-events/components/event-qr-card"
import { EventSignInChart } from "@/features/sales-events/components/event-sign-in-chart"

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

function formatDateRange(startsAt: Date | string | null, endsAt: Date | string | null): string {
	if (!startsAt && !endsAt) return "Not scheduled"
	if (startsAt && endsAt) return `${formatDate(startsAt)} – ${formatDate(endsAt)}`
	if (startsAt) return `Starts ${formatDate(startsAt)}`
	return `Ends ${formatDate(endsAt)}`
}

function statusVariant(status: SalesEventStatus): "default" | "secondary" | "outline" {
	if (status === "active") return "default"
	if (status === "ended" || status === "archived") return "secondary"
	return "outline"
}

export function SalesEventDetailContent({ eventId }: { eventId: string }) {
	const eventQ = useSalesEventQuery(eventId)
	const statsQ = useSalesEventStatsQuery(eventId)
	const event = eventQ.data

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
			<header className="flex min-h-10 items-center gap-3">
				<Link
					className={cn(
						buttonVariants({ variant: "ghost", size: "sm" }),
						"text-muted-foreground h-8 shrink-0 gap-1.5 px-2"
					)}
					href={"/sales/events" as Route}
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
					Back to events
				</Link>
				<div className="bg-border hidden h-5 w-px sm:block" aria-hidden />
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<h1 className="truncate text-lg font-semibold tracking-tight">{event.name}</h1>
						<Badge variant={statusVariant(event.status)} className="uppercase">
							{event.status}
						</Badge>
					</div>
					{event.description ? (
						<p className="text-muted-foreground truncate text-xs">{event.description}</p>
					) : null}
				</div>
			</header>

			<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
				<div className="space-y-4">
					<EventAnalyticsCards stats={stats} />
					<EventSignInChart
						buckets={stats?.buckets ?? []}
						startsAt={event.startsAt}
						endsAt={event.endsAt}
					/>
				</div>

				<div className="space-y-4">
					<EventQrCard event={event} />

					<Card size="sm">
						<CardHeader>
							<CardTitle>Event info</CardTitle>
						</CardHeader>
						<CardContent className="space-y-3">
							<div className="flex items-start gap-3">
								<HugeiconsIcon
									icon={Location01Icon}
									className="text-muted-foreground mt-0.5 size-4 shrink-0"
									strokeWidth={2}
								/>
								<div className="min-w-0">
									<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
										Location
									</p>
									<p className="text-sm font-medium break-words">
										{event.location || "No location"}
									</p>
								</div>
							</div>
							<div className="flex items-start gap-3">
								<HugeiconsIcon
									icon={Calendar03Icon}
									className="text-muted-foreground mt-0.5 size-4 shrink-0"
									strokeWidth={2}
								/>
								<div className="min-w-0">
									<p className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase">
										Dates
									</p>
									<p className="text-sm font-medium break-words">
										{formatDateRange(event.startsAt, event.endsAt)}
									</p>
								</div>
							</div>
						</CardContent>
					</Card>

					<AuditMetadata
						createdAt={event.createdAt}
						updatedAt={event.updatedAt}
						createdByUserId={event.createdByUserId}
						updatedByUserId={event.updatedByUserId}
						hasActiveQr={Boolean(event.activeQrCode)}
					/>
				</div>
			</div>
		</div>
	)
}

function AuditMetadata({
	createdAt,
	updatedAt,
	createdByUserId,
	updatedByUserId,
	hasActiveQr,
}: {
	createdAt: Date | string
	updatedAt: Date | string
	createdByUserId: string
	updatedByUserId: string | null
	hasActiveQr: boolean
}) {
	const [open, setOpen] = React.useState(false)

	return (
		<Collapsible open={open} onOpenChange={setOpen}>
			<Card size="sm">
				<CollapsibleTrigger className="hover:bg-muted/40 flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition-colors">
					<span className="text-sm font-medium">Audit metadata</span>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						className={cn(
							"text-muted-foreground size-4 transition-transform",
							open && "rotate-180"
						)}
						strokeWidth={2}
					/>
				</CollapsibleTrigger>
				<CollapsibleContent>
					<CardContent className="grid gap-3 border-t pt-3 sm:grid-cols-2">
						<DetailItem label="Created" value={formatDate(createdAt)} />
						<DetailItem label="Updated" value={formatDate(updatedAt)} />
						<DetailItem label="Created by" value={createdByUserId} />
						<DetailItem label="Updated by" value={updatedByUserId || "Not updated"} />
						<DetailItem label="Active QR" value={hasActiveQr ? "Yes" : "No"} />
					</CardContent>
				</CollapsibleContent>
			</Card>
		</Collapsible>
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
