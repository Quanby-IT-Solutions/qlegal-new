"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	EXTERNAL_PAYMENT_METHOD_LABELS,
	type ClientBillingStatementDetail,
	type ExternalPaymentMethod,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	QUOTE_PAYMENT_PROOF_ACCEPT,
	validateQuotePaymentProofFile,
} from "@/features/appointments/lib/upload-quote-payment-proof"

import { useSubmitClientBillingPaymentMutation } from "../api/client-billing.hooks"
import { formatBillingPhp } from "../lib/client-billing-display"
import { uploadBillingPaymentProof } from "../lib/upload-billing-payment-proof"

const METHODS: ExternalPaymentMethod[] = ["gcash", "maya", "bank_transfer"]

/** Client: pay a statement directly to the notary, then upload proof for them to confirm. */
export function SubmitStatementPaymentDialog({
	detail,
	open,
	onOpenChange,
}: {
	detail: ClientBillingStatementDetail
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const { statement, account, enpPaymentDetails } = detail
	const submit = useSubmitClientBillingPaymentMutation()
	const [amount, setAmount] = React.useState(String(statement.balancePhp))
	const [method, setMethod] = React.useState<ExternalPaymentMethod>(
		enpPaymentDetails?.method ?? "gcash"
	)
	const [referenceNo, setReferenceNo] = React.useState("")
	const [file, setFile] = React.useState<File | null>(null)
	const [uploading, setUploading] = React.useState(false)

	React.useEffect(() => {
		if (!open) return
		setAmount(String(statement.balancePhp))
		setMethod(enpPaymentDetails?.method ?? "gcash")
		setReferenceNo("")
		setFile(null)
	}, [open, statement.balancePhp, enpPaymentDetails?.method])

	const busy = uploading || submit.isPending

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		const amountPhp = Number(amount)
		if (!Number.isInteger(amountPhp) || amountPhp <= 0) {
			toast.error("Enter a whole peso amount")
			return
		}
		if (amountPhp > statement.balancePhp) {
			toast.error(`The balance is ${formatBillingPhp(statement.balancePhp)}`)
			return
		}
		if (!referenceNo.trim()) {
			toast.error("Enter the payment reference number")
			return
		}
		if (!file) {
			toast.error("Attach your receipt or screenshot")
			return
		}
		const fileError = validateQuotePaymentProofFile(file)
		if (fileError) {
			toast.error(fileError)
			return
		}
		setUploading(true)
		let proofFileObjectId: string
		try {
			proofFileObjectId = (await uploadBillingPaymentProof(statement.id, file)).fileObjectId
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not upload the proof")
			return
		} finally {
			setUploading(false)
		}
		submit.mutate(
			{
				statementId: statement.id,
				amountPhp,
				method,
				referenceNo: referenceNo.trim(),
				proofFileObjectId,
			},
			{
				onSuccess: () => {
					toast.success(`Payment submitted — ${account.enpName} will confirm it`)
					onOpenChange(false)
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not submit payment")),
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={handleSubmit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Submit payment</DialogTitle>
						<DialogDescription>
							Pay {account.enpName} directly, then upload your proof. Your balance updates once they
							confirm.
						</DialogDescription>
					</DialogHeader>

					{enpPaymentDetails ? (
						<div className="bg-muted/50 space-y-1 rounded-lg p-3 text-sm">
							<p className="font-medium">
								{EXTERNAL_PAYMENT_METHOD_LABELS[enpPaymentDetails.method]}
								{enpPaymentDetails.bankName ? ` · ${enpPaymentDetails.bankName}` : ""}
							</p>
							<p>{enpPaymentDetails.accountName}</p>
							<p className="tabular-nums">{enpPaymentDetails.accountNumber}</p>
							{enpPaymentDetails.instructions ? (
								<p className="text-muted-foreground text-xs">{enpPaymentDetails.instructions}</p>
							) : null}
						</div>
					) : (
						<p className="text-muted-foreground text-sm">
							Ask {account.enpName} for their GCash, Maya, or bank details.
						</p>
					)}

					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-1">
							<Label htmlFor="statement-pay-amount">Amount (₱)</Label>
							<Input
								id="statement-pay-amount"
								inputMode="numeric"
								value={amount}
								onChange={e => setAmount(e.target.value)}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="statement-pay-method">Paid via</Label>
							<Select
								value={method}
								onValueChange={value => {
									if (value) setMethod(value as ExternalPaymentMethod)
								}}
							>
								<SelectTrigger id="statement-pay-method" className="w-full">
									<span>{EXTERNAL_PAYMENT_METHOD_LABELS[method]}</span>
								</SelectTrigger>
								<SelectContent>
									{METHODS.map(option => (
										<SelectItem key={option} value={option}>
											{EXTERNAL_PAYMENT_METHOD_LABELS[option]}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<div className="space-y-1">
						<Label htmlFor="statement-pay-ref">Reference no.</Label>
						<Input
							id="statement-pay-ref"
							maxLength={100}
							value={referenceNo}
							onChange={e => setReferenceNo(e.target.value)}
						/>
					</div>
					<div className="space-y-1">
						<Label htmlFor="statement-pay-proof">Proof of payment</Label>
						<Input
							id="statement-pay-proof"
							type="file"
							accept={QUOTE_PAYMENT_PROOF_ACCEPT}
							onChange={e => setFile(e.target.files?.[0] ?? null)}
						/>
						<p className="text-muted-foreground text-xs">PDF, PNG, JPG, or WEBP up to 10MB.</p>
					</div>

					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={busy}>
							{uploading ? "Uploading…" : submit.isPending ? "Submitting…" : "Submit payment"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
