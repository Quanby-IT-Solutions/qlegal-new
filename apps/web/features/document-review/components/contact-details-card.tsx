import type { ReactNode } from "react"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { ReadOnlyDetail } from "@/features/profile/components/editable-card"

import type { DocumentReviewRequest } from "../api/document-review.hooks"
import {
	CLIENT_REQUESTED_TIME_LABEL,
	formatClientRequestedTime,
} from "../lib/client-requested-time"
import { ContactDetailsAccordion } from "./mobile/contact-details-accordion"

interface ContactDetailsCardProps {
	request: DocumentReviewRequest
	enpPhone?: string | null
	enpEmail?: string | null
	children?: ReactNode
	/**
	 * Mobile client while the upload waits for a quote. `open`: no ENP yet, just the
	 * requested time. `pending`: the chosen ENP beside the requested time. Both drop the
	 * Contact details heading and the client / ENP contact blocks; `children` follow.
	 */
	waitingVariant?: "open" | "pending"
	/** Chip text beside the ENP name in the `pending` variant. */
	enpRoleLabel?: string
	/**
	 * Mobile ENP quote-sent page: a collapsed Contact details row with the Client, ENP
	 * (You) and Secretary groups. `children` are not shown (the page has its own card).
	 */
	accordion?: boolean
}

function quoteWasSent(request: DocumentReviewRequest): boolean {
	return (
		Boolean(request.quoteSentAt) || request.status === "quote_sent" || request.status === "approved"
	)
}

export function ContactDetailsCard({
	request,
	enpPhone,
	enpEmail,
	children,
	waitingVariant,
	enpRoleLabel = "ENP",
	accordion = false,
}: ContactDetailsCardProps) {
	const requestedAt = request.proposedSlots[0]
	const showSecretary = quoteWasSent(request)

	if (accordion) {
		return (
			<ContactDetailsAccordion
				people={[
					{
						role: "Client",
						name: request.clientName,
						phone: request.clientPhone,
						email: request.clientEmail,
					},
					{
						role: enpRoleLabel,
						name: request.enpName ?? null,
						phone: enpPhone,
						email: enpEmail,
						isViewer: true,
					},
					...(showSecretary
						? [
								{
									role: "Secretary",
									name: request.quoteSecretaryName?.trim() || null,
									phone: request.quoteSecretaryPhone,
								},
							]
						: []),
				]}
			/>
		)
	}

	if (waitingVariant) {
		const requestedLabel =
			!HIDE_SCHEDULE_TIMES && requestedAt ? formatClientRequestedTime(requestedAt) : null
		return (
			<Card aria-label="Request details" role="region">
				<CardContent className="space-y-4">
					{waitingVariant === "pending" ? (
						<div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2">
							<div>
								<Badge variant="secondary" className="px-2.5">
									{enpRoleLabel}
								</Badge>
							</div>
							{requestedLabel ? (
								<p className="text-muted-foreground text-right text-xs font-medium tracking-wide uppercase">
									Requested time
								</p>
							) : (
								<span />
							)}
							<p className="min-w-0 text-base font-semibold break-words">
								{request.enpName ?? "Not assigned"}
							</p>
							{requestedLabel ? (
								<p className="text-right text-base font-semibold">{requestedLabel}</p>
							) : (
								<span />
							)}
						</div>
					) : requestedLabel ? (
						<div className="space-y-1">
							<h3 className="text-sm font-semibold">Requested time</h3>
							<p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								{CLIENT_REQUESTED_TIME_LABEL.replace(/:$/, "")}
							</p>
							<p className="text-base font-semibold">{requestedLabel}</p>
						</div>
					) : null}
					{children}
				</CardContent>
			</Card>
		)
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Contact details</CardTitle>
			</CardHeader>
			<CardContent className="grid gap-6 sm:grid-cols-2">
				<section className="space-y-3">
					<h3 className="text-sm font-semibold">Client</h3>
					<ReadOnlyDetail label="Name" value={request.clientName} />
					<ReadOnlyDetail label="Phone" value={request.clientPhone ?? ""} />
					<ReadOnlyDetail label="Email" value={request.clientEmail ?? ""} />
				</section>
				<section className="space-y-3">
					<h3 className="text-sm font-semibold">ENP</h3>
					<ReadOnlyDetail label="Name" value={request.enpName ?? "Not assigned"} />
					<ReadOnlyDetail label="Phone" value={enpPhone ?? ""} />
					<ReadOnlyDetail label="Email" value={enpEmail ?? ""} />
				</section>
				{showSecretary ? (
					<section className="space-y-3">
						<h3 className="text-sm font-semibold">Secretary</h3>
						<ReadOnlyDetail label="Name" value={request.quoteSecretaryName ?? ""} />
						<ReadOnlyDetail label="Number" value={request.quoteSecretaryPhone ?? ""} />
					</section>
				) : null}
				{!HIDE_SCHEDULE_TIMES && requestedAt ? (
					<section className="space-y-3">
						<h3 className="text-sm font-semibold">Requested time</h3>
						<ReadOnlyDetail
							label={CLIENT_REQUESTED_TIME_LABEL.replace(/:$/, "")}
							value={formatClientRequestedTime(requestedAt)}
						/>
					</section>
				) : null}
				{children}
			</CardContent>
		</Card>
	)
}
