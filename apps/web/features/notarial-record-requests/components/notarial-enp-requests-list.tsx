"use client"

import Link from "next/link"

import {
	isNotarialRecordRequestOpen,
	NOTARIAL_RECORD_REQUEST_KIND_LABELS,
	NOTARIAL_RECORD_REQUEST_STATUS_LABELS,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"

import { useEnpNotarialRecordRequestsQuery } from "../api/notarial-record-requests.hooks"
import { notarialNextStep } from "../lib/notarial-review-steps"

/**
 * RON-146: Inspection / Reproduction requests routed to this ENP (the originating notary only),
 * shown above document reviews. Hidden when there are none.
 */
export function NotarialEnpRequestsList({ enabled = true }: { enabled?: boolean }) {
	const q = useEnpNotarialRecordRequestsQuery(enabled)
	const requests = (q.data ?? []).filter(request => isNotarialRecordRequestOpen(request.status))
	if (requests.length === 0) return null
	return (
		<section className="mb-4 space-y-2 rounded-2xl border p-4" aria-label="Record requests">
			<div>
				<h2 className="text-sm font-semibold">Notarial record requests</h2>
				<p className="text-muted-foreground text-xs">
					Inspection and reproduction requests for records you notarized.
				</p>
			</div>
			<ul className="divide-y">
				{requests.map(request => (
					<li key={request.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
						<div className="min-w-0 flex-1">
							<div className="flex flex-wrap items-center gap-2">
								<span className="font-medium">
									{NOTARIAL_RECORD_REQUEST_KIND_LABELS[request.kind]}
								</span>
								<span className="text-muted-foreground font-mono text-xs">
									{request.referenceNo}
								</span>
								<Badge variant="outline">
									{NOTARIAL_RECORD_REQUEST_STATUS_LABELS[request.status]}
								</Badge>
							</div>
							<p className="text-muted-foreground truncate text-xs">
								{request.documentTitle}
								{request.enbEntryNo ? ` · ENB ${request.enbEntryNo}` : ""}
								{request.requesterName ? ` · ${request.requesterName}` : ""}
							</p>
							<p className="text-xs">{notarialNextStep(request.kind, request.status, "enp")}</p>
						</div>
						<Button
							size="sm"
							variant="outline"
							nativeButton={false}
							render={<Link href={`/notarized/requests/${request.id}`} />}
						>
							Open
						</Button>
					</li>
				))}
			</ul>
		</section>
	)
}
