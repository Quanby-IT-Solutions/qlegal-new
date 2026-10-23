"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"

import {
	QUOTE_PAYMENT_WINDOW_MINUTES,
	type Appointment,
	type DocumentReviewRequest,
} from "@repo/contracts"

import { Progress } from "@/core/components/ui/progress"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"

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
	const minutes = Math.floor(seconds / 60)
	const remainder = seconds % 60
	return `${minutes}:${remainder.toString().padStart(2, "0")}`
}

type PendingQuote = Pick<
	Appointment,
	"id" | "title" | "status" | "scheduledAt" | "quoteSentAt" | "quoteExpiresAt" | "quoteTotalPhp"
>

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
		quoteExpiresAt: null,
		quoteTotalPhp: review.quoteTotalPhp ?? 0,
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
	const [nowMs, setNowMs] = React.useState(() => Date.now())

	React.useEffect(() => {
		const interval = window.setInterval(() => setNowMs(Date.now()), 1000)
		return () => window.clearInterval(interval)
	}, [])

	const appointment = React.useMemo(() => {
		const appointmentItems = selectAppointmentList(appointmentsQ.data)?.items ?? []
		const reviewItems = (reviewsQ.data ?? [])
			.map(reviewQuoteAsPendingQuote)
			.filter((review): review is PendingQuote => review !== null)
		const items = [
			...appointmentItems,
			...reviewItems.filter(review => !appointmentItems.some(item => item.id === review.id)),
		]
		return (
			items
				.filter(isPendingQuote)
				.map(item => ({
					item,
					expiresAt: item.quoteExpiresAt
						? new Date(item.quoteExpiresAt).getTime()
						: new Date(item.quoteSentAt as string).getTime() + QUOTE_WINDOW_MS,
				}))
				.filter(entry => entry.expiresAt > nowMs)
				.sort((left, right) => left.expiresAt - right.expiresAt)[0] ?? null
		)
	}, [appointmentsQ.data, nowMs, reviewsQ.data])

	if (!appointment) return null

	const secondsLeft = Math.max(0, Math.ceil((appointment.expiresAt - nowMs) / 1000))
	const quoteStartedAt = new Date(appointment.item.quoteSentAt as string).getTime()
	const quoteDurationSeconds = Math.max(1, (appointment.expiresAt - quoteStartedAt) / 1000)
	const progress = Math.min(100, Math.max(0, (secondsLeft / quoteDurationSeconds) * 100))

	return (
		<aside
			aria-label="Pending quote payment"
			className="bg-card text-card-foreground fixed bottom-4 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border p-4 shadow-xl ring-1 ring-black/5 dark:ring-white/10"
		>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="text-primary text-[0.65rem] font-semibold uppercase tracking-[0.16em]">
						Quote ready
					</p>
					<h2 className="mt-1 truncate text-sm font-semibold">{appointment.item.title}</h2>
				</div>
				<span className="text-destructive shrink-0 text-lg font-bold tabular-nums">
					{formatRemaining(secondsLeft)}
				</span>
			</div>

			<div className="mt-3 space-y-2">
				<div className="flex items-center justify-between gap-3 text-sm">
					<span className="text-muted-foreground">Amount due</span>
					<span className="font-semibold">{formatPhp(appointment.item.quoteTotalPhp)}</span>
				</div>
				<p className="text-muted-foreground truncate text-xs">
					Scheduled {formatSchedule(appointment.item.scheduledAt)}
				</p>
				<Progress value={progress} aria-label={`${formatRemaining(secondsLeft)} remaining`} />
			</div>

			<Link
				href={`/appointments/${appointment.item.id}` as Route}
				className="bg-primary text-primary-foreground mt-3 flex h-9 items-center justify-center rounded-lg px-3 text-sm font-medium transition-opacity hover:opacity-90"
			>
				Review and pay
			</Link>
		</aside>
	)
}
