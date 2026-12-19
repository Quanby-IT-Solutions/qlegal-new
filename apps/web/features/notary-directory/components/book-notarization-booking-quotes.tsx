"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { QuoteExpiryCountdown } from "@/core/components/quote-expiry-countdown"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { orpc } from "@/services/orpc/client"
import {
	selectAppointmentList,
	useAppointmentsQuery,
	useBookingQuotePaymentReturnFromAltPayNet,
} from "@/features/appointments/api/appointments.hooks"
import { BookingQuoteReviewDialog } from "@/features/appointments/components/booking-quote-review-dialog"
import { SESSION_MODE_LABELS } from "@/features/appointments/lib/labels"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"

/**
 * Quotes awaiting this viewer's review as a client: direct booking appointments, plus uploads
 * they sent to another notary (e.g. an ENP's own notarization sent to a different ENP).
 */
export function BookNotarizationBookingQuotes({
	showUploadQuotes = true,
}: {
	/** Client Portal Transactions hides upload quotes: clients already review them under Uploads > Quoted. */
	showUploadQuotes?: boolean
} = {}) {
	const queryClient = useQueryClient()
	const router = useRouter()
	const profileQ = useAuthProfileMeQuery()
	const viewerId = profileQ.data?.id
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
	const api = orpc as any
	// asPrincipal: an ENP's own bookings to other notaries are listed as the client side.
	const listQuery = useAppointmentsQuery({ status: "quote_sent", limit: 50, asPrincipal: true })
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

	/** Upload quotes belong under Uploads → Quoted, not in the direct-booking banner. */
	const uploadQuoteStagingKeys = React.useMemo(() => {
		const keys = new Set<string>()
		for (const review of reviewsQ.data ?? []) {
			if (review.status !== "quote_sent" || !review.enpId) continue
			keys.add(`${review.enpId}:${review.title}`)
		}
		return keys
	}, [reviewsQ.data])

	const directBookingQuotes = React.useMemo(
		() =>
			appointments.filter(a => {
				if (!viewerId || a.clientId !== viewerId) return false
				if (stagingAppointmentIds.has(a.id)) return false
				if (uploadQuoteStagingKeys.has(`${a.enpId}:${a.title}`)) return false
				return true
			}),
		[appointments, stagingAppointmentIds, uploadQuoteStagingKeys, viewerId]
	)

	/** Upload quotes this viewer is the client of (the notary sent a quote on their upload). */
	const pendingUploadQuotes = React.useMemo(
		() =>
			(reviewsQ.data ?? []).filter(
				r => Boolean(viewerId) && r.clientId === viewerId && r.status === "quote_sent"
			),
		[reviewsQ.data, viewerId]
	)

	const uploadQuotes = showUploadQuotes ? pendingUploadQuotes : []

	const [quoteTarget, setQuoteTarget] = React.useState<Appointment | null>(null)
	const [openPaymentInitially, setOpenPaymentInitially] = React.useState(false)

	useBookingQuotePaymentReturnFromAltPayNet(({ appointmentId, status }) => {
		if (status.paid) {
			toast.success("Payment received — appointment confirmed")
			setQuoteTarget(null)
			setOpenPaymentInitially(false)
			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
			void queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
			return
		}
		const match = directBookingQuotes.find(a => a.id === appointmentId)
		if (match) {
			setQuoteTarget(match)
			setOpenPaymentInitially(true)
		}
	})

	if (listQuery.isLoading || (directBookingQuotes.length === 0 && uploadQuotes.length === 0)) {
		return null
	}

	return (
		<>
			{uploadQuotes.length > 0 ? (
				<div className="space-y-2">
					<p className="text-sm font-medium">Upload quotes to review</p>
					{uploadQuotes.map(review => (
						<Card key={review.id}>
							<CardContent className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
								<div className="min-w-0">
									<p className="text-sm font-semibold">{review.enpName ?? "Notary"}</p>
									<p className="text-muted-foreground text-xs">{review.title}</p>
								</div>
								<Button
									size="sm"
									type="button"
									onClick={() =>
										router.push(`/upload-document/${review.id}?from=transactions` as Route)
									}
								>
									Review quote
								</Button>
							</CardContent>
						</Card>
					))}
				</div>
			) : null}
			{directBookingQuotes.length > 0 ? (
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
									{HIDE_SCHEDULE_TIMES ? null : (
										<p className="text-muted-foreground text-xs">
											{format(parseISO(a.scheduledAt), "MMM d, yyyy · h:mm a")}
										</p>
									)}
									<QuoteExpiryCountdown expiresAt={a.quoteExpiresAt} />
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
			) : null}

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
