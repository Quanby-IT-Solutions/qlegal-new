"use client"

import * as React from "react"
import { toast } from "sonner"

import { Select, SelectContent, SelectItem, SelectTrigger } from "@/core/components/ui/select"
import { cn } from "@/core/lib/utils"
import { useUpdateTicketingTicketMutation } from "@/features/ticketing/api/ticketing.hooks"
import { TicketingTypedConfirmDialog } from "@/features/ticketing/components/ticketing-typed-confirm-dialog"
import {
	TICKETING_PRIORITY_OPTIONS,
	TICKETING_STATUS_OPTIONS,
	ticketingLabel,
	ticketingPriorityStyles,
	ticketingStatusStyles,
	type TicketingPriority,
	type TicketingStatus,
} from "@/features/ticketing/lib/ticketing"

export function TicketingInlineSelect({
	ticketId,
	ticketLabel,
	field,
	value,
}: {
	ticketId: string
	ticketLabel: string
	field: "status" | "priority"
	value: TicketingStatus | TicketingPriority
}) {
	const updateTicket = useUpdateTicketingTicketMutation()
	const [selected, setSelected] = React.useState(value)
	const [pendingDone, setPendingDone] = React.useState(false)
	const options = field === "status" ? TICKETING_STATUS_OPTIONS : TICKETING_PRIORITY_OPTIONS
	const selectedStyle =
		field === "status"
			? ticketingStatusStyles[selected as TicketingStatus]
			: ticketingPriorityStyles[selected as TicketingPriority]

	React.useEffect(() => setSelected(value), [value])

	async function update(nextValue: TicketingStatus | TicketingPriority) {
		const previous = selected
		setSelected(nextValue)
		try {
			await updateTicket.mutateAsync({
				ticketId,
				...(field === "status"
					? { status: nextValue as TicketingStatus }
					: { priority: nextValue as TicketingPriority }),
			})
			toast.success(`${ticketingLabel(field)} updated`)
		} catch (error) {
			setSelected(previous)
			toast.error(error instanceof Error ? error.message : `Could not update ${field}.`)
		}
	}

	return (
		<>
			<Select
				value={selected}
				disabled={updateTicket.isPending}
				onValueChange={nextValue => {
					if (!nextValue || nextValue === selected) return
					if (field === "status" && nextValue === "done") {
						setPendingDone(true)
						return
					}
					void update(nextValue as TicketingStatus | TicketingPriority)
				}}
			>
				<SelectTrigger
					size="sm"
					aria-label={`${ticketingLabel(field)} for ${ticketLabel}`}
					className={cn("min-w-32 font-medium", selectedStyle)}
				>
					{ticketingLabel(selected)}
				</SelectTrigger>
				<SelectContent side="bottom" sideOffset={6} align="start" alignItemWithTrigger={false}>
					{options.map(option => (
						<SelectItem key={option.value} value={option.value}>
							{option.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>

			<TicketingTypedConfirmDialog
				open={pendingDone}
				onOpenChange={setPendingDone}
				title="Mark ticket as done?"
				description="The ticket will be assigned to you and its requester may receive a completion notification."
				actionLabel="Mark done"
				isPending={updateTicket.isPending}
				onConfirm={async () => {
					await update("done")
					setPendingDone(false)
				}}
			/>
		</>
	)
}
