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

import { EnbAccessPaymentPanel } from "./enb-access-payment-panel"

interface EnbAccessPaymentDialogProps {
	request: EnbAccessRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onPaid?: () => void
}

export function EnbAccessPaymentDialog({
	request,
	open,
	onOpenChange,
	onPaid,
}: EnbAccessPaymentDialogProps) {
	const paidHandledRef = React.useRef(false)

	React.useEffect(() => {
		if (!open) {
			paidHandledRef.current = false
		}
	}, [open])

	const handlePaid = React.useCallback(() => {
		if (paidHandledRef.current) return
		paidHandledRef.current = true
		toast.success("Payment complete.")
		onOpenChange(false)
		onPaid?.()
	}, [onOpenChange, onPaid])

	if (!request) return null

	const entryLabel = request.entryNumber ?? request.bookNo ?? "—"

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[min(90vh,44rem)] w-full max-w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Pay ENB access fee</DialogTitle>
					<DialogDescription>
						Pay online to complete your {request.requestType} request for entry {entryLabel}. Your
						notary can review once payment succeeds.
					</DialogDescription>
				</DialogHeader>

				<EnbAccessPaymentPanel requestId={request.id} enabled={open} onPaid={handlePaid} />

				<DialogFooter className="gap-2 sm:justify-between">
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Back
					</Button>
					<p className="text-muted-foreground self-center text-xs">
						Complete checkout above to confirm
					</p>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
