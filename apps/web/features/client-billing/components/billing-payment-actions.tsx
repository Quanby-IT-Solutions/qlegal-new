"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	CLIENT_BILLING_PAYMENT_METHOD_LABELS,
	ClientBillingPaymentMethodEnum,
	type ClientBillingPayment,
	type ClientBillingPaymentMethod,
	type ClientBillingStatement,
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
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	fetchClientBillingPaymentProofUrl,
	useConfirmClientBillingPaymentMutation,
	useRecordClientBillingPaymentMutation,
	useRejectClientBillingPaymentMutation,
} from "../api/client-billing.hooks"
import { formatBillingPhp } from "../lib/client-billing-display"

export function ViewPaymentProofButton({ payment }: { payment: ClientBillingPayment }) {
	const [busy, setBusy] = React.useState(false)
	if (!payment.hasProof) return null

	async function handleView() {
		setBusy(true)
		try {
			const { url } = await fetchClientBillingPaymentProofUrl(payment.id)
			window.open(url, "_blank", "noopener,noreferrer")
		} catch (err) {
			toast.error(getOrpcMutationErrorMessage(err, "Could not open the proof of payment"))
		} finally {
			setBusy(false)
		}
	}

	return (
		<Button type="button" size="sm" variant="outline" onClick={handleView} disabled={busy}>
			{busy ? "Opening…" : "View proof"}
		</Button>
	)
}

/** ENP: confirm or reject a client's submitted statement payment. */
export function ReviewPaymentButtons({ payment }: { payment: ClientBillingPayment }) {
	const confirm = useConfirmClientBillingPaymentMutation()
	const reject = useRejectClientBillingPaymentMutation()
	const [rejectOpen, setRejectOpen] = React.useState(false)
	const [reason, setReason] = React.useState("")

	if (payment.status !== "submitted") return null

	function handleConfirm() {
		confirm.mutate(payment.id, {
			onSuccess: () => toast.success(`Confirmed ${formatBillingPhp(payment.amountPhp)} payment`),
			onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not confirm payment")),
		})
	}

	function handleReject(e: React.FormEvent) {
		e.preventDefault()
		if (!reason.trim()) {
			toast.error("Tell the client why the payment was rejected")
			return
		}
		reject.mutate(
			{ paymentId: payment.id, reason: reason.trim() },
			{
				onSuccess: () => {
					toast.success("Payment rejected — the client was notified")
					setRejectOpen(false)
					setReason("")
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not reject payment")),
			}
		)
	}

	return (
		<>
			<Button type="button" size="sm" onClick={handleConfirm} disabled={confirm.isPending}>
				{confirm.isPending ? "Confirming…" : "Confirm"}
			</Button>
			<Button type="button" size="sm" variant="outline" onClick={() => setRejectOpen(true)}>
				Reject
			</Button>
			<Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
				<DialogContent className="sm:max-w-md">
					<form onSubmit={handleReject} className="space-y-4">
						<DialogHeader>
							<DialogTitle>Reject payment</DialogTitle>
							<DialogDescription>
								The client sees this reason and can submit a new payment.
							</DialogDescription>
						</DialogHeader>
						<Textarea
							aria-label="Reason"
							rows={3}
							maxLength={500}
							value={reason}
							onChange={e => setReason(e.target.value)}
							placeholder="e.g. The reference number doesn't match any transfer we received"
						/>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
								Cancel
							</Button>
							<Button type="submit" variant="destructive" disabled={reject.isPending}>
								{reject.isPending ? "Rejecting…" : "Reject payment"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</>
	)
}

const MANUAL_METHODS = ClientBillingPaymentMethodEnum.options

/** ENP: record a payment received outside QLegal against an open statement. */
export function RecordManualPaymentDialog({
	statement,
	open,
	onOpenChange,
}: {
	statement: ClientBillingStatement | null
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const record = useRecordClientBillingPaymentMutation()
	const [amount, setAmount] = React.useState("")
	const [method, setMethod] = React.useState<ClientBillingPaymentMethod>("cash")
	const [referenceNo, setReferenceNo] = React.useState("")

	React.useEffect(() => {
		if (!open || !statement) return
		setAmount(String(statement.balancePhp))
		setMethod("cash")
		setReferenceNo("")
	}, [open, statement])

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!statement) return
		const amountPhp = Number(amount)
		if (!Number.isInteger(amountPhp) || amountPhp <= 0) {
			toast.error("Enter a whole peso amount")
			return
		}
		record.mutate(
			{
				statementId: statement.id,
				amountPhp,
				method,
				referenceNo: referenceNo.trim() || undefined,
			},
			{
				onSuccess: () => {
					toast.success(`Recorded ${formatBillingPhp(amountPhp)} payment`)
					onOpenChange(false)
				},
				onError: err => toast.error(getOrpcMutationErrorMessage(err, "Could not record payment")),
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={handleSubmit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Record payment</DialogTitle>
						<DialogDescription>
							{statement
								? `${statement.periodLabel} statement · balance ${formatBillingPhp(statement.balancePhp)}`
								: null}
						</DialogDescription>
					</DialogHeader>
					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-1">
							<Label htmlFor="manual-payment-amount">Amount (₱)</Label>
							<Input
								id="manual-payment-amount"
								inputMode="numeric"
								value={amount}
								onChange={e => setAmount(e.target.value)}
							/>
						</div>
						<div className="space-y-1">
							<Label htmlFor="manual-payment-method">Method</Label>
							<Select
								value={method}
								onValueChange={value => {
									if (value) setMethod(value as ClientBillingPaymentMethod)
								}}
							>
								<SelectTrigger id="manual-payment-method" className="w-full">
									<span>{CLIENT_BILLING_PAYMENT_METHOD_LABELS[method]}</span>
								</SelectTrigger>
								<SelectContent>
									{MANUAL_METHODS.map(option => (
										<SelectItem key={option} value={option}>
											{CLIENT_BILLING_PAYMENT_METHOD_LABELS[option]}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<div className="space-y-1">
						<Label htmlFor="manual-payment-ref">Reference no. (optional)</Label>
						<Input
							id="manual-payment-ref"
							value={referenceNo}
							maxLength={100}
							onChange={e => setReferenceNo(e.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={record.isPending}>
							{record.isPending ? "Saving…" : "Record payment"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
