"use client"

import * as React from "react"
import { ArrowRight01Icon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { Appointment } from "@repo/contracts"

import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAcceptEnpReassignmentMutation,
	useDenyEnpReassignmentMutation,
} from "@/features/appointments/api/appointments.hooks"

export function AppointmentEnpChangeRequestPanel({
	appointment,
}: {
	appointment: Pick<Appointment, "id" | "activeReassignmentProposal">
}) {
	const proposal = appointment.activeReassignmentProposal
	const accept = useAcceptEnpReassignmentMutation()
	const deny = useDenyEnpReassignmentMutation()
	const [reason, setReason] = React.useState("")

	if (!proposal || proposal.status !== "pending") return null

	function handleAccept() {
		if (!proposal) return
		accept.mutate(
			{ id: appointment.id, proposalId: proposal.id },
			{
				onSuccess: replacement => {
					toast.success(`Replacement appointment created with ${replacement.enpName}.`)
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not accept ENP change"))
				},
			}
		)
	}

	function handleDeny() {
		if (!proposal) return
		deny.mutate(
			{
				id: appointment.id,
				proposalId: proposal.id,
				...(reason.trim() ? { reason: reason.trim() } : {}),
			},
			{
				onSuccess: () => {
					toast.success("ENP change denied. Your payment credit remains in your wallet.")
					setReason("")
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not deny ENP change"))
				},
			}
		)
	}

	return (
		<Alert className="border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30">
			<HugeiconsIcon icon={UserMultiple02Icon} className="text-amber-700 dark:text-amber-300" />
			<AlertTitle className="text-amber-950 dark:text-amber-100">
				Lawyer Change Requested
			</AlertTitle>
			<AlertDescription className="space-y-3 text-left">
				<div className="grid gap-2 text-xs sm:grid-cols-[1fr_auto_1fr] sm:items-center">
					<div className="bg-background/70 min-w-0 rounded-md border p-2">
						<p className="text-muted-foreground">Original ENP</p>
						<p className="truncate font-medium">{proposal.originalEnpName}</p>
					</div>
					<HugeiconsIcon
						icon={ArrowRight01Icon}
						className="text-muted-foreground hidden size-4 sm:block"
						aria-hidden="true"
					/>
					<div className="bg-background/70 min-w-0 rounded-md border p-2">
						<p className="text-muted-foreground">Proposed ENP</p>
						<p className="truncate font-medium">{proposal.proposedEnpName}</p>
					</div>
				</div>
				{proposal.secretaryNote ? (
					<p className="text-muted-foreground text-xs leading-relaxed break-words">
						{proposal.secretaryNote}
					</p>
				) : null}
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						size="sm"
						onClick={handleAccept}
						disabled={accept.isPending || deny.isPending}
					>
						{accept.isPending ? "Accepting..." : "Accept Change"}
					</Button>
					<AlertDialog>
						<AlertDialogTrigger
							render={
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={accept.isPending || deny.isPending}
								>
									Deny Change
								</Button>
							}
						/>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>Deny Lawyer Change?</AlertDialogTitle>
								<AlertDialogDescription>
									The appointment stays cancelled and any eligible payment credit remains available
									in your wallet.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<div className="space-y-2">
								<Label htmlFor={`deny-enp-change-${proposal.id}`}>Reason</Label>
								<Textarea
									id={`deny-enp-change-${proposal.id}`}
									name="denialReason"
									value={reason}
									onChange={event => setReason(event.target.value)}
									placeholder="Share why you are denying this change..."
									autoComplete="off"
									maxLength={1000}
								/>
							</div>
							<AlertDialogFooter>
								<AlertDialogCancel>Keep Reviewing</AlertDialogCancel>
								<AlertDialogAction onClick={handleDeny} disabled={deny.isPending}>
									{deny.isPending ? "Denying..." : "Deny Change"}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
			</AlertDescription>
		</Alert>
	)
}
