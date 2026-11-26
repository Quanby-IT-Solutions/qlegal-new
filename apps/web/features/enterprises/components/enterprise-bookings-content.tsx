"use client"

import * as React from "react"

import type { EnterpriseBooking } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { cn } from "@/core/lib/utils"
import { useEnterpriseBookingsQuery } from "@/features/enterprises/api/enterprises.hooks"
import {
	bookingsDescription,
	bookingStatusLabel,
	formatManilaDateTime,
	humanizeCode,
} from "@/features/enterprises/lib/enterprise-copy"

type BookingFilter = "all" | "in_progress" | "completed"

const FILTERS: { value: BookingFilter; label: string }[] = [
	{ value: "all", label: "All statuses" },
	{ value: "in_progress", label: "In progress" },
	{ value: "completed", label: "Completed" },
]

function StatusBadge({ status }: { status: string }) {
	if (status === "in_session") return <Badge>{bookingStatusLabel(status)}</Badge>
	if (status === "cancelled") {
		return <Badge variant="destructive">{bookingStatusLabel(status)}</Badge>
	}
	return <Badge variant="secondary">{bookingStatusLabel(status)}</Badge>
}

/** §9 `/admin/bookings`. A department admin gets booking fields only (no client email/phone/KYC). */
export function EnterpriseBookingsContent() {
	const [filter, setFilter] = React.useState<BookingFilter>("all")
	const [selectedId, setSelectedId] = React.useState<string | null>(null)
	const bookingsQ = useEnterpriseBookingsQuery(filter)
	const data = bookingsQ.data
	const items: EnterpriseBooking[] = data?.items ?? []
	const departmentView = Boolean(data?.departmentView)
	const selected = items.find(item => item.id === selectedId) ?? null
	const showEmail = !departmentView && items.some(item => item.clientEmail)

	return (
		<div className="space-y-6">
			{data ? (
				<p className="text-muted-foreground -mt-4 text-sm">
					{bookingsDescription(departmentView, data.parentName)}
				</p>
			) : null}

			<Card>
				<CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle>{departmentView ? "Pool bookings" : "Bookings"}</CardTitle>
						{departmentView && data?.parentName ? (
							<p className="text-muted-foreground text-sm">
								{data.parentName} clients booked with your notaries.
							</p>
						) : null}
					</div>
					<div className="flex flex-wrap gap-2" role="group" aria-label="Filter bookings">
						{FILTERS.map(option => (
							<Button
								key={option.value}
								size="sm"
								variant={filter === option.value ? "secondary" : "outline"}
								aria-pressed={filter === option.value}
								className={cn(
									"rounded-full",
									filter === option.value &&
										"bg-primary/12 text-primary dark:text-foreground dark:bg-primary/20 dark:border-primary"
								)}
								onClick={() => {
									setFilter(option.value)
									setSelectedId(null)
								}}
							>
								{option.label}
							</Button>
						))}
					</div>
				</CardHeader>
				<CardContent className="px-0">
					{bookingsQ.isPending ? (
						<p className="text-muted-foreground px-6 py-4 text-sm">Loading bookings…</p>
					) : bookingsQ.isError ? (
						<div className="flex items-center gap-3 px-6 py-4">
							<p role="alert" className="text-sm text-red-700 dark:text-red-300">
								Couldn&apos;t load bookings.
							</p>
							<Button size="sm" variant="outline" onClick={() => void bookingsQ.refetch()}>
								Retry
							</Button>
						</div>
					) : items.length === 0 ? (
						<p className="text-muted-foreground px-6 py-8 text-center text-sm">
							No pool bookings yet.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="pl-6">Client</TableHead>
									{showEmail ? <TableHead>Email</TableHead> : null}
									<TableHead>Notary</TableHead>
									<TableHead>Schedule</TableHead>
									<TableHead>Type</TableHead>
									<TableHead>Status</TableHead>
									<TableHead className="pr-6 text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(item => (
									<TableRow
										key={item.id}
										data-state={item.id === selectedId ? "selected" : undefined}
									>
										<TableCell className="pl-6 font-medium">{item.clientName}</TableCell>
										{showEmail ? (
											<TableCell className="text-muted-foreground">
												{item.clientEmail ?? "—"}
											</TableCell>
										) : null}
										<TableCell>{item.notaryName}</TableCell>
										<TableCell>{formatManilaDateTime(item.scheduledAt)}</TableCell>
										<TableCell>{humanizeCode(item.type)}</TableCell>
										<TableCell>
											<StatusBadge status={item.status} />
										</TableCell>
										<TableCell className="pr-6 text-right">
											<Button size="sm" variant="outline" onClick={() => setSelectedId(item.id)}>
												View details
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			{selected ? (
				<Card>
					<CardHeader className="flex flex-row items-start justify-between gap-3">
						<div className="space-y-1">
							<CardTitle>Booking details</CardTitle>
							{departmentView ? (
								<p className="text-muted-foreground text-sm">
									No client email, phone or KYC is shown to a department admin.
								</p>
							) : null}
						</div>
						<StatusBadge status={selected.status} />
					</CardHeader>
					<CardContent>
						<dl className="bg-muted/40 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-lg border p-4 text-sm">
							<dt className="text-muted-foreground">Client</dt>
							<dd className="text-foreground font-medium">{selected.clientName}</dd>
							{!departmentView && selected.clientEmail ? (
								<>
									<dt className="text-muted-foreground">Email</dt>
									<dd className="text-foreground">{selected.clientEmail}</dd>
								</>
							) : null}
							<dt className="text-muted-foreground">Notary</dt>
							<dd className="text-foreground font-medium">{selected.notaryName}</dd>
							<dt className="text-muted-foreground">Schedule</dt>
							<dd className="text-foreground">
								{formatManilaDateTime(selected.scheduledAt)} · Asia/Manila
							</dd>
							<dt className="text-muted-foreground">Type</dt>
							<dd className="text-foreground">{humanizeCode(selected.type)}</dd>
							<dt className="text-muted-foreground">Status</dt>
							<dd className="text-foreground">{bookingStatusLabel(selected.status)}</dd>
							<dt className="text-muted-foreground">Company</dt>
							<dd className="text-foreground">{selected.companyName ?? "—"}</dd>
							{selected.notaryEnterpriseName ? (
								<>
									<dt className="text-muted-foreground">Notary enterprise</dt>
									<dd className="text-foreground">{selected.notaryEnterpriseName}</dd>
								</>
							) : null}
						</dl>
					</CardContent>
				</Card>
			) : null}
		</div>
	)
}
