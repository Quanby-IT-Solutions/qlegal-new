"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import {
	NOTARIAL_REQUEST_STATUS_LABELS,
	NOTARIAL_REQUEST_STATUSES,
	type NotarialRequestStatus,
} from "@repo/contracts"

import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"

import { useAdminNotarialRequestsQuery } from "../api/notarial-requests.hooks"
import { NotarialRequestDetailView } from "./notarial-request-detail-view"
import { NotarialRequestsList } from "./notarial-requests-list"

/** Super admin: every notarial request with the ENP decision and payment, and one open request. */
export function AdminNotarialRequestsContent() {
	const params = useSearchParams()
	const openId = params.get("request")
	const [status, setStatus] = React.useState<NotarialRequestStatus | "">("")
	const listQ = useAdminNotarialRequestsQuery(status || null)

	if (openId) {
		return (
			<div className="space-y-4">
				<a
					href="/admin/notarial-requests"
					className="text-primary text-sm underline-offset-4 hover:underline"
				>
					← All notarial requests
				</a>
				<NotarialRequestDetailView id={openId} />
			</div>
		)
	}

	return (
		<div className="space-y-4">
			<div className="flex flex-col gap-1.5 sm:max-w-xs">
				<Label htmlFor="nr-admin-status" className="text-xs font-medium">
					Status
				</Label>
				<NativeSelect
					id="nr-admin-status"
					className="w-full"
					value={status}
					onChange={e => setStatus(e.target.value as NotarialRequestStatus | "")}
				>
					<NativeSelectOption value="">All statuses</NativeSelectOption>
					{NOTARIAL_REQUEST_STATUSES.map(s => (
						<NativeSelectOption key={s} value={s}>
							{NOTARIAL_REQUEST_STATUS_LABELS[s]}
						</NativeSelectOption>
					))}
				</NativeSelect>
			</div>
			{listQ.isPending ? (
				<p className="text-muted-foreground text-sm">Loading…</p>
			) : listQ.isError ? (
				<p className="text-destructive text-sm">Only a super admin can view notarial requests.</p>
			) : (
				<NotarialRequestsList
					requests={listQ.data ?? []}
					hrefFor={r => `/admin/notarial-requests?request=${encodeURIComponent(r.id)}`}
					show="requester"
					showAdminColumns
					empty="No notarial requests."
				/>
			)}
		</div>
	)
}
