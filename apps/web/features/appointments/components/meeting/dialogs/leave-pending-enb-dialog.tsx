"use client"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { CLIENT_LEAVE_PENDING_ENB_COPY } from "@/features/appointments/lib/enb-signing-ux"

export function LeavePendingEnbDialog({
	open,
	onOpenChange,
	onSignEnb,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	onSignEnb: () => void
}) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{CLIENT_LEAVE_PENDING_ENB_COPY.title}</AlertDialogTitle>
					<AlertDialogDescription>
						{CLIENT_LEAVE_PENDING_ENB_COPY.description}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{CLIENT_LEAVE_PENDING_ENB_COPY.cancelLabel}</AlertDialogCancel>
					<AlertDialogAction
						onClick={event => {
							event.preventDefault()
							onSignEnb()
						}}
					>
						{CLIENT_LEAVE_PENDING_ENB_COPY.signLabel}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
