"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

interface DeclineDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentId: string
	onConfirm: (reason: string) => void
	/** When true, copy reflects ENP cancellation (refund may apply). */
	cancelMode?: boolean
}

export function DeclineDialog({
	open,
	onOpenChange,
	appointmentId,
	onConfirm,
	cancelMode = false,
}: DeclineDialogProps) {
	const [reason, setReason] = React.useState("")

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault()
		if (!reason.trim()) return
		onConfirm(reason.trim())
		setReason("")
		onOpenChange(false)
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={handleSubmit}>
					<DialogHeader>
						<DialogTitle>{cancelMode ? "Cancel appointment" : "Decline appointment"}</DialogTitle>
						<DialogDescription>
							{cancelMode
								? "Provide a reason for cancelling this appointment. If the client already paid online, their payment stays on hold (T+3) for their next quote — it will not be refunded."
								: "Please provide a reason for declining this appointment request."}{" "}
							<span className="font-mono text-xs">{appointmentId}</span>
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-1.5 py-4">
						<Label htmlFor="decline-reason">Reason</Label>
						<Textarea
							id="decline-reason"
							placeholder="e.g. Schedule conflict, incomplete documents…"
							value={reason}
							onChange={e => setReason(e.target.value)}
							rows={3}
						/>
					</div>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" variant="destructive" disabled={!reason.trim()}>
							{cancelMode ? "Cancel appointment" : "Decline"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
