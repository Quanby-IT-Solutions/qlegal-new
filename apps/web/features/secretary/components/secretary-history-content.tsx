"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { ArrowLeft01Icon, Search01Icon, Time04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	SecretaryAppointment,
	SecretaryCancelledAppointment,
	SecretaryDocumentReview,
	SecretaryQuicksignProject,
	SecretaryReassignment,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	useSecretaryAppointmentReassignmentsQuery,
	useSecretaryAppointmentsQuery,
	useSecretaryAssignedEnpsQuery,
	useSecretaryCancelledAppointmentsQuery,
	useSecretaryDocumentReviewsQuery,
	useSecretaryQuicksignProjectsQuery,
} from "@/features/secretary/api/secretary.hooks"
import {
	AppointmentsTable,
	CancelledAppointmentsTable,
	DocumentReviewsTable,
	EnpFilter,
	matchesSearch,
	QuicksignTable,
	ReassignmentsTable,
} from "@/features/secretary/components/secretary-requests-content"
import {
	SECRETARY_CLOSED_UPLOAD_STATUSES,
	SECRETARY_HISTORY_QUICKSIGN_STATUSES,
	secretaryStatusListParam,
} from "@/features/secretary/lib/secretary-requests-view"

const PAGE_INPUT = { limit: 50, offset: 0 }

export function SecretaryHistoryContent() {
	const [enpUserId, setEnpUserId] = React.useState("all")
	const [searchQuery, setSearchQuery] = React.useState("")
	const enpsQ = useSecretaryAssignedEnpsQuery()
	const scopedInput = enpUserId === "all" ? PAGE_INPUT : { ...PAGE_INPUT, enpUserId }
	const endedQ = useSecretaryAppointmentsQuery({
		...scopedInput,
		status: "ended",
		includeInPersonQuicksign: true,
	})
	const deniedQ = useSecretaryAppointmentReassignmentsQuery({
		...scopedInput,
		status: "denied",
	})
	const closedReviewsQ = useSecretaryDocumentReviewsQuery({
		...scopedInput,
		status: secretaryStatusListParam(SECRETARY_CLOSED_UPLOAD_STATUSES),
	})
	const completedIenQ = useSecretaryQuicksignProjectsQuery({
		...scopedInput,
		status: secretaryStatusListParam(SECRETARY_HISTORY_QUICKSIGN_STATUSES),
	})
	const cancelledQ = useSecretaryCancelledAppointmentsQuery({
		...scopedInput,
		status: "history",
	})
	const endedAppointments = (
		(endedQ.data as { items?: SecretaryAppointment[] } | undefined)?.items ?? []
	).filter(row =>
		matchesSearch(row as unknown as Record<string, unknown>, searchQuery)
	) as SecretaryAppointment[]
	const deniedReassignments = (
		(deniedQ.data as { items?: SecretaryReassignment[] } | undefined)?.items ?? []
	).filter(row =>
		JSON.stringify(row).toLowerCase().includes(searchQuery.trim().toLowerCase())
	) as SecretaryReassignment[]
	const closedReviews = (
		(closedReviewsQ.data as { items?: SecretaryDocumentReview[] } | undefined)?.items ?? []
	).filter(row =>
		matchesSearch(row as unknown as Record<string, unknown>, searchQuery)
	) as SecretaryDocumentReview[]
	const completedIenSessions = (
		(completedIenQ.data as { items?: SecretaryQuicksignProject[] } | undefined)?.items ?? []
	).filter(row =>
		matchesSearch(row as unknown as Record<string, unknown>, searchQuery)
	) as SecretaryQuicksignProject[]
	const cancelledAppointments = (
		(cancelledQ.data as { items?: SecretaryCancelledAppointment[] } | undefined)?.items ?? []
	).filter(row =>
		matchesSearch(row as unknown as Record<string, unknown>, searchQuery)
	) as SecretaryCancelledAppointment[]

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2">
					<HugeiconsIcon icon={Time04Icon} className="text-primary size-5" aria-hidden="true" />
					<div>
						<h2 className="font-semibold">Request history</h2>
						<p className="text-muted-foreground text-sm">
							Completed appointments, denied ENP changes, and cancellations closed without
							reassignment.
						</p>
					</div>
				</div>
				<Button
					nativeButton={false}
					render={<Link href={"/secretary/requests" as Route} />}
					variant="outline"
					size="sm"
					className="gap-1.5"
				>
					<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden="true" />
					Back to requests
				</Button>
			</div>

			<Card>
				<CardContent className="p-4">
					<div className="grid items-end gap-3 md:grid-cols-[minmax(240px,1fr)_minmax(240px,320px)]">
						<div className="space-y-1.5">
							<label
								htmlFor="secretary-history-search"
								className="text-muted-foreground text-xs font-medium"
							>
								Search history
							</label>
							<div className="relative">
								<HugeiconsIcon
									icon={Search01Icon}
									className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
									strokeWidth={2}
								/>
								<Input
									id="secretary-history-search"
									value={searchQuery}
									onChange={event => setSearchQuery(event.target.value)}
									placeholder="Search by title, ENP, or status..."
									className="h-9 pl-8"
								/>
							</div>
						</div>
						<EnpFilter
							enps={enpsQ.data ?? []}
							value={enpUserId}
							loading={enpsQ.isPending}
							onValueChange={setEnpUserId}
						/>
					</div>
				</CardContent>
			</Card>

			<HistorySection title="Ended appointments" description="Sessions that have finished.">
				<AppointmentsTable
					rows={endedAppointments}
					loading={endedQ.isPending}
					empty="No ended appointments."
				/>
			</HistorySection>
			<HistorySection
				title="Closed document requests"
				description="Rejected, declined, or cancelled document review requests."
			>
				<DocumentReviewsTable
					rows={closedReviews}
					loading={closedReviewsQ.isPending}
					empty="No closed document requests."
				/>
			</HistorySection>
			<HistorySection
				title="Completed IEN sessions"
				description="IEN sessions that are completed, expired, or cancelled."
			>
				<QuicksignTable rows={completedIenSessions} loading={completedIenQ.isPending} />
			</HistorySection>
			<HistorySection
				title="Denied ENP reassignments"
				description="Clients who declined a proposed replacement ENP."
			>
				<ReassignmentsTable
					rows={deniedReassignments}
					loading={deniedQ.isPending}
					empty="No denied ENP reassignments."
				/>
			</HistorySection>
			<HistorySection
				title="Cancelled completely"
				description="ENP-cancelled appointments that were closed without reassignment."
			>
				<CancelledAppointmentsTable
					rows={cancelledAppointments}
					loading={cancelledQ.isPending}
					empty="No completely cancelled appointments."
				/>
			</HistorySection>
		</div>
	)
}

function HistorySection({
	title,
	description,
	children,
}: {
	title: string
	description: string
	children: React.ReactNode
}) {
	return (
		<section className="space-y-3">
			<div>
				<h3 className="font-semibold">{title}</h3>
				<p className="text-muted-foreground text-sm">{description}</p>
			</div>
			<Card>
				<CardContent className="p-4">{children}</CardContent>
			</Card>
		</section>
	)
}
