"use client"

import Link from "next/link"

import {
	isNotarialRecordRequestOpen,
	NOTARIAL_RECORD_REQUEST_STATUS_LABELS,
	type NotarialRecordRequestSummary,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"

const KIND_LABEL = { inspection: "Inspection", reproduction: "Reproduction" } as const

/** RON-144: the latest Inspection / Reproduction request per kind for one record, as links. */
export function latestNotarialRequestsByKind(
	requests: readonly NotarialRecordRequestSummary[]
): NotarialRecordRequestSummary[] {
	const latest = new Map<string, NotarialRecordRequestSummary>()
	for (const request of requests) {
		const current = latest.get(request.kind)
		if (!current || current.createdAt < request.createdAt) latest.set(request.kind, request)
	}
	return [...latest.values()].sort((a, b) => a.kind.localeCompare(b.kind))
}

export function hasOpenNotarialRequest(
	requests: readonly NotarialRecordRequestSummary[] | undefined,
	kind: NotarialRecordRequestSummary["kind"]
): boolean {
	return (requests ?? []).some(r => r.kind === kind && isNotarialRecordRequestOpen(r.status))
}

export function NotarialRequestStatusBadges({
	requests,
}: {
	requests: readonly NotarialRecordRequestSummary[] | undefined
}) {
	const latest = latestNotarialRequestsByKind(requests ?? [])
	if (latest.length === 0) return null
	return (
		<>
			{latest.map(request => (
				<Link
					key={request.id}
					href={`/notarized/requests/${request.id}`}
					title={`Open ${KIND_LABEL[request.kind]} request ${request.referenceNo}`}
				>
					<Badge variant="outline" className="text-[0.6875rem]">
						{KIND_LABEL[request.kind]}: {NOTARIAL_RECORD_REQUEST_STATUS_LABELS[request.status]}
					</Badge>
				</Link>
			))}
		</>
	)
}
