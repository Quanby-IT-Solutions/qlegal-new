"use client"

import * as React from "react"
import { UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { SecretaryCancelledAppointment } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { DropdownMenuItem } from "@/core/components/ui/dropdown-menu"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useCreateSecretaryReassignmentProposalMutation,
	useSecretaryReassignmentCandidatesQuery,
} from "@/features/secretary/api/secretary.hooks"

export function SecretaryReassignEnpDialog({
	appointment,
	menuItem = false,
}: {
	appointment: SecretaryCancelledAppointment
	menuItem?: boolean
}) {
	const [open, setOpen] = React.useState(false)
	const [proposedEnpUserId, setProposedEnpUserId] = React.useState("")
	const [secretaryNote, setSecretaryNote] = React.useState("")
	const candidatesQ = useSecretaryReassignmentCandidatesQuery(appointment.id, { enabled: open })
	const createProposal = useCreateSecretaryReassignmentProposalMutation()
	const pendingProposal = appointment.activeReassignmentProposal?.status === "pending"
	const candidates = candidatesQ.data ?? []
	const selectedCandidate = candidates.find(candidate => candidate.id === proposedEnpUserId)

	function handleSubmit() {
		if (!proposedEnpUserId) {
			toast.error("Choose a replacement ENP before sending the request.")
			return
		}
		createProposal.mutate(
			{
				appointmentId: appointment.id,
				proposedEnpUserId,
				...(secretaryNote.trim() ? { secretaryNote: secretaryNote.trim() } : {}),
			},
			{
				onSuccess: () => {
					toast.success("ENP change request sent to the client.")
					setOpen(false)
					setProposedEnpUserId("")
					setSecretaryNote("")
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, "Could not send ENP change request"))
				},
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					menuItem ? (
						<DropdownMenuItem disabled={pendingProposal} />
					) : (
						<Button type="button" size="sm" disabled={pendingProposal} />
					)
				}
			>
				<HugeiconsIcon
					icon={UserMultiple02Icon}
					className={menuItem ? "size-4" : "size-3.5"}
					aria-hidden="true"
				/>
				{pendingProposal ? "Awaiting Client" : menuItem ? "Reassign ENP" : "Reassign"}
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Reassign ENP</DialogTitle>
					<DialogDescription>
						Send the client a lawyer change request for {appointment.title}.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-4">
					<div className="grid gap-1.5">
						<p className="text-muted-foreground text-xs">Current ENP</p>
						<p className="text-sm font-medium">{appointment.enpName}</p>
					</div>
					<div className="space-y-2">
						<Label htmlFor={`replacement-enp-${appointment.id}`}>Replacement ENP</Label>
						<Select
							value={proposedEnpUserId}
							onValueChange={value => setProposedEnpUserId(value ?? "")}
						>
							<SelectTrigger id={`replacement-enp-${appointment.id}`} className="w-full">
								<SelectValue>
									{selectedCandidate?.name ??
										(candidatesQ.isPending ? "Loading ENPs..." : "Choose ENP...")}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{candidates.map(candidate => (
									<SelectItem key={candidate.id} value={candidate.id}>
										{candidate.name} - {candidate.activeAppointmentCount} active
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{!candidatesQ.isPending && candidates.length === 0 ? (
							<p className="text-destructive text-xs">
								No other ENPs are available in this sub-organization.
							</p>
						) : null}
					</div>
					<div className="space-y-2">
						<Label htmlFor={`reassignment-note-${appointment.id}`}>Client Note</Label>
						<Textarea
							id={`reassignment-note-${appointment.id}`}
							name="secretaryNote"
							value={secretaryNote}
							onChange={event => setSecretaryNote(event.target.value)}
							placeholder="Explain why this ENP is being recommended..."
							autoComplete="off"
							maxLength={1000}
						/>
					</div>
				</div>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button
						type="button"
						onClick={handleSubmit}
						disabled={createProposal.isPending || candidates.length === 0}
					>
						{createProposal.isPending ? "Sending..." : "Send Request"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
