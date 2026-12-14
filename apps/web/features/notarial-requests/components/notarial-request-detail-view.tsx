"use client"

import { toast } from "sonner"

import {
	buildNotarialCtcRequestLetter,
	NOTARIAL_REQUEST_STATUS_LABELS,
	NOTARIAL_REQUEST_TYPE_LABELS,
	type NotarialRequestDetail,
	type NotarialRequestStatus,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { NotarialLetterPreview } from "@/features/notarial-record-requests/components/notarial-letter-preview"

import {
	useCancelNotarialRequestMutation,
	useNotarialRequestQuery,
} from "../api/notarial-requests.hooks"
import { NotarialRequestAdminActions } from "./notarial-request-admin-actions"
import {
	NotarialRequestComparison,
	NotarialRequestEnpDecisionForm,
	NotarialRequestEnpFeeEditor,
	NotarialRequestQreditNote,
} from "./notarial-request-enp-review"
import { NotarialRequestFilesPanel } from "./notarial-request-files-panel"
import { NotarialRequestPaymentPanel } from "./notarial-request-payment"
import { NotarialRequestStatusBadge } from "./notarial-requests-list"

const CLIENT_NEXT_STEP: Partial<Record<NotarialRequestStatus, string>> = {
	submitted: "The ENP is checking your request against their notarial book.",
	enp_agreed_awaiting_payment:
		"The ENP confirmed the record and set the processing fee. Settle it below to continue.",
	payment_submitted: "We are confirming your payment.",
	paid_awaiting_admin: `Payment confirmed. Your request is with ${brand.operator} for the final decision.`,
	enp_disagreed: `Your request is with ${brand.operator} for the final decision.`,
	approved_released:
		"Approved. Download the Notice of Approval and your Certified True Copy below.",
	declined: "Declined. Download the Notice of Declined Request for the reasons.",
}

function formatDateTime(iso: string): string {
	const d = new Date(iso)
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
}

/** One request, for the client, the addressed ENP or the super admin (panels follow the viewer). */
export function NotarialRequestDetailView({ id }: { id: string }) {
	const q = useNotarialRequestQuery(id)
	const cancel = useCancelNotarialRequestMutation()
	if (q.isPending) return <p className="text-muted-foreground text-sm">Loading…</p>
	if (q.isError || !q.data) {
		return (
			<p className="text-destructive text-sm">This request was not found or you cannot open it.</p>
		)
	}
	const request: NotarialRequestDetail = q.data
	const role = request.viewerRole

	async function onCancel() {
		try {
			await cancel.mutateAsync({ id: request.id })
			toast.success("Request cancelled.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not cancel."))
		}
	}

	return (
		<div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
			<div className="min-w-0 space-y-4">
				<section className="space-y-2 rounded-lg border p-4">
					<div className="flex flex-wrap items-start justify-between gap-2">
						<div className="min-w-0">
							<p className="text-sm font-semibold">{NOTARIAL_REQUEST_TYPE_LABELS[request.type]}</p>
							<p className="text-muted-foreground break-all text-xs">{request.referenceNo}</p>
						</div>
						<NotarialRequestStatusBadge status={request.status} />
					</div>
					{role === "client" && CLIENT_NEXT_STEP[request.status] ? (
						<p className="text-sm">{CLIENT_NEXT_STEP[request.status]}</p>
					) : null}
					<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
						<dt className="text-muted-foreground">Requester</dt>
						<dd className="break-words">{request.letter.requestingPartyName}</dd>
						<dt className="text-muted-foreground">Contact</dt>
						<dd className="break-words">
							{request.letter.email} · {request.letter.contactNumber}
						</dd>
						<dt className="text-muted-foreground">Address</dt>
						<dd className="break-words">{request.letter.address}</dd>
						<dt className="text-muted-foreground">Purpose</dt>
						<dd className="break-words">{request.letter.purpose}</dd>
						<dt className="text-muted-foreground">ENP</dt>
						<dd className="break-words">{request.enpName}</dd>
						<dt className="text-muted-foreground">ENB entry no.</dt>
						<dd className="break-all">{request.entryNumber}</dd>
						<dt className="text-muted-foreground">Acting for another</dt>
						<dd>{request.files.actingOnBehalf ? "Yes" : "No"}</dd>
					</dl>
					{role === "client" && request.status === "submitted" ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={cancel.isPending}
							onClick={onCancel}
						>
							Cancel request
						</Button>
					) : null}
				</section>

				{role !== "client" ? <NotarialRequestComparison request={request} /> : null}
				{role !== "client" ? <NotarialRequestQreditNote request={request} /> : null}
				<NotarialRequestFilesPanel request={request} />
				{role === "enp" && request.status === "submitted" ? (
					<NotarialRequestEnpDecisionForm request={request} />
				) : null}
				{role === "enp" && request.status === "enp_agreed_awaiting_payment" ? (
					<NotarialRequestEnpFeeEditor request={request} />
				) : null}
				{role === "enp" && request.enpReview ? (
					<p className="text-muted-foreground text-xs">
						You {request.enpReview.decision === "agreed" ? "agreed" : "disagreed"} on{" "}
						{formatDateTime(request.enpReview.decidedAt)}.
					</p>
				) : null}
				{role === "client" &&
				(request.enpReview?.decision === "agreed" ||
					request.status === "enp_agreed_awaiting_payment") ? (
					<NotarialRequestPaymentPanel request={request} />
				) : null}
				{role === "admin" ? <NotarialRequestAdminActions request={request} /> : null}

				<section className="space-y-2 rounded-lg border p-4">
					<p className="text-sm font-semibold">History</p>
					<ol className="space-y-1 text-xs">
						{request.history.map((entry, i) => (
							<li key={`${entry.at}-${i}`} className="break-words">
								<span className="text-muted-foreground">{formatDateTime(entry.at)}</span> —{" "}
								{NOTARIAL_REQUEST_STATUS_LABELS[entry.status as NotarialRequestStatus] ??
									entry.status}
								{entry.note ? `: ${entry.note}` : ""}
							</li>
						))}
					</ol>
				</section>
			</div>

			<div className="min-w-0 overflow-hidden">
				<p className="text-muted-foreground mb-2 text-xs">Signed request letter</p>
				<div className="bg-muted/40 flex justify-center rounded-lg p-2 sm:p-4">
					<NotarialLetterPreview
						document={buildNotarialCtcRequestLetter(request.letter)}
						signatureImageDataUrl={request.signatureImageDataUrl}
					/>
				</div>
			</div>
		</div>
	)
}
