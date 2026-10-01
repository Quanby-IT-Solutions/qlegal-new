"use client"

import * as React from "react"
import { toast } from "sonner"

import type { EnbAccessRequest } from "@repo/contracts"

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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	QuoteEinvoiceRequirementNotice,
	useEsnappedQuoteBlocked,
} from "@/features/appointments/components/quote-einvoice-requirement-notice"
import { useSendCtcQuoteMutation } from "@/features/registry/api/registry.hooks"

interface SendCtcQuoteDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	request: EnbAccessRequest | null
}

export function SendCtcQuoteDialog({ open, onOpenChange, request }: SendCtcQuoteDialogProps) {
	const quoteMutation = useSendCtcQuoteMutation()
	const [feePhp, setFeePhp] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open || !request) return
		setFeePhp(
			typeof request.quotedFeePhp === "number" && request.quotedFeePhp > 0
				? String(request.quotedFeePhp)
				: ""
		)
		setError(null)
	}, [open, request])
	const esnappedBlocked = useEsnappedQuoteBlocked()

	if (!request) return null
	const activeRequest = request

	async function submit() {
		setError(null)
		const amount = Math.floor(Number(feePhp))
		if (!Number.isFinite(amount) || amount < 1) {
			setError("Enter a fee of at least ₱1")
			return
		}
		try {
			await quoteMutation.mutateAsync({ id: activeRequest.id, feePhp: amount })
			toast.success(`Quote of ₱${amount.toLocaleString("en-PH")} sent to the client`)
			onOpenChange(false)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not send quote"))
		}
	}

	return (
		<Dialog
			open={open}
			disablePointerDismissal
			onOpenChange={next => !quoteMutation.isPending && onOpenChange(next)}
		>
			<DialogContent className="sm:max-w-md" showCloseButton={!quoteMutation.isPending}>
				<DialogHeader className="text-left">
					<DialogTitle>Send CTC fee quote</DialogTitle>
					<DialogDescription>
						Set the certified true copy fee. The client pays this fee (through the emailed e-invoice
						or their QLegal Wallet) before you can grant the request.
					</DialogDescription>
				</DialogHeader>

				{activeRequest.registryActTitle ? (
					<p
						className="bg-muted/40 text-foreground rounded-lg px-3 py-2 text-xs font-medium [overflow-wrap:anywhere] wrap-break-word"
						title={activeRequest.registryActTitle}
					>
						{activeRequest.registryActTitle}
					</p>
				) : null}

				<div className="space-y-2">
					<Label htmlFor="ctc-quote-fee">Fee (PHP)</Label>
					<Input
						id="ctc-quote-fee"
						type="number"
						min={1}
						step={1}
						inputMode="numeric"
						value={feePhp}
						onChange={e => setFeePhp(e.target.value)}
						disabled={quoteMutation.isPending}
						placeholder="e.g. 150"
					/>
					{error ? (
						<p className="text-destructive text-xs" role="alert">
							{error}
						</p>
					) : null}
				</div>

				<QuoteEinvoiceRequirementNotice error={quoteMutation.error} blocked={esnappedBlocked} />

				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={quoteMutation.isPending}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						size="sm"
						disabled={quoteMutation.isPending || esnappedBlocked}
						onClick={() => void submit()}
					>
						{quoteMutation.isPending ? "Sending…" : "Send quote"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
