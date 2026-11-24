"use client"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	MEETING_ENDED_BY_ENP_COPY,
	meetingEndedByEnpDescription,
} from "@/features/appointments/lib/meeting-ended-by-enp-copy"

export function MeetingEndedByEnpDialog({
	open,
	isGuestParticipant,
	onConfirm,
}: {
	open: boolean
	isGuestParticipant: boolean
	onConfirm: () => void
}) {
	return (
		<Dialog
			open={open}
			onOpenChange={next => {
				if (!next) onConfirm()
			}}
		>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{MEETING_ENDED_BY_ENP_COPY.title}</DialogTitle>
					<DialogDescription>
						{meetingEndedByEnpDescription(isGuestParticipant)}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button type="button" onClick={onConfirm}>
						{MEETING_ENDED_BY_ENP_COPY.confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
