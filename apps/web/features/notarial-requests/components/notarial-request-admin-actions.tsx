"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	NOTARIAL_CTC_DENIAL_REASON_LABELS,
	NOTARIAL_CTC_DENIAL_REASONS,
	type NotarialCtcDenialReason,
	type NotarialRequestDetail,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useAdminApproveNotarialRequestMutation,
	useAdminConfirmNotarialRequestPaymentMutation,
	useAdminDeclineNotarialRequestMutation,
	useAdminRejectNotarialRequestPaymentMutation,
} from "../api/notarial-requests.hooks"

const DECLINABLE = new Set([
	"enp_disagreed",
	"enp_agreed_awaiting_payment",
	"payment_submitted",
	"paid_awaiting_admin",
])

/**
 * Super admin: confirm or return the payment, approve (only when the ENP agreed and the payment
 * is confirmed; the Notice of Approval carries the ENP's Agree signature), or decline any open
 * request with the Notice of Declined Request.
 */
export function NotarialRequestAdminActions({ request }: { request: NotarialRequestDetail }) {
	const confirm = useAdminConfirmNotarialRequestPaymentMutation()
	const reject = useAdminRejectNotarialRequestPaymentMutation()
	const approve = useAdminApproveNotarialRequestMutation()
	const decline = useAdminDeclineNotarialRequestMutation()
	const [rejectNote, setRejectNote] = React.useState("")
	const [modeOfRelease, setModeOfRelease] = React.useState(`Electronic copy via ${brand.shortName}`)
	const [approveNote, setApproveNote] = React.useState("")
	const [reasons, setReasons] = React.useState<NotarialCtcDenialReason[]>(
		() => request.enpReview?.reasons ?? []
	)
	const [reasonOther, setReasonOther] = React.useState(request.enpReview?.reasonOther ?? "")
	const [explanation, setExplanation] = React.useState("")
	const [requirements, setRequirements] = React.useState(["", "", ""])
	const busy = confirm.isPending || reject.isPending || approve.isPending || decline.isPending

	async function run(task: () => Promise<unknown>, ok: string) {
		try {
			await task()
			toast.success(ok)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not save."))
		}
	}

	const canApprove =
		request.status === "paid_awaiting_admin" &&
		request.enpReview?.decision === "agreed" &&
		Boolean(request.payment.paidAt)

	return (
		<section className="space-y-5 rounded-lg border p-4">
			<p className="text-sm font-semibold">Final decision</p>
			<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
				<dt className="text-muted-foreground">ENP decision</dt>
				<dd>
					{request.enpReview
						? `${request.enpReview.decision === "agreed" ? "Agreed" : "Disagreed"}${request.enpReview.note ? ` — ${request.enpReview.note}` : ""}`
						: "Pending"}
				</dd>
				<dt className="text-muted-foreground">Processing fee</dt>
				<dd>{request.fee.feePhp ? `₱${request.fee.feePhp.toLocaleString("en-PH")}` : "Not set"}</dd>
				<dt className="text-muted-foreground">ENP Qredit</dt>
				<dd data-testid="nr-admin-qredit">
					{request.qredit?.chargedAt
						? `${request.qredit.qredits} Qredit debited from ${request.enpName} (${request.qredit.outcome ?? "decided"})`
						: `${request.qredit?.qredits ?? 1} Qredit is debited from ${request.enpName} when you approve or decline`}
				</dd>
				<dt className="text-muted-foreground">Payment</dt>
				<dd>
					{request.payment.paidAt
						? "Confirmed"
						: request.payment.submittedAt
							? `Submitted (ref. ${request.payment.reference})`
							: "Not paid"}
				</dd>
			</dl>

			{request.status === "payment_submitted" ? (
				<div className="space-y-2">
					<p className="text-xs font-semibold">Payment</p>
					<Button
						type="button"
						size="sm"
						disabled={busy}
						onClick={() =>
							void run(() => confirm.mutateAsync({ id: request.id }), "Payment confirmed.")
						}
					>
						Confirm payment
					</Button>
					<div className="flex flex-col gap-2 sm:flex-row">
						<Input
							aria-label="Why the payment is returned"
							placeholder="Why the payment could not be confirmed"
							value={rejectNote}
							onChange={e => setRejectNote(e.target.value)}
							className="h-8 text-sm"
						/>
						<Button
							type="button"
							size="sm"
							variant="outline"
							disabled={busy || !rejectNote.trim()}
							onClick={() =>
								void run(
									() => reject.mutateAsync({ id: request.id, note: rejectNote }),
									"Payment returned."
								)
							}
						>
							Return payment
						</Button>
					</div>
				</div>
			) : null}

			{request.status === "paid_awaiting_admin" ? (
				<div className="space-y-2">
					<p className="text-xs font-semibold">Approve and release</p>
					<Label htmlFor="nr-mode" className="text-xs">
						Mode of release
					</Label>
					<Input
						id="nr-mode"
						value={modeOfRelease}
						onChange={e => setModeOfRelease(e.target.value)}
						className="h-8 text-sm"
					/>
					<Label htmlFor="nr-approve-note" className="text-xs">
						Internal note (optional)
					</Label>
					<Textarea
						id="nr-approve-note"
						value={approveNote}
						onChange={e => setApproveNote(e.target.value)}
						className="min-h-12 text-sm"
					/>
					<Button
						type="button"
						disabled={busy || !canApprove || !modeOfRelease.trim()}
						onClick={() =>
							void run(
								() => approve.mutateAsync({ id: request.id, modeOfRelease, note: approveNote }),
								"Approved. The Notice of Approval was sent and the copy released."
							)
						}
					>
						Approve and release
					</Button>
					{!canApprove ? (
						<p className="text-muted-foreground text-xs">
							Approve only after the ENP agreed and the payment is confirmed.
						</p>
					) : null}
				</div>
			) : null}

			{DECLINABLE.has(request.status) ? (
				<div className="space-y-2">
					<p className="text-xs font-semibold">Decline</p>
					{NOTARIAL_CTC_DENIAL_REASONS.map(value => (
						<label key={value} className="flex items-start gap-2 text-xs">
							<Checkbox
								checked={reasons.includes(value)}
								onCheckedChange={c =>
									setReasons(list =>
										c === true ? [...new Set([...list, value])] : list.filter(v => v !== value)
									)
								}
								disabled={busy}
							/>
							<span>{NOTARIAL_CTC_DENIAL_REASON_LABELS[value]}</span>
						</label>
					))}
					{reasons.includes("other") ? (
						<Input
							aria-label="Other reason"
							value={reasonOther}
							onChange={e => setReasonOther(e.target.value)}
							className="h-8 text-sm"
						/>
					) : null}
					<Label htmlFor="nr-explanation" className="text-xs">
						Explanation for the requesting party
					</Label>
					<Textarea
						id="nr-explanation"
						value={explanation}
						onChange={e => setExplanation(e.target.value)}
						className="min-h-16 text-sm"
					/>
					<p className="text-xs">Requirements to resubmit (optional)</p>
					{requirements.map((value, i) => (
						<Input
							key={i}
							aria-label={`Requirement ${i + 1}`}
							value={value}
							onChange={e =>
								setRequirements(list => list.map((v, j) => (j === i ? e.target.value : v)))
							}
							className="h-8 text-sm"
						/>
					))}
					<Button
						type="button"
						variant="destructive"
						disabled={busy || !explanation.trim() || reasons.length === 0}
						onClick={() =>
							void run(
								() =>
									decline.mutateAsync({
										id: request.id,
										reasons,
										reasonOther,
										explanation,
										requirements: requirements.map(r => r.trim()).filter(Boolean),
									}),
								"Declined. The Notice of Declined Request was sent."
							)
						}
					>
						Decline request
					</Button>
				</div>
			) : null}
		</section>
	)
}
