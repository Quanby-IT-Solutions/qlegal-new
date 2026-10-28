"use client"

import * as React from "react"
import { toast } from "sonner"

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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	useDenyAssignedEnpMutation,
	type DocumentReviewRequest,
} from "../api/document-review.hooks"
import { assignedEnpRoleLabel } from "../lib/client-enp-decision"

interface DenyAssignedEnpDialogProps {
	request: DocumentReviewRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
}

export function DenyAssignedEnpDialog({ request, open, onOpenChange }: DenyAssignedEnpDialogProps) {
	const deny = useDenyAssignedEnpMutation()
	const [reason, setReason] = React.useState("")
	const directBooking = Boolean(request?.directEnpUserId)
	const roleLabel = request ? assignedEnpRoleLabel(request) : "notary"

	React.useEffect(() => {
		if (open) setReason("")
	}, [open])

	async function submit() {
		if (!request || deny.isPending) return
		const trimmed = reason.trim()
		try {
			await deny.mutateAsync({
				id: request.id,
				...(trimmed ? { reason: trimmed } : {}),
			})
			toast.success(
				directBooking
					? `Denied — this request will be cancelled. You can book another ${roleLabel}.`
					: `Denied — the upload is back in the pool for another ${roleLabel}`
			)
			onOpenChange(false)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, `Could not deny this ${roleLabel}`))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Deny this {roleLabel}</DialogTitle>
					<DialogDescription>
						{directBooking
							? `${request?.enpName ?? `This ${roleLabel}`} will not continue with this request. It will be cancelled, and you can book another ${roleLabel}.`
							: `${request?.enpName ?? `This ${roleLabel}`} will be released, and the upload returns to the open pool. They can approve it again after 30 minutes.`}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-1.5">
					<Label htmlFor="deny-enp-reason">Reason (optional)</Label>
					<Textarea
						id="deny-enp-reason"
						value={reason}
						onChange={event => setReason(event.target.value)}
						rows={3}
						maxLength={500}
						placeholder="Optional note for the notary"
					/>
				</div>

				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
						Back
					</Button>
					<Button
						type="button"
						variant="destructive"
						disabled={deny.isPending}
						onClick={() => void submit()}
					>
						{deny.isPending ? "Denying…" : `Deny ${roleLabel}`}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
