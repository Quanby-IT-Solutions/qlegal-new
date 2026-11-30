"use client"

import Link from "next/link"
import * as React from "react"

import {
	isNotarialRecordRequestOpen,
	NOTARIAL_RECORD_REQUEST_KIND_LABELS,
	NOTARIAL_RECORD_REQUEST_STATUS_LABELS,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { useSecretaryNotarialRecordRequestsQuery } from "@/features/notarial-record-requests/api/notarial-record-requests.hooks"
import { NotarialRequestDetail } from "@/features/notarial-record-requests/components/notarial-request-detail"
import { notarialNextStep } from "@/features/notarial-record-requests/lib/notarial-review-steps"

import { useIsEnterpriseSecretary } from "../lib/secretary-kind-context"

/**
 * RON-160: Inspection / Reproduction requests for every ENP the secretary covers. ENP
 * Secretaries can open a request to schedule the inspection or prepare the fee quote; only the
 * originating ENP approves, declines, accepts (1 Qredit) or signs.
 */
export function SecretaryRecordRequestsContent() {
	const q = useSecretaryNotarialRecordRequestsQuery()
	const enterprise = useIsEnterpriseSecretary()
	const [showClosed, setShowClosed] = React.useState(false)
	const all = q.data ?? []
	const requests = showClosed ? all : all.filter(request => isNotarialRecordRequestOpen(request.status))
	return (
		<section className="space-y-3 rounded-2xl border p-4" aria-label="Notarial record requests">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<h2 className="text-sm font-semibold">Notarial record requests</h2>
					<p className="text-muted-foreground text-xs">
						{enterprise
							? "Inspection and reproduction requests for your assigned ENPs (view only)."
							: "Inspection and reproduction requests for your assigned ENPs. You can schedule inspections and prepare fee quotes; the ENP approves, declines and signs."}
					</p>
				</div>
				<Button size="sm" variant="outline" onClick={() => setShowClosed(value => !value)}>
					{showClosed ? "Hide closed" : "Show closed"}
				</Button>
			</div>
			{q.isLoading ? <p className="text-muted-foreground text-xs">Loading requests…</p> : null}
			{q.isError ? (
				<p className="text-destructive text-xs">Could not load record requests.</p>
			) : null}
			{!q.isLoading && !q.isError && requests.length === 0 ? (
				<p className="text-muted-foreground text-xs">No record requests right now.</p>
			) : null}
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
								{request.enpName}
								{` · ${request.documentTitle}`}
								{request.enbEntryNo ? ` · ENB ${request.enbEntryNo}` : ""}
								{request.requesterName ? ` · ${request.requesterName}` : ""}
							</p>
							<p className="text-xs">{notarialNextStep(request.kind, request.status, "enp")}</p>
						</div>
						<Button
							size="sm"
							variant="outline"
							nativeButton={false}
							render={<Link href={`/secretary/record-requests/${request.id}`} />}
						>
							Open
						</Button>
					</li>
				))}
			</ul>
		</section>
	)
}

/** RON-160: one request inside the secretary console. */
export function SecretaryRecordRequestDetail({ id }: { id: string }) {
	const enterprise = useIsEnterpriseSecretary()
	return <NotarialRequestDetail id={id} secretaryCanAct={!enterprise} />
}