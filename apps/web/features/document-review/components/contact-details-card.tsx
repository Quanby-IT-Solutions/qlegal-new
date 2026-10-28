import type { ReactNode } from "react"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { HIDE_SCHEDULE_TIMES } from "@/core/lib/schedule-visibility"
import { ReadOnlyDetail } from "@/features/profile/components/editable-card"

import type { DocumentReviewRequest } from "../api/document-review.hooks"
import {
	CLIENT_REQUESTED_TIME_LABEL,
	formatClientRequestedTime,
} from "../lib/client-requested-time"

interface ContactDetailsCardProps {
	request: DocumentReviewRequest
	enpPhone?: string | null
	enpEmail?: string | null
	children?: ReactNode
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
}: ContactDetailsCardProps) {
	const requestedAt = request.proposedSlots[0]
	const showSecretary = quoteWasSent(request)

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
