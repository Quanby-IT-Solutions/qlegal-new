"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"

import {
	QUOTE_PAYMENT_WINDOW_MINUTES,
	type Appointment,
	type BookingQuotePaymentStatus,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Progress } from "@/core/components/ui/progress"
import { orpc } from "@/services/orpc/client"
import {
	selectAppointmentList,
	useAppointmentsQuery,
	useBookingQuotePaymentStatusQuery,
} from "@/features/appointments/api/appointments.hooks"
import { formatQuotePaymentCountdown } from "@/features/appointments/components/quote-payment-countdown"
import {
	announceExternalPaymentRejected,
	forgetExternalPaymentRejection,
} from "@/features/appointments/lib/external-payment-rejection-toast"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { DocumentReviewQuoteDialog } from "@/features/document-review/components/document-review-quote-dialog"

// oRPC's OpenAPI client does not infer router keys.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const quoteListApi = orpc as any

const QUOTE_WINDOW_MS = QUOTE_PAYMENT_WINDOW_MINUTES * 60 * 1000

function formatPhp(amount: number | null | undefined): string {
	if (typeof amount !== "number") return "Price unavailable"
	return `₱${amount.toLocaleString("en-PH")}`
}

function formatSchedule(value: string): string {
	return new Intl.DateTimeFormat("en-PH", {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(new Date(value))
}

function formatRemaining(seconds: number): string {
	return formatQuotePaymentCountdown(seconds)
}

type PendingQuote = Pick<
	Appointment,
	"id" | "title" | "status" | "scheduledAt" | "quoteSentAt" | "quoteExpiresAt" | "quoteTotalPhp"
> & {
	quotePaymentChannel?: Appointment["quotePaymentChannel"]
	reviewRequest?: DocumentReviewRequest
}

function isPendingQuote(appointment: Pick<Appointment, "status" | "quoteSentAt">): boolean {
	return appointment.status === "quote_sent" && Boolean(appointment.quoteSentAt)
}

function reviewQuoteAsPendingQuote(review: DocumentReviewRequest): PendingQuote | null {
	if (review.status !== "quote_sent" || !review.quoteSentAt || !review.quoteAppointmentId)
		return null
	return {
		id: review.quoteAppointmentId,
		title: review.title,
		status: "quote_sent",
		scheduledAt: review.quoteScheduledAt ?? review.proposedSlots[0] ?? review.quoteSentAt,
		quoteSentAt: review.quoteSentAt,
		quoteExpiresAt: review.quoteExpiresAt,
		quoteTotalPhp: review.quoteTotalPhp ?? 0,
		quotePaymentChannel: review.quotePaymentChannel,
		reviewRequest: review,
	}
}

export function ClientPendingQuoteCountdown() {
	const appointmentsQ = useAppointmentsQuery({
		status: "quote_sent",
		page: 1,
		limit: 50,
		includeDocumentReviewQuoteStaging: true,
	})
	const reviewsQ = useDocumentReviewRequestsQuery()
	const queryClient = useQueryClient()
	const [reviewRequest, setReviewRequest] = React.useState<DocumentReviewRequest | null>(null)
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		const interval = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(interval)
	}, [])

	const appointment = React.useMemo(() => {
		const appointmentItems: PendingQuote[] = (
			selectAppointmentList(appointmentsQ.data)?.items ?? []
		).map(item => ({
			id: item.id,
			title: item.title,
			status: item.status,
			scheduledAt: item.scheduledAt,
			quoteSentAt: item.quoteSentAt,
			quoteExpiresAt: item.quoteExpiresAt,
			quoteTotalPhp: item.quoteTotalPhp,
			quotePaymentChannel: item.quotePaymentChannel,
		}))
		const reviewItems = (reviewsQ.data ?? [])
			.map(reviewQuoteAsPendingQuote)
			.filter((review): review is PendingQuote => review !== null)
		const items = [
			...appointmentItems,
			...reviewItems.filter(review => !appointmentItems.some(item => item.id === review.id)),
		]
		const ranked = items
			.filter(isPendingQuote)
			.map(item => ({
				item,
				expiresAt: item.quoteExpiresAt
					? new Date(item.quoteExpiresAt).getTime()
					: new Date(item.quoteSentAt as string).getTime() + QUOTE_WINDOW_MS,
			}))
			.sort((left, right) => left.expiresAt - right.expiresAt)
		// A submitted proof freezes the deadline, so a paused quote can sit past the original
		// timestamp until the ENP rejects it and the window starts again.
		return (
			ranked.find(entry => entry.expiresAt > nowMs) ??
			ranked.find(entry => entry.item.quotePaymentChannel === "external") ??
			null
		)
	}, [appointmentsQ.data, nowMs, reviewsQ.data])
	const externalPaymentStatusQ = useBookingQuotePaymentStatusQuery(
		appointment?.item.quotePaymentChannel === "external" ? appointment.item.id : undefined,
		{
			enabled: appointment?.item.quotePaymentChannel === "external",
			pollWhileUnpaid: false,
		}
	)
	const externalPaymentStatus = externalPaymentStatusQ.data as BookingQuotePaymentStatus | undefined
	const externalPaymentProofStatus = externalPaymentStatus?.externalPayment?.proofStatus
	const previousExternalPaymentStatusRef = React.useRef<string | undefined>(undefined)
	React.useEffect(() => {
		const appointmentId = appointment?.item.id
		if (!appointmentId) return
		if (
			externalPaymentProofStatus === "rejected" &&
			previousExternalPaymentStatusRef.current === "submitted"
		) {
			announceExternalPaymentRejected(
				appointmentId,
				externalPaymentStatus?.externalPayment?.rejectionReason
			)
			void queryClient.invalidateQueries({ queryKey: quoteListApi.appointment.key() })
			void queryClient.invalidateQueries({
				queryKey: quoteListApi.documentReviewRequest.key(),
			})
		}
		if (externalPaymentProofStatus === "submitted") forgetExternalPaymentRejection(appointmentId)
		if (externalPaymentProofStatus)
			previousExternalPaymentStatusRef.current = externalPaymentProofStatus
	}, [
		appointment?.item.id,
		externalPaymentProofStatus,
		externalPaymentStatus?.externalPayment?.rejectionReason,
		queryClient,
	])

	if (
		!appointment ||
		externalPaymentProofStatus === "submitted" ||
		appointment.expiresAt <= nowMs
	) {
		return null
	}

	const secondsLeft = Math.max(0, Math.ceil((appointment.expiresAt - nowMs) / 1000))
	const quoteStartedAt = new Date(appointment.item.quoteSentAt as string).getTime()
	const quoteDurationSeconds = Math.max(1, (appointment.expiresAt - quoteStartedAt) / 1000)
	const progress = Math.min(100, Math.max(0, (secondsLeft / quoteDurationSeconds) * 100))

	return (
		<>
			<aside
				aria-label="Pending quote payment"
				className="bg-card text-card-foreground fixed right-3 bottom-3 z-50 w-[min(19rem,calc(100vw-1.5rem))] rounded-xl border p-3 shadow-lg ring-1 ring-black/5 dark:ring-white/10"
			>
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0">
						<p className="text-primary text-[0.6rem] font-semibold tracking-[0.14em] uppercase">
							Quote ready
						</p>
						<h2 className="mt-0.5 truncate text-xs font-semibold">{appointment.item.title}</h2>
					</div>
					<span className="text-destructive shrink-0 text-base font-bold tabular-nums">
						{formatRemaining(secondsLeft)}
					</span>
				</div>

				<div className="mt-2 space-y-1.5">
					<div className="flex items-center justify-between gap-3 text-xs">
						<span className="text-muted-foreground">Amount due</span>
						<span className="font-semibold">{formatPhp(appointment.item.quoteTotalPhp)}</span>
					</div>
					<p className="text-muted-foreground truncate text-[0.6875rem]">
						Scheduled {formatSchedule(appointment.item.scheduledAt)}
					</p>
					<Progress value={progress} aria-label={`${formatRemaining(secondsLeft)} remaining`} />
				</div>

				{appointment.item.reviewRequest ? (
					<button
						type="button"
						onClick={() => setReviewRequest(appointment.item.reviewRequest ?? null)}
						className="bg-primary text-primary-foreground mt-2 flex h-8 w-full items-center justify-center rounded-md px-3 text-xs font-medium transition-opacity hover:opacity-90"
					>
						Review and pay
					</button>
				) : (
					<Link
						href={`/appointments/${appointment.item.id}` as Route}
						className="bg-primary text-primary-foreground mt-2 flex h-8 items-center justify-center rounded-md px-3 text-xs font-medium transition-opacity hover:opacity-90"
					>
						Review and pay
					</Link>
				)}
			</aside>
			{reviewRequest ? (
				<DocumentReviewQuoteDialog
					request={reviewRequest}
					open
					onOpenChange={open => {
						if (!open) setReviewRequest(null)
					}}
					onResponded={() => setReviewRequest(null)}
				/>
			) : null}
		</>
	)
}
