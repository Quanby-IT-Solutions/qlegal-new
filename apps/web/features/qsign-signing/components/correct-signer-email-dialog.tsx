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
import { useReassignSignerEmailMutation } from "@/features/qsign-signing/api/signer-email-correction.hooks"

import {
	isPlausibleEmail,
	SIGNER_EMAIL_CORRECTION_CONSEQUENCES,
	type RosterSigner,
} from "../lib/signer-email-correction"

/**
 * Correct a mistyped signer address mid-session (QUA-716).
 *
 * The consequences are spelled out before the ENP confirms, because this is
 * not an edit: the person at the old address loses the ceremony the moment it
 * commits. A refusal from the server (they signed while this dialog was open)
 * is shown in place and the old address stays.
 */
export function CorrectSignerEmailDialog({
	open,
	onOpenChange,
	signer,
	quicksignProjectId,
	meeting,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	signer: RosterSigner
	quicksignProjectId: string
	meeting?: { meetingId: string; documentId: string }
}) {
	const reassign = useReassignSignerEmailMutation(meeting)
	const [newEmail, setNewEmail] = React.useState("")
	const [reason, setReason] = React.useState("")
	const [error, setError] = React.useState<string | null>(null)

	// A fresh dialog each time it opens: a failed attempt must not leave the
	// previous address or error sitting in the form.
	React.useEffect(() => {
		if (!open) return
		setNewEmail("")
		setReason("")
		setError(null)
	}, [open])

	const trimmed = newEmail.trim().toLowerCase()
	const unchanged = trimmed === signer.email.trim().toLowerCase()
	const canSubmit = isPlausibleEmail(trimmed) && !unchanged && !reassign.isPending

	const submit = async (event: React.FormEvent) => {
		event.preventDefault()
		if (!canSubmit || !signer.quicksignSignerId) return
		setError(null)
		try {
			const result = await reassign.mutateAsync({
				quicksignProjectId,
				recipientId: signer.quicksignSignerId,
				newEmail: trimmed,
				...(reason.trim() ? { reason: reason.trim() } : {}),
			})
			toast.success(
				result.noticesSent
					? `A new invitation was sent to ${result.newEmail}.`
					: `The email was corrected to ${result.newEmail}, but the invitation could not be sent. Share the signing link yourself or try again.`
			)
			onOpenChange(false)
		} catch (caught) {
			// The old address is still on the document: the server refused.
			setError(getOrpcMutationErrorMessage(caught))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form onSubmit={submit}>
					<DialogHeader>
						<DialogTitle>Correct this signer&apos;s email</DialogTitle>
						<DialogDescription>
							{signer.displayName} is currently invited at {signer.email}.
						</DialogDescription>
					</DialogHeader>

					<div className="space-y-4 py-4">
						<div className="space-y-2">
							<Label htmlFor="correct-signer-email">New email address</Label>
							<Input
								id="correct-signer-email"
								type="email"
								autoComplete="off"
								value={newEmail}
								onChange={event => setNewEmail(event.target.value)}
								placeholder="signer@example.com"
							/>
							{unchanged && trimmed ? (
								<p className="text-muted-foreground text-xs">
									That is already this signer&apos;s address.
								</p>
							) : null}
						</div>

						<div className="space-y-2">
							<Label htmlFor="correct-signer-reason">Reason (optional)</Label>
							<Input
								id="correct-signer-reason"
								value={reason}
								onChange={event => setReason(event.target.value)}
								placeholder="Mistyped at intake"
							/>
						</div>

						<ul
							data-testid="correct-signer-email-consequences"
							className="text-muted-foreground list-disc space-y-1 pl-5 text-xs"
						>
							{SIGNER_EMAIL_CORRECTION_CONSEQUENCES.map(line => (
								<li key={line}>{line}</li>
							))}
						</ul>

						{error ? (
							<p data-testid="correct-signer-email-error" className="text-destructive text-sm">
								{error}
							</p>
						) : null}
					</div>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
							disabled={reassign.isPending}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit}>
							{reassign.isPending ? "Correcting…" : "Correct email and resend invite"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
