"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Time04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { TokenPurchaseStatus } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	QUOTE_PAYMENT_PROOF_ACCEPT,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"
import { QuanbyBankAccountsList } from "@/features/profile/components/quanby-bank-accounts-list"

import {
	useCancelExternalTokenPurchaseMutation,
	useSubmitExternalTokenPurchaseProofMutation,
} from "../api/tokens.hooks"
import { formatQreditsLabel } from "../lib/token-display"
import { uploadQreditPurchaseProof } from "../lib/upload-qredit-purchase-proof"

interface ExternalTokenPurchasePanelProps {
	status: TokenPurchaseStatus
	onCancelled: () => void
	onBuyMore: () => void
	onDone: () => void
	/** Monthly postpaid statement, instead of a Qredit pack purchase. */
	variant?: "purchase" | "statement"
}

/** ENP pays Quanby by bank transfer, uploads the receipt, and waits for a super admin to confirm. */
export function ExternalTokenPurchasePanel({
	status,
	onCancelled,
	onBuyMore,
	onDone,
	variant = "purchase",
}: ExternalTokenPurchasePanelProps) {
	const submit = useSubmitExternalTokenPurchaseProofMutation()
	const cancel = useCancelExternalTokenPurchaseMutation()
	const [file, setFile] = React.useState<File | null>(null)
	const [referenceNo, setReferenceNo] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)
	const [uploading, setUploading] = React.useState(false)
	const fileInputRef = React.useRef<HTMLInputElement>(null)

	const summary = status.externalPayment
	const proofStatus = status.paid ? "confirmed" : (summary?.proofStatus ?? "awaiting_proof")
	const busy = uploading || submit.isPending || cancel.isPending
	const qredits = formatQreditsLabel(status.tokensToCredit)
	const isStatement = variant === "statement"

	function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
		const next = e.target.files?.[0] ?? null
		setError(next ? validateQuotePaymentProofFile(next) : null)
		setFile(next)
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (busy) return
		const ref = referenceNo.trim()
		if (!file) {
			setError("Attach a screenshot or receipt of your bank transfer.")
			return
		}
		if (!ref) {
			setError("Enter the reference number from your bank transfer.")
			return
		}
		const fileError = validateQuotePaymentProofFile(file)
		if (fileError) {
			setError(fileError)
			return
		}
		setError(null)
		setUploading(true)
		try {
			const { fileObjectId } = await uploadQreditPurchaseProof(status.paymentIntentId, file)
			setUploading(false)
			await submit.mutateAsync({
				paymentIntentId: status.paymentIntentId,
				proofFileObjectId: fileObjectId,
				referenceNo: ref,
			})
			toast.success("Proof of payment sent to Quanby")
			setFile(null)
			setReferenceNo("")
			if (fileInputRef.current) fileInputRef.current.value = ""
		} catch (err) {
			setError(getOrpcMutationErrorMessage(err, "Could not submit your proof of payment."))
		} finally {
			setUploading(false)
		}
	}

	async function handleCancel() {
		if (busy) return
		try {
			await cancel.mutateAsync(status.paymentIntentId)
			onCancelled()
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not cancel this purchase."))
		}
	}

	if (proofStatus === "confirmed") {
		return (
			<div className="space-y-3">
				<Alert className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-900 dark:bg-emerald-950/30">
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						strokeWidth={2}
						className="text-emerald-600 dark:text-emerald-400"
					/>
					<AlertTitle className="text-emerald-800 dark:text-emerald-200">
						{isStatement ? "Statement paid" : "Qredits added"}
					</AlertTitle>
					<AlertDescription>
						<p className="text-muted-foreground text-left text-xs leading-relaxed">
							{isStatement
								? "Quanby confirmed your bank transfer. This statement is paid."
								: `Quanby confirmed your bank transfer and added ${qredits} to your balance.`}
						</p>
					</AlertDescription>
				</Alert>
				<div className="flex flex-wrap gap-2">
					{isStatement ? null : (
						<Button type="button" variant="outline" size="sm" onClick={onBuyMore}>
							Buy more
						</Button>
					)}
					<Button type="button" size="sm" onClick={onDone}>
						Done
					</Button>
				</div>
			</div>
		)
	}

	if (proofStatus === "submitted") {
		return (
			<Alert>
				<HugeiconsIcon icon={Time04Icon} strokeWidth={2} />
				<AlertTitle>Under review by Quanby</AlertTitle>
				<AlertDescription>
					<p className="text-muted-foreground text-left text-xs leading-relaxed">
						Proof sent{summary?.referenceNo ? ` (reference ${summary.referenceNo})` : ""}.{" "}
						{isStatement
							? "This statement is marked paid once Quanby confirms the transfer."
							: `Your ${qredits} will be added once Quanby confirms the transfer.`}
					</p>
				</AlertDescription>
			</Alert>
		)
	}

	return (
		<div className="space-y-3">
			<p className="text-muted-foreground text-xs leading-relaxed">
				Transfer the amount below to any of Quanby&apos;s bank accounts, then upload your receipt.{" "}
				{isStatement
					? "Quanby records what arrived; any remaining balance stays on your statement until paid in full."
					: "Your Qredits are added once Quanby confirms the transfer."}
			</p>
			<QuanbyBankAccountsList amountDuePhp={status.amountPhp} />

			<form className="space-y-3" onSubmit={e => void handleSubmit(e)} noValidate>
				{proofStatus === "rejected" ? (
					<Alert variant="destructive">
						<AlertTitle>Quanby couldn&apos;t confirm your transfer</AlertTitle>
						<AlertDescription>
							<p className="text-left text-xs leading-relaxed">
								{summary?.rejectionReason ?? "Please check the transfer and upload a new proof."}
							</p>
						</AlertDescription>
					</Alert>
				) : null}
				<div className="space-y-1.5">
					<Label htmlFor="qredit-transfer-ref">Reference number</Label>
					<Input
						id="qredit-transfer-ref"
						value={referenceNo}
						onChange={e => setReferenceNo(e.target.value)}
						maxLength={100}
						placeholder="e.g. 1234 567 890123"
						disabled={busy}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="qredit-transfer-file">Receipt or screenshot</Label>
					<Input
						ref={fileInputRef}
						id="qredit-transfer-file"
						type="file"
						accept={QUOTE_PAYMENT_PROOF_ACCEPT}
						onChange={handleFileChange}
						disabled={busy}
					/>
					<p className="text-muted-foreground text-xs">PDF, PNG, JPG, or WEBP up to 10MB.</p>
				</div>
				{error ? (
					<p className="text-destructive text-xs" role="alert">
						{error}
					</p>
				) : null}
				<div className="flex flex-col gap-2 sm:flex-row-reverse">
					<Button type="submit" size="sm" className="sm:flex-1" disabled={busy}>
						{uploading ? "Uploading…" : submit.isPending ? "Sending…" : "Submit proof of payment"}
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy}
						onClick={() => void handleCancel()}
					>
						{cancel.isPending
							? "Cancelling…"
							: isStatement
								? "Cancel bank transfer"
								: "Cancel purchase"}
					</Button>
				</div>
			</form>
		</div>
	)
}
