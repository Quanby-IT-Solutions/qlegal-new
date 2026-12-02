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
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useCorrectSessionGuestInviteEmailMutation } from "@/features/appointments/api/session-guest.hooks"

function isPlausibleEmail(value: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/**
 * Correct a mistyped session guest invite before they join, and resend the link.
 */
export function CorrectGuestInviteEmailDialog({
	open,
	onOpenChange,
	appointmentId,
	currentEmail,
	roleLabel = "Witness",
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	appointmentId: string
	currentEmail: string
	roleLabel?: string
}) {
	const correct = useCorrectSessionGuestInviteEmailMutation()
	const [newEmail, setNewEmail] = React.useState("")
	const [reason, setReason] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		setNewEmail("")
		setReason("")
		setError(null)
	}, [open])

	const trimmed = newEmail.trim().toLowerCase()
	const unchanged = trimmed === currentEmail.trim().toLowerCase()
	const canSubmit = isPlausibleEmail(trimmed) && !unchanged && !correct.isPending

	const submit = async (event: React.FormEvent) => {
		event.preventDefault()
		if (!canSubmit) return
		setError(null)
		try {
			const result = await correct.mutateAsync({
				appointmentId,
				currentEmail: currentEmail.trim().toLowerCase(),
				newEmail: trimmed,
				...(reason.trim() ? { reason: reason.trim() } : {}),
				sendEmail: true,
			})
			toast.success(`Invite updated and sent to ${result.newEmail}.`)
			onOpenChange(false)
		} catch (caught) {
			setError(getOrpcMutationErrorMessage(caught))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={submit}>
					<DialogHeader>
						<DialogTitle>Correct invite email</DialogTitle>
						<DialogDescription>
							{roleLabel} is currently invited at {currentEmail}. The old address will no longer
							open this session; a new join link is emailed to the corrected address.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4 py-4">
						<div className="space-y-2">
							<Label htmlFor="correct-guest-invite-email">New email address</Label>
							<Input
								id="correct-guest-invite-email"
								type="email"
								autoComplete="email"
								value={newEmail}
								onChange={e => setNewEmail(e.target.value)}
								placeholder="correct@example.com"
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="correct-guest-invite-reason">Reason (optional)</Label>
							<Input
								id="correct-guest-invite-reason"
								value={reason}
								onChange={e => setReason(e.target.value)}
								placeholder="Mistyped at invite"
							/>
						</div>
						<ul className="text-muted-foreground list-disc space-y-1 pl-5 text-xs leading-relaxed">
							<li>The guest seat and role stay the same.</li>
							<li>The mistyped address can no longer join with the old invite.</li>
							<li>A fresh meeting link is sent to the new address.</li>
						</ul>
						{error ? (
							<p data-testid="correct-guest-invite-email-error" className="text-destructive text-sm">
								{error}
							</p>
						) : null}
					</div>

					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit}>
							{correct.isPending ? "Correcting…" : "Correct email and resend invite"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
