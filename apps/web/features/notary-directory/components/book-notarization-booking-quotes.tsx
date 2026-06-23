"use client"

import * as React from "react"
import type { Route } from "next"
import { format, parseISO } from "date-fns"
import { useRouter, useSearchParams } from "next/navigation"

import type { Appointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { BookingQuoteReviewDialog } from "@/features/appointments/components/booking-quote-review-dialog"
import { SESSION_MODE_LABELS } from "@/features/appointments/lib/labels"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"

/** Direct booking appointments awaiting client quote review (excludes document-review staging). */
export function BookNotarizationBookingQuotes() {
	const router = useRouter()
	const searchParams = useSearchParams()
	const listQuery = useAppointmentsQuery({ status: "quote_sent", limit: 50 })
	const reviewsQ = useDocumentReviewRequestsQuery()
	const listResponse = selectAppointmentList(listQuery.data)
	const appointments = listResponse?.items ?? []

	const stagingAppointmentIds = React.useMemo(() => {
		const ids = new Set<string>()
		for (const review of reviewsQ.data ?? []) {
			if (review.quoteAppointmentId) ids.add(review.quoteAppointmentId)
		}
		return ids
	}, [reviewsQ.data])

	const directBookingQuotes = React.useMemo(
		() => appointments.filter(a => !stagingAppointmentIds.has(a.id)),
		[appointments, stagingAppointmentIds]
	)

	const [quoteTarget, setQuoteTarget] = React.useState<Appointment | null>(null)
	const [openPaymentInitially, setOpenPaymentInitially] = React.useState(false)

	React.useEffect(() => {
		if (searchParams.get("payment") !== "return") return
		const appointmentId = searchParams.get("appointmentId")?.trim()
		if (!appointmentId) return
		const match = directBookingQuotes.find(a => a.id === appointmentId)
		if (match) {
			setQuoteTarget(match)
			setOpenPaymentInitially(true)
		}
		const next = new URLSearchParams(searchParams.toString())
		next.delete("payment")
		next.delete("appointmentId")
		const qs = next.toString()
		router.replace((qs ? `/find-notary?${qs}` : "/find-notary") as Route, { scroll: false })
	}, [directBookingQuotes, router, searchParams])

	if (listQuery.isLoading || directBookingQuotes.length === 0) {
		return null
	}

	return (
		<>
			<div className="space-y-2">
				<p className="text-sm font-medium">Booking quotes to review</p>
				{directBookingQuotes.map(a => (
					<Card key={a.id}>
						<CardContent className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
							<div className="min-w-0">
								<p className="text-sm font-semibold">{a.enpName}</p>
								<p className="text-muted-foreground text-xs">
									{a.title} ·{" "}
									{a.sessionMode === "in_person"
										? SESSION_MODE_LABELS.in_person
										: SESSION_MODE_LABELS[a.sessionMode]}
								</p>
								<p className="text-muted-foreground text-xs">
									{format(parseISO(a.scheduledAt), "MMM d, yyyy · h:mm a")}
								</p>
							</div>
							<Button
								size="sm"
								type="button"
								onClick={() => {
									setOpenPaymentInitially(false)
									setQuoteTarget(a)
								}}
							>
								Review quote
							</Button>
						</CardContent>
					</Card>
				))}
			</div>

			<BookingQuoteReviewDialog
				appointment={quoteTarget}
				open={quoteTarget !== null}
				openPaymentInitially={openPaymentInitially}
				onOpenChange={open => {
					if (!open) {
						setQuoteTarget(null)
						setOpenPaymentInitially(false)
					}
				}}
			/>
		</>
	)
}
