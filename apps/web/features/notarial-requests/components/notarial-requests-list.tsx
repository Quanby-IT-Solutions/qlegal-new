"use client"

import type { Route } from "next"
import Link from "next/link"

import {
	NOTARIAL_REQUEST_STATUS_LABELS,
	NOTARIAL_REQUEST_TYPE_LABELS,
	type NotarialRequestStatus,
	type NotarialRequestSummary,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"

const TONE: Record<NotarialRequestStatus, string> = {
	submitted: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
	enp_agreed_awaiting_payment: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
	payment_submitted: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
	paid_awaiting_admin: "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200",
	enp_disagreed: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
	approved_released: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
	declined: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
	cancelled: "bg-muted text-muted-foreground",
}

export function NotarialRequestStatusBadge({ status }: { status: NotarialRequestStatus }) {
	return (
		<Badge variant="secondary" className={cn("whitespace-normal", TONE[status])}>
			{NOTARIAL_REQUEST_STATUS_LABELS[status]}
		</Badge>
	)
}

function formatDate(iso: string): string {
	const d = new Date(iso)
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })
}

/**
 * Requests as cards (one column on phones, two from md up), so nothing scrolls sideways.
 * `show` picks the counterpart line: the ENP for the client, the requester for ENP/admin.
 */
export function NotarialRequestsList({
	requests,
	hrefFor,
	show,
	showAdminColumns = false,
	empty,
}: {
	requests: readonly NotarialRequestSummary[]
	hrefFor: (request: NotarialRequestSummary) => string
	show: "enp" | "requester"
	showAdminColumns?: boolean
	empty: string
}) {
	if (requests.length === 0) {
		return (
			<p className="text-muted-foreground rounded-md border border-dashed p-4 text-sm">{empty}</p>
		)
	}
	return (
		<ul className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="notarial-requests-list">
			{requests.map(request => (
				<li key={request.id}>
					<Link
						href={hrefFor(request) as Route}
						className="hover:bg-muted/40 block h-full rounded-lg border p-3 transition-colors"
					>
						<div className="flex flex-wrap items-start justify-between gap-2">
							<div className="min-w-0">
								<p className="break-words text-sm font-medium">
									{NOTARIAL_REQUEST_TYPE_LABELS[request.type]}
								</p>
								<p className="text-muted-foreground break-all text-xs">{request.referenceNo}</p>
							</div>
							<NotarialRequestStatusBadge status={request.status} />
						</div>
						<dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
							<dt className="text-muted-foreground">{show === "enp" ? "ENP" : "Requester"}</dt>
							<dd className="break-words">
								{show === "enp" ? request.enpName : request.requesterName}
							</dd>
							{showAdminColumns ? (
								<>
									<dt className="text-muted-foreground">ENP</dt>
									<dd className="break-words">{request.enpName}</dd>
									<dt className="text-muted-foreground">ENP decision</dt>
									<dd>
										{request.enpDecision === "agreed"
											? "Agreed"
											: request.enpDecision === "disagreed"
												? "Disagreed"
												: "Pending"}
									</dd>
									<dt className="text-muted-foreground">Payment</dt>
									<dd>{request.paidAt ? `Paid ${formatDate(request.paidAt)}` : "Not paid"}</dd>
								</>
							) : null}
							<dt className="text-muted-foreground">ENB entry no.</dt>
							<dd className="break-all">{request.entryNumber}</dd>
							<dt className="text-muted-foreground">Filed</dt>
							<dd>{formatDate(request.createdAt)}</dd>
						</dl>
					</Link>
				</li>
			))}
		</ul>
	)
}
