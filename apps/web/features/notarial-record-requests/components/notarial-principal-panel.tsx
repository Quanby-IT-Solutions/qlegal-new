"use client"

import * as React from "react"
import { toast } from "sonner"

import type { NotarialRecordRequestDetail } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { SupportingUpload, TextField } from "@/features/signed/components/request-ctc-dialog"

import { useNotarialReviewActionMutation } from "../api/notarial-record-requests.hooks"
import { formatPhp, principalCanSubmitInfo } from "../lib/notarial-review-steps"
import { PrincipalInspectionSection, PrincipalReleaseSection } from "./notarial-fulfilment-panels"
import { ReviewSection } from "./notarial-review-fields"

type Request = NotarialRecordRequestDetail

const MAX_INFO_FILES = 5

function PaymentSection({ request }: { request: Request }) {
	const fee = request.review.fee
	const [reference, setReference] = React.useState("")
	const [proof, setProof] = React.useState<string | null>(null)
	const pay = useNotarialReviewActionMutation("submitPayment")
	if (!fee) return null
	const submitted = Boolean(fee.paymentSubmittedAt)
	const canPay = request.status === "awaiting_payment" && !submitted

	async function submit() {
		try {
			await pay.mutateAsync({ id: request.id, reference, proofFileObjectId: proof ?? "" })
			toast.success("Payment submitted. The notary will confirm it.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not submit the payment."))
		}
	}

	return (
		<ReviewSection title={request.kind === "inspection" ? "Inspection fee" : "Reproduction fee"}>
			<p className="text-sm font-semibold">{formatPhp(fee.feePhp)}</p>
			<p className="text-xs whitespace-pre-wrap">{fee.paymentInstructions}</p>
			{fee.notes ? <p className="text-muted-foreground text-xs">{fee.notes}</p> : null}
			{fee.paidAt ? (
				<p className="text-xs">Payment confirmed by the notary.</p>
			) : submitted ? (
				<p className="text-xs">
					Payment submitted (reference{" "}
					<span className="font-mono">{fee.paymentReference ?? "—"}</span>). Waiting for the notary
					to confirm it.
				</p>
			) : null}
			{canPay ? (
				<>
					<TextField
						id="pay-reference"
						label="Payment reference number"
						value={reference}
						onChange={setReference}
					/>
					<SupportingUpload
						id="pay-proof"
						label="Proof of payment"
						hint="Screenshot or receipt (PDF or image)."
						notaryId={request.enpUserId}
						fileObjectId={proof}
						onUploaded={setProof}
						disabled={pay.isPending}
					/>
					<Button
						type="button"
						size="sm"
						disabled={pay.isPending || !reference.trim() || !proof}
						onClick={() => void submit()}
					>
						{pay.isPending ? "Submitting…" : "Submit payment"}
					</Button>
				</>
			) : null}
		</ReviewSection>
	)
}

function AdditionalInfoSection({ request }: { request: Request }) {
	const [note, setNote] = React.useState("")
	const [files, setFiles] = React.useState<(string | null)[]>([null])
	const send = useNotarialReviewActionMutation("submitAdditionalInfo")
	const uploaded = files.filter((value): value is string => Boolean(value))

	async function submit() {
		try {
			await send.mutateAsync({ id: request.id, note, fileObjectIds: uploaded })
			toast.success("Sent to the notary.")
			setNote("")
			setFiles([null])
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not send your answer."))
		}
	}

	return (
		<ReviewSection
			title={
				request.kind === "inspection" ? "Additional requirements" : "Information for verification"
			}
			description={request.review.requirementsNote ?? undefined}
		>
			<TextField
				id="info-note"
				label="What you are submitting"
				value={note}
				onChange={setNote}
				multiline
			/>
			{files.map((fileObjectId, index) => (
				<SupportingUpload
					key={index}
					id={`info-file-${index}`}
					label={`File ${index + 1} (optional)`}
					hint="PDF or image."
					notaryId={request.enpUserId}
					fileObjectId={fileObjectId}
					onUploaded={value =>
						setFiles(current => current.map((v, i) => (i === index ? value : v)))
					}
					disabled={send.isPending}
				/>
			))}
			{files.length < MAX_INFO_FILES && files.every(Boolean) ? (
				<Button
					type="button"
					size="sm"
					variant="ghost"
					onClick={() => setFiles(current => [...current, null])}
				>
					Add another file
				</Button>
			) : null}
			<Button
				type="button"
				size="sm"
				disabled={send.isPending || !note.trim()}
				onClick={() => void submit()}
			>
				{send.isPending ? "Sending…" : "Send to the notary"}
			</Button>
		</ReviewSection>
	)
}

/** RON-146: the principal's part — pay the fee and answer requirements / Unable to Verify. */
export function NotarialPrincipalPanel({ request }: { request: Request }) {
	const showInfo = principalCanSubmitInfo(request.kind, request.status)
	const fulfilment =
		(request.kind === "inspection" && request.status === "approved_scheduled") ||
		(request.kind === "reproduction" && request.status === "released")
	if (!request.review.fee && !showInfo && !fulfilment) return null
	return (
		<div className="space-y-3">
			<PrincipalInspectionSection request={request} />
			<PrincipalReleaseSection request={request} />
			<PaymentSection request={request} />
			{showInfo ? <AdditionalInfoSection request={request} /> : null}
		</div>
	)
}
