"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	NOTARIAL_REQUEST_ACCOUNTING_EMAIL,
	NOTARIAL_REQUEST_PROCESSING_BUSINESS_DAYS,
	type NotarialRequestDetail,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SupportingUpload, TextField } from "@/features/signed/components/request-ctc-dialog"

import { useSubmitNotarialRequestPaymentMutation } from "../api/notarial-requests.hooks"

const php = (n: number) => `₱${n.toLocaleString("en-PH")}`

/** The ENP-set processing fee is the whole amount the client pays NotarioPH. */
export function NotarialRequestFeeBreakdown({ fee }: { fee: NotarialRequestDetail["fee"] }) {
	return (
		<dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
			<dt className="font-semibold">Processing fee, paid to {brand.shortName}</dt>
			<dd className="text-right font-semibold">{fee.feePhp ? php(fee.feePhp) : "—"}</dd>
		</dl>
	)
}

/**
 * After the ENP agrees: the client settles the ENP-set processing fee with NotarioPH (non-refundable) and submits
 * the reference and proof; the super admin confirms it. No payment if the ENP disagreed.
 */
export function NotarialRequestPaymentPanel({ request }: { request: NotarialRequestDetail }) {
	const pay = useSubmitNotarialRequestPaymentMutation()
	const [reference, setReference] = React.useState("")
	const [proof, setProof] = React.useState<string | null>(null)
	const awaiting = request.status === "enp_agreed_awaiting_payment"

	async function onSubmit() {
		if (!reference.trim() || !proof) {
			toast.error("Enter the payment reference and attach the proof of payment.")
			return
		}
		try {
			await pay.mutateAsync({ id: request.id, reference, proofFileObjectId: proof })
			toast.success("Payment submitted. We will confirm it shortly.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit the payment."))
		}
	}

	return (
		<section className="space-y-3 rounded-lg border p-4">
			<p className="text-sm font-semibold">Fee</p>
			<NotarialRequestFeeBreakdown fee={request.fee} />
			<p className="text-muted-foreground text-xs leading-relaxed">
				Non-refundable. Processing takes about {NOTARIAL_REQUEST_PROCESSING_BUSINESS_DAYS} business
				days after payment is confirmed. For payment details or questions, email{" "}
				{NOTARIAL_REQUEST_ACCOUNTING_EMAIL}.
			</p>
			{request.payment.rejectedNote && awaiting ? (
				<p className="text-destructive text-xs">
					Your last payment was not confirmed: {request.payment.rejectedNote}
				</p>
			) : null}
			{awaiting ? (
				<div className="space-y-3">
					<TextField
						id="nr-pay-ref"
						label="Payment reference no."
						value={reference}
						onChange={setReference}
					/>
					<SupportingUpload
						id="nr-pay-proof"
						label="Proof of payment"
						hint={`Screenshot or receipt of your payment to ${brand.shortName}.`}
						notaryId={request.enpUserId}
						fileObjectId={proof}
						onUploaded={setProof}
						disabled={pay.isPending}
					/>
					<Button
						type="button"
						className="w-full sm:w-auto"
						disabled={pay.isPending}
						onClick={onSubmit}
					>
						Submit payment
					</Button>
				</div>
			) : request.payment.paidAt ? (
				<p className="text-sm text-green-700 dark:text-green-400">Payment confirmed.</p>
			) : request.payment.submittedAt ? (
				<p className="text-muted-foreground text-sm">
					Payment submitted (ref. {request.payment.reference}). Waiting for confirmation.
				</p>
			) : null}
		</section>
	)
}
